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

    def test_reserve_updates_aggregate_atomically(self):
        self.db.execute("""
            INSERT INTO workers_ai_quota_reservation_ledger (id, request_id, usage_day, reserved_neurons)
            VALUES ('r1', 'q1', '2026-12-27', 200)
        """)
        self.assertEqual(self.snapshot(), (9700, 200))

    def test_quota_limit_fails_closed_without_leaking_reservation(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("""
                INSERT INTO workers_ai_quota_reservation_ledger (id, request_id, usage_day, reserved_neurons)
                VALUES ('r2', 'q2', '2026-12-27', 301)
            """)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_consume_releases_reservation_and_records_actual_usage(self):
        self.db.execute("""
            INSERT INTO workers_ai_quota_reservation_ledger (id, request_id, usage_day, reserved_neurons)
            VALUES ('r3', 'q3', '2026-12-27', 200)
        """)
        self.db.execute("""
            UPDATE workers_ai_quota_reservation_ledger
            SET status='consumed', actual_neurons=150 WHERE id='r3'
        """)
        self.assertEqual(self.snapshot(), (9850, 0))

    def test_release_does_not_charge_usage(self):
        self.db.execute("""
            INSERT INTO workers_ai_quota_reservation_ledger (id, request_id, usage_day, reserved_neurons)
            VALUES ('r4', 'q4', '2026-12-27', 200)
        """)
        self.db.execute("""
            UPDATE workers_ai_quota_reservation_ledger
            SET status='released', actual_neurons=NULL WHERE id='r4'
        """)
        self.assertEqual(self.snapshot(), (9700, 0))

    def test_double_settlement_is_rejected(self):
        self.db.execute("""
            INSERT INTO workers_ai_quota_reservation_ledger (id, request_id, usage_day, reserved_neurons)
            VALUES ('r5', 'q5', '2026-12-27', 200)
        """)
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

if __name__ == "__main__":
    unittest.main()
