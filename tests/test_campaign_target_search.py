"""Targets of a batch are searched in the database by name or target id."""
from pathlib import Path
import json
import tempfile
import unittest

from backend.campaigns import TARGET_SEARCH_SQL, escape_like, target_search_text


class TargetSearchTextTests(unittest.TestCase):
    def test_blank_is_no_search_and_long_text_is_cut(self):
        self.assertIsNone(target_search_text("   "))
        self.assertIsNone(target_search_text(""))
        self.assertEqual(target_search_text("  abc  "), "abc")
        self.assertEqual(len(target_search_text("a" * 500)), 200)

    def test_wildcards_in_the_text_do_not_match_everything(self):
        self.assertEqual(escape_like("50%_a"), "50\\%\\_a")
        self.assertIn("ESCAPE", TARGET_SEARCH_SQL)


CHAINS = []


def item(target_id, name):
    # Reference mode replays only the example chains, so every target carries them.
    return {"targetId": target_id, "name": name, "chains": CHAINS, "example": "ubiquitin"}


class TargetSearchStoreTests(unittest.TestCase):
    def setUp(self):
        from backend.server import StudioApplication
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-target-search-")
        self.app = StudioApplication(Path(self.temp.name) / "data", workers=1)
        self.store = self.app.pipeline.store
        CHAINS[:] = self.app.engine.load_example('ubiquitin')['chains']
        self.campaign = self.store.create({"name": "screen", "engine": "reference", "settings": {}})["id"]
        self.app.append_campaign_items(self.campaign, {"items": [item("T001", "kinase alpha"), item("t002", "Kinase Beta"), item("T003", "receptor 50%"), item("T004", "plain")]})
        self.app.append_campaign_items(self.campaign, {"items": [item("K005", "kinase gamma")]})

    def tearDown(self):
        self.temp.cleanup()

    def search(self, text):
        return self.store.items(self.campaign, q=text)

    def get(self, suffix):
        import urllib.request
        origin = f"http://127.0.0.1:{self.httpd.server_port}"
        with urllib.request.urlopen(urllib.request.Request(origin + suffix, headers={"Origin": origin}), timeout=5) as response:
            return json.loads(response.read())

    def start_http(self):
        import threading
        from backend.server import StudioHTTPServer
        self.httpd = StudioHTTPServer(("127.0.0.1", 0), self.app)
        threading.Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": .01}, daemon=True).start()
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)

    def test_the_route_takes_the_search_from_q_and_bounds_it(self):
        self.start_http()
        base = f"/api/campaigns/{self.campaign}/items"
        self.assertEqual(self.get(base + "?q=kinase")["total"], 3)
        self.assertEqual(self.get(base + "?q=" + "a" * 5000)["total"], 0)
        self.assertEqual(self.get(base + "?q=%20%20")["total"], 5)
        self.assertEqual(self.get(base + "?q=T00&limit=2")["nextOffset"], 2)

    def test_name_and_id_are_searched_either_case(self):
        self.assertEqual([row["targetId"] for row in self.search("kinase")["items"]], ["T001", "t002", "K005"])
        self.assertEqual([row["targetId"] for row in self.search("T00")["items"]], ["T001", "t002", "T003", "T004"])

    def test_wildcard_characters_only_match_themselves(self):
        self.assertEqual([row["targetId"] for row in self.search("%")["items"]], ["T003"])
        self.assertEqual(self.search("_")["total"], 0)
        self.assertEqual(self.search("' OR 1=1 --")["total"], 0)

    def test_total_counts_every_match_beyond_the_page(self):
        page = self.store.items(self.campaign, limit=2, offset=2, q="T00")
        self.assertEqual((page["total"], len(page["items"]), page["nextOffset"]), (4, 2, None))
        self.assertEqual(self.search("nothing-here")["total"], 0)
        self.assertEqual(self.store.items(self.campaign)["total"], 5)


if __name__ == "__main__":
    unittest.main()
