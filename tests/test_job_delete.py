"""Standard-library tests for deleting a task; no model or GPU calls."""
from pathlib import Path
import tempfile
import unittest

from backend.server import StudioApplication
from backend.store import ConflictError, JobStore


def submission(name, status="failed"):
    return {"name": name, "engine": "reference", "status": status,
            "chains": [{"id": "A", "sequence": "AC"}]}


class StoreDeleteTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-delete-test-")
        self.store = JobStore(Path(self.temp.name) / "jobs.db")
        self.job = self.store.create(submission("finished"))
        self.id = self.job["id"]

    def tearDown(self):
        self.temp.cleanup()

    def test_a_finished_task_is_removed_with_its_events(self):
        self.assertTrue(self.store.get(self.id)["events"])
        self.assertTrue(self.store.delete(self.id))
        self.assertIsNone(self.store.get(self.id))
        self.assertEqual(self.store.list(), [])

    def test_a_running_task_is_refused_and_stays(self):
        running = self.store.create(submission("busy", "running"), initial_status="running")
        with self.assertRaises(ConflictError):
            self.store.delete(running["id"])
        self.assertEqual(self.store.get(running["id"])["status"], "running")

    def test_a_cancelled_task_can_be_deleted(self):
        cancelled = self.store.create(submission("given up", "cancelled"))
        self.assertTrue(self.store.delete(cancelled["id"]))
        self.assertIsNone(self.store.get(cancelled["id"]))

    def test_deleting_twice_answers_false(self):
        self.assertTrue(self.store.delete(self.id))
        self.assertFalse(self.store.delete(self.id))


class ApplicationDeleteTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="foldspace-delete-app-test-")
        self.app = StudioApplication(self.temp.name, workers=0)
        self.job = self.app.store.create(submission("finished"))
        self.id = self.job["id"]
        directory = self.app.jobs_dir / self.id
        directory.mkdir(parents=True)
        (directory / "result.json").write_text("{}", encoding="utf-8")

    def tearDown(self):
        self.app.close()
        self.temp.cleanup()

    def test_deleting_removes_the_task_and_its_result_directory(self):
        self.app.delete(self.id)
        self.assertIsNone(self.app.store.get(self.id))
        self.assertFalse((self.app.jobs_dir / self.id).exists())

    def test_another_task_and_its_directory_are_left_alone(self):
        other = self.app.store.create(submission("keep me"))
        (self.app.jobs_dir / other["id"]).mkdir(parents=True)
        self.app.delete(self.id)
        self.assertEqual(self.app.store.get(other["id"])["name"], "keep me")
        self.assertTrue((self.app.jobs_dir / other["id"]).is_dir())

    def test_a_running_task_is_refused_and_its_directory_stays(self):
        running = self.app.store.create(submission("busy", "running"), initial_status="running")
        (self.app.jobs_dir / running["id"]).mkdir(parents=True)
        with self.assertRaises(ConflictError):
            self.app.delete(running["id"])
        self.assertTrue((self.app.jobs_dir / running["id"]).is_dir())
        self.assertEqual(self.app.store.get(running["id"])["status"], "running")

    def test_unknown_and_repeated_requests_are_not_found(self):
        with self.assertRaises(KeyError):
            self.app.delete("0" * 32)
        self.app.delete(self.id)
        with self.assertRaises(KeyError):
            self.app.delete(self.id)


if __name__ == "__main__":
    unittest.main()
