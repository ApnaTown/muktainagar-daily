/**
 * Fuzzy shop search with typo tolerance and bilingual (EN + MR) matching.
 *
 * Uses Fuse.js over a flattened haystack that combines:
 *   - English source fields (name, area, sub_area, address, description, keywords)
 *   - Marathi overlay fields from shop_translations (when available)
 *   - Category names in EN and MR
 *
 * Threshold ~0.4 catches common typos ("electrnic" → "electronic") while
 * keeping results relevant. Marathi script is matched as-is (Fuse handles
 * Unicode); EN is case-insensitive.
 */
import Fuse, { type IFuseOptions } from 'fuse.js';
import type { ShopTranslation, CategoryTranslation } from '@/hooks/useTranslationsCache';

export interface SearchableShop {
  id: string;
  name?: string | null;
  area?: string | null;
  sub_area?: string | null;
  address?: string | null;
  description?: string | null;
  keywords?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  shop_categories?: Array<{ category_id?: string; categories?: { name?: string | null } | null }> | null;
}

interface IndexedShop {
  shop: SearchableShop;
  name: string;
  area: string;
  address: string;
  description: string;
  keywords: string;
  categories: string;
  phone: string;
}

function buildIndexed(
  shop: SearchableShop,
  trMap?: Map<string, ShopTranslation>,
  catTrMap?: Map<string, CategoryTranslation>,
): IndexedShop {
  const t = trMap?.get(shop.id);
  const catParts: string[] = [];
  (shop.shop_categories || []).forEach((sc) => {
    const enName = sc.categories?.name;
    if (enName) catParts.push(enName);
    const mr = sc.category_id ? catTrMap?.get(sc.category_id)?.name : null;
    if (mr) catParts.push(mr);
  });
  return {
    shop,
    name: [shop.name, t?.name].filter(Boolean).join(' | '),
    area: [shop.area, shop.sub_area, t?.area, t?.sub_area].filter(Boolean).join(' | '),
    address: [shop.address, t?.address].filter(Boolean).join(' | '),
    description: [shop.description, t?.description].filter(Boolean).join(' | '),
    keywords: [shop.keywords, t?.keywords].filter(Boolean).join(' | '),
    categories: catParts.join(' | '),
    phone: [shop.phone, shop.whatsapp].filter(Boolean).join(' '),
  };
}

const FUSE_OPTIONS: IFuseOptions<IndexedShop> = {
  includeScore: true,
  threshold: 0.4,           // typo tolerance
  ignoreLocation: true,     // match anywhere in the string
  minMatchCharLength: 2,
  keys: [
    { name: 'name', weight: 0.45 },
    { name: 'categories', weight: 0.18 },
    { name: 'area', weight: 0.14 },
    { name: 'keywords', weight: 0.1 },
    { name: 'address', weight: 0.08 },
    { name: 'description', weight: 0.05 },
  ],
};

export function buildShopFuse(
  shops: SearchableShop[],
  trMap?: Map<string, ShopTranslation>,
  catTrMap?: Map<string, CategoryTranslation>,
) {
  const indexed = shops.map((s) => buildIndexed(s, trMap, catTrMap));
  return new Fuse(indexed, FUSE_OPTIONS);
}

/**
 * Run a fuzzy search and return matched shops in score order.
 * Pure numeric queries (>=3 digits) fall back to exact substring match on
 * phone/whatsapp so number lookups stay precise.
 */
export function fuzzySearchShops(
  fuse: Fuse<IndexedShop>,
  shops: SearchableShop[],
  query: string,
  trMap?: Map<string, ShopTranslation>,
  catTrMap?: Map<string, CategoryTranslation>,
  limit?: number,
): SearchableShop[] {
  const q = query.trim();
  if (!q) return shops;

  // Numeric search → exact phone/whatsapp match (fuzzy on digits is noisy).
  if (/^\d{3,}$/.test(q)) {
    const out = shops.filter(
      (s) => (s.phone || '').includes(q) || (s.whatsapp || '').includes(q),
    );
    return limit ? out.slice(0, limit) : out;
  }

  const results = fuse.search(q);
  const mapped = results.map((r) => r.item.shop);
  return limit ? mapped.slice(0, limit) : mapped;
}
