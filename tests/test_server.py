"""用临时游戏目录和本机随机端口测试保存流程：python tests/test_server.py"""
import http.client
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join()

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.config = Path(temp.name) / "config.json"
        self.chars = Path(temp.name) / "web" / "assets" / "characters"
        paths = patch.multiple(server, CFG_PATH=str(self.config), WEB=str(Path(temp.name) / "web"),
                               CHAR_DIR=str(self.chars))
        paths.start()
        self.addCleanup(paths.stop)

    def request(self, path, body=None, status=200):
        conn = http.client.HTTPConnection(*self.httpd.server_address, timeout=5)
        try:
            if body is None:
                conn.request("GET", path)
            else:
                conn.request("POST", path, json.dumps(body))
            response = conn.getresponse()
            result = json.loads(response.read())
            self.assertEqual(response.status, status)
            if status >= 400:
                self.assertFalse(result["ok"])
                self.assertTrue(result["error"])
            return result
        finally:
            conn.close()

    def test_first_start_and_legacy_config(self):
        self.assertEqual(self.request("/api/config"), server.DEFAULT_CONFIG)
        self.assertTrue(self.config.is_file())
        self.config.write_text('{"opponents":[{"id":"demo"}]}', encoding="utf-8-sig")
        cfg = self.request("/api/config")
        self.assertIn("table", cfg)
        self.assertEqual(cfg["opponents"], [{"id": "demo"}])
        cfg["table"]["playerName"] = "测试"
        self.assertTrue(self.request("/api/config", cfg)["ok"])
        self.assertEqual(self.request("/api/config"), cfg)

    def test_broken_file_is_preserved_even_on_autosave(self):
        for raw in (b'{"opponents":[', b'null', b'{"opponents":[{}]}', b'{"table":[]}'):
            with self.subTest(raw=raw):
                self.config.write_bytes(raw)
                self.request("/api/config", status=500)
                self.request("/api/config", server.DEFAULT_CONFIG, status=500)
                self.assertEqual(self.config.read_bytes(), raw)

    def test_invalid_submission_keeps_existing_settings(self):
        cfg = self.request("/api/config")
        for body in ([], {}, {"opponents": {}, "table": {}}):
            self.request("/api/config", body, status=400)
        self.assertEqual(self.request("/api/config"), cfg)

    def test_failed_replace_leaves_no_temporary_config(self):
        cfg = self.request("/api/config")
        with patch.object(server.os, "replace", side_effect=PermissionError):
            self.request("/api/config", {"opponents": [], "table": {}}, status=500)
        self.assertEqual(self.request("/api/config"), cfg)
        self.assertEqual(list(self.config.parent.iterdir()), [self.config])

    def test_failed_metadata_write_keeps_previous_character(self):
        self.request("/api/char/meta", {"id": "demo", "title": "原名字"})
        with patch.object(server.json, "dump", side_effect=OSError):
            self.request("/api/char/meta", {"id": "demo", "title": "新名字"}, status=500)
        chars = self.request("/api/chars")["chars"]
        self.assertEqual(chars[0]["title"], "原名字")
        self.assertFalse(list(self.chars.rglob("*.tmp")))

    def test_failed_sticker_upload_keeps_previous_image(self):
        image = {"id": "demo", "slot": "stickers/hi",
                 "data": "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="}
        self.request("/api/char/upload", image)
        sticker = self.chars / "demo" / "stickers" / "hi.gif"
        previous = sticker.read_bytes()
        with patch.object(server.os, "replace", side_effect=PermissionError):
            self.request("/api/char/upload", image, status=500)
        self.assertEqual(sticker.read_bytes(), previous)
        self.assertFalse(list(self.chars.rglob("*.tmp")))


if __name__ == "__main__":
    unittest.main()
