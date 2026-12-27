import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class WorkersAiQuotaTriggerTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("""
            CREATE TABLE workers_ai_quota_daily_reservations (
              usage_day TEXT PRIMARY KEY,
              account_plan TEXT NOT NULL,
              snapshot_source TEXT NOT NULL,
              daily_limit_neurons INTEGER NOT NULL,
              observed_used_neurons INTEGER NOT NULL,
              reserved_neurons INTEGER NOT NULL DEFAULT 0,
              updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
              CHECK(observed_used_neurons + reserved_neurons <= daily_limit_neurons)
            )
        """)
        self.db.execute("""
            INSERT INTO workers_ai_quota_daily_reservations
            (usage_day, account_plan, snapshot_source, daily_limit_neurons, observed_used_neurons)
            VALUES ('2026-12-27', 'free', 'cloudflare_dashboard_verified', 10000, 9700)
        """)
        migration = (ROOT / "database/migrations/0021_workers_ai_quota_reservation_ledger.sql").read_text()
        self.db.executescript(migration)

    def tearDown(self):
        self.db.close()

    def snapshot(self):
        return self.db.execute(
            "SELECT observed_used_neurons, reserved_neurons FROM workers_ai_quota_daily_reservations WHERE usage_day='2026-12-27'"
        ).fetchone()

    def insert(self, reservation_id, request_id, amount=200, status=None, actual=None):
        columns = "id, request_id, usage_day, reserved_neurons"
        values = [reservation_id, request_id, "2026-12-27", amount]
        if status is not None:
            columns += ", status"
            values.append(status)
        if actual is not None:
            columns += ", actual_neurons"
            values.append(actual)
        placeholders = ", ".join("?" for _ in values)
        self.db.execute(
            f"INSERT INTO workers_ai_quota_reservation_ledger ({columns}) VALUES ({placeholders})",
            values
        )

    def test_reserve_updates_aggregate_atomically(self):
        self.insert("r1", "q1")
        self.assertEqual(self.snapshot(), (9700, 200))

    def test_quota_limit_fails_closed_without_leaking_reservation(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert("r2", "q2", 301)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_consume_releases_reservation_and_records_actual_usage(self):
        self.insert("r3", "q3")
        self.db.execute("""
            UPDATE workers_ai_quota_reservation_ledger
            SET status='consumed', actual_neurons=150 WHERE id='r3'
        """)
        self.assertEqual(self.snapshot(), (9850, 0))

    def test_release_does_not_charge_usage(self):
        self.insert("r4", "q4")
        self.db.execute("""
            UPDATE workers_ai_quota_reservation_ledger
            SET status='released', actual_neurons=NULL WHERE id='r4'
        """)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_double_settlement_is_rejected(self):
        self.insert("r5", "q5")
        self.db.execute("""
            UPDATE workers_ai_quota_reservation_ledger
            SET status='released', actual_neurons=NULL WHERE id='r5'
        """)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("""
                UPDATE workers_ai_quota_reservation_ledger
                SET status='consumed', actual_neurons=1 WHERE id='r5'
            """)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_direct_insert_cannot_skip_reserved_state(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert("r6", "q6", status="consumed", actual=50)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_reservation_amount_is_immutable(self):
        self.insert("r7", "q7")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE workers_ai_quota_reservation_ledger SET reserved_neurons=100 WHERE id='r7'")
        self.assertEqual(self.snapshot(), (9700, 200))

    def test_actual_usage_cannot_exceed_reservation(self):
        self.insert("r8", "q8")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("""
                UPDATE workers_ai_quota_reservation_ledger
                SET status='consumed', actual_neurons=201 WHERE id='r8'
            """)
        self.assertEqual(self.snapshot(), (9700, 200))

if __name__ == "__main__":
    unittest.main()
