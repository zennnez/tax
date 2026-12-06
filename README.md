# Property Tax Toolkit

A client-side browser suite for MCD property tax assessment, ATR preparation, management reporting, and notice generation.

> [!NOTE]
> **Porting Disclaimer:** This project is ported from personal-use Python scripts and a private Flask/React website into static browser pages. Because of that conversion, some features may be broken, edge cases may behave differently, and server/portal automation workflows are disabled or may not work.

**100% client-side:** all spreadsheets, PDFs, and Word templates are processed directly in your browser — nothing is uploaded to any server.

---

## Feature Checklist & Status

- 🟢 **Working** — Core logic verified via Node tests (may still have minor browser UI quirks).
- 🟡 **Partially Working** — Ported to browser, but relies on manual uploads, lacks full browser E2E testing, or has simplified behavior vs the original server app.
- 🔴 **Not Working / Automation Disabled** — Removed or non-functional in a static GitHub Pages site (no backend server, portal login/scraping, or messaging APIs).

| Status | Page / Feature | What It Does | Notes |
| --- | --- | --- | --- |
| 🟢 | [**Home Hub**](index.html) | Central launcher for all tools | Quick navigation, light/dark theme toggle, offline-ready bundled Excel libraries. |
| 🟢 | [**Compare**](compare/) | Match Electricity Bills with Property Tax Records | Multi-worker fuzzy address & colony matching with styled Excel export. |
| 🟢 | [**ATR Builder**](atr/) | Build the Master ATR Workbook | Combines yearly tax, notice, and geotag sheets into a ward-filtered ATR workbook with duplicate detection. |
| 🟢 | [**ATR Diff**](diff/) | Compare Today's ATR vs Yesterday's | Highlights added (green), removed (red), and updated (yellow) UPIC rows with Excel export. |
| 🟢 | [**Ward Filter**](ward-filter/) | Filter ATR by Ward & Preserve Manual Edits | Filters master ATR by selected wards while carrying over manual remarks/columns from an earlier sheet. |
| 🟢 | [**HQ & Non-Filers**](hq/) | HQ Payments, Non-Filers & Ward Summary | Reconciles HQ/stolen payments, isolates Non-Filers & Complete Non-Filers, and builds the HQ summary workbook. |
| 🟢 | [**Clean & Validate**](clean/) | Address Cleanup, Colonies & Quality Checks | Deduplicates addresses, tags colonies, runs ATR quality audits, normalizes Excel dates, and cleans PTR factors. |
| 🟢 | [**Reports**](reports/) | Management Reports & Daily Comparative Sheets | Generates 30+ management sheets (recovery, aging, schemes, YoY achievement, GTL) and updates Daily Comparative/Suniyo templates. |
| 🟡 | [**Tax Calculator**](calculator/) | MCD Delhi UAM Property Tax Calculator | Core tax/interest/cess/penalty engine is tested; new override inputs (`arrearPaid`, `excludedFys`, `avOverrides`, `rateOverrides`), `localStorage` factors, and browser PDF print need live browser verification. |
| 🟡 | [**Notices**](notices/) | Suo-Moto Workbench, Pendency & Word/PDF Notices | Fill blanks, pendency, escalation, and Word `.docx` ZIP generation are tested; 123D PDF text extraction, inline row CRUD editor, and `.xlsm` macro preservation (exports plain `.xlsx` only) are partial/untested in browser. |
| 🟡 | [**PTR & Messages**](ptr/) | PTR HTML Parser & WhatsApp Message Preview | Parses manually saved MCD portal HTML and previews WhatsApp templates only — does **not** send messages. |
| 🟡 | [**Daily Pipeline**](pipeline/) | One-Click End-to-End Daily Workflow | Chains ATR, HQ, Diff, Non-Filers, and Reports in browser memory; large multi-year datasets may hit browser memory limits. |
| 🔴 | **Portal Scraping & Auto-Downloads** | Automated MCD portal login, OTP, and UPIC scraping | Cannot run in a static browser page (CORS, auth, Playwright/Selenium required). |
| 🔴 | **Scheduled Flows & Bots** | Prefect schedules, Discord/Telegram/WhatsApp sending, Google Sheets sync | Server-side automation, tokens, and queues are removed. |
| 🔴 | **Server DB & `.xlsm` Macros** | SQLite/PostgreSQL case history & macro-enabled `.xlsm` saving | Replaced by browser `localStorage` and plain `.xlsx` downloads. |

---

## Use Online or Locally

- **Locally:** Serve the folder with any static HTTP server:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000`.

## Automated Testing & Publishing

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml) to verify JavaScript syntax and run the Node test suite before publishing to GitHub Pages:

```bash
node tests/test_atr_tools.js
node tests/test_reports.js
node tests/test_tax_calc.js
node tests/test_notices_ptr.js
```
