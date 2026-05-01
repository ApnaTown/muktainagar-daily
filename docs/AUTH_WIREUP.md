# Auth Wireup — DONE ✅

This file documents the auth + roles system that's now wired up in code and database. **No manual setup is required.**

---

## Roles

Three roles defined in `public.app_role`:

| Role | What they can do |
|------|------------------|
| `admin` | Full access: manage shops, categories, requests, claims, owners. |
| `shopkeeper` | Edit only the shops they own (via `/my-shop`). View their engagement analytics. Cannot toggle verification, active state, slug, or category. |
| `user` | Default role on signup. Can claim shops. |

The first admin (`harshking5305@gmail.com`) is auto-promoted by the migration. To promote another user later:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE email = 'someone@example.com'
ON CONFLICT (user_id, role) DO NOTHING;
```

---

## Tables

- `profiles` — auto-created on signup (full_name, phone).
- `user_roles` — `(user_id, role)` unique.
- `shop_owners` — many-to-many between shops and users; one user can own many shops.
- `shop_claims` — public claim queue: `pending | approved | rejected`.

---

## RPCs (admin-only, `SECURITY DEFINER`)

- `assign_shop_owner(shop_id, user_id)` — direct assign + grant `shopkeeper` role.
- `revoke_shop_owner(shop_id, user_id)` — removes ownership; strips role if user owns nothing else.
- `approve_shop_claim(claim_id)` — runs `assign_shop_owner` + marks claim approved.
- `reject_shop_claim(claim_id, notes)` — marks claim rejected.

Each RPC checks `has_role(auth.uid(), 'admin')` internally and raises if not admin.

---

## RLS summary

- `shops` — public read; admins insert/delete; admins or owners update (with column guard preventing non-admins from changing `is_verified`, `is_active`, `slug`, `category_id`).
- `categories`, `shop_categories` — public read; admins write.
- `shop_requests` — public insert; admins read/update/delete.
- `shop_engagement` — public insert; admins or owner-of-shop read.
- `shop_claims` — user inserts own pending claim, reads own; admins read/update all.
- `user_roles` — user reads own; admins manage all.
- `profiles` — public read; user updates own.

---

## Frontend wiring

- `useAuth()` exposes `user, session, role, roles[], isAdmin, isShopkeeper, signIn/signUp/resetPassword/updatePassword/signOut, refreshRoles`.
- `<ProtectedRoute requireRole="admin">` and `requireRole="shopkeeper"` gate `/admin` and `/my-shop` respectively.
- `UserMenuDrawer` shows **Admin Dashboard** for admins and **My Shop** for shopkeepers (and admins).
- `ClaimShopModal` (on shop detail pages) lets logged-in users submit a claim.
- Deep link `/auth?next=/shop/<slug>&claim=1` opens the claim modal automatically after sign-in.

---

## Auth provider settings (Cloud → Users → Auth Settings)

- **Site URL**: production URL.
- **Redirect URLs**: add `<your-domain>/reset-password` and `http://localhost:8080/reset-password`.
- **Confirm email**: leave on for production. Disable for fast local testing.
- **Password HIBP check**: turn on.
