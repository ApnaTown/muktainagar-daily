# ApnaTown — Review 3: User Interface Design Documentation

**Project:** ApnaTown (Hyperlocal Community Discovery & Civic Services Platform)  
**Review Milestone:** MCA Semester I Capstone Project — Review 3 (Requirement 1: User Interface Design)  
**Verified Build:** Vite 5.4.21 + React 18.3.1 + TypeScript 5.8.3 + Tailwind CSS + shadcn/ui + Radix Primitives (`http://localhost:8080`)  
**Screenshot Assets Directory:** `docs/review-3/ui-screenshots/` (18 live captures across Desktop `1440×900` and Mobile `390×844` viewports)

---

## 1. UI Architecture & Implementation Status Overview

The ApnaTown user interface uses a town-scoped routing model (`/:citySlug/*`) driven by `CityProvider` (`src/hooks/useCity.tsx`) and role-aware route protection via `ProtectedRoute` (`src/App.tsx`). Bilingual support (`EN` / `मराठी`) is handled across labels and directory entries via `src/i18n/` and translated cache overlays (`shop_translations`, `category_translations`, `amenity_translations`).

| Functional Area | Route(s) | Implementation Status | Verified Visual Evidence |
|---|---|---|---|
| Home / Landing Page | `/:citySlug` (`/muktainagar`) | **Implemented** | `01-home-desktop.png`, `01b-home-mobile.png` |
| Regional Discovery & Town Switcher | Modal + `/:citySlug` (`/maval`) | **Implemented** | `02a-regional-picker-modal.png`, `02b-regional-discovery-maval.png` |
| Local Business Directory | `/:citySlug/shops` | **Implemented** | `03-local-business-directory.png` |
| Category Listing | `/:citySlug/shops?category=Medical` | **Implemented** | `04-category-listing.png` |
| Shop Details | `/:citySlug/shop/:slug` | **Implemented** | `05-shop-details.png`, `05b-shop-details-mobile.png` |
| Fuzzy Search Functionality | `/:citySlug/shops?search=...` | **Implemented** | `06-search-functionality.png` |
| Mess & Dining | `/:citySlug/mess` | **Implemented** | `07-mess-and-dining.png` |
| PG & Student Accommodation | `/:citySlug/pg` | **Implemented** | `08-pg-accommodation.png`, `08b-pg-mobile.png` |
| Sahayak AI Assistant Drawer | Global Overlay (`TownAssistantDrawer`) | **Implemented** (Live Directory + Gemini Edge) | `09-sahyak-ai-assistant.png` |
| Login / Registration | `/auth` | **Implemented** | `10-login-registration.png` |
| User Bookmarks & Owner Hub | `/saved-shops`, `/my-shop` | **Implemented** | `11-user-saved-shops.png`, `11b-owner-hub-my-shop.png` |
| Essential Services & Civic Alerts | `/:citySlug/services` | **Implemented** (Supabase + Optional Java API) | `12b-essential-services.png` |
| Admin Dashboard | `/admin/overview`, `/admin/*` | **Implemented** | `12-admin-dashboard.png` |
| Hospitals, Banks, Lost & Found | `/:citySlug/sections/:key` | **Planned / Placeholder (`COMING SOON`)** | `SectionComingSoon.tsx` (`12-admin-dashboard.png` Sections grid) |

---

## 2. Application Navigation Flow

```mermaid
flowchart LR
    Home["Home (/:citySlug)"] -->|Click Location Pill| Picker["CityPickerModal (Select Town / Village)"]
    Picker -->|Switch Town| Regional["Regional Home (/maval)"]
    Home -->|Search Query / Browse| Dir["Shops Directory (/:citySlug/shops)"]
    Home -->|Select Category| Cat["Category Filter (?category=...)"]
    Dir --> Detail["Shop Detail (/:citySlug/shop/:slug)"]
    Cat --> Detail
    Home -->|Food & Mess Nav| Mess["Mess & Dining (/:citySlug/mess)"]
    Home -->|PG & Rooms Nav| PG["PG & Hostels (/:citySlug/pg)"]
    Home -->|Civic Services Nav / Alert Banner| Civic["Essential Services (/:citySlug/services)"]
    Home -->|Sahayak Floating Button| Sahayak["Sahayak AI Drawer (Any Page)"]
    Sahayak -->|Click Recommendation| Detail
    Home -->|Account Menu| Auth["Login / Sign Up (/auth)"]
    Auth -->|Citizen| Saved["Saved Shops (/saved-shops)"]
    Auth -->|Shopkeeper Role| Owner["Partner Portal (/my-shop)"]
    Auth -->|Admin Role| Admin["Admin Dashboard (/admin/overview)"]
```

---

## 3. Detailed Screen Audit & Captured Screenshots

### 3.1 Home / Landing Page (`/:citySlug`)

- **Purpose:** Primary entry point introducing ApnaTown services, active town selection, omnibox search, quick-access shortcuts, live civic alert banner, recently added businesses, and locality exploration sections.
- **Observed Functionality:**
  - Sticky primary header with town pill (`Muktainagar`), desktop navigation tabs (`Home`, `Shops`, `Food & Mess`, `PG & Rooms`, `Bus Timetable`, `Civic Services`), `EN / मराठी` language toggle, and account drawer trigger.
  - Hero banner containing location selector (`Muktainagar, Jalgaon`), search input, quick-access pills (`Today's Menu`, `Bus Timetable`, `PG Availability`, `Open Now (21)`), and live counters (`16 Categories`, `21 Admin-reviewed`).
  - Live Civic Emergency Alert strip (`Emergency Pipeline Repair at Station Road [DEMO]`) above the horizontal `Recently Added` carousel (`Samarth Digital Photo Studio`, `S.B Tailor`, `Santosh Electronics and Sound System`, `Shri Sai-krupa Optical`, etc.) with instant `Call` and `WhatsApp` actions.
  - Floating bottom-right `Sahayak` assistant button and onboarding nudge bubble.

![Home Desktop](ui-screenshots/01-home-desktop.png)

### 3.2 Regional Discovery & Town Switcher Modal (`CityPickerModal` & `/maval`)

- **Purpose:** Enables seamless multi-town and village-level discovery across supported regions without leaving the application context.
- **Observed Functionality:**
  - Clicking the town selector opens `Select Town / Village` (`02a-regional-picker-modal.png`) with `Use my current location (GPS)`, instant town search, active vs. launching status indicators (`Muktainagar — 27 shops`, `Maval — 110 shops`, while `Bhusawal`, `Pune`, `Varangaon`, `Bodwad` display `Launching`), and village filter chips (`Kurha Kakoda`, `Anturli`, `Changdev`, `Pothara`, `Taroda`, `Kothali`, `Nadgaon`, `Uchande`).
  - Switching to Maval (`02b-regional-discovery-maval.png`) dynamically updates the URL (`/maval`), hero stats (`97 Shops`, `16 Categories`, `82 Admin-reviewed`), Maval civic water notice, and Maval/Parandwadi seeded businesses (`Demo` badges clearly distinguish demonstration records).

![Regional Picker Modal](ui-screenshots/02a-regional-picker-modal.png)
![Regional Discovery Maval](ui-screenshots/02b-regional-discovery-maval.png)

### 3.3 Local Business Directory (`/:citySlug/shops`)

- **Purpose:** Browsable retail shop catalog supporting town/village filtering, living quick links, search, and slide-up filter drawers.
- **Observed Functionality:**
  - Displays village sub-filter strip (`All Muktainagar` + 8 villages), live open-shop summary (`21 of 21 shops • 21 open now`), and quick banner cards linking to `Mess, Hotels & Dining` and `PGs & Hostels`.
  - Renders 3-column desktop grid of business cards with storefront photography, real-time open-status pills (`Closes in 23 min`, `Open • after hours`), `Admin-reviewed` & `Claimed` verification badges, operating hours, category pills, and `Call` / `WhatsApp` / `Maps` actions.

![Local Business Directory](ui-screenshots/03-local-business-directory.png)

### 3.4 Category Listing (`/:citySlug/shops?category=Medical`)

- **Purpose:** Filters the retail directory down to a chosen business category while preserving town and village context.
- **Observed Functionality:**
  - Active filter chip bar displays `Medical ×` with a `Clear all` reset link, active result banner (`Showing 1 shop • Medical`), and floating `Filters (1)` badge indicator alongside `Shri Sai-krupa Optical`.

![Category Listing](ui-screenshots/04-category-listing.png)

### 3.5 Shop Details (`/:citySlug/shop/aashirwad-electronics`)

- **Purpose:** Dedicated detail page displaying full profile metadata, structured amenities, location details, business hours, and community ratings & reviews.
- **Observed Functionality:**
  - Header card highlights business name, `Verified` and `Claimed` badges, category chip, and live `OPEN` badge.
  - Structured cards for `ABOUT`, `AMENITIES` (`Parking`, `UPI Accepted`), `LOCATION`, `HOURS` (`8:30 AM – 10:00 PM`), and `CATEGORIES`.
  - `Ratings & reviews` section prompts unauthenticated users with `Sign in to review`; persistent bottom CTA bar pins `Call`, `WhatsApp`, `Maps`, and `Share`.

![Shop Details Desktop](ui-screenshots/05-shop-details.png)

### 3.6 Search Functionality (`/:citySlug/shops?search=medical`)

- **Purpose:** Bilingual client-side fuzzy search (`Fuse.js` in `src/lib/fuzzySearch.ts`) combined with a lazy search sidecar view (`shops_search_public`) across names, keywords, areas, and categories.
- **Observed Functionality:**
  - Synchronizes the search term into the URL (`?search=medical`), updates the top bar title (`"medical"` / `1 of 1 shops`), displays a clear `×` button in the input, and returns matching listings immediately.

![Search Functionality](ui-screenshots/06-search-functionality.png)

### 3.7 Mess & Dining (`/:citySlug/mess`)

- **Purpose:** Specialized dining vertical showcasing hotels, tiffin services, and student messes with daily menus and regular rate cards.
- **Observed Functionality:**
  - Filter chips cover `All`, `Hotels & Dining`, `Mess & Dining`, `Pure Veg`, `Veg & Non-Veg`, and `Tiffin Delivery`.
  - Cards include photo carousels (`1/2`), live serving badge (`Serving Dinner Now`), tabs toggling `Today's Menu` vs. `Menu Card & Rates (6)`, Marathi/English `Lunch` & `Dinner` descriptions, explicit staleness indicator (`Outdated (26d old) — please call to confirm today's menu`), serving hours, and direct action buttons (`Hotel Nisarga Garden & Dining`, `Hotel Swad Maharashtrian Thali`, `Kokan Katta Seafood & Veg`).

![Mess & Dining](ui-screenshots/07-mess-and-dining.png)

### 3.8 PG & Student Accommodation (`/maval/pg`)

- **Purpose:** Specialized student/professional housing portal exposing live vacancy counts, sharing tier pricing, and hostel facilities.
- **Observed Functionality:**
  - Quick filters (`All PGs`, `Boys Only`, `Girls Only`, `Vacancies Available`) and search bar (`Search hostel or locality`).
  - Listing cards (`Gurukrupa Executive Boys PG & Hostel`, `Saikrupa Deluxe Girls PG & Residence` in Parandwadi) show photo sliders (`1/5`), green vacancy chips (`3 Beds Vacant`, `4 Beds Vacant`), sharing breakdown (`1-Sharing ₹8500`, `2-Sharing ₹5500`, `3-Sharing ₹4200`), itemized facility badges (`Wi-Fi`, `Geyser`, `RO Water`, `CCTV`, `Study Desk`, `Parking`, `Biometric Entry`), `Gate Closes` timing, `Deposit`, and owner contact actions.

![PG & Hostels Desktop](ui-screenshots/08-pg-accommodation.png)

### 3.9 Sahayak AI Assistant (`TownAssistantDrawer`)

- **Purpose:** Natural-language local assistant supporting English, Marathi, and Hinglish queries across all ApnaTown verticals (shops, mess, PG, schools, buses, civic alerts, and news).
- **Observed Functionality:**
  - Triggered globally via `[data-testid="town-assistant-fab"]` (`Sahayak`).
  - Live test query `"PG hostels near Parandwadi or best mess"` returned database-backed results (`Live Directory` badge indicating fallback directory mode when external LLM gateway returns fallback), rendering structured PG cards (`Shree Sai Boys Hostel & PG — 4 Beds Open`, `Matoshree Girls PG & Residence — 3 Beds Open`, `Gurukrupa Executive PG & Rooms — 2 Beds Open`) with one-tap call icons, navigation chevrons, voice mic toggle, `0/300` character counter, and contextual follow-up prompt chips.

![Sahayak AI Assistant](ui-screenshots/09-sahyak-ai-assistant.png)

### 3.10 Login / Registration (`/auth`)

- **Purpose:** Citizen, shopkeeper, and administrator authentication via Supabase Auth (`email + password`), sign-up, password reset, guest continuation, and DEV-only Examiner quick access.
- **Observed Functionality:**
  - Clean centered card toggling `Sign In` / `Sign Up` tabs, Zod-validated inputs, `Forgot password?` link, `Continue as guest` button preserving public browsing, and development-only `Examiner Mode (1-Tap Admin)` convenience button (gated behind `import.meta.env.DEV` / `EXAMINER_MODE_ENABLED`). Passwords remain masked in UI captures.

![Login / Registration](ui-screenshots/10-login-registration.png)

### 3.11 User-Related Screens: Saved Businesses (`/saved-shops`) & Partner Portal (`/my-shop`)

- **Purpose:** Personal bookmark management for citizens (with guest-to-account sync on login) and self-service listing management for verified shop/mess/PG owners.
- **Observed Functionality:**
  - `/saved-shops` (`11-user-saved-shops.png`) prompts guests with `"Saved on this device — Sign in to sync your bookmarks across all your devices"` and shows a clean empty-state CTA (`Browse Shops`).
  - `/my-shop` (`11b-owner-hub-my-shop.png`) displays a multi-listing switcher (`Shetkari Fresh Veggies & Fruits`), quick access to `Today's Menu` / `PG Vacancies`, 30-day engagement KPIs (`Calls: 2`, `WhatsApp: 1`, `Total: 3`), live open/closed override toggle, photo manager, comma-separated keyword chips, and listing request tracking.

![Saved Shops](ui-screenshots/11-user-saved-shops.png)
![Owner Hub Partner Portal](ui-screenshots/11b-owner-hub-my-shop.png)

### 3.12 Essential Services & Admin Dashboard (`/muktainagar/services` & `/admin/overview`)

- **Purpose:** Citizen view of municipal water/power/civic helplines & outage broadcasts, plus administrative moderation console for all towns.
- **Observed Functionality:**
  - `/muktainagar/services` (`12b-essential-services.png`) clearly surfaces a `[DEMO ONLY]` disclaimer banner, department filters (`Water Supply Department`, `Electricity Department (MSEDCL)`, `Municipal Council & Local Body`), `Live Outages & Interruptions`, `Scheduled Maintenance`, and engineer contact cards. Note: Live data in this view comes from Supabase `authority_*` tables unless `VITE_CIVIC_HELPLINE_API_URL` is running and reachable, in which case Java REST API helplines are merged.
  - `/admin/overview` (`12-admin-dashboard.png`) renders town-scoped/global KPI cards (`110 Total Shops`, `110 Active`, `94 Verified`, `6 Mess & Dining`, `5 PG & Hostels`, `16 Categories`, `0 Requests`, `0 Claims`), Quick Actions (`Add Shop`, `Manage Mess`, `Manage PG`, `Manage Institutions`, `Speed Add`, `Import CSV`), Sections matrix clearly showing `LIVE` vs `COMING SOON` modules, and System utilities (`Master Export`, `Master Import`, `Marathi Backfill`).

![Essential Services](ui-screenshots/12b-essential-services.png)
![Admin Dashboard](ui-screenshots/12-admin-dashboard.png)

---

## 4. Responsive Layout Observations (Desktop `1440×900` vs Mobile `390×844`)

Live screenshots were captured and inspected on mobile viewport (`390×844`, `deviceScaleFactor: 2`):

| Screen | Mobile Screenshot | Verified Responsive Behavior & Observations |
|---|---|---|
| **Home Page** | `01b-home-mobile.png` | Desktop top nav collapses cleanly; `EN / मराठी` toggle and avatar (`EX`) stay pinned at top; `Quick Access` 4 pills wrap cleanly into a `2×2` grid; `Recently Added` cards switch to horizontal touch-scroll snapping (`2` visible cards side-by-side). |
| **PG & Hostels** | `08b-pg-mobile.png` | Two-column desktop cards stack vertically to full-width single cards; horizontal filter pills (`All PGs`, `Boys Only`, `Girls Only`, `Vacancies`) become horizontally scrollable; `1-Sharing / 2-Sharing / 3-Sharing` grid remains 3-across and legible inside card bounds; no horizontal page overflow. |
| **Shop Details** | `05b-shop-details-mobile.png` | Top header compresses cleanly with Back arrow, Shop name, Bookmark, and Account icons; all metadata cards stack to single column; persistent fixed 4-button action dock (`Call / WhatsApp / Maps / Share`) pins cleanly at the bottom. **Minor UI Observation:** When scrolled directly alongside the `Ratings & reviews` header, the floating `Sahayak` FAB (`bottom-36 right-4`) partially overlaps the right-aligned `Sign in to review` button (`TownAssistantDrawer.tsx:423-427`). |

![Mobile Home](ui-screenshots/01b-home-mobile.png)
![Mobile PG](ui-screenshots/08b-pg-mobile.png)
![Mobile Shop Details](ui-screenshots/05b-shop-details-mobile.png)
