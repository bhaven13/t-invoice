# Security policy

T-Invoice holds business and financial data, so security reports are very welcome.

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's private reporting instead: **Security → Report a vulnerability** on this repository.

Please include:

- what you found and where (file, route or SQL function)
- steps to reproduce
- the impact you expect

You'll get a reply as soon as possible. A fix will be released before the details are made public.

## Hardening checklist for your install

- [ ] Public sign-ups are **off** (Supabase → Authentication → Sign In / Providers)
- [ ] `supabase/setup.sql` ran with **your** email in section 7
- [ ] `SUPABASE_AUTH_PASSWORD` is long and random, and is used nowhere else
- [ ] `CRON_SECRET` is at least 16 random characters
- [ ] `APP_PASSCODE` isn't something obvious like `1234`
- [ ] Only `NEXT_PUBLIC_*` values are exposed to the browser
