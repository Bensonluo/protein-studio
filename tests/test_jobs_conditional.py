"""Conditional requests for the polled task list: ETag on 200, empty 304 on a match."""
import json
from pathlib import Path
import tempfile
import threading
import urllib.request
import unittest

from backend.server import StudioApplication, StudioHTTPServer


class JobsConditionalTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="foldspace-etag-test-")
        app = StudioApplication(data_dir=Path(cls.temp.name) / "data")
        cls.httpd = StudioHTTPServer(("127.0.0.1", 0), app)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.origin = f"http://127.0.0.1:{cls.httpd.server_port}"
        cls.headers = {"Origin": cls.origin}

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.temp.cleanup()

    def get(self, extra=None):
        headers = dict(self.headers, **(extra or {}))
        request = urllib.request.Request(self.origin + "/api/jobs", headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status, dict(response.headers), response.read()
        except urllib.error.HTTPError as error:
            return error.code, dict(error.headers), error.read()

    def test_repeat_request_with_the_etag_sends_no_body(self):
        status, headers, body = self.get()
        self.assertEqual(status, 200)
        etag = headers["ETag"]
        self.assertEqual(json.loads(body), [])
        again, again_headers, again_body = self.get({"If-None-Match": etag})
        self.assertEqual(again, 304)
        self.assertEqual(again_headers["ETag"], etag)
        self.assertEqual(again_body, b"")

    def test_other_etag_gets_the_full_list(self):
        etag = self.get()[1]["ETag"]
        status, _, body = self.get({"If-None-Match": '"stale"'})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), [])
        self.assertNotEqual(etag, "")


if __name__ == "__main__":
    unittest.main()
