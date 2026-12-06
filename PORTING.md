# Porting list

What is in the Python and web projects (`services/prefect_flows/flowsdata`, `services/flask_server`, `services/react_server`, `services/telegrambot/noticegen`), what can move into this browser-only site, and in what order.
Author: Sudeep Kumar · [github.com/zennnez/tax](https://github.com/zennnez/tax)

How to read the ratings:

- **A** = plain file processing or pure calculation. Runs in the browser as is.
- **B** = portable, with a caveat (named in the row).
- **C** = cannot run on a static page (server, database, secrets, live scraping of other sites, messaging APIs).

Line numbers are for the files in `services/prefect_flows/flowsdata/` (and `services/flask_server/` / `services/react_server/` where noted). Python names are as in the source.

## Progress

Last updated 6 Dec 2026.
Ported:
- Compare electricity data with property tax (`compare/`)
- A1–A4: merge tax, notices, geotag, build ATR (`atr/`)
- A5: ATR Diff (`diff/`)
- A6: Ward Filter (`ward-filter/`)
- A7–A9: HQ payments, Non-Filers, HQ Non-Filer Report (`hq/`)
- A10–A11, B7–B8: Tidy addresses, Add colonies, Quality check, Date/Text cleanup (`clean/`)
- A12, B5: Management reports & Daily Comparative/Suniyo reports (`reports/`)
- A13–A14: Excel styling & FY helpers (`atr-export.js`, `atr-tools.js`)
- A16–A18: MCD Property Tax Calculator, Tax Factors editor, Excel/PDF exports (`calculator/`)
- B1–B4, B11: Word notice generator, Pendency/escalation, 123D PDF extractor, Suo-Moto Fill Blanks & Workbench (`notices/`)
- B6, B9: PTR/Passbook HTML parser & Message Sheet Preview (`ptr/`)
- Daily Pipeline (`pipeline/`)

Dropped: A15, B10.

---

## Noticegen comparison (`telegrambot` vs `prefect_flows/flowsdata`)

Checked `services/telegrambot/noticegen/` against `services/prefect_flows/flowsdata/noticegen/`:

| Item | `services/telegrambot/noticegen` | `services/prefect_flows/flowsdata/noticegen` | Latest |
| --- | --- | --- | --- |
| `generate_notices.py` | 6,579 lines, 103 function/method defs | **7,361 lines, 130 function/method defs** | **`flowsdata/noticegen`** |
| Extra functions only in latest | — | `normalize_notice_string`, `get_ward_slug`, `get_ward_base_dir`, `_fire_callback`, `_sync_fire_callback`, `_find_table`, `_get_table_bounds`, `extract_property_address_from_subject`, `_get_columns_from_excel`, `_num`, `_find_next_empty_row`, `_get_all_in_column`, `_get_table_ref`, `_update_table_reference`, `fill_blanks`, `_to_year_int`, `gv`, `sv`, `_blank`, `_floor_rows`, `_sum_av`, `_derive_2020`, `_map_of`, `auto_fill_payments_if_empty`, `update_blanks_from_external_sources`, `to_year_int`, `map_of_for_2020`, `get_all_wards`, `filter_notices`, `normalize_text`, `_pdf_progress_cb` | **`flowsdata/noticegen`** |
| Workbook & package files | `suomoto.xlsm` (30,567 B), `templates/*.docx` | `__init__.py`, `suomoto.xlsm` (85,845 B), `suomotoblank.xlsm` (36,900 B), updated `templates/*.docx` | **`flowsdata/noticegen`** |

All B1–B4 notice tooling in this site targets **`services/prefect_flows/flowsdata/noticegen/generate_notices.py`**.

---

## 1. Already ported

Done: compare electricity with property tax (`compare/`); A1–A4 (`atr/`); A5 (`diff/`); A6 (`ward-filter/`); A7–A9 (`hq/`); A10–A11 & B7–B8 (`clean/`); A12 & B5 (`reports/`); A13–A14 (`atr-export.js`, `atr-tools.js`); A16–A18 (`calculator/`); B1–B4 & B11 (`notices/`); B6 & B9 (`ptr/`); Daily Pipeline (`pipeline/`).

| Tool | Source |
| --- | --- |
| Compare electricity data with property tax | `excel.py` `ExcelDedupe.fuzzy_merge_property_addresses` L2187, `_match_worker` L1853, scorers L1287-1362, `normalize_address` L1664, `_get_locality_keys` L1413, `fix_ward_by_locality` L1376, `filter_wrong_addresses`, `filter_dummy_addresses`, `add_colonies` L1523, `save_fuzzy_merge_excel` L2626 and its formatters |
| A1 Merge tax files | `excel.py` `TaxProcessor.process_tax_file` L2984, `merge_tax` L3084-3278 |
| A2 Merge notices | `excel.py` `NoticeProcessor.read_fy_file` L3283, `read_samridhi_file` L3310, `merge_notices` L3347-3692 |
| A3 Merge geotag data | `excel.py` `GeotagProcessor.merge_geotag` L3697-3769 |
| A4 Build the ATR | `excel.py` `ATRProcessor.merge_atr` L4592-4887, `preserve_column_values` L3775-3933, `merge_old_atr` L4382 |
| A5–A14, A16–A18, B1–B9, B11, Daily Pipeline | See sections 2, 3 & 6 below (`diff/`, `ward-filter/`, `hq/`, `clean/`, `reports/`, `calculator/`, `notices/`, `ptr/`, `pipeline/`) |

---

## 2. Ready to port (A) — Tax & Notice

### From `services/prefect_flows/flowsdata`

| # | Tool | Python source | Takes | Gives | Status |
| --- | --- | --- | --- | --- | --- |
| A1 | Merge tax files | `excel.py` `TaxProcessor.process_tax_file` L2984, `merge_tax` L3084-3278 | Yearly tax downloads 20-21 to 26-27 (csv or xlsx), Amnesty/Samriddhi detail file, Suniyo csv | One row per UPIC with a column per year 04-05 to 26-27, scheme columns, Total and UPIC Count, plus Duplicates sheet | ✅ Done (`atr/`) |
| A2 | Merge notices | `excel.py` `NoticeProcessor` L3283-3692 | Notice files 2022-23 to 2026-27 and Samriddhi status file | One row per UPIC with date columns for each notice type, multi-notice cells tidied | ✅ Done (`atr/`) |
| A3 | Merge geotag data | `excel.py` `GeotagProcessor.merge_geotag` L3697-3769 | Geotag files 23-24 to 26-27 | One row per UPIC with geotag date and coordinates | ✅ Done (`atr/`) |
| A4 | Build the ATR | `excel.py` `ATRProcessor.merge_atr` L4592-4887, `preserve_column_values` L3775-3933, `merge_old_atr` L4382 | The three merged files above, plus yesterday's ATR | ATR register with manual columns carried over, Suo-Moto columns, and Duplicates sheet | ✅ Done (`atr/`) |
| A5 | Compare today's ATR with yesterday's | `excel.py` `diff_atr` L3935, `diff_atr_from_dataframes` L3984, `_prepare_dataframe_for_diff` L4015, `_canonicalize_address` L4099, `_process_diff_dataframes` L4117-4333 | Two ATR files | Diff workbook: new, removed and changed properties | ✅ Done (`diff/`) |
| A6 | Filter the ATR by ward | `excel.py` `ATRProcessor.filter_and_merge` L4493-4589, `prepare_filtered_atr` L4452, `filter_atr_name` L502 | ATR, ward list, optionally old filtered file | Ward-filtered ATR with manual entries kept ("google" output mode is non-portable) | ✅ Done (`ward-filter/`) |
| A7 | HQ (stolen) payments | `excel.py` `StolenProcessor` L5881-6247: `_load_hq_files`, `_build_hq_pivot`, `find_stolen`, `merge_stolen` | ATR, HQ tax csv (`25-26_hq`) and HQ Suniyo csv | ATR with `<year>_hq`, `Suniyo 25-26_hq` and `Total_hq` columns | ✅ Done (`hq/`) |
| A8 | Find non-filers | `excel.py` `NonFilerProcessor.find_nonfilers` L5686-5879, `_current_fy` L5675 | ATR | Properties with no payment in current year, with average past tax | ✅ Done (`hq/`) |
| A9 | HQ non-filer report | `excel.py` `process_hq_nonfiler` L4892-5369, `process_hq_nonfiler_summary` L5372-5527, `_write_summary_excel` L5530-5671 | Zone residential and non-residential non-filer files | Combined non-filer data and ward-wise summary report | ✅ Done (`hq/`) |
| A10 | Tidy duplicate addresses | `excel.py` `dedupe_property_addresses` L1735-1815, `dedupe_excel` L1818-1850 | Any Excel/CSV file with a Property Address column | File with repeated address phrases collapsed | ✅ Done (`clean/`) |
| A11 | Add colonies | `excel.py` `add_colonies` L1523, `best_colony_match` L1479 | Any file with a Property Address column | File with Colony column filled (logic in `core.js`) | ✅ Done (`clean/`) |
| A12 | Management reports | `report.py` `generate_report` L2311-3201 and its builders | Tax files, notice files, optionally targets and GTL sheets | Multi-sheet workbook: Recovery Rate, Scheme Impact, Non-Filer Aging, Property Type Trend, Ward Trend, Ward Notice Trend, NF vs CNF Compare, Notice by Property Type matrix, NF Notice Breakdown, Cumulative Filers, Achievement vs targets, GTL reports, monthly notice, notice recovery & tax tables, hierarchical grouped report, Explanation sheet | ✅ Done (`reports/`) |
| A13 | Excel styling helpers | `excel.py` `ExcelFormatter` L528-908, `ExcelBase.save_to_excel` L1062-1246 | n/a | Shared ExcelJS styling helpers (headers, borders, column widths, PTR year/scheme coloring) | ✅ Done (`atr-export.js`) |
| A14 | Financial-year helpers | `download.py` L35-126 (`get_current_fy`, label/parse helpers), `excel.py` `_excel_parse_std_filename` L322 | n/a | Shared FY date & filename parsing helpers | ✅ Done (`atr-tools.js`) |

### From `services/flask_server` & `services/react_server` (Tax & Notice)

| # | Tool | Source | Takes | Gives | Status |
| --- | --- | --- | --- | --- | --- |
| A16 | MCD Property Tax Calculator | `flask_server/mcd_property_tax.py` L252-1054, `factors.json`, `validation.py` `PropertyTaxValidator`; `react_server/components/dashboard/property-tax-calculator.tsx` | Property details, category, floors, construction/renovation segments, occupancy, payments | Multi-FY AV, annual tax, rebates, education cess, interest, net dues table, saved calculations in `localStorage` | ✅ Done (`calculator/`) |
| A17 | Tax Factors Editor & Reference | `flask_server/mcd_property_tax.py` L30-250, `factors.json`; `react_server/components/dashboard/tax-factors-module.tsx` | Default `factors.json` or user edits | Live-editable rates, age/occupancy/ownership rebate factors stored in `localStorage` + JSON import/export | ✅ Done (`calculator/`) |
| A18 | Property Tax Assessment Export | `flask_server/export_service.py` (`create_excel_export` L285, `create_pdf_export` L766) | Calculator input + computed dues/floor breakdown | Styled `.xlsx` workbook (dues + floor AV breakdown + assessment details) and printable HTML/PDF assessment report | ✅ Done (`calculator/`) |

---

## 3. Portable with a caveat (B) — Tax & Notice

| # | Tool | Source | Caveat | Status |
| --- | --- | --- | --- | --- |
| B1 | Generate notices (Word) | `flowsdata/noticegen/generate_notices.py` `NoticeGenerator` L2547-4936, templates `suomoto.docx`, `showcause.docx`, `446.docx`, logic mirrors `suomoto.vba` | Templates (`.docx`) are supplied by the user and cached in browser storage (`IndexedDB`/`localStorage`). Output is a ZIP of filled `.docx` files | ✅ Done (`notices/`) |
| B2 | Notice status and pendency | `flowsdata/noticegen/generate_notices.py` `check_notice_pendency` L3250, `get_pending_notices` L3167, `update_notice_status_for_escalation` L3495, `save_status_updates` L3714, `detect_notice_type_by_dates` L3016 | Source file is `suomoto.xlsm`. ExcelJS drops VBA macros when writing `.xlsm`, so outputs plain `.xlsx` | ✅ Done (`notices/`) |
| B3 | Read 123D notice PDFs | `flowsdata/noticegen/generate_notices.py` `ExtractNoticeContent` L201-2544 (`extract_123d_content` L621, `clean_address` L205, `clean_floor` L437, `extract_property_address_from_subject` L600, `filter_pdfs` L1300, `extract_all_pdfs_in_folder` L1106) | Uses text extracted from PDFs (via browser `pdf.js` or pasted/dropped text) — requires text-layer PDFs (not scanned images without OCR) | ✅ Done (`notices/`) |
| B4 | Fill and update the Suo-Moto sheet | `flowsdata/noticegen/generate_notices.py` `fill_blanks` L1907, `auto_fill_payments_if_empty` L2157, `update_blanks_from_external_sources` L2245, `update_suomoto_excel` L2360 | Same `.xlsm` macro limit as B2 (writes `.xlsx`); portal scraping steps require uploaded files | ✅ Done (`notices/`) |
| B5 | Daily comparative report and daily Suniyo report | `flowsdata/report.py` `generate_daily_comparative_report` L1851-2095, `generate_daily_suniyo_report` L2108-2309 | Clones previous day's "Comparative clz upto ..." and "advisory Of Civil Line Zone upto ..." workbooks and writes into fixed cells, so the user uploads the previous day's template workbook | ✅ Done (`reports/`) |
| B6 | Property tax return (PTR) calculations | `flowsdata/scrape.py` `calculate_max_covered_area` L1530, `calculate_av_variation` L2245, `validate_extracted_data_with_passbook` L1315, `extract_floor_wise_data_from_tables` L1574, `stringify_ptr_data` L1995, `normalize_year_for_column` L701, `add_ptr_columns_to_dataframe` L2149, `add_passbook_columns_to_dataframe` L2209, `add_payment_columns_to_dataframe` L768 | Maths and HTML table parsing port directly; requires saved MCD portal HTML / pasted tables since live portal scraping is blocked by CORS/auth | ✅ Done (`ptr/`) |
| B7 | ATR data quality check | `flowsdata/db_utils.py` `validate_atr_data` L170-212 (missing UPIC, duplicate UPIC, negative amounts, missing ward, quality score) | Column names mapped flexibly between database columns and ATR sheet columns | ✅ Done (`clean/`) |
| B8 | Date and text clean-up | `flowsdata/db_utils_final.py` `normalize_excel_dates` L89-226, `_clean_dataframe` L285; `excel.py` `optimize_dataframe_memory` L400, `clean_ptr_factors` L443, `DataCleaner.clean_text_columns` L6252 | Shared data-cleaning tool & helpers | ✅ Done (`clean/`) |
| B9 | Message sheet preview | `flowsdata/whatsapp.py` `whatsapp_send_excel_text_flow` L1332 and `_excel_bulk_send` L2179 | Reads Excel/CSV and previews per-row rendered messages; actual WhatsApp delivery requires backend gateway | ✅ Done (`ptr/`) |
| B11 | Notice Workbench UI | `react_server/components/dashboard/notices-module.tsx`, `flask_server/mcd_notice_gen.py` | Browser CRUD editor for notice & floor tables backed by uploaded `.xlsx` instead of server `suomoto.xlsm` | ✅ Done (`notices/`) |

---

## 4. Not portable to a static page (C) — Tax & Notice

| Source | What it does | Why not portable | What is split off |
| --- | --- | --- | --- |
| `flowsdata/download.py`, `browser.py`, `scripts/download.js` | Log in to MCD portal with OTP and download yearly files | Browser automation and cross-origin cookies | Financial-year helpers (A14) |
| `flowsdata/scrape.py` (`scrape_upic`, `scrape_queue`, `extract_*`) | Scrape each UPIC's MCD page for payments, PTR and passbook | Live scraping of external site (CORS + auth) | Calculations and table parsers (B6) |
| `flowsdata/excel.py` `sync_google_sheet` L4336 and `"google"` mode of `filter_and_merge` | Read/write Google Sheet with service account | Service account credentials cannot live in a public static site | Direct `.xlsx` download instead (A6) |
| `flask_server/123d.js`, `autoloop.js`, `autoloopold.js` | Tampermonkey userscripts for MCD portal notice form autofill & autoloop | Must execute inside `mcdonline.nic.in` DOM via userscript manager | Referenced for portal workflow only |
| `flask_server/webapp.js` | Google Apps Script webhook (`uploadCSV`, `appendCSV`, ntfy push) | Google Apps Script server & private URLs | Local file processing in browser |
| `flask_server/server.py` (`/api/notices/*`, `/api/saved-calculations`, `/upload_mcd_file`, `/trigger_flow`, `/exec`, `/events`) & `mcd_notice_gen.py`, `flowsdata/scripts/server_additions.py` | Server-side notice `.xlsm` persistence, Prefect triggers, DB calculation history | Requires Flask server, filesystem, PostgreSQL/SQLite, Prefect API | Replaced by browser `localStorage` + `.xlsx` upload/download (A16, B1–B4, B11) |
| `flowsdata/prefect_flows_v3.py`, `register_flows_only.py`, `work.py` | Prefect scheduled orchestration, Discord bot slash commands, OS mounts | Server scheduler, bot tokens, OS mounts | Daily pipeline browser page chains A1–A12 |
| `flowsdata/webdav.py` | Sync ATR folder to WebDAV / cloud storage | Credentials and server | Nothing |
| `flowsdata/db_utils.py`, `db_utils_final.py` | Save datasets to PostgreSQL / Superset | Database connection | B7, B8 |
| `flowsdata/telegram.py`, `whatsapp.py`, `whatsapp_worker.py`, `notification_config.py`, `logger_setup.py`, `telegrambot/bot.py`, `telegrambot/controller.py` | Bot notifications, WhatsApp user/campaign management, RabbitMQ worker, Telegram bot runner | Messaging APIs, tokens, queues | B9 message preview only |
| `flowsdata/noticegen/test_excel_reader.py` | Local Python test harness for noticegen Excel reading | Local filesystem & `openpyxl` | Replaced by `tax/tests/test_notices_ptr.js` |

---

## 5. Non-Tax & Non-Notice Modules (Excluded / Separate Inventory)

Everything below exists in `services/prefect_flows/flowsdata`, `services/flask_server`, and `services/react_server` but is **unrelated to property tax or notice workflows** (either Election Commission / voter-roll tools, generic ML/CAPTCHA tooling, or server auth/admin/monitoring infrastructure):

### 5A. Voter Roll (ECI / SIR) & CAPTCHA ML (Not Tax / Notice)

| Source | What it does | Status |
| --- | --- | --- |
| `flowsdata/excel.py` A15 (`Voter roll matcher`) | Match names/addresses against electoral rolls | ➖ Dropped by author |
| `flowsdata/eci_flow.py` | Playwright scraper for ECI voter data by AC and polling station | Excluded (non-tax) |
| `flowsdata/flask_server.py` (ECI routes & `parse_dataframe` ECI parts) | Local HTTP API reading/updating ECI data in Google Sheets | Excluded (non-tax) |
| `flask_server/eci.py`, `debug_eci.py` | ECI 2002 AC/PS CSV/XLSX builders, `find_family`, `assign_family_groups`, `solvecaptcha` | Excluded (non-tax) |
| `flask_server/eci.js` | Tampermonkey userscript scraping `voters.eci.gov.in` & `ceodelhi.gov.in` | Excluded (non-tax) |
| `flask_server/train.py`, `captcha_model.pth`, `char_map.json` | PyTorch CNN+CTC CAPTCHA solver training & inference | Excluded (non-tax) |
| `flask_server/server.py` (`/save_sir`, `/solve_captcha`, `/list_sir_*`, `/get_2002_ac_config`, `/save_2002_ps_csv`, `/merge_2002_ac_csv`, `/create_delhi_xlsx`, `/find_family`) | Server endpoints for SIR voter roll extraction and family matching | Excluded (non-tax) |

### 5B. Server Auth, Admin, Subscriptions, Analytics & Infrastructure (Not Tax / Notice)

| Source | What it does | Status |
| --- | --- | --- |
| `flowsdata/Splink` (B10) | Generic record linking (Splink) | ➖ Dropped by author |
| `flask_server/auth_routes.py`, `auth_service.py`, `auth_utils.py`, `rbac.py`, `session_backend.py` | User login, sessions, password changes, role-based access control | Excluded (server auth) |
| `flask_server/admin_routes.py`, `admin_init.py`, `subscription_service.py` | Admin user CRUD, subscription expiry management, dashboard module gating | Excluded (server admin) |
| `flask_server/analytics_service.py`, `notification_routes.py` | User activity/session/export tracking and admin broadcast notifications | Excluded (server telemetry) |
| `flask_server/health_routes.py`, `monitoring.py`, `request_monitoring.py`, `middleware.py`, `security_middleware.py`, `startup.py`, `deployment_check.py` | System CPU/RAM/disk monitoring, Prometheus metrics, rate limiting, CSRF | Excluded (server ops) |
| `flask_server/database.py`, `models.py`, `migrate_db.py`, `config.py`, `logger.py`, `build_dashboard.py`, `run_tests.py`, `conftest.py`, `service_account.json` | SQLite/PostgreSQL ORM models, migrations, build & test harness | Excluded (server infra) |
| `react_server/components/auth/*` (`login-form.tsx`, `change-password-dialog.tsx`) | Login & password UI | Excluded (server auth) |
| `react_server/components/dashboard/users-module.tsx`, `analytics-module.tsx`, `system-module.tsx`, `notification-module.tsx` | User management, usage analytics, server health, broadcast UI | Excluded (server admin/ops) |
| `react_server/components/dashboard/sidebar.tsx`, `header.tsx`, `app/layout.tsx`, `app/page.tsx`, `components/theme-provider.tsx`, `hooks/use-mobile.ts`, `hooks/use-toast.ts`, `lib/api.ts`, `lib/auth.tsx`, `lib/status-colors.ts`, `lib/utils.ts` | Authenticated Next.js shell, hooks, theme, & Flask API client | Replaced by static multi-page shell |

---

## 6. How the Python chains the steps (Daily Pipeline)

`auto_download_daily_flow` and `merge_excel_files_flow` run: download tax files, then A1 tax, A2 notices, A3 geotag, A4 ATR, A7 stolen payments, A5 diff, A8 non-filers, A12 reports, then database, Google Sheet and chat notifications.
The browser **Daily Pipeline** (`pipeline/`) takes the downloaded files and runs A1 -> A2 -> A3 -> A4 -> A7 -> A5 -> A8 -> A12 in one flow and hands back every workbook.

## 7. Shared pieces built once

- File reading with header-row rules per file type and CSV encoding fallback (`atr-core.js`).
- Ward filter handling multi-ward cells (`wardFilter` in `atr-core.js`).
- Address and text aggregation (`aggregateAddresses`, `aggregateTextValues` in `atr-core.js`).
- UPIC cleaning and 2004-05 to 2026-27 year column set.
- ExcelJS writer for `merged` + `Duplicates` + multi-sheet styled workbooks (`atr-export.js`).
- Property type mapping and notice category mapping (`report.py` -> `reports-core.js`).
- Address and floor cleaners (`ExtractNoticeContent.clean_address`, `clean_floor` -> `notices-core.js`).
- Address normalisation, locality keys, colony table, fuzzy scorers (`core.js` & `data.js`).
- MCD Delhi UAM property tax calculation engine & default `factors.json` (`tax-calc-core.js`).
