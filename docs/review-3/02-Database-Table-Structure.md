# ApnaTown — Review 3: Database Table Structure Documentation

**Project:** ApnaTown (Hyperlocal Community Discovery & Civic Services Platform)  
**Review Milestone:** MCA Semester I Capstone Project — Review 3 (Requirement 2: Database Table Structure)  
**Target RDBMS:** PostgreSQL 15+ (Hosted via Supabase Project Reference: `fhlaqgzensagjangkpop`)  
**Scope Verification Summary:**
- **SQL Migrations & Patches Verified:** `supabase/master_schema.sql`, chronological files in `supabase/migrations/`, `docs/patches/`, and `docs/DATABASE_SCHEMA_REPORT.md` covering all **42 active domain tables**, **4 security-invoker views**, **2 materialized views**, triggers, and RPC functions.
- **Live Database Verification Method:** Non-destructive read-only HTTPS PostgREST probes (`GET /rest/v1/<table>?select=*&limit=1` with `Prefer: count=exact`) confirmed live table presence and row counts (`shops = 137`, `categories = 16`, `local_news = 120`, `bus_timetable = 44`, `mess_daily_menus = 61`, `authority_announcements = 8`, etc.).
- **Unverified Live Metadata Note:** Anonymous OpenAPI schema introspection (`GET /rest/v1/`) returned `HTTP 401` due to Supabase production hardening; direct `pg_catalog` / `information_schema` SQL access was not available without admin DB credentials. Therefore, exact PostgreSQL column types, `DEFAULT` clauses, `CHECK` constraints, and index DDL below are sourced strictly from `supabase/master_schema.sql`, `supabase/migrations/*.sql`, and `docs/patches/*.sql`, with live Schema Drift items explicitly noted in Section 6.

---

## 1. Live Database Verification Summary (Selected Core Tables & Views)

Measured non-destructively against live PostgREST endpoints on project `fhlaqgzensagjangkpop`:

| Relation / View | Live HTTP Status | Live Row Count | Access / RLS Observation |
|---|---:|---:|---|
| `geo_countries` / `geo_states` / `geo_districts` / `geo_cities` / `geo_villages` | `200` / `206` | `1` / `1` / `2` / `6` / `14` | Public read (`anon` + `authenticated`) |
| `categories` | `206` | `16` | Public read (`anon` + `authenticated`) |
| `shops` / `shops_list_public` / `shops_search_public` / `shops_with_claim` | `206` | `137` | Public read (`137` active listings verified) |
| `shop_categories` / `shop_reviews` / `shop_review_helpful` | `206` / `200` | `134` / `22` / `0` | Public read (`anon` + `authenticated`) |
| `mess_profiles` / `mess_daily_menus` / `pg_profiles` | `206` | `6` / `61` / `5` | Public read (`anon` + `authenticated`) |
| `schools` / `school_notices` / `school_reviews` | `206` | `7` / `4` / `4` | Public read (`anon` + `authenticated`) |
| `bus_timetable` / `bus_stand_info` | `206` / `200` | `44` / `1` | Public read (`anon` + `authenticated`) |
| `local_news` / `banners` | `206` | `120` / `2` | Public read (`is_active = true`) |
| `authority_departments` / `authority_organizations` / `authority_announcements` / `announcement_locations` | `206` | `3` / `7` / `8` / `5` | Public read per published window |
| `translation_cache` / `shop_translations` / `category_translations` / `amenity_translations` | `206` | `537` / `137` / `16` / `38` | Public read |
| `profiles` / `shop_requests` / `shop_claims` / `shop_owners` / `school_owners` / `user_roles` / `news_sources` / `authority_admin_grants` | `200` | `0` visible to `anon` | RLS hides rows from unauthenticated callers |
| `mcp_endpoints` / `shop_engagement` / `school_engagement` | `401` | N/A | SQL `GRANT SELECT` revoked from `anon` (`permission denied`) |

*Note: `supabase/migrations/20260515050933_53e333df-28f4-45fa-b00a-2b7a8e49feaa.sql` contains 15 legacy Lovable e-commerce scaffold tables (`brands`, `products`, etc.) documented in `src/integrations/supabase/external-types.ts` as unused in runtime.*

---

## 2. Domain-by-Domain Table Structures

### 2.1 Geographical Hierarchy (5 Tables)

Source: `docs/patches/2026-10-24_multi_town_hierarchy.sql` and `supabase/master_schema.sql` (see Drift #1).

#### Table 1: `public.geo_countries` — Top-level country lookup
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `code` | `TEXT` | `PK`, `NOT NULL` *(Drift: `master_schema` has `id UUID PK, code UNIQUE`)* | — | ISO country code (`'IN'`) |
| `name` | `TEXT` | `NOT NULL` | — | English name (`'India'`) |
| `name_mr` | `TEXT` | Nullable | `NULL` | Marathi name (`'भारत'`) |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active toggle |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Record creation time |

#### Table 2: `public.geo_states` — State administrative level
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | State surrogate key |
| `country_code` | `TEXT` | `FK -> geo_countries(code) ON DELETE CASCADE`, `NOT NULL` | — | Parent country *(Drift: `master_schema` uses `country_id`)* |
| `code` | `TEXT` | `UNIQUE`, `NOT NULL` | — | State code (`'MH'`) |
| `name` | `TEXT` | `NOT NULL` | — | English name |
| `name_mr` | `TEXT` | Nullable (`NOT NULL` in `master_schema`) | `NULL` | Marathi name |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active toggle |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Audit timestamp |

#### Table 3: `public.geo_districts` — District administrative level
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | District key |
| `state_id` | `UUID` | `FK -> geo_states(id) ON DELETE CASCADE`, `NOT NULL` | — | Parent state (`1:N`) |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE(state_id, slug)` | — | URL identifier (`'jalgaon'`, `'pune'`) |
| `name` / `name_mr` | `TEXT` | `name NOT NULL` | — | Bilingual labels |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Visibility flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Audit timestamp |

#### Table 4: `public.geo_cities` — Towns / Talukas / Cities (Multi-town tenant anchor)
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Town anchor referenced across all verticals |
| `district_id` | `UUID` | `FK -> geo_districts(id) ON DELETE CASCADE`, `NOT NULL` | — | Parent district |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE(district_id, slug)`, indexed (`idx_geo_cities_slug`) | — | Route slug (`'muktainagar'`, `'maval'`) |
| `name` / `name_mr` | `TEXT` | `name NOT NULL` | — | English / Marathi town label |
| `type` | `TEXT` | `NOT NULL`, `CHECK (type IN ('taluka','city','town','panchayat'))` *(patch: `city/taluka/town`)* | `'taluka'` | Settlement classification |
| `latitude` / `longitude` | `DOUBLE PRECISION` | Nullable | `NULL` | Map center coordinates |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active town vs. `"Launching"` badge |
| `sort_order` / `created_at` | `INT` / `TIMESTAMPTZ` | `NOT NULL` | `0` / `now()` | Display ordering & timestamp |

#### Table 5: `public.geo_villages` — Villages & Sub-wards within a Town
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Village/ward primary key |
| `city_id` | `UUID` | `FK -> geo_cities(id) ON DELETE CASCADE`, `NOT NULL` | — | Parent town (`1:N`) |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE(city_id, slug)`, indexed | — | URL slug (`'kurha'`, `'parandwadi'`) |
| `name` / `name_mr` | `TEXT` | `name NOT NULL` | — | Bilingual village name |
| `pincode` | `TEXT` | Nullable | `NULL` | Postal code (e.g., `'425306'`) |
| `latitude` / `longitude` | `DOUBLE PRECISION` | Nullable | `NULL` | Geo center |
| `is_active` / `sort_order` / `created_at` | `BOOLEAN`/`INT`/`TIMESTAMPTZ` | `NOT NULL` | `true`/`0`/`now()` | Display flags |

---

### 2.2 Core Business Directory, Submissions & Reviews (7 Tables)

#### Table 6: `public.categories` — Business category taxonomy (`16` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Category identifier |
| `name` | `TEXT` | `NOT NULL` | — | Category label (`'Medical'`, `'Grocery & Kirana'`, etc.) |
| `icon` | `TEXT` | `NOT NULL` | `'🏪'` | Lucide icon identifier or emoji |
| `sort_order` | `INT` | `NOT NULL` | `0` | UI ordering |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active filter |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated by trigger |

#### Table 7: `public.shops` — Master directory entity (`137` live rows)
| Column | Data Type | Keys & Constraints | Default | Relationship / Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Referenced by living, reviews, claims, bookmarks, i18n |
| `name` | `TEXT` | `NOT NULL` | — | Business / Mess / PG display title |
| `category_id` | `UUID` | `FK -> categories(id) ON DELETE SET NULL` | `NULL` | Deprecated legacy single-category FK |
| `city_id` | `UUID` | `FK -> geo_cities(id) ON DELETE SET NULL`, indexed | `NULL` | Parent town (`NULL` unioned with Muktainagar) |
| `village_id` | `UUID` | `FK -> geo_villages(id) ON DELETE SET NULL`, indexed | `NULL` | Parent village (`SET NULL`) |
| `phone` / `whatsapp` | `TEXT` | Nullable | `NULL` | Contact numbers |
| `address` / `area` / `sub_area` | `TEXT` | Nullable | `NULL` | Location description |
| `description` / `keywords` | `TEXT` | Nullable | `NULL` | Searchable copy & tags |
| `opening_time` / `closing_time` | `TEXT` | Nullable | `NULL` | 24h strings (`'09:00'`, `'21:00'`) |
| `is_open` / `is_active` / `is_verified` | `BOOLEAN` | `NOT NULL` | `true` / `true` / `false` | Operational & admin moderation flags |
| `image_url` / `photos` | `TEXT` / `TEXT[]` | `photos NOT NULL` | `NULL` / `'{}'` | Cover URL & gallery array |
| `image_checked_at` / `image_broken_at` | `TIMESTAMPTZ` | Nullable | `NULL` | Image health scanner state |
| `latitude` / `longitude` | `DOUBLE PRECISION` | Nullable | `NULL` | Map coordinates |
| `slug` | `TEXT` | `UNIQUE`, indexed (`idx_shops_slug`) | Auto-generated via `trg_shop_slug` | SEO URL slug |
| `amenities` | `TEXT[]` | `NOT NULL` | `'{}'` | Facility tag keys |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Concurrency baseline (`updated_at`) |

#### Table 8: `public.shop_categories` — Junction table (`M:N` between `shops` and `categories`, `134` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Surrogate key |
| `shop_id` | `UUID` | `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL`, `UNIQUE(shop_id, category_id)` | — | Links shop |
| `category_id` | `UUID` | `FK -> categories(id) ON DELETE CASCADE`, `NOT NULL` | — | Links category; triggers MV refresh |

#### Table 9: `public.shop_engagement` — Privacy-safe click analytics
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Event key |
| `shop_id` | `UUID` | `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL`, indexed | — | Target listing |
| `event_type` | `TEXT` | `NOT NULL`, `CHECK` (`'call','whatsapp','maps'` in `2026-07-08` patch; `master_schema` includes `'directions','share','view'`) | — | Interaction type (rate limit `20`/min anon) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Event timestamp |

#### Table 10: `public.shop_requests` — Public 4-step listing submission queue
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Request key |
| `name` | `TEXT` | `NOT NULL` | — | Proposed business title |
| `entity_type` | `TEXT` | `NOT NULL`, `CHECK (entity_type IN ('shop','mess','pg','school'))` | `'shop'` | Target entity type |
| `city_id` / `village_id` | `UUID` | `FK -> geo_cities(id)` / `geo_villages(id) ON DELETE SET NULL` | `NULL` | Town/village scope |
| `phone` / `whatsapp` / `address` / `area` / `sub_area` / `category_text` / `description` / `keywords` / `opening_time` / `closing_time` / `maps_link` / `image_url` | `TEXT` | Nullable | `NULL` | Submitted listing details |
| `latitude` / `longitude` | `DOUBLE PRECISION` | Nullable | `NULL` | Coordinates |
| `photos` / `amenities` / `meta` | `TEXT[]` / `TEXT[]` / `JSONB` | `NOT NULL` | `'{}'` / `'{}'` / `'{}'` | Gallery, tags & Mess/PG metadata |
| `submitter_name` / `submitter_user_id` | `TEXT` / `UUID` | `submitter_user_id FK -> auth.users(id) ON DELETE SET NULL` | `NULL` | Submitter attribution |
| `status` / `admin_notes` | `TEXT` | `status NOT NULL`, `CHECK (status IN ('pending','approved','rejected'))` | `'pending'` / `NULL` | Moderation workflow |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Rate limit window (`3`/phone/2h) |

#### Table 11: `public.shop_reviews` — User ratings & reviews (`22` live rows; source `2026-07-23_reviews.sql`)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Review ID *(Drift: `master_schema` calls table `reviews`)* |
| `shop_id` | `UUID` | `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL`, `UNIQUE(shop_id, user_id)` | — | Target shop (one review per user/shop) |
| `user_id` | `UUID` | `FK -> auth.users(id) ON DELETE CASCADE`, `NOT NULL` | — | Author (`5` reviews/24h anti-spam limit) |
| `rating` | `SMALLINT` | `NOT NULL`, `CHECK (rating BETWEEN 1 AND 5)` | — | Star rating |
| `body` | `TEXT` | `NOT NULL`, `CHECK (char_length(body) <= 2000)` | `''` | Review text |
| `helpful_count` | `INT` | `NOT NULL` | `0` | Maintained by trigger |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Audit timestamps |

#### Table 12: `public.shop_review_helpful` — Junction table (`M:N` helpful votes)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `review_id` | `UUID` | `PK (review_id, user_id)`, `FK -> shop_reviews(id) ON DELETE CASCADE` | — | Target review |
| `user_id` | `UUID` | `PK (review_id, user_id)`, `FK -> auth.users(id) ON DELETE CASCADE` | — | Voter |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Vote time |

---

### 2.3 Living Verticals & Bus Transit (5 Tables)

#### Table 13: `public.mess_profiles` — `1:1` Extension of `shops` for Mess & Hotels (`6` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `shop_id` | `UUID` | `PK`, `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL` | — | Strict `1:1` extension |
| `mess_type` | `TEXT` | `NOT NULL`, `CHECK (mess_type IN ('pure_veg','veg_nonveg','jain_available'))` | `'pure_veg'` | Dietary classification |
| `monthly_rate` / `single_thali_rate` | `NUMERIC(10,2)` | Nullable | `NULL` | Pricing in INR |
| `tiffin_delivery` / `sunday_feast` | `BOOLEAN` | `NOT NULL` | `false` | Service flags |
| `lunch_timing` / `dinner_timing` | `TEXT` | Nullable | `NULL` | Serving windows |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Audit timestamps |

#### Table 14: `public.mess_daily_menus` — Daily and regular menus (`61` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Menu row ID |
| `shop_id` | `UUID` | `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL`, `UNIQUE(shop_id, menu_date)` | — | Parent mess (`1:N`) |
| `menu_date` | `DATE` | `NOT NULL` | `CURRENT_DATE` | `'1970-01-01'` reserved for fixed menu card JSON |
| `lunch_text` / `dinner_text` / `photo_url` / `special_tag` | `TEXT` | Nullable (`mess_menu_has_content` check in DB) | `NULL` | Daily items, special banner, menu photo |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Timestamps |

#### Table 15: `public.pg_profiles` — `1:1` Extension of `shops` for PG & Hostels (`5` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `shop_id` | `UUID` | `PK`, `FK -> shops(id) ON DELETE CASCADE`, `NOT NULL` | — | Strict `1:1` extension |
| `gender` | `TEXT` | `NOT NULL`, `CHECK (gender IN ('boys','girls','both'))` | `'boys'` | Tenant gender policy |
| `occupancy_target` | `TEXT` | `NOT NULL`, `CHECK (occupancy_target IN ('students','professionals','any'))` | `'students'` | Target resident group |
| `total_beds` / `available_beds` | `INT` | `NOT NULL` | `0` | Bed capacity & live vacancies |
| `deposit_amount` / `notice_period_days` / `gate_closing_time` | `NUMERIC(10,2)` / `INT` / `TEXT` | Nullable | `NULL` / `30` / `NULL` | Hostel rules & deposit |
| `food_included` | `BOOLEAN` | `NOT NULL` | `false` | Meal inclusion flag |
| `amenities` / `sharing_rates` | `TEXT[]` / `JSONB` | `NOT NULL` | `'{}'` / `'{}'` | Facility tags & `{1_sharing, 2_sharing, ...}` |
| `vacancies_updated_at` / `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Freshness & concurrency timestamps |

#### Table 16: `public.bus_timetable` — Town MSRTC & PMPML schedules (`44` live rows)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `UUID` | `PK`, `NOT NULL` | `gen_random_uuid()` | Route ID |
| `city_id` | `UUID` | `FK -> geo_cities(id) ON DELETE SET NULL` | `NULL` | Departure town |
| `destination` / `destination_mr` / `depot` | `TEXT` | `destination NOT NULL` | — / `NULL` | Bilingual destination & depot |
| `departure_times` / `via_stops` | `TEXT[]` | `NOT NULL` | `'{}'` | Array of `"HH:MM"` departures & intermediate stops |
| `bus_type` | `TEXT` | `CHECK (bus_type IN ('ordinary','express','semi_luxury','shivshahi','other'))` | `'ordinary'` | Service tier |
| `platform_number` / `sort_order` | `INT` | `sort_order NOT NULL` | `NULL` / `0` | Stand platform & sorting |
| `notes` / `is_active` | `TEXT` / `BOOLEAN` | `is_active NOT NULL` | `NULL` / `true` | Schedule remarks & status |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Audit timestamps |

#### Table 17: `public.bus_stand_info` — Per-city bus stand helpline metadata (`1` live row)
| Column | Data Type | Keys & Constraints | Default | Purpose |
|---|---|---|---|---|
| `id` | `INT` | `PK`, `NOT NULL` | `1` | Identifier *(Drift #9: single-row check constraint mismatch across patches)* |
| `city_id` | `UUID` | `FK -> geo_cities(id) ON DELETE CASCADE`, `UNIQUE(city_id)` | `NULL` | Town link |
| `phone` / `address` / `maps_url` | `TEXT` | Nullable | `NULL` | Enquiry phone & stand location |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Timestamps |

---

### 2.4 Education Portal & School Owner Hub (`20261112000000` — 7 Tables)

#### Table 18: `public.schools` — Schools, Colleges & Coaching Institutes (`7` live rows)
- **Core Columns (`master_schema.sql` + `20261112000000`):** `id` (`UUID PK DEFAULT gen_random_uuid()`), `slug` (`TEXT`, partial unique `idx_schools_slug_unique`), `city_id` (`FK -> geo_cities`), `village_id` (`FK -> geo_villages`), `name` (`TEXT NOT NULL`), `name_mr`, `school_type` (`NOT NULL DEFAULT 'secondary'`, 8-value CHECK), `medium` (7-value CHECK), `area`, `sub_area`, `address`, `address_mr`, `phone`, `whatsapp`, `email`, `website`, `description`, `image_url`, `photos TEXT[] NOT NULL DEFAULT '{}'`, `latitude`, `longitude`, `is_active NOT NULL DEFAULT true`, `is_verified NOT NULL DEFAULT false`, `is_claimed NOT NULL DEFAULT false`, `management_type` (CHECK `'government','govt','aided','private','trust'`), `gender_type NOT NULL DEFAULT 'coed'`, `udise_aishe_code`, `established_year`, `accreditation`, `board`, `classes_offered`, `mediums TEXT[] NOT NULL DEFAULT '{}'`, `streams TEXT[] NOT NULL DEFAULT '{}'`, `facilities TEXT[] NOT NULL DEFAULT '{}'`, `principal_name`, `office_timing`, `admission_status NOT NULL DEFAULT 'unknown'`, `admission_deadline DATE`, `admission_url`, `prospectus_url`, `fee_tier NOT NULL DEFAULT 'unspecified'`, `annual_fee_min NUMERIC`, `annual_fee_max NUMERIC`, `scholarships TEXT[]`, `required_documents TEXT[]`, `transport_villages TEXT[]`, `coaching_focus TEXT[]`, `total_seats INT`, `available_seats INT`, `meta JSONB NOT NULL DEFAULT '{}'`, `created_at`, `updated_at`.
- **Note:** Non-admin `school_owners` updates are guarded by trigger `trg_protect_school_admin_columns`.

#### Tables 19–24: Supporting Education Entities
| Table | Primary Key & Unique Constraints | Foreign Keys | Key Columns & Defaults | Purpose |
|---|---|---|---|---|
| `school_owners` | `id UUID PK`, `UNIQUE(school_id, user_id)` | `school_id -> schools(id) CASCADE`, `user_id -> auth.users(id) CASCADE`, `assigned_by -> auth.users(id) SET NULL` | `role_title DEFAULT 'Principal / Owner'`, `assigned_at DEFAULT now()` | `M:N` verified institute owners (syncs `schools.is_claimed`) |
| `school_claims` | `id UUID PK` | `school_id -> schools CASCADE`, `user_id -> auth.users CASCADE`, `reviewed_by -> auth.users SET NULL` | `role_claimed`, `udise_or_id`, `proof_type` (8 values), `proof_image_path`, `status DEFAULT 'pending'`, `admin_notes`, `reviewed_at` | Owner verification claims (rate-limited) |
| `school_notices` (`4` live) | `id UUID PK` | `school_id -> schools CASCADE`, `created_by -> auth.users SET NULL` | `title` (2..160), `title_mr`, `body` (<=1500), `body_mr`, `category` (7 values DEFAULT `'admission'`), `is_pinned DEFAULT false`, `is_active DEFAULT true`, `expires_at`, `attachment_url` | Official circulars & exam/admission alerts |
| `school_reviews` (`4` live) | `id UUID PK`, `UNIQUE(school_id, user_id)` | `school_id -> schools CASCADE`, `user_id -> auth.users CASCADE` | `rating SMALLINT CHECK(1..5)`, `body`, `helpful_count DEFAULT 0`, `created_at`, `updated_at` | Community reviews (`5`/24h limit) |
| `school_review_helpful` | `PK(review_id, user_id)` | `review_id -> school_reviews CASCADE`, `user_id -> auth.users CASCADE` | `created_at DEFAULT now()` | Helpful vote junction (`1` per user/review) |
| `school_engagement` | `id UUID PK` | `school_id -> schools CASCADE` | `event_type CHECK('call','whatsapp','website','maps','prospectus')`, `created_at DEFAULT now()` | Privacy-safe CTA telemetry |

---

### 2.5 Local News Aggregation (`20261111000000` — 2 Tables)

| Table | Primary Key & Unique Constraints | Foreign Keys | Key Columns & Defaults | Purpose |
|---|---|---|---|---|
| `news_sources` | `id UUID PK`, `uq_news_sources_city_url(city_id, url)` | `city_id -> geo_cities CASCADE` | `name`, `source_type DEFAULT 'rss' CHECK('rss','webpage')`, `url`, `language DEFAULT 'mr' CHECK('mr','en','hi')`, `category_default DEFAULT 'local'`, `is_active DEFAULT true`, `last_scraped_at`, `last_status` | Town RSS/web portal scraper registry (`admin` only) |
| `local_news` (`120` live) | `id UUID PK`, `uq_local_news_city_source_url(city_id, source_url)` | `city_id -> geo_cities CASCADE`, `village_id -> geo_villages SET NULL`, `source_id -> news_sources SET NULL` | `title NOT NULL`, `title_mr`, `summary`, `summary_mr`, `category CHECK(7)`, `language`, `source_name DEFAULT 'Town Desk'`, `source_url`, `image_url`, `published_at DEFAULT now()`, `scraped_at`, `is_pinned DEFAULT false`, `is_active DEFAULT true` | Hyperlocal news articles feed |

---

### 2.6 Essential Services & Local Authorities (`2026-11-08` — 5 Tables)

| Table | Keys & Constraints | Foreign Keys | Key Columns & Defaults | Purpose |
|---|---|---|---|---|
| `authority_departments` (`3` live) | `id UUID PK`, `slug TEXT UNIQUE` | — | `name`, `name_mr`, `icon`, `color_theme DEFAULT 'blue'`, `sort_order DEFAULT 0`, `is_active DEFAULT true` | Water, Electricity, Municipal catalog |
| `authority_organizations` (`7` live) | `id UUID PK` | `city_id -> geo_cities CASCADE`, `district_id -> geo_districts SET NULL` | `department_ids UUID[] DEFAULT '{}'`, `name`, `name_mr`, `office_address`, `maps_url`, `visiting_hours`, `helpline_phone NOT NULL`, `emergency_phone`, `whatsapp_number`, `email`, `key_contacts JSONB`, `is_demo DEFAULT true`, `is_verified DEFAULT false`, `is_active DEFAULT true` | Local civic offices & on-duty engineer directory |
| `authority_announcements` (`8` live) | `id UUID PK` | `org_id -> authority_organizations CASCADE`, `department_id -> authority_departments CASCADE`, `city_id -> geo_cities CASCADE`, `created_by -> auth.users SET NULL` | `title`, `title_mr`, `description`, `description_mr`, `category` (5 types), `priority` (`low/medium/high/critical`), `status DEFAULT 'draft'` (5 states), `start_time`, `end_time`, `published_at`, `media_urls TEXT[]`, `is_demo DEFAULT true` | Power/water outages & public advisories |
| `announcement_locations` (`5` live) | `id UUID PK` | `announcement_id -> authority_announcements CASCADE`, `city_id -> geo_cities CASCADE`, `village_id -> geo_villages CASCADE` | `area_text`, `created_at DEFAULT now()` | Junction mapping alerts to villages/wards |
| `authority_admin_grants` | `id UUID PK` | `user_id -> auth.users CASCADE`, `department_id -> authority_departments CASCADE`, `city_id -> geo_cities CASCADE`, `district_id -> geo_districts CASCADE` | `can_publish DEFAULT true`, `can_edit DEFAULT true`, `is_active DEFAULT true` | Scoped RBAC permissions *(Drift #4 vs `master_schema`)* |

---

### 2.7 Profiles, Roles, Ownership, Bookmarks, i18n, Banners & Integrations (11 Tables)

| Table | PK & Unique Constraints | Foreign Keys | Key Columns & Defaults / Notes |
|---|---|---|---|
| `profiles` | `id UUID PK`, `full_name UNIQUE` | `id -> auth.users(id) CASCADE`, `city_id -> geo_cities SET NULL`, `village_id -> geo_villages SET NULL` | `email`, `locale DEFAULT 'en'`, `phone`, `birth_date`, `gender`, `full_name_changed_at` (one-time lock trigger) |
| `user_roles` | `id UUID PK`, `UNIQUE(user_id, role)` | `user_id -> auth.users(id) CASCADE` | `role public.app_role NOT NULL` (`'admin' \| 'shopkeeper' \| 'user'`) |
| `shop_owners` | `id UUID PK`, `UNIQUE(shop_id, user_id)` | `shop_id -> shops CASCADE`, `user_id -> auth.users CASCADE` | Junction granting shop/mess/PG edit rights (`REPLICA IDENTITY FULL`) |
| `shop_claims` | `id UUID PK` | `shop_id -> shops CASCADE`, `user_id -> auth.users CASCADE` | `status DEFAULT 'pending'`, `proof_type` (5 checks), `proof_image_path NOT NULL`, `admin_notes` |
| `shop_bookmarks` | `id UUID PK`, `UNIQUE(user_id, shop_id)` | `user_id -> auth.users CASCADE`, `shop_id -> shops CASCADE` | User favorites synced from `guest` localStorage on sign-in |
| `shop_translations` (`137` live) | `id UUID PK`, `UNIQUE(shop_id, locale)` | `shop_id -> shops CASCADE` | `locale CHECK('mr')`, `name`, `description`, `address`, `area`, `sub_area`, `keywords` |
| `category_translations` (`16` live) | `id UUID PK`, `UNIQUE(category_id, locale)` | `category_id -> categories CASCADE` | `locale CHECK('mr')`, `name NOT NULL` |
| `amenity_translations` (`38` live) | `PK(amenity_key, locale)` *(Drift #10)* | — | `amenity_key`, `locale CHECK('en','mr')`, `label NOT NULL` |
| `translation_cache` (`537` live) | `id UUID PK`, `UNIQUE(direction, source_text)` | — | `direction CHECK('en\|mr','mr\|en')`, `source_text`, `translated`, `hit_count DEFAULT 1`, `last_used_at` |
| `banners` (`2` live) | `id UUID PK` | `target_district_id -> geo_districts SET NULL`, `target_city_id -> geo_cities SET NULL`, `city_id -> geo_cities SET NULL` | `target_level`, `title`, `image_url`, `target_url`, `placement` (8 slots), `is_active DEFAULT true`, `popup_delay_seconds DEFAULT 2`, `close_enable_seconds DEFAULT 5`, `start_date`, `end_date`, `view_count DEFAULT 0`, `click_count DEFAULT 0`, `sort_order DEFAULT 0` |
| `mcp_endpoints` | `id UUID PK`, `mcp_endpoints_name_unique(name)` | — | `url CHECK(^https?://)`, `auth_type DEFAULT 'none'`, `credential_ref` (secret name only), `environment DEFAULT 'production'`, `notes`, `is_enabled DEFAULT true` (`service_role` only under `SEC-05`) |

---

## 3. Core Relationship Summary (Cardinality & Junctions)

- **One-to-One (`1:1`)**:
  - `auth.users` — `profiles` (`profiles.id` is both `PK` and `FK -> auth.users.id`)
  - `shops` — `mess_profiles` (`mess_profiles.shop_id` is `PK` and `FK -> shops.id`)
  - `shops` — `pg_profiles` (`pg_profiles.shop_id` is `PK` and `FK -> shops.id`)
- **One-to-Many (`1:N`)**:
  - `geo_countries -> geo_states -> geo_districts -> geo_cities -> geo_villages`
  - `geo_cities` -> `shops`, `schools`, `bus_timetable`, `local_news`, `news_sources`, `authority_organizations`, `authority_announcements`
  - `shops` -> `mess_daily_menus`, `shop_reviews`, `shop_engagement`, `shop_claims`, `shop_translations`
  - `schools` -> `school_notices`, `school_reviews`, `school_engagement`, `school_claims`
  - `authority_organizations` & `authority_departments` -> `authority_announcements`
- **Many-to-Many (`M:N`) via Explicit Junction Tables**:
  - `shops <-> categories` via `shop_categories (shop_id, category_id)`
  - `shops <-> auth.users` via `shop_owners` (ownership), `shop_bookmarks` (favorites), and `shop_reviews` (one review per user/shop)
  - `shop_reviews <-> auth.users` via `shop_review_helpful (review_id, user_id)`
  - `schools <-> auth.users` via `school_owners` (ownership) and `school_reviews`
  - `school_reviews <-> auth.users` via `school_review_helpful (review_id, user_id)`
  - `authority_announcements <-> geo_villages` via `announcement_locations`

---

## 4. Views & Materialized Views

| Object | Kind | Security / Visibility | Purpose |
|---|---|---|---|
| `shops_with_claim` | View | `security_invoker = on` | Adds computed `is_claimed` boolean from `EXISTS(shop_owners)` without leaking owner user IDs |
| `profiles_public` | View | `security_invoker = on` | Exposes only `(id, full_name)` for safe public reviewer attribution |
| `shops_list_public` | View | `security_invoker = on` | Slim `is_active = true` directory payload (`137` rows live) |
| `shops_search_public` | View | `security_invoker = on` | Sidecar search projection (`id, name, slug, description, keywords, area, sub_area, address, city_id`) |
| `category_shop_counts` | Materialized View | Unique index on `category_id`; served via `get_category_shop_counts()` | Caches active shop counts per category; refreshed by trigger |
| `shop_engagement_stats` | Materialized View | Moved to **`private` schema** (`20260502051619`) | 30-day rolling Call/WhatsApp/Total aggregates (`calls`, `whatsapp`, `total_engagements`) |

---

## 5. Key Indexes, Constraints & Anti-Abuse Triggers

- **Composite / Partial Performance Indexes:** `idx_local_news_city_feed (city_id, is_active, is_pinned DESC, published_at DESC)`, `idx_school_notices_school_pinned (school_id, is_pinned DESC, created_at DESC)`, `idx_shops_slug`, `idx_schools_slug_unique WHERE slug IS NOT NULL`, `idx_shop_engagement_shop_date`, `idx_authority_announcements_city_status`.
- **Anti-Spam Rate-Limit Triggers (7 Surfaces):** `trg_shop_claims_limit`, `shop_requests_rate_limit` (`3`/phone/2h + `150`/hr global anon), `shop_engagement_rate_limit` (`20`/min), `shop_reviews` (`5`/24h), `trg_school_claims_rate_limit`, `trg_school_reviews_rate_limit` (`5`/24h), `trg_school_engagement_rate_limit` (`20`/min).
- **Privilege Escalation Guards:** `trg_shops_owner_column_guard` (prevents non-admins modifying `is_verified`, `is_active`, `slug`, `category_id`) and `trg_protect_school_admin_columns` (blocks non-admin changes to `is_active`, `is_verified`, `is_claimed`, geo FKs, `slug`, or `udise_aishe_code` once verified).

---

## 6. Documented Schema Drift & Verification Notes

The following verified differences exist between `supabase/master_schema.sql` (`2026-11-09`) and chronological migrations/patches (`docs/DATABASE_SCHEMA_REPORT.md` Section 7):
1. `geo_countries` & `geo_states`: `master_schema.sql` models `geo_countries.id UUID PK`, whereas live `2026-10-24` uses `code TEXT PK`.
2. `20261111` (`news_sources`, `local_news`) & `20261112` (`schools` expansion + 6 education tables) post-date `master_schema.sql`.
3. Shop reviews table in live database is `public.shop_reviews` (confirmed live `206` / `22` rows), whereas `master_schema.sql` calls it `reviews`.
4. `shops` RLS policy in `20261025000000` widened `SELECT` to `USING (true)` (frontend compensates using `.eq('is_active', true)` and `shops_list_public`).
5. `get_shops_page()` exists as both 5-arg (`v3` DoS-bounded) and 7-arg location-scoped overloads.
6. `shop_engagement_stats` materialized view was moved out of `public` into `private` schema for security hardening.
