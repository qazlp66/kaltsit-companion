import unittest

from bridge_core import format_context, merge_visible_memories, parse_directive


class BridgeCoreTests(unittest.TestCase):
    def test_astrbot_directives_default_to_astrbot_private(self):
        self.assertEqual(parse_directive("记住：只在QQ发生的事", is_group=False), {"scope": "astrbot-private", "content": "只在QQ发生的事"})
        self.assertEqual(parse_directive("两个端都记住：我喜欢简洁回复", is_group=False), {"scope": "shared", "content": "我喜欢简洁回复"})

    def test_group_cannot_write_private_or_shared_memory(self):
        self.assertIsNone(parse_directive("记住：群成员隐私", is_group=True))
        self.assertIsNone(parse_directive("两个端都记住：群成员隐私", is_group=True))

    def test_context_keeps_shared_and_astrbot_labels(self):
        text = format_context([
            {"scope": "shared", "content": "用户喜欢简洁回答"},
            {"scope": "astrbot-private", "content": "QQ私聊专属事件"},
            {"scope": "desktop-task", "content": "不应出现的项目秘密"},
        ])
        self.assertIn("【共享核心记忆】", text)
        self.assertIn("【AstrBot 私有记忆】", text)
        self.assertNotIn("项目秘密", text)

    def test_shared_core_is_always_merged_without_unrelated_private_memory(self):
        merged = merge_visible_memories(
            [{"id": "p1", "scope": "astrbot-private", "content": "相关QQ事实"}],
            [
                {"id": "s1", "scope": "shared", "content": "稳定共享偏好"},
                {"id": "p2", "scope": "astrbot-private", "content": "无关QQ私有事实"},
            ],
        )
        self.assertEqual([item["id"] for item in merged], ["s1", "p1"])


if __name__ == "__main__":
    unittest.main()
