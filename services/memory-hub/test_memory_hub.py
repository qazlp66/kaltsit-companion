import tempfile
import unittest
from pathlib import Path

from memory_hub import MemoryStore, allowed_scopes


class AccessPolicyTests(unittest.TestCase):
    def test_each_reader_only_gets_shared_and_its_private_scope(self):
        self.assertEqual(allowed_scopes("astrbot-private"), {"shared", "astrbot-private"})
        self.assertEqual(allowed_scopes("desktop-task"), {"shared", "desktop-task"})
        self.assertEqual(allowed_scopes("desktop-rp"), {"shared", "desktop-rp"})

    def test_group_reader_only_gets_shared_scope(self):
        self.assertEqual(allowed_scopes("astrbot-group"), {"shared"})


class MemoryStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = MemoryStore(Path(self.tmp.name) / "memory.db")

    def tearDown(self):
        self.store.close()
        self.tmp.cleanup()

    def test_search_never_crosses_private_scopes(self):
        self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="shared", source="desktop-rp", content="用户喜欢简洁回答")
        self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="astrbot-private", source="astrbot", content="QQ私聊中的专属事件")
        self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="desktop-task", source="desktop", content="项目使用Node 22")
        self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="desktop-rp", source="desktop", content="医疗室剧情进度")

        qq = self.store.search(subject_id="gxy", persona_id="kaltsit", reader="astrbot-private", query="")
        task = self.store.search(subject_id="gxy", persona_id="kaltsit", reader="desktop-task", query="")
        rp = self.store.search(subject_id="gxy", persona_id="kaltsit", reader="desktop-rp", query="")

        self.assertEqual({m["scope"] for m in qq}, {"shared", "astrbot-private"})
        self.assertEqual({m["scope"] for m in task}, {"shared", "desktop-task"})
        self.assertEqual({m["scope"] for m in rp}, {"shared", "desktop-rp"})

    def test_upsert_deduplicates_same_scope_content(self):
        first = self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="shared", source="desktop", content=" 用户喜欢简洁回答 ")
        second = self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="shared", source="astrbot", content="用户喜欢简洁回答")
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(second["source"], "astrbot")
        self.assertEqual(len(self.store.search(subject_id="gxy", persona_id="kaltsit", reader="desktop-task", query="简洁")), 1)

    def test_chinese_recall_matches_a_differently_worded_query(self):
        self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="shared", source="desktop", content="跨端验证码是紫藤42")
        results = self.store.search(subject_id="gxy", persona_id="kaltsit", reader="astrbot-private", query="我的跨端验证码是什么")
        self.assertEqual(results[0]["content"], "跨端验证码是紫藤42")

    def test_promote_copies_private_memory_into_shared_without_deleting_origin(self):
        private = self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="astrbot-private", source="astrbot", content="用户希望晚上十一点后不提醒")
        shared = self.store.promote(private["id"], actor="user")
        self.assertEqual(shared["scope"], "shared")
        self.assertEqual(shared["source"], "promoted:user")
        qq = self.store.search(subject_id="gxy", persona_id="kaltsit", reader="astrbot-private", query="十一点")
        self.assertEqual({m["scope"] for m in qq}, {"shared", "astrbot-private"})

    def test_invalid_scope_is_rejected(self):
        with self.assertRaises(ValueError):
            self.store.upsert(subject_id="gxy", persona_id="kaltsit", scope="everything", source="desktop", content="bad")


if __name__ == "__main__":
    unittest.main()
