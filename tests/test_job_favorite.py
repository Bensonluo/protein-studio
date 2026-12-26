"""Standard-library tests for favoriting a task; no model or GPU calls."""
from pathlib import Path
import tempfile
import unittest

from backend.server import StudioApplication
from backend.store import JobStore


def submission(name):
    return {"name": name, "engine": "reference", "status": "failed",
            "chains": [{"id": "A", "sequence": "AC"}]}


class StoreFavoriteTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-favorite-test-")
        self.store = JobStore(Path(self.temp.name) / "jobs.db")
        self.job = self.store.create(submission("first"))
        self.id = self.job["id"]

    def tearDown(self):
        self.temp.cleanup()

    def test_favorite_is_marked_and_cleared(self):
        self.assertNotIn("favorite", self.store.get(self.id))
        self.assertTrue(self.store.set_favorite(self.id, True)["favorite"])
        self.assertTrue(self.store.get(self.id)["favorite"])
        self.assertNotIn("favorite", self.store.set_favorite(self.id, False))
        self.assertNotIn("favorite", self.store.get(self.id))

    def test_favorite_keeps_the_task_in_place(self):
        before = self.store.get(self.id)
        self.store.set_favorite(self.id, True)
        after = self.store.get(self.id)
        self.assertEqual(after["updatedAt"], before["updatedAt"])
        self.assertEqual(self.store.list()[0]["id"], self.id)

    def test_favorite_survives_a_rename(self):
        self.store.set_favorite(self.id, True)
        self.store.rename(self.id, "renamed")
        self.assertEqual(self.store.get(self.id)["favorite"], True)

    def test_repeating_the_same_mark_is_a_no_op(self):
        self.store.set_favorite(self.id, True)
        self.assertTrue(self.store.set_favorite(self.id, True)["favorite"])
        self.store.set_favorite(self.id, False)
        self.assertNotIn("favorite", self.store.set_favorite(self.id, False))

    def test_unknown_task_answers_none(self):
        self.assertIsNone(self.store.set_favorite("0" * 32, True))

    def test_a_running_task_can_be_favorited(self):
        running = self.store.create(submission("busy"), initial_status="running")
        marked = self.store.set_favorite(running["id"], True)
        self.assertEqual((marked["status"], marked["favorite"]), ("running", True))


class ApplicationFavoriteTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-favorite-test-")
        self.app = StudioApplication(self.temp.name, workers=0)
        self.id = self.app.store.create(submission("first"))["id"]

    def tearDown(self):
        self.temp.cleanup()

    def test_public_view_carries_the_mark(self):
        self.assertTrue(self.app.set_favorite(self.id, True)["favorite"])
        self.assertTrue(self.app.store.get(self.id)["favorite"])
        self.assertNotIn("favorite", self.app.set_favorite(self.id, False))
        self.assertNotIn("favorite", self.app.store.get(self.id))

    def test_only_true_or_false_is_accepted(self):
        for bad in ["yes", 1, None, [True]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.app.set_favorite(self.id, bad)
        self.assertNotIn("favorite", self.app.store.get(self.id))

    def test_unknown_task_is_not_found(self):
        with self.assertRaises(KeyError):
            self.app.set_favorite("0" * 32, True)


if __name__ == "__main__":
    unittest.main()
