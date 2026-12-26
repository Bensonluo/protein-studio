"""Standard-library tests for renaming a task; no model or GPU calls."""
from pathlib import Path
import tempfile
import unittest

from backend.server import StudioApplication
from backend.store import JobStore


def submission(name):
    return {"name": name, "engine": "reference", "status": "failed",
            "chains": [{"id": "A", "sequence": "AC"}]}


class StoreRenameTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-rename-test-")
        self.store = JobStore(Path(self.temp.name) / "jobs.db")
        self.job = self.store.create(submission("old name"))
        self.id = self.job["id"]

    def tearDown(self):
        self.temp.cleanup()

    def test_rename_changes_name_and_keeps_time_and_events(self):
        before = self.store.get(self.id)
        renamed = self.store.rename(self.id, "  new name  ")
        after = self.store.get(self.id)
        self.assertEqual((renamed["name"], after["name"]), ("new name", "new name"))
        self.assertEqual(after["updatedAt"], before["updatedAt"])
        self.assertEqual(after["events"], before["events"])

    def test_rename_reaches_the_kept_submission_so_a_retry_follows(self):
        self.store.rename(self.id, "new name")
        self.assertEqual(self.store.get(self.id)["_submission"]["name"], "new name")

    def test_rename_lists_the_new_name(self):
        self.store.rename(self.id, "new name")
        self.assertEqual([job["name"] for job in self.store.list()], ["new name"])

    def test_same_name_is_a_no_op(self):
        self.store.rename(self.id, "old name")
        self.assertEqual(self.store.rename(self.id, " old name ")["name"], "old name")
        self.assertEqual(self.store.get(self.id)["name"], "old name")

    def test_unusable_names_are_refused_and_change_nothing(self):
        for bad in ["", "   ", "\n", "a" * 121, "a\nb", "a\tb", "a\x00b", 5, None, ["x"]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.store.rename(self.id, bad)
        self.assertEqual(self.store.get(self.id)["name"], "old name")

    def test_the_longest_usable_name_is_accepted(self):
        self.assertEqual(self.store.rename(self.id, "名" * 120)["name"], "名" * 120)

    def test_unknown_task_answers_none(self):
        self.assertIsNone(self.store.rename("0" * 32, "new name"))

    def test_a_running_task_can_be_renamed(self):
        running = self.store.create(submission("busy"), initial_status="running")
        self.assertEqual(self.store.rename(running["id"], "renamed while running")["status"], "running")


class ApplicationRenameTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-rename-app-test-")
        self.app = StudioApplication(self.temp.name, workers=0)
        self.job = self.store().create(submission("old name"))

    def store(self):
        return self.app.store

    def tearDown(self):
        self.app.close()
        self.temp.cleanup()

    def test_public_view_carries_the_new_name(self):
        public = self.app.rename(self.job["id"], "new name")
        self.assertEqual(public["name"], "new name")
        self.assertFalse(any(key.startswith("_") for key in public))

    def test_unknown_task_is_not_found(self):
        with self.assertRaises(KeyError):
            self.app.rename("0" * 32, "new name")


if __name__ == "__main__":
    unittest.main()
