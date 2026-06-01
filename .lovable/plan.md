# SEO + Prerendering Plan

Two coordinated passes: **(A) per-route SEO** so each page ships correct meta/canonical/structured data, and **(B) build-time prerendering** so crawlers and first-paint get real HTML instead of an empty `<div id="root">`.

## A. Per-route SEO

### A1. Install `react-helmet-async`
Wrap `<HelmetProvider>` once in `src/main.tsx` (outside `<BrowserRouter>` is fine since `BrowserRouter` lives in `App.tsx`).

Remove `<link rel="canonical">` from `index.html` (each route will own its canonical via Helmet — preventing duplicate canonicals).

### A2. Replace `document.title` effects with `<Helmet>`
Convert these existing manual title hacks to declarative Helmet blocks:
- `src/pages/Home.tsx` — homepage meta + `WebSite` + `Organization` JSON-LD with `potentialAction` SearchAction
- `src/pages/Shops.tsx` — dynamic title for search/category/area filters, `noindex` when a search query is present (avoid thin-result indexing)
- `src/pages/ShopDetail.tsx` — title, description (from shop name + area + category), canonical, og:title/description/image (shop image if present), and **`LocalBusiness` JSON-LD** with name, address, telephone, geo, openingHoursSpecification, image
- `src/pages/SavedShops.tsx` — already private; add `<meta name="robots" content="noindex">`
- `src/pages/Auth.tsx`, `MyShop.tsx`, `AdminDashboard.tsx`, `AdminLogin.tsx`, `ResetPassword.tsx` — `noindex` (private/auth surfaces shouldn't appear in search)

### A3. Dynamic `sitemap.xml` from Supabase
Create `scripts/generate-sitemap.ts` that:
- Hits Supabase REST with the anon key (read from `.env`) for active shops + active categories
- Emits one `<url>` per: `/`, `/shops`, `/saved-shops` (excluded), `/shop/{id}` for each active shop, `/shops?category={name}` for each active category
- Writes `public/sitemap.xml` with project domain `https://muktainagar-daily.lovable.app`
- Wire as `predev` + `prebuild` npm scripts via `bunx tsx`

Update `public/robots.txt` to add a `Sitemap:` directive.

### A4. JSON-LD details
- **Home**: `WebSite` + `Organization` (sitewide identity)
- **Shop detail**: `LocalBusiness` per shop — gives Google rich-result eligibility for the local pack, which is the highest-leverage SEO win for a hyperlocal directory

## B. Build-time prerendering

This is the closest equivalent to Astro's static output on this stack. Three plausible tools — only **one** will work reliably in Lovable's build sandbox:

1. **`vite-plugin-prerender`** (uses Puppeteer) — needs Chromium binary; usually fails in restricted build envs
2. **`react-snap`** — same Puppeteer constraint
3. **Manual static shell injection** — build script reads `dist/index.html` after build, fetches top shops/categories from Supabase, and writes per-route static HTML files (`dist/shop/{id}/index.html`) with the SPA shell + injected `<title>`/`<meta>`/JSON-LD/initial-render markup, so crawlers and social previewers get real metadata without executing JS

**Recommendation: option 3** — it's the only approach that is guaranteed to work in Lovable's build pipeline and on the Lovable hosting CDN (which serves static files from `dist/`). It gives crawlers per-route HTML with correct meta + JSON-LD; once the JS hydrates, the user gets the normal SPA experience.

### B1. Prerender script (`scripts/prerender.ts`)
Runs as `postbuild`:
- Read `dist/index.html` as the shell template
- Fetch all active shops + categories from Supabase (anon key)
- For each route to prerender (`/`, `/shops`, `/shop/{id}`, `/shops?category={name}`):
  - Clone the shell
  - Inject route-specific `<title>`, `<meta name="description">`, `<link rel="canonical">`, `<meta property="og:*">`, and JSON-LD into `<head>`
  - Write to `dist/{route}/index.html`
- Lovable's CDN serves these files directly, so a crawler hitting `/shop/abc123` gets static HTML with correct meta + LocalBusiness JSON-LD before any JS runs

### B2. Honest constraints
- This is **static meta injection**, not full DOM prerendering. The body still shows the splash skeleton until React hydrates — but crawlers and social previewers (LinkedIn, Slack, Facebook) read the head, which is what matters for SEO and shareable links.
- For truly HTML-rendered content the project would need SSR (TanStack Start, Next.js, Astro) which is not supported on this stack.
- Sitemap and prerender both depend on Supabase being reachable at build time with the anon key. The anon key is already in `.env`.

## Files

**New**
- `scripts/generate-sitemap.ts`
- `scripts/prerender.ts`
- (optional) `src/components/seo/PageSeo.tsx` — small wrapper around Helmet to dedupe the boilerplate

**Edited**
- `package.json` — add `react-helmet-async`, `tsx` (dev); add `predev`/`prebuild`/`postbuild` scripts
- `src/main.tsx` — wrap with `<HelmetProvider>`
- `index.html` — drop the per-route `canonical` (keep sitewide og defaults as fallback)
- `public/robots.txt` — add `Sitemap:` line
- `src/pages/Home.tsx`, `Shops.tsx`, `ShopDetail.tsx`, `SavedShops.tsx`, `Auth.tsx`, `MyShop.tsx`, `AdminDashboard.tsx`, `AdminLogin.tsx`, `ResetPassword.tsx` — replace `document.title` effects with `<Helmet>` blocks (admin/auth pages get `noindex`)

## Out of scope (not changing)
- No business-logic changes
- No DB migrations (anon read access already exists for active shops/categories)
- No PWA / service-worker changes
- No design changes
- No new UI components beyond the SEO wrapper

## Verification after build
- `dist/sitemap.xml` exists and lists all active shops
- `dist/shop/{id}/index.html` exists with correct `<title>` and LocalBusiness JSON-LD
- View-source on a published shop URL shows the meta tags before JS runs
- Run the SEO scanner from the SEO tab to confirm findings resolve
