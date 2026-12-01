<div align="center">

<img src="public/icon.png" alt="T-Invoice app icon" width="96" height="96" />

# T-Invoice

**A beautiful, mobile-first GST invoicing app for Indian agencies and freelancers.**<br/>
Create GST invoices, share PDFs, track payments and retainers, log expenses and export GSTR-1, all from your phone.

[![License: PolyForm Internal Use](https://img.shields.io/badge/license-PolyForm%20Internal%20Use-0b57d0)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase&logoColor=white)](https://supabase.com)
[![PWA](https://img.shields.io/badge/PWA-installable-5a0fc8?logo=pwa)](#install-on-your-phone)
[![Material 3](https://img.shields.io/badge/design-Material%203%20Expressive-6750a4)](https://m3.material.io)

### [▶ Try the live demo](https://t-invoice-demo.vercel.app)

<sub>Open it on your phone. No sign-up: a fictional agency with sample data, and your changes reset on reload.</sub>

<br/>

<img src="docs/hero.png" alt="T-Invoice GST invoicing app: dashboard, invoice list and PDF invoice preview on iPhone" width="100%" />

</div>

---

## Why T-Invoice?

Most invoicing tools are built for desktops, cost a monthly fee per user and keep your client data on someone else's servers. T-Invoice is different:

- **Your data, your database.** Each agency deploys its own copy with its own Supabase project. Nobody else, including the authors, can see your invoices.
- **Made for the phone.** Installs on iPhone and Android like a native app, with a home-screen icon, splash screen, offline screen, pull-to-refresh and share sheet.
- **Built for Indian GST.** CGST + SGST or IGST chosen automatically from the place of supply, HSN/SAC, GSTIN and PAN checks, amount in words, financial-year numbering and a GSTR-1 export.
- **Free to run.** Fits comfortably in the free tiers of Vercel and Supabase for a small agency.

## Features

| | |
|---|---|
| 🧾 **GST invoices** | Line items, CGST/SGST or IGST from the client's state, HSN/SAC, due dates, payment terms, drafts and cancellations |
| 🔢 **Invoice numbering** | Your prefix, optional financial year (`INV-26-27/001`), padding, next number, collision-proof allocation in the database |
| 📄 **Beautiful PDFs** | Three templates (Expressive, Minimal, Classic) × six colours, logo, seal, bank details, UPI QR, multi-page, previewed in the app |
| 💸 **Payments** | Full and partial payments, UPI / bank / cash / cheque, automatic Paid and Overdue status |
| 🔁 **Retainers** | Monthly recurring invoices generated automatically by a daily job |
| 👥 **Clients** | GSTIN fills in the state and PAN, outstanding and overdue per client, archive |
| 🧮 **Expenses** | Monthly view with category breakdown |
| 📊 **Reports & GST** | Output tax summary, collected vs spent, who owes you, **GSTR-1 CSV** (B2B, B2CL, B2CS) and sales, receivables, expenses and payments CSVs |
| 📱 **Native-feeling PWA** | Material 3 Expressive design, iOS launch screens, offline fallback, in-app update prompt |
| 🔒 **Secure by default** | Passcode unlock with brute-force lockout, row-level security tied to one account, no data readable with the public key |

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/framed/home.png" alt="Dashboard with revenue, outstanding and overdue invoices" width="230"/><br/><sub><b>Dashboard</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/invoices.png" alt="Invoice list grouped by month with paid, unpaid and overdue status" width="230"/><br/><sub><b>Invoices</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/invoice.png" alt="Invoice detail with GST breakdown and payments" width="230"/><br/><sub><b>Invoice detail</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/preview.png" alt="In-app PDF preview of a GST tax invoice" width="230"/><br/><sub><b>PDF preview</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/framed/new-invoice.png" alt="New invoice form with automatic invoice number" width="230"/><br/><sub><b>New invoice</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/clients.png" alt="Client list with outstanding balances and retainers" width="230"/><br/><sub><b>Clients</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/reports.png" alt="GST summary with CGST, SGST and IGST totals and GSTR-1 export" width="230"/><br/><sub><b>Reports & GST</b></sub></td>
    <td align="center"><img src="docs/screenshots/framed/design.png" alt="Invoice design picker with templates and colours" width="230"/><br/><sub><b>Invoice design</b></sub></td>
  </tr>
</table>

<sub>Screenshots use the built-in demo: a fictional studio with made-up clients and numbers.</sub>

## Try the demo (no database needed)

**Online:** <https://t-invoice-demo.vercel.app>. Open it on your phone and use *Add to Home Screen* to try it as an app.

**Locally:**

```bash
git clone https://github.com/bhaven13/t-invoice.git
cd t-invoice
npm install
NEXT_PUBLIC_DEMO_MODE=1 npm run dev
```

Open <http://localhost:3000>. Demo mode loads a fictional agency in memory. Everything works, and changes reset when you reload.

## Deploy your own (about 15 minutes)

You need free accounts on [Supabase](https://supabase.com) and [Vercel](https://vercel.com).

### 1. Database (Supabase)

1. Create a new Supabase project.
2. **Authentication → Users → Add user**: create the one account the app signs in with (your email and a long random password; tick *Auto Confirm*).
3. **Authentication → Sign In / Providers**: turn **off** “Allow new users to sign up”.
4. Open [`supabase/setup.sql`](supabase/setup.sql), put your email in section 7, then paste the whole file into **SQL Editor** and press **Run**.

### 2. App (Vercel)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fbhaven13%2Ft-invoice&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,APP_PASSCODE,SUPABASE_AUTH_EMAIL,SUPABASE_AUTH_PASSWORD,CRON_SECRET&envDescription=See%20.env.example%20for%20what%20each%20value%20is)

Import the repository and set these environment variables (see [`.env.example`](.env.example)):

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon` public key |
| `APP_PASSCODE` | The 4-digit code you'll type to unlock the app |
| `SUPABASE_AUTH_EMAIL` | The email of the user you created in step 1 |
| `SUPABASE_AUTH_PASSWORD` | That user's password (stays on the server) |
| `CRON_SECRET` | A long random string, e.g. `openssl rand -hex 32` |

Deploy, open the app, unlock with your passcode, then fill in **Settings → Company profile**, **Bank & UPI** and **Invoice design**. You're ready to send your first invoice.

### Install on your phone

- **iPhone (Safari):** Share → *Add to Home Screen*
- **Android (Chrome):** ⋮ → *Install app*

## How security works

- The browser never sees your Supabase password. You unlock with a passcode, the server checks it (8 wrong tries lock that address for 15 minutes), and the server hands back a short-lived session.
- Every table uses **row-level security** limited to the one account listed in `app_users`. The public anon key alone can't read anything, and neither can another signed-up account.
- Database functions that create invoices and numbers check that same account.
- Uploads (logo, seal, UPI QR) accept only small PNG, JPEG or WebP images.
- Every response carries `noindex` and anti-framing headers, so your install stays out of search engines.

Found a security issue? Please read [SECURITY.md](SECURITY.md).

## Tech stack

**Next.js 16** (App Router) · **React 19** · **TypeScript** · **Tailwind CSS v4** with Material 3 tokens · **Supabase** (Postgres, Auth, Storage, RLS) · **SWR** · **react-hook-form + zod** · **jsPDF** (PDF generation) · **pdf.js** (previews) · **next-pwa / Workbox** · **Vitest** · **Vercel Cron**

```
app/          routes (App Router) and API routes (login, cron, retainers)
features/     screens: dashboard, invoices, clients, retainers, expenses, reports, settings
components/   m3/ — Material 3 component library · app/ — shell, lock screen, PDF preview
lib/          domain/ (GST, money, dates, numbering) · data/ (queries, mutations) · pdf-generator · demo/
supabase/     setup.sql — the complete database in one file
```

## Development

```bash
npm run dev     # dev server
npm test        # unit tests (GST, numbering, reports)
npm run lint
npm run build
```

## FAQ

**Is this GST compliant?**
It produces tax invoices with the details GST rules ask for (GSTIN, place of supply, HSN/SAC, tax split, amount in words) and a GSTR-1 export. Tax rules change, so check your setup with your CA.

**Can several people use one install?**
It's built for one business with one login. Each agency deploys its own copy.

**Can I use it for my agency's clients?**
Yes. Use and change it for your own business's invoicing. See the licence below.

## License

[PolyForm Internal Use 1.0.0](LICENSE). **Free for any business to use and change for its own internal operations**, such as invoicing its own clients. You may not sell it, resell it, offer it as a hosted service to others, or redistribute it. For other uses, open an issue to ask.

<div align="center"><sub>Made in India 🇮🇳 for agencies and freelancers who'd rather be doing the work than the paperwork.</sub></div>
