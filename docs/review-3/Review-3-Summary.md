# ApnaTown — Review 3 Summary & Demonstration Guide

**Project:** ApnaTown (Hyperlocal Community Discovery & Civic Services Platform)  
**Review Milestone:** MCA Semester I Capstone Project — Review 3  
**Audit Date:** 2026-12-11  

---

## 1. Completion Status of Review 3 Requirements

| Review 3 Requirement | Deliverable | Status | Verification Basis |
|---|---|---|---|
| **1. User Interface Design** | `docs/review-3/01-User-Interface-Design.md` + 18 real captures in `docs/review-3/ui-screenshots/` | **Complete** | Captured from running app (`localhost:8080`) on Desktop (`1440×900`) and Mobile (`390×844`) |
| **2. Database Table Structure** | `docs/review-3/02-Database-Table-Structure.md` | **Complete** | Verified against SQL migrations (`master_schema.sql`, `20261111`, `20261112`, `docs/patches/*`) + live read counts on project `fhlaqgzensagjangkpop` |
| **3. Database Connectivity & Java API** | `docs/review-3/03-Database-Connectivity.md` | **Complete** | Verified `client.ts`, repos, RLS probes (`401`/`42501`), `town-assistant` Edge Function (`200`), and Java `mvnw.cmd test` (5/5 pass) + live HTTP run |
| **Downloadable Review 3 Bundle** | `docs/review-3/review3.html` | **Complete** | Print-ready self-contained academic HTML report combining Tasks 1–3 and UI screenshots |

---

## 2. Verified Screenshots Inventory (`docs/review-3/ui-screenshots/`)

Total **18 screenshots** captured cleanly with loaded database content and zero exposed secrets:
- `01-home-desktop.png`, `01b-home-mobile.png` — Home landing page (Desktop + Mobile responsive)
- `02a-regional-picker-modal.png`, `02b-regional-discovery-maval.png` — Multi-town picker & Maval home view
- `03-local-business-directory.png`, `04-category-listing.png` — Full directory & `?category=Medical` filter
- `05-shop-details.png`, `05b-shop-details-mobile.png` — Shop details page (Desktop + Mobile responsive)
- `06-search-functionality.png` — `?search=medical` live search results
- `07-mess-and-dining.png` — Mess, Hotels & Dining with daily menus & pricing
- `08-pg-accommodation.png`, `08b-pg-mobile.png` — PG & Hostels (Desktop + Mobile responsive)
- `09-sahyak-ai-assistant.png` — Live Sahayak AI drawer response with recommendation cards
- `10-login-registration.png` — Authentication screen (`/auth`)
- `11-user-saved-shops.png`, `11b-owner-hub-my-shop.png` — Saved Shops & Partner Portal (`/my-shop`)
- `12-admin-dashboard.png`, `12b-essential-services.png` — Admin Overview (`/admin/overview`) & Civic Services (`/:citySlug/services`)

---

## 3. Verified Database Metrics & Key Relationships

- **Verified Schema Scope:** **42 domain tables**, **4 security-invoker views** (`shops_with_claim`, `profiles_public`, `shops_list_public`, `shops_search_public`), **2 materialized views** (`category_shop_counts`, `shop_engagement_stats`), **4 storage buckets**, and **7 anti-spam triggers**. (Anonymous `/rest/v1/` OpenAPI schema endpoint is locked at `HTTP 401`; exact column DDL verified from repository migrations/patches and live counts via `Prefer: count=exact`).
- **Sample Live Verified Counts (`fhlaqgzensagjangkpop`):** `shops` (`137`), `categories` (`16`), `geo_cities` (`6`), `geo_villages` (`14`), `mess_profiles` (`6`), `mess_daily_menus` (`61`), `pg_profiles` (`5`), `schools` (`7`), `school_notices` (`4`), `bus_timetable` (`44`), `local_news` (`120`), `authority_announcements` (`8`), `translation_cache` (`537`).
- **Core Relationships:**
  - `1:1`: `auth.users <-> profiles`, `shops <-> mess_profiles`, `shops <-> pg_profiles`.
  - `1:N`: 5-level `geo_countries -> geo_states -> geo_districts -> geo_cities -> geo_villages`; `shops -> mess_daily_menus`, `shop_reviews`, `shop_claims`; `schools -> school_notices`, `school_reviews`.
  - `M:N` Junctions: `shop_categories`, `shop_owners`, `shop_bookmarks`, `shop_review_helpful`, `school_owners`, `school_review_helpful`, `announcement_locations`.

---

## 4. Connectivity & Integration Tests Executed

1. **Supabase PostgREST Multi-Table Joins:** `GET /rest/v1/shops?...` and `GET /rest/v1/pg_profiles?...` returned `HTTP 200` with live relational records.
2. **PostgreSQL RPCs:** `get_category_shop_counts`, `get_shop_rating`, and `get_claimed_shop_ids` returned `HTTP 200`.
3. **RLS & Permission Boundary Checks (Non-Destructive):**
   - `POST /shops`, `POST /categories`, and `POST /rpc/get_system_health_snapshot` with `anon` key cleanly failed with `HTTP 401` / SQLSTATE `42501`.
   - `GET /shop_engagement`, `school_engagement`, and `mcp_endpoints` failed with `HTTP 401` (`permission denied`).
4. **Deno Edge Function (`town-assistant`):** `POST /functions/v1/town-assistant` returned `HTTP 200` with `4` live DB-backed recommendations (`mode: "local-fallback"`).
5. **Java Spring Boot API (`civic-helpline-api`):**
   - `mvnw.cmd test` passed **5 / 5** unit/MockMvc tests (`BUILD SUCCESS`).
   - Live Tomcat instance responded `HTTP 200` on `GET /api/health`, `GET /api/civic-helplines?city=muktainagar` (`9` records), and `GET /api/civic-helplines/muktainagar-municipal`.

---

## 5. Known Issues, Partial Features & Observations

- **Planned / Unimplemented Sections (`COMING SOON`):** `Hospitals`, `Banks`, and `Lost & Found` routes resolve to `SectionComingSoon.tsx`.
- **Java API Route & Port Note:** Implemented path is `/api/civic-helplines` (not `/api/helplines`), backed strictly by an in-memory `List` without Supabase integration; `.env` targets port `8081` so `SERVER_PORT=8081` must be set when running alongside Vite on `8080`.
- **Mobile UI Overlap Note:** On Shop Details mobile (`390×844`), the floating `Sahayak` FAB partially overlaps the `Sign in to review` button when scrolled directly adjacent (`05b-shop-details-mobile.png`).
- **Legacy / Drift Artifacts:** `/admin/system/mcp` and dormant MCP files exist alongside `SEC-05` table revocation; schema drift ledger in `docs/DATABASE_SCHEMA_REPORT.md` documents 13 differences between `master_schema.sql` and applied patches.

---

## 6. Recommended Live Demonstration Sequence (For Review 3 Viva)

1. **Show Home & Regional Switching:** Start on `http://localhost:8080/muktainagar` -> open **Select Town / Village** modal -> switch to **Maval** (`/maval`) to demonstrate dynamic town-scoped Supabase querying.
2. **Demonstrate Database Reads & Filtering:** Navigate to `/muktainagar/shops`, click `Medical` category chip (`?category=Medical`) and run search (`?search=medical`) -> verify live PostgREST calls in browser DevTools Network tab.
3. **Show Joined Specialized Verticals:** Open `/maval/pg` (live beds & sharing tiers from `pg_profiles` + `shops`) and `/maval/mess` (`mess_profiles` + `mess_daily_menus`).
4. **Demonstrate Sahayak Assistant (`town-assistant`):** Click floating **Sahayak** button -> query `"PG hostels near Parandwadi or best mess"` -> show instant DB-backed recommendation cards.
5. **Demonstrate Partner / Admin Persistence:** Open `/auth` -> inspect Partner Portal (`/my-shop`) or Admin Overview (`/admin/overview`) -> toggle open/closed or review KPIs.
6. **Showcase Standalone Java Microservice:** Start `civic-helpline-api` (`SERVER_PORT=8081 .\mvnw.cmd spring-boot:run`), open `http://localhost:8081/api/civic-helplines?city=muktainagar` (or test via `/muktainagar/services`) to prove independent REST integration.
