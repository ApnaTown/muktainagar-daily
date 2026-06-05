# Auto-Translation for Shop User Input — MyMemory + DB Cache

## Do phase wise Now ONLY DO FRONTED WORK DONT DO CHANGES IN CLOUD SIDE  database and edge function thing, first focus only ui thing

Goal: Automatically translate shop content (name, address, area, sub_area, description, keywords) from English → Marathi using the free **MyMemory API** (`https://api.mymemory.translated.net/get`), with aggressive caching so we rarely call the API twice for the same phrase.

# Also for forms in for listing shop, or adding shop from admin and speed  form, add field for marathi text also,  

after user typed in english field  then api will call and its translated version show in marathi field which is editable.

---

## Do phase wise Now ONLY DO FRONTED WORK DONT DO CHANGES IN CLOUD SIDE  database and edge function thing, first focus only ui thing

&nbsp;

## Why MyMemory

&nbsp;

- Free, no API key needed (anonymous tier ~5000 words/day per IP; ~50000/day with email param).
- Simple GET: `?q=TEXT&langpair=en|mr&de=contact@email`
- Returns `responseData.translatedText` + a quality match score.

---

## Caching strategy (3 layers, in order)

1. `**shop_translations` row** — if already filled by admin, never call API.
2. `**translation_cache` table** — global per-phrase cache keyed by `(source_lang, target_lang, source_hash)`. Shared across every shop / every field / every admin. This is the big win: "Main Road", "Muktainagar", "Grocery Store" get translated once forever.
3. **In-memory LRU** in the edge function (warm cache for a single invocation batch).

Only if all three miss → call MyMemory.

---

## Database (new table + helpers)

### `translation_cache`


| col                           | type                                      | notes                                                               |
| ----------------------------- | ----------------------------------------- | ------------------------------------------------------------------- |
| `id`                          | uuid PK                                   | &nbsp;                                                              |
| `source_lang`                 | text                                      | `'en'`                                                              |
| `target_lang`                 | text                                      | `'mr'`                                                              |
| `source_hash`                 | text                                      | sha256 of normalized source (lowercased, trimmed, collapsed spaces) |
| `source_text`                 | text                                      | original (for debugging)                                            |
| `translated_text`             | text                                      | MyMemory output                                                     |
| `quality`                     | numeric                                   | MyMemory match score (0–1)                                          |
| `provider`                    | text                                      | `'mymemory'`                                                        |
| `hit_count`                   | int                                       | incremented on reuse                                                |
| `created_at` / `last_used_at` | timestamptz                               | &nbsp;                                                              |
| UNIQUE                        | `(source_lang, target_lang, source_hash)` | &nbsp;                                                              |


RLS: public read (so frontend can prefill without round-trips); writes only via edge function (service role).

### `shop_translations` (already exists)

No schema change. The edge function upserts `mr` rows here after translating.

---

## Edge function: `translate-shop`

`POST /functions/v1/translate-shop`
Body:

```json
{ "shop_id": "uuid", "fields": { "name": "...", "address": "...", "area": "...", "sub_area": "...", "description": "...", "keywords": "..." }, "target": "mr", "overwrite": false }
```

Flow per field:

1. Skip if empty.
2. If `overwrite=false` and `shop_translations.<field>` already non-empty → skip.
3. Normalize text → sha256 hash.
4. Look up `translation_cache`. Hit → use it, bump `hit_count`/`last_used_at`.
5. Miss → call MyMemory (`langpair=en|mr`, include `de=` workspace email for higher quota), insert into `translation_cache`.
6. Upsert all results into `shop_translations` (`shop_id`, `locale='mr'`).
7. Return `{ translated: {...}, fromCache: {...}, apiCalls: N }`.

Extra API-saving tricks:

- **Batch dedupe within request**: if two fields share text, translate once.
- **Phrase-level cache** isn't worth it for short fields; we cache whole-field strings (better hit rate for address tokens is already covered by repeated full strings like "Muktainagar, Maharashtra").
- **Quality floor**: if MyMemory `match < 0.7`, still store but mark `needs_review=true` so admin sees a "review translation" badge.
- **Rate-limit guard**: edge function returns 429 → frontend shows toast, does NOT retry automatically.

---

## Frontend wireup

1. `**ShopModal` (admin)** — add a "🌐 Auto-translate to Marathi" button next to the existing MR tab. Calls the edge function, fills the MR inputs with returned values, lets admin edit before save.
2. **Request approval flow (`RequestsTab`)** — on approve, after the shop row is created, fire-and-forget call to `translate-shop` so new shops are bilingual by default. No blocking UI.
3. `**useInvalidateTranslations()**` — called after the edge function returns so the cache hook refetches.

No public-facing changes; users continue to read from `shop_translations` like today.

---

## Files to add / change

**New**

- `supabase/functions/translate-shop/index.ts` — the edge function above.
- `docs/patches/2026-06-05_translation_cache.sql` — SQL patch (below).

**Edited**

- `src/components/admin/ShopModal.tsx` — add "Auto-translate" button + loading state in the MR section.
- `src/components/admin/RequestsTab.tsx` — fire-and-forget translate on approve.
- `supabase/config.toml` — register the new function (public, no JWT required only if we want; keep JWT required and pass session).

No `.env` changes. `LOVABLE_API_KEY` is not needed — MyMemory is keyless. Workspace email for the `de=` quota bump is hard-coded in the function (non-secret).

---

## SQL patch — `docs/patches/2026-06-05_translation_cache.sql`

```sql
-- ============================================================================
-- 2026-06-05  translation_cache: shared MyMemory translation cache
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.translation_cache (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_lang     text NOT NULL CHECK (source_lang IN ('en','mr')),
  target_lang     text NOT NULL CHECK (target_lang IN ('en','mr')),
  source_hash     text NOT NULL,
  source_text     text NOT NULL,
  translated_text text NOT NULL,
  quality         numeric(4,3),
  provider        text NOT NULL DEFAULT 'mymemory',
  needs_review    boolean NOT NULL DEFAULT false,
  hit_count       int NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_used_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT translation_cache_unique UNIQUE (source_lang, target_lang, source_hash)
);

CREATE INDEX IF NOT EXISTS translation_cache_lookup_idx
  ON public.translation_cache (source_lang, target_lang, source_hash);
CREATE INDEX IF NOT EXISTS translation_cache_last_used_idx
  ON public.translation_cache (last_used_at DESC);

GRANT SELECT ON public.translation_cache TO anon, authenticated;
GRANT ALL    ON public.translation_cache TO service_role;

ALTER TABLE public.translation_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public read translation cache" ON public.translation_cache;
CREATE POLICY "public read translation cache"
  ON public.translation_cache FOR SELECT USING (true);

-- Writes only via service role (edge function). No insert/update/delete policy
-- for anon/authenticated → effectively blocked.

-- Helper: atomic bump of hit_count + last_used_at on cache hit.
CREATE OR REPLACE FUNCTION public.bump_translation_cache(_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.translation_cache
     SET hit_count    = hit_count + 1,
         last_used_at = now()
   WHERE id = _id;
$$;

GRANT EXECUTE ON FUNCTION public.bump_translation_cache(uuid) TO anon, authenticated;
```

No changes needed to `shop_translations` — its existing schema already accepts the fields the edge function writes.

---

## Out of scope

- Translating reviews / comments (none exist).
- Marathi → English reverse translation.
- Admin UI strings (those stay in `mr.json`).
- Auto-running across all existing shops in bulk — can be added later as an admin "Backfill translations" button if desired.

Approve and I'll implement in this order:ShopModal button → RequestsTab hook.