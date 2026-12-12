# ApnaTown — Review 3: Database Connectivity & Backend Integration Report

**Project:** ApnaTown (Hyperlocal Community Discovery & Civic Services Platform)  
**Review Milestone:** MCA Semester I Capstone Project — Review 3 (Requirement 3: Database Connectivity)  
**Verified Stack:** React + TypeScript Frontend (`@supabase/supabase-js ^2.110.0`, `@tanstack/react-query ^5.83.0`), Supabase PostgreSQL (`fhlaqgzensagjangkpop`), Deno Edge Functions, and Standalone Java 21 / Spring Boot 4.2.0 REST API (`civic-helpline-api`).

---

## 1. Frontend-to-Supabase Architecture

The React SPA communicates over HTTPS using PostgREST (`/rest/v1/*`), GoTrue Authentication (`/auth/v1/*`), Supabase Storage (`/storage/v1/*`), and Deno Edge Functions (`/functions/v1/*`). Data fetching and client caching are orchestrated through **React Query** (`QueryClient` configured in `src/App.tsx` with `staleTime: 120_000`, `gcTime: 300_000`, `retry: 1`, plus `createSyncStoragePersister` caching `categories` in `localStorage['md-rq-cache']` for 24 hours).

```mermaid
flowchart LR
    UI["React Pages & Components (Home, Shops, Mess, PG, Admin)"] --> RQ["TanStack React Query + LocalStorage Persister"]
    RQ --> Repos["Domain Services & Repositories (shopsRepo, requestsRepo, claimsRepo, livingService, authorityService)"]
    UI --> AuthCtx["AuthProvider (useAuth.tsx)"]
    UI --> CityCtx["CityProvider (useCity.tsx)"]
    Repos --> SBClient["Supabase Client (src/integrations/supabase/client.ts)"]
    AuthCtx --> SBClient
    SBClient -->|HTTPS + Bearer JWT / Anon Key| PostgREST["Supabase PostgREST (/rest/v1/*)"]
    SBClient -->|HTTPS| GoTrue["Supabase Auth (/auth/v1/*)"]
    SBClient -->|supabase.functions.invoke| Edge["Deno Edge Functions (town-assistant, scrape-local-news)"]
    PostgREST -->|Layer 1 GRANT + Layer 2 RLS| PG["PostgreSQL 15+ (42 Tables, Views & Triggers)"]
    Edge -->|SERVICE_ROLE_KEY (BYPASSRLS)| PG

    EssentialUI["EssentialServices.tsx"] -->|Optional fetch (2500ms timeout)| JavaAPI["Java Spring Boot API (GET /api/civic-helplines)"]
    JavaAPI --> InMem["In-Memory Java List (Zero Supabase Connection)"]
```

---

## 2. Database Connection Configuration & Environment Variables

### 2.1 Supabase Client Initialization (`src/integrations/supabase/client.ts`)
- Instantiates a typed singleton client using `createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { storage: localStorage, persistSession: true, autoRefreshToken: true } })`.
- Resolves environment variables `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY`, falling back to external project `fhlaqgzensagjangkpop` (documented in `src/integrations/supabase/external-types.ts`, replacing unused Lovable cloud scaffold settings).
- Uses permissive TypeScript `Database` bindings (`PostgrestVersion: "14.5"`, `Record<string, AnyTable>` in `external-types.ts`) to support schemas updated across chronological SQL patches.

### 2.2 Environment Variable Inventory (Names Only — Values Redacted)
Observed in workspace `.env` and frontend source (`vite.config.ts`, `civicHelplineApi.ts`, `assistantService.ts`):
- `VITE_SUPABASE_PROJECT_ID` (`"fhlaqgzensagjangkpop"`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_CIVIC_HELPLINE_API_URL` (set to `"http://localhost:8081"` in local `.env`)
- `VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY` & `VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID`
- Optional feature flags read by code: `VITE_ENABLE_TOWN_ASSISTANT_AI` (active unless `'false'`) and `VITE_ENABLE_NEWS_SCRAPER_EDGE` (`'true'` opt-in; defaults to Vite `/api/news-proxy`).

---

## 3. Data Fetching, Insert & Update Flows

### 3.1 Read Operations (Querying & Town Scoping)
- **Repository Pattern (`src/lib/repos/shopsRepo.ts`):** Queries `shops` with relational projection `'*, shop_categories(category_id, categories(id, name, icon, is_active))'`, applying `is_active = true` and `order('created_at', { ascending: false })`.
- **RPC & Claim Hydration (`src/pages/Shops.tsx`):** Fetches retail listings, invokes `supabase.rpc('get_claimed_shop_ids', { _shop_ids })` so claimed badges appear without exposing `shop_owners` user UUIDs, and filters specialized entities (`filterRetailShops`).
- **Lazy Search Sidecar (`Shops.tsx`):** Defers querying `shops_search_public` (`id, keywords, description, latitude, longitude`) until search focus/input, keeping initial list payloads slim (`shops_list_public`).
- **Multi-Town Union Scoping:** Queries for `muktainagar` apply `.or('city_id.eq.<id>,city_id.is.null')` to retain legacy records alongside explicit town records, while newer regions (`maval`) enforce `.eq('city_id', id)`.

### 3.2 Write Operations & Concurrency Control
- **Public Submissions (`requestsRepo.insert()`):** Inserts citizen/business submissions into `shop_requests` (`status = 'pending'`), governed by DB trigger `shop_requests_rate_limit`.
- **Owner Updates with Optimistic Concurrency (`shopsRepo.updateOwner()` -> `src/lib/shopConcurrency.ts`):**
  1. Strips admin-protected fields (`is_active`, `is_verified`, `slug`, `category_id`, `shop_categories`) using `OWNER_EDITABLE_FIELDS` whitelist.
  2. Executes concurrency-checked `UPDATE ... WHERE id = $1 AND updated_at = $2 RETURNING *` (`updateWithConcurrency()`). Returns `{ ok: true, row }`, `{ ok: false, conflict: true, latest }` (prompting user merge), or `{ ok: false, conflict: false, error }`.
- **Admin Moderation & Claims (`claimsRepo`, RPCs):** Claim approval invokes `SECURITY DEFINER` RPCs (`approve_shop_claim`, `approve_school_claim`, `revoke_shop_owner`, `revoke_school_owner`) to atomically update claim status, insert ownership rows, and grant `'shopkeeper'` role cleanly.

---

## 4. Authentication, Authorization & RLS Protection

- **Auth Flow (`src/hooks/useAuth.tsx`):**
  - Zod validation in `src/pages/Auth.tsx` validates sign-in, sign-up, and password reset inputs; post-login redirection is sanitized via `safeRelativePath` against open redirects.
  - Subscribes to `supabase.auth.onAuthStateChange` and resolves role rank from `public.user_roles` (`ROLE_RANK: { admin: 3, shopkeeper: 2, user: 1 }`), deferring DB queries slightly via `setTimeout(..., 0)` to avoid auth callback deadlocks.
  - On sign-in, guest bookmarks (`getGuestBookmarks()`) are automatically merged into `public.shop_bookmarks` via `upsert(..., { onConflict: 'user_id,shop_id' })`.
- **Two-Layer Database Security:**
  - Every PostgREST call must pass SQL `GRANT` privileges (Layer 1) and PostgreSQL RLS policies (Layer 2).
  - Security-hardening patches (`v2` & `v3`) removed anonymous `SELECT` on `shop_engagement`, `school_engagement`, and `mcp_endpoints`, protected `storage.objects` `claims/<user_id>/...` verification documents from anonymous listing, and restricted `translation_cache` updates to `(hit_count, last_used_at)`.
  - **DEV-Only Examiner Mode Caveat:** `useAuth.tsx` supports a frontend-only `import.meta.env.DEV` `localStorage.dev_admin === 'true'` flag for UI demonstration; PostgreSQL RLS still enforces true JWT `auth.uid()` roles and rejects unauthenticated DB mutations (`42501`).

---

## 5. Edge Functions & Error / Loading Handling

### 5.1 Supabase Edge Functions (`supabase/functions/`)
1. **`town-assistant/index.ts` (Sahayak AI):** Queries town-scoped live records (`messes`, `pgs`, `shops`, `buses`, `schools`, `news`, `services`), enforces pure JSON parsing in `responseParsing.ts` (per `AGENTS.md`), and calls Gemini 2.5 Flash (`google/gemini-2.5-flash`) via Lovable AI Gateway. If the AI gateway fails or is unavailable, `buildLocalFallbackResponse()` returns live database recommendations (`mode: 'local-fallback'`).
2. **`scrape-local-news/index.ts`:** Admin/service-role news fetcher parsing RSS feeds and HTML articles into `local_news` and updating `news_sources.last_scraped_at` / `last_status`. Only invoked when `VITE_ENABLE_NEWS_SCRAPER_EDGE === 'true'`; otherwise `vite.config.ts` `/api/news-proxy` handles RSS retrieval with SSRF host guards.
3. **`mcp/index.ts`:** Auto-generated entrypoint bundling `src/lib/mcp/index.ts`. Associated registry `/admin/system/mcp` and `mcp_endpoints` table are restricted to `service_role` under `SEC-05`.

### 5.2 Loading & Error State Handling
- Pages use React Query `isLoading` skeletons (`ShopSkeleton` shimmer placeholders on `Shops`, spinner cards on `Mess`/`PG`) and graceful error fallback states.
- `assistantService.ts` maintains a 60-second Edge Function failure cooldown (`EDGE_COOLDOWN_MS = 60_000`) so the chat drawer falls back immediately to `runLocalClientFallback()` instead of hanging on repeated failing invocations.
- `authorityService.ts` and `livingService.ts` fall back to structured demo fixtures when offline or unseeded while flagging demo items clearly (`DemoBadge` / `[DEMO]`).

---

## 6. Live Database & Edge Connectivity Verification Results

All tests below were executed non-destructively against the live Supabase project (`fhlaqgzensagjangkpop`) without modifying or deleting production records:

| Test # | Operation & Endpoint | Purpose | Observed Result |
|---:|---|---|---|
| **1** | **Multi-Table Relational Join Read**<br>`GET /rest/v1/shops?select=id,name,slug,area,is_verified,geo_cities(slug,name),shop_categories(category_id,categories(name))&is_active=eq.true&limit=2` | Verify live FK joins across `shops`, `geo_cities`, and `categories` | **PASS (`HTTP 200`)** — Returned live records (`SS Mobile`, `Shalimar Kirana`) cleanly |
| **2** | **Living Vertical Join Read**<br>`GET /rest/v1/pg_profiles?select=shop_id,gender,total_beds,available_beds,food_included,shops(name,area)&limit=3` | Verify `1:1` PG profile + parent shop join | **PASS (`HTTP 200`)** — Returned `3` joined hostels (`Shree Sai Boys Hostel & PG`, `Matoshree Girls PG & Residence`, `Gurukrupa Executive PG & Rooms`) |
| **3** | **PostgreSQL Aggregate RPC Execution**<br>`POST /rest/v1/rpc/get_category_shop_counts`, `get_shop_rating`, `get_claimed_shop_ids` | Verify stored procedures & materialized views | **PASS (`HTTP 200`)** — Returned `16` category counts and typed rating histograms |
| **4** | **Negative RLS Write & Admin RPC Boundary Tests**<br>`POST /rest/v1/shops` (`anon`), `POST /rest/v1/categories` (`anon`), `POST /rest/v1/rpc/get_system_health_snapshot` (`anon`) | Verify write protection without mutating data | **PASS (`HTTP 401`, SQLSTATE `42501`)** — Rejected with `"new row violates row-level security policy"` and `"permission denied for function get_system_health_snapshot"` |
| **5** | **Anonymous Analytics & MCP Lockdown Check**<br>`GET /rest/v1/shop_engagement`, `school_engagement`, `mcp_endpoints` | Verify Layer 1 PostgREST `GRANT` revocation | **PASS (`HTTP 401`)** — Rejected with `"permission denied for table ..."` |
| **6** | **Live Edge Function End-to-End Test**<br>`POST /functions/v1/town-assistant` (Query: `"medical store in Muktainagar"`) | Verify Deno Edge Function DB query + response payload | **PASS (`HTTP 200`)** — Returned `4` live directory recommendations (`mode: "local-fallback"`, `detectedLanguage: "en"`) |

### Recommended Live Demonstration Sequence (Review 3)
1. **Operation 1 (Relational Read + Filter):** Open `/muktainagar/shops`, select category `Medical` or village `Kurha Kakoda`, and confirm network `GET /rest/v1/shops?...` returns live filtered records (`03`, `04`).
2. **Operation 2 (PG/Mess Joined Data + Concurrency):** Navigate to `/maval/pg` (verifies `pg_profiles` + `shops` join), or sign in via Partner Portal `/my-shop` and toggle open/closed (`shopsRepo.updateOwner()`).
3. **Operation 3 (AI Edge Function):** Open the **Sahayak** assistant drawer, submit `"PG hostels near Parandwadi or best mess"`, and inspect live DB-backed recommendation cards returned by `town-assistant`.

---

## 7. Known Issues, Connectivity Gaps & Schema Remarks

1. **`GET /rest/v1/` OpenAPI Disabled for `anon`:** PostgREST schema endpoint returns `HTTP 401` publicly (intended security hardening), requiring migration/SQL inspection rather than anonymous OpenAPI discovery.
2. **Lovable AI Gateway Fallback in `town-assistant`:** Live invocation currently responds with `mode: "local-fallback"` (still delivering accurate live PostgreSQL records) when Gemini upstream credits/API quota are unavailable.
3. **Database Schema Drift Hazards (`docs/DATABASE_SCHEMA_REPORT.md` Section 7):** Notice legacy `shops` SELECT policy widened to `USING (true)` in `20261025000000`, two overloads of `get_shops_page()` (5-arg vs 7-arg), and an unpatched `.order("departure_time")` bug in dormant `src/lib/mcp/tools/get-bus-timetable.ts`.
4. **Java API Port Configuration Tension:** `.env` sets `VITE_CIVIC_HELPLINE_API_URL="http://localhost:8081"`, whereas `civic-helpline-api/src/main/resources/application.properties` defaults to `SERVER_PORT:8080` (matching Vite's port `8080`). Launching the Java API alongside Vite requires passing `SERVER_PORT=8081`.

---

## 8. Separate Module: Java Spring Boot Civic Helpline REST API (`civic-helpline-api/`)

ApnaTown includes an independent **Spring Boot 4.2.0 / Java 21** REST microservice located in `civic-helpline-api/` for civic emergency helplines.

- **Database Independence Confirmed:** `CivicHelplineService.java` stores all helpline records in a static in-memory `List<CivicHelpline> DIRECTORY` (no JDBC, Spring Data JPA, or Supabase connection). **This API is NOT connected to Supabase.**
- **Controller & Actual Route Verification (`CivicHelplineController.java`):**
  - `@RestController @RequestMapping("/api")` (with CORS configured in `WebCorsConfig.java` for `localhost:5173`, `localhost:8080`, `localhost:4173`).
  - **Implemented Endpoints (Note route path difference vs. expected `/api/helplines`):**
    1. `GET /api/civic-helplines` (optional query params: `city` defaulting to `"all"`, `category`, `q`) -> returns `CivicHelplineResponse { city, count, helplines[] }`.
    2. `GET /api/civic-helplines/{id}` -> returns single `CivicHelpline` record or `404` JSON `{ error, message }`.
    3. `GET /api/health` -> returns `{ status: "UP", service: "apnatown-civic-helpline-api", version: "1.0.0", timestamp }`.
- **Frontend Integration (`src/lib/services/civicHelplineApi.ts` & `EssentialServices.tsx`):**
  - Reads `VITE_CIVIC_HELPLINE_API_URL`, fetches `${baseUrl}/api/civic-helplines?city=...` with a `2500ms` `AbortController` timeout, and gracefully degrades to `{ source: 'unavailable', helplines: [] }` without blocking Supabase civic data if the Java server is stopped.
- **Verification Executed (2026-12-11):**
  - Executed `mvnw.cmd test` with Java JDK 26 (`target release 21`): **5 / 5 tests passed** (`CivicHelplineApiApplicationTests` + 4 `CivicHelplineControllerTest` MockMvc tests, `BUILD SUCCESS`).
  - Verified live HTTP server (`SERVER_PORT=8091`):
    - `GET /api/health` -> `HTTP 200` (`"status": "UP"`).
    - `GET /api/civic-helplines?city=muktainagar` -> `HTTP 200` (`count: 9`, e.g., `"id": "muktainagar-municipal"`, `"departmentName": "Muktainagar Nagar Panchayat"`, `"helplineNumber": "02583-222103"`).
    - `GET /api/civic-helplines/muktainagar-municipal` -> `HTTP 200`.
