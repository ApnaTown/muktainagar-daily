## Goal

Replace the current admin-only `/admin/login` with a single, unified **/auth** page that handles **Sign In, Sign Up, and Forgot Password** for everyone. After login, **role-based UI** decides what users see — regular users get the normal app, admins additionally see "Admin Dashboard" in their profile menu. Backend wireup will be done by you later; this plan delivers a clean frontend + a wireup guide file.

Scope: **UI / frontend only**. No DB changes, no Lovable Cloud changes, no `.env` changes (per project rules).

---

## What changes (user-visible)

1. **New `/auth` page** — single page with three tabs / modes:
   - Sign In (email + password)
   - Sign Up (name, email, password, confirm password)
   - Forgot Password (email → sends reset link)
   - Mobile-first card layout matching existing Muktainagar Daily styling (primary color, rounded-2xl card, MapPin brand header — same look as current `AdminLogin.tsx`).

2. **New `/reset-password` page** — public route where the email link lands; lets the user set a new password.

3. **Role-based menu in `UserMenuDrawer`**:
   - Guest → Sign In / Sign Up buttons (route to `/auth`).
   - Logged-in user (no admin role) → no "Admin Dashboard" row.
   - Logged-in admin → "Admin Dashboard" row visible, navigates to `/admin`.
   - Tier badge reflects real role: Guest / Member / Admin.

4. **`/admin/login` → redirects to `/auth`** (keeps old links working).

5. **`ProtectedRoute` for `/admin`** now checks `isAdmin` (not just "any user"). Non-admin logged-in users hitting `/admin` are redirected to `/` with a toast "Admin access required".

---

## Frontend architecture

### New / changed files

```
src/
├── pages/
│   ├── Auth.tsx                  NEW — unified sign in / sign up / forgot password
│   ├── ResetPassword.tsx         NEW — set new password from email link
│   └── AdminLogin.tsx            CHANGED — becomes a thin <Navigate to="/auth" replace />
├── hooks/
│   └── useAuth.tsx               CHANGED — add signUp, resetPassword, updatePassword,
│                                  isAdmin flag, role state
├── components/
│   └── UserMenuDrawer.tsx        CHANGED — role-aware menu (admin row only if isAdmin)
├── App.tsx                       CHANGED — add /auth and /reset-password routes,
│                                  ProtectedRoute requires isAdmin for /admin
└── docs/
    └── AUTH_WIREUP.md            NEW — step-by-step backend wireup instructions
```

### Auth context surface (after change)

```ts
interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: 'admin' | 'user' | null;     // null while loading / guest
  isAdmin: boolean;
  loading: boolean;
  signIn:           (email, password)            => Promise<{ error }>;
  signUp:           (email, password, fullName)  => Promise<{ error }>;
  resetPassword:    (email)                      => Promise<{ error }>;
  updatePassword:   (newPassword)                => Promise<{ error }>;
  signOut:          ()                           => Promise<void>;
}
```

`role` will be loaded from a `user_roles` table via a `has_role` RPC (per project's user-roles security pattern). Until you wire it, the hook will default to `role: 'user'` and `isAdmin: false` so the UI is safe.

### Auth page layout (mobile-first, ~390px)

```
┌─────────────────────────────┐
│   📍 Muktainagar Daily      │
│   Local discovery, made     │
│   simple                    │
├─────────────────────────────┤
│  [ Sign In ] [ Sign Up ]    │   ← tabs
│                             │
│  Email      [____________]  │
│  Password   [____________]  │
│                             │
│  [    Sign In   ]           │
│                             │
│  Forgot password?           │   ← switches to forgot mode
└─────────────────────────────┘
```

Forgot mode: email input + "Send reset link" + "Back to sign in".

Reset password page: new password + confirm password + "Update password".

All forms use existing design tokens (`bg-primary`, `text-primary-foreground`, `rounded-2xl`, `border-border`) — no new color introductions.

---

## Wireup file (`docs/AUTH_WIREUP.md`)

Will contain ready-to-paste SQL + clear steps:

1. **Enable Lovable Cloud** (button reference).
2. **Create `app_role` enum + `user_roles` table + `has_role()` security-definer function** — exact SQL block per project's user-roles standard.
3. **RLS policies** for `user_roles` (users can read their own roles, only admins can insert/update).
4. **Trigger to auto-assign default `'user'` role** on new signup (`on auth.users insert`).
5. **How to manually promote a user to admin** (single SQL statement).
6. **Auth settings checklist**: confirm email on/off, redirect URL = `${SITE_URL}/reset-password`, enable HIBP password check.
7. **Where to plug role fetch in `useAuth.tsx`** — exact spot marked with `// WIREUP:` comment in the code so you can find it.
8. **Optional**: Google sign-in note (one extra button, currently hidden behind a `// WIREUP:` comment).

---

## What is intentionally NOT done

- No DB migration is run. SQL is provided in the wireup doc only.
- No Lovable Cloud enablement triggered.
- No `.env` edits.
- No social login UI (kept as a commented stub for later).
- No changes to existing admin tables, shop logic, or other pages.

---

## Risks / behavior preserved

- `/admin/login` still works (redirect), so any bookmarks survive.
- Until role table exists, `isAdmin` is `false` — so non-admin users won't accidentally see the admin menu, and existing admin (you) will temporarily lose the menu shortcut until the wireup SQL is run. The doc calls this out and gives a 30-second SQL to fix it.
- `ProtectedRoute` will block `/admin` for non-admins after wireup. Before wireup, it falls back to "any logged-in user" so you don't lock yourself out — controlled by a single boolean at the top of `App.tsx` documented in the wireup file.
