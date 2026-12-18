"""Testy silnika migracji. Część z bazą działa, gdy ustawiono VERSEON_TEST_PSQL (polecenie psql do pustej bazy testowej)."""
import os
import pathlib
import shlex
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import migrate  # noqa: E402

REPO = pathlib.Path(__file__).with_name("migrations")


def write(d, files):
    for name, body in files.items():
        (pathlib.Path(d) / name).write_text(body, encoding="utf-8")


class Rules(unittest.TestCase):
    def test_repo_migrations_valid(self):
        files = migrate.load(REPO)
        self.assertGreaterEqual(len(files), 1)

    def check_bad(self, files, fragment):
        with tempfile.TemporaryDirectory() as d:
            write(d, files)
            with self.assertRaises(migrate.MigrationError) as e:
                migrate.load(d)
            self.assertIn(fragment, str(e.exception))

    def test_name(self):
        self.check_bad({"1_x.sql": "select 1;"}, "zła nazwa")

    def test_gap(self):
        self.check_bad({"0001_a.sql": "select 1;", "0003_b.sql": "select 1;"}, "nieciągła")

    def test_transaction(self):
        self.check_bad({"0001_a.sql": "begin;\nselect 1;\ncommit;"}, "BEGIN")

    def test_plan(self):
        files = [(1, "0001_a.sql", "a" * 64, ""), (2, "0002_b.sql", "b" * 64, "")]
        self.assertEqual([f[1] for f in migrate.plan(files, [(1, "0001_a.sql", "a" * 64)])], ["0002_b.sql"])
        with self.assertRaisesRegex(migrate.MigrationError, "zmieniony"):
            migrate.plan(files, [(1, "0001_a.sql", "c" * 64)])
        with self.assertRaisesRegex(migrate.MigrationError, "brak pliku"):
            migrate.plan(files[:1], [(1, "0001_a.sql", "a" * 64), (2, "0002_b.sql", "b" * 64)])


@unittest.skipUnless(os.environ.get("VERSEON_TEST_PSQL"), "bez bazy testowej")
class Database(unittest.TestCase):
    """Kolejno na jednej pustej bazie: zastosowanie, ponowienie, wycofanie błędu, wykrycie zmiany."""

    def test_sequence(self):
        cmd = shlex.split(os.environ["VERSEON_TEST_PSQL"])
        run = lambda *a: migrate.main(list(a) + ["--"] + cmd)  # noqa: E731
        db = migrate.Db(cmd)
        db.run("DROP SCHEMA IF EXISTS verseon CASCADE;")
        self.assertEqual(run("check"), 0)
        self.assertEqual(db.applied(), [])  # check niczego nie tworzy
        self.assertEqual(run("apply"), 0)
        n = len(migrate.load(REPO))
        self.assertEqual(len(db.applied()), n)
        self.assertEqual(run("apply"), 0)  # ponowienie bez zmian
        self.assertEqual(len(db.applied()), n)
        with tempfile.TemporaryDirectory() as d:
            for p in REPO.glob("*.sql"):
                (pathlib.Path(d) / p.name).write_bytes(p.read_bytes())
            good = f"{n + 1:04d}_ok.sql"
            bad = f"{n + 2:04d}_bad.sql"
            write(d, {good: "CREATE TABLE verseon.mig_ok (id int);", bad: "CREATE TABLE verseon.mig_bad (id int);\nSELECT 1/0;"})
            self.assertEqual(run("apply", "--dir", d), 1)
            self.assertEqual(len(db.applied()), n + 1)  # dobra weszła, zła wycofana w całości
            self.assertEqual(db.run("SELECT to_regclass('verseon.mig_bad') IS NULL;").strip(), "t")
            (pathlib.Path(d) / bad).unlink()
            (pathlib.Path(d) / good).write_text("CREATE TABLE verseon.mig_ok (id bigint);", encoding="utf-8")
            self.assertEqual(run("check", "--dir", d), 1)  # zmiana zastosowanego pliku
        db.run("DROP TABLE verseon.mig_ok; DELETE FROM verseon.schema_migrations WHERE version > %d;" % n)
        self.mailbox(db)
        self.exclusions(db)
        self.push(db)

    def mailbox(self, db):
        """0005: kosz z plikami, zgłoszenie z załącznikami, logi z poziomem i stronami."""
        q = lambda sql: db.run(sql).strip()  # noqa: E731
        q("DELETE FROM public.messages; DELETE FROM public.mail_function_logs;")
        old = q("SELECT id FROM public.save_inbound_message('a@example.org', 'stara', 'treść')")
        new = q("SELECT id FROM public.save_inbound_message('b@example.org', 'nowa', 'treść')")
        q(f"SELECT public.save_attachment('{old}', 'a.pdf', 'application/pdf', 10, 'message-attachments/x/a.pdf')")
        q(f"SELECT public.save_attachment('{new}', 'b.png', 'image/png', 10, 'message-attachments/y/b.png')")
        q(f"SELECT public.trash_message('{old}'); SELECT public.trash_message('{new}');")
        q(f"UPDATE public.messages SET deleted_at = now() - interval '40 days' WHERE id = '{old}'")
        self.assertEqual(q("SELECT string_agg(storage_path, ',') FROM public.get_trash_attachments(30)"), "message-attachments/x/a.pdf")
        self.assertEqual(q("SELECT public.cleanup_trash(30)"), "1")
        self.assertEqual(q("SELECT count(*) FROM public.get_trash_attachments(0)"), "1")
        self.assertEqual(q("SELECT public.cleanup_trash()"), "1")
        self.assertEqual(q("SELECT count(*) FROM public.message_attachments"), "0")
        rep = q("SELECT id FROM public.create_report('Temat', 'pl')")
        msg = q(f"SELECT id FROM public.save_inbound_message('c@example.org', 'x', 'y', NULL, (SELECT ticket_number FROM public.reports WHERE id = '{rep}'))")
        q(f"SELECT public.save_attachment('{msg}', 'c.txt', 'text/plain', 3, 'message-attachments/z/c.txt')")
        self.assertEqual(q(f"SELECT author_email FROM public.get_report('{rep}')"), "c@example.org")
        self.assertEqual(q(f"SELECT filename FROM public.get_report_attachments('{rep}')"), "c.txt")
        for i in range(5):
            q(f"SELECT public.mail_log_write('send-email', '{'error' if i % 2 else 'info'}', 'e', 'a', 'x@example.org', 'brevo', 's', NULL)")
        ids = q("SELECT string_agg(id::text, ',') FROM public.mail_logs_page('info', NULL, 2)").split(",")
        self.assertEqual(len(ids), 2)
        self.assertEqual(q(f"SELECT count(*) FROM public.mail_logs_page('info', {min(map(int, ids))}, 10)"), "1")
        self.assertEqual(q("SELECT count(*) FROM public.mail_logs_page(NULL, NULL, 10)"), "5")
        self.assertEqual(q("SELECT has_function_privilege('anon', 'public.cleanup_trash(integer)', 'execute')"), "f")
        q("DELETE FROM public.messages; DELETE FROM public.reports; DELETE FROM public.mail_function_logs;")


    def exclusions(self, db):
        """0006: wykluczenia testów ze skrzynki, zgłoszeń i liczników, „Pokaż wykluczone”, własne wzorce."""
        q = lambda sql: db.run(sql).strip()  # noqa: E731
        q("DELETE FROM public.messages; DELETE FROM public.reports;")
        q("SELECT public.save_inbound_message('ci+1-a@test.verseon.app', 'ci', 'treść')")
        q("SELECT public.save_inbound_message('panel-9@test.verseon.app', 'panel', 'treść')")
        q("SELECT public.save_inbound_message('Jan@Example.org', 'zwykła', 'treść')")
        q("SELECT public.save_inbound_message('jan_x@example.org', 'podkreślnik', 'treść')")
        rep = q("SELECT id FROM public.create_report('Test', 'pl')")
        q(f"SELECT public.save_inbound_message('panel-9@test.verseon.app', 'x', 'y', NULL, (SELECT ticket_number FROM public.reports WHERE id = '{rep}'))")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox')"), "2")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox', 50, 0, true)"), "5")
        self.assertEqual(q("SELECT count(*) FROM public.list_reports('all')"), "0")
        self.assertEqual(q("SELECT count(*) FROM public.list_reports('all', 50, 0, true)"), "1")
        self.assertEqual(q("SELECT public.mailbox_counts()->>'unread'"), "2")
        self.assertEqual(q("SELECT public.mailbox_counts()->>'open_reports'"), "0")
        self.assertEqual(q("SELECT public.admin_exclusion_add('*@*')"), "invalid_pattern")
        self.assertEqual(q("SELECT public.admin_exclusion_add('zły adres')"), "invalid_pattern")
        self.assertEqual(q("SELECT public.admin_exclusion_add(' Jan@Example.org ', 'ręcznie')"), "ok")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox')"), "1")
        # „_” w adresie jest dosłowny: jan_x nie pasuje do wzorca janax, pasuje do siebie.
        self.assertEqual(q("SELECT public.is_excluded_email('janax@example.org')"), "f")
        self.assertEqual(q("SELECT messages FROM public.admin_exclusions_list() WHERE pattern = 'panel-*@test.verseon.app'"), "2")
        self.assertEqual(q("SELECT public.admin_exclusion_remove('ci+*@test.verseon.app')"), "f")
        self.assertEqual(q("SELECT public.admin_exclusion_remove('jan@example.org')"), "t")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox')"), "2")
        self.assertEqual(q("SELECT has_function_privilege('anon', 'public.admin_exclusion_add(text, text)', 'execute')"), "f")
        # 0007: wykluczenie po nazwie konta obejmuje wiadomości z adresu konta i samo konto (statystyki).
        uid = q("INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'ola@example.org') RETURNING id")
        q(f"INSERT INTO public.profiles (id, email, username) VALUES ('{uid}', 'ola@example.org', 'ola_test') ON CONFLICT (id) DO UPDATE SET username = 'ola_test', email = 'ola@example.org'")
        q("SELECT public.save_inbound_message('Ola@example.org', 'konto', 'treść')")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox')"), "3")
        self.assertEqual(q("SELECT public.admin_exclusion_add('ola_*')"), "ok")
        self.assertEqual(q("SELECT public.admin_exclusion_add('*')"), "invalid_pattern")
        self.assertEqual(q("SELECT count(*) FROM public.list_messages('inbox')"), "2")
        self.assertEqual(q(f"SELECT public.is_excluded_user('{uid}')"), "t")
        self.assertEqual(q("SELECT kind || ':' || messages || ':' || accounts FROM public.admin_exclusions_list() WHERE pattern = 'ola_*'"), "username:1:1")
        q(f"SELECT public.admin_exclusion_remove('ola_*'); DELETE FROM auth.users WHERE id = '{uid}';")
        q("DELETE FROM public.messages; DELETE FROM public.reports;")

    def push(self, db):
        """0008: urządzenia panelu do powiadomień, rodzaje, pominięcie wykluczonych nadawców, usuwanie wygasłych."""
        q = lambda sql: db.run(sql).strip()  # noqa: E731
        k, a = "B" + "x" * 86, "y" * 22
        self.assertEqual(q(f"SELECT public.push_admin_subscribe('https://push.example/1', '{k}', '{a}')->>'kinds'"), '["mail", "ticket"]')
        q(f"SELECT public.push_admin_subscribe('https://push.example/2', '{k}', '{a}', ARRAY['ticket'])")
        q(f"SELECT public.push_admin_subscribe('https://push.example/2', '{k}', '{a}', ARRAY['ticket'])")  # odświeżenie bez duplikatu
        self.assertEqual(q("SELECT public.push_admin_get('https://push.example/2')->>'devices'"), "2")
        self.assertEqual(q("SELECT public.push_admin_get('https://push.example/9')->>'subscribed'"), "false")
        self.assertEqual(q("SELECT count(*) FROM public.push_admin_targets('mail')"), "1")
        self.assertEqual(q("SELECT count(*) FROM public.push_admin_targets('ticket', 'jan@example.org')"), "2")
        self.assertEqual(q("SELECT count(*) FROM public.push_admin_targets('ticket', 'ci+5@test.verseon.app')"), "0")
        with self.assertRaises(Exception):
            q(f"SELECT public.push_admin_subscribe('http://push.example/3', '{k}', '{a}')")
        sid = q("SELECT id FROM public.admin_push_subscriptions WHERE endpoint = 'https://push.example/1'")
        for _ in range(10):
            q(f"SELECT public.push_admin_result('{sid}', false)")
        q("SELECT public.push_admin_result(id, false, true) FROM public.admin_push_subscriptions WHERE endpoint = 'https://push.example/2'")
        self.assertEqual(q("SELECT count(*) FROM public.admin_push_subscriptions"), "0")
        self.assertEqual(q("SELECT has_function_privilege('anon', 'public.push_admin_targets(text, text, uuid)', 'execute')"), "f")


if __name__ == "__main__":
    unittest.main()
