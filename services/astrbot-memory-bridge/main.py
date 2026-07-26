import asyncio
import json
import urllib.error
import urllib.request
from pathlib import Path

from astrbot.api import logger
from astrbot.api.event import AstrMessageEvent, filter
from astrbot.api.provider import ProviderRequest
from astrbot.api.star import Context, Star, register
from astrbot.core.star.filter.event_message_type import EventMessageType

from .bridge_core import format_context, merge_visible_memories, parse_directive


@register("astrbot_plugin_companion_memory_bridge", "qazlp66", "AstrBot 与凯尔希桌宠分区共享记忆", "1.0.0")
class CompanionMemoryBridge(Star):
    ENDPOINT = "http://192.168.16.1:9092"
    TOKEN_FILE = Path("/AstrBot/data/plugin_data/astrbot_plugin_companion_memory_bridge/token")
    SUBJECT_ID = "gxy"
    PERSONA_ID = "kaltsit"

    def __init__(self, context: Context, config=None):
        super().__init__(context)
        self.token = ""
        try:
            self.token = self.TOKEN_FILE.read_text("utf-8").strip()
        except Exception:
            logger.warning("[CompanionMemory] token file unavailable; bridge disabled")

    def _request_sync(self, path, payload):
        if not self.token:
            return None
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        request = urllib.request.Request(
            self.ENDPOINT + path,
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "User-Agent": "astrbot-companion-memory/1.0",
            },
        )
        with urllib.request.urlopen(request, timeout=8) as response:
            return json.load(response)

    async def _request(self, path, payload):
        try:
            return await asyncio.to_thread(self._request_sync, path, payload)
        except Exception as exc:
            logger.warning("[CompanionMemory] hub request failed: %s", type(exc).__name__)
            return None

    @staticmethod
    def _is_group(event: AstrMessageEvent):
        try:
            return bool(event.get_group_id())
        except Exception:
            return False

    @filter.event_message_type(EventMessageType.ALL, priority=20000)
    async def capture_explicit_memory(self, event: AstrMessageEvent):
        directive = parse_directive(event.message_str, is_group=self._is_group(event))
        if not directive:
            return
        result = await self._request("/v1/memory/upsert", {
            "subject_id": self.SUBJECT_ID,
            "persona_id": self.PERSONA_ID,
            "scope": directive["scope"],
            "source": "astrbot",
            "category": "explicit",
            "content": directive["content"],
            "confidence": 1,
            "sensitivity": "low" if directive["scope"] == "shared" else "private",
        })
        event.stop_event()
        if result and result.get("ok"):
            label = "共享核心" if directive["scope"] == "shared" else "AstrBot 私有"
            yield event.plain_result(f"✅ 已写入{label}记忆。")
        else:
            yield event.plain_result("❌ 共享记忆服务暂时不可用，未写入。")

    @filter.on_llm_request(priority=35)
    async def inject_partitioned_memory(self, event: AstrMessageEvent, request: ProviderRequest):
        reader = "astrbot-group" if self._is_group(event) else "astrbot-private"
        base_payload = {
            "subject_id": self.SUBJECT_ID,
            "persona_id": self.PERSONA_ID,
            "reader": reader,
        }
        relevant, all_visible = await asyncio.gather(
            self._request("/v1/memory/search", {
                **base_payload,
                "query": str(event.message_str or "")[:500],
                "limit": 12,
            }),
            self._request("/v1/memory/search", {
                **base_payload,
                "query": "",
                "limit": 50,
            }),
        )
        memories = merge_visible_memories(
            relevant.get("memories", []) if relevant else [],
            all_visible.get("memories", []) if all_visible else [],
        )
        context = format_context(memories)
        if not context:
            return
        block = (
            "\n\n【跨端分区记忆】\n"
            "以下内容已按来源分区。共享核心可跨端使用；AstrBot 私有内容不得描述成桌宠任务或桌宠 RP 经历。\n"
            + context
        )
        current = str(getattr(request, "system_prompt", "") or "")
        request.system_prompt = (current + block).strip()

    @filter.command("共享记忆状态")
    async def memory_hub_status(self, event: AstrMessageEvent):
        result = await self._request("/v1/memory/search", {
            "subject_id": self.SUBJECT_ID,
            "persona_id": self.PERSONA_ID,
            "reader": "astrbot-private",
            "query": "",
            "limit": 50,
        })
        if not result or not result.get("ok"):
            yield event.plain_result("❌ Memory Hub 离线或未配置。")
            return
        memories = result.get("memories", [])
        shared = sum(1 for item in memories if item.get("scope") == "shared")
        private = sum(1 for item in memories if item.get("scope") == "astrbot-private")
        yield event.plain_result(f"✅ Memory Hub 在线｜共享 {shared} 条｜AstrBot 私有 {private} 条")
