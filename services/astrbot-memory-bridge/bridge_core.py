import re


def clean_text(value, limit=4000):
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def parse_directive(text, is_group=False):
    if is_group:
        return None
    value = clean_text(text, 1000)
    patterns = (
        (r"^两个端都记住[：:]\s*(.+)$", "shared"),
        (r"^只让QQ凯尔希记住[：:]\s*(.+)$", "astrbot-private"),
        (r"^记住[：:]\s*(.+)$", "astrbot-private"),
    )
    for pattern, scope in patterns:
        match = re.match(pattern, value, re.I)
        if match and match.group(1).strip():
            return {"scope": scope, "content": clean_text(match.group(1))}
    return None


def merge_visible_memories(relevant, all_visible):
    merged = []
    seen = set()
    for item in [*(x for x in (all_visible or []) if x.get("scope") == "shared"), *(relevant or [])]:
        content = clean_text(item.get("content")) if isinstance(item, dict) else ""
        if not content:
            continue
        key = item.get("id") or f'{item.get("scope")}:{content}'
        if key in seen:
            continue
        seen.add(key)
        merged.append(item)
    return merged


def format_context(memories):
    groups = {"shared": [], "astrbot-private": []}
    for item in memories if isinstance(memories, list) else []:
        scope = item.get("scope")
        content = clean_text(item.get("content"), 1200)
        if scope in groups and content:
            groups[scope].append(content)
    blocks = []
    if groups["shared"]:
        blocks.append("【共享核心记忆】\n" + "\n".join(f"- {x}" for x in groups["shared"]))
    if groups["astrbot-private"]:
        blocks.append("【AstrBot 私有记忆】\n" + "\n".join(f"- {x}" for x in groups["astrbot-private"]))
    return "\n\n".join(blocks)
