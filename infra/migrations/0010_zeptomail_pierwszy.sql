-- ZeptoMail pierwszym dostawcą maili (decyzja właściciela 2026-12-19, klucz w secrets/mail.env na serwerze).
-- Brevo zostaje drugi jako zapas: przy błędzie albo wyczerpanym limicie wysyłka przechodzi do kolejnego dostawcy.
-- Limit dzienny ZeptoMail 1000 (płatne kredyty); kolejność i limity dalej zmienia panel admina („Ustawienia maili”).
UPDATE public.email_providers SET priority = 1, daily_limit = 1000, is_active = true, updated_at = now() WHERE name = 'zeptomail';
UPDATE public.email_providers SET priority = 2, updated_at = now() WHERE name = 'brevo';
