import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch

PLUGIN = Path(r"C:\Users\gxy\AppData\Local\hermes\plugins\companion-memory-sync\__init__.py")
spec = importlib.util.spec_from_file_location("companion_memory_sync", PLUGIN)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class MemorySyncPluginTests(unittest.TestCase):
    def test_explicit_durable_fact_is_selected(self):
        facts = module._candidate_facts("两个端都记住：用户偏好简洁直接的回复", "已记录")
        self.assertEqual(facts, ["用户偏好简洁直接的回复"])

    def test_operational_and_secret_text_is_rejected(self):
        text = "已部署成功。\nAPI key 是 sk-secret\n下一步运行测试。"
        self.assertEqual(module._candidate_facts("继续", text), [])

    def test_recall_reads_shared_scope_only(self):
        with patch.object(module, "_search", return_value=[{"scope": "shared", "content": "用户喜欢简洁回答"}]) as search:
            result = module.recall(user_message="回答风格")
        search.assert_called_once_with("desktop-task", "回答风格")
        self.assertIn("用户喜欢简洁回答", result["context"])

    def test_register_installs_both_turn_hooks(self):
        class Ctx:
            def __init__(self): self.calls = []
            def register_hook(self, name, callback): self.calls.append((name, callback.__name__))
        ctx = Ctx()
        module.register(ctx)
        self.assertEqual(ctx.calls, [("pre_llm_call", "recall"), ("post_llm_call", "sync")])


if __name__ == "__main__":
    unittest.main()
