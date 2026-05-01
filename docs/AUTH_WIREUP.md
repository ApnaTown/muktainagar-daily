# Auth Wireup Guide

This project ships a complete frontend auth system (sign in / sign up / forgot password / role-based admin access). The pieces below are what you (the human) need to set up on the backend so the frontend behaves correctly.

---

## 1. Enable Lovable Cloud

If you haven't yet, enable Lovable Cloud — that gives you the auth, database, and RPC capabilities the frontend already calls.

---

## 2. Create the role system (SQL)

Run this **once** in the Cloud SQL editor. It follows the secure user-roles pattern (roles in a separate table + a `SECURITY DEFINER` function so RLS policies never recurse).

```sql
-- 1. Role enum
create type public.app_role as enum ('admin', 'user');

-- 2. user_roles table
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;

-- 3. Security-definer role checker (avoids RLS recursion)
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

-- 4. RLS policies
create policy "Users can read their own roles"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid());

create policy "Admins can manage all roles"
  on public.user_roles for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- 5. Auto-assign 'user' role on signup
create or replace function public.handle_new_user_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_assign_role on auth.users;
create trigger on_auth_user_created_assign_role
  after insert on auth.users
  for each row execute function public.handle_new_user_role();
```

---

## 3. Promote yourself to admin

Replace the email with yours, then run:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com'
on conflict do nothing;
```

---

## 4. Lock down `/admin` to admins only

Open `src/hooks/useAuth.tsx` and flip:

```ts
const FALLBACK_ALLOW_ANY_USER_AS_ADMIN = false;
```

Why this exists: until step 2 is run, the `has_role` RPC doesn't exist and would lock you out of `/admin`. The fallback keeps the door open during setup. Once you've granted yourself the admin role (step 3), set this to `false`.

---

## 5. Auth settings checklist (Cloud → Users → Auth Settings)

- **Site URL**: set to your production URL (e.g. `https://yourapp.lovable.app`).
- **Redirect URLs**: add `https://yourapp.lovable.app/reset-password` and `http://localhost:8080/reset-password`.
- **Confirm email**: for faster local testing you can disable email confirmation. Re-enable for production.
- **Password HIBP check**: turn on (Cloud → Users → Auth Settings → Email → Password HIBP Check) to block leaked passwords.

---

## 6. (Optional) Google sign-in

The frontend doesn't render a Google button yet. To add one:

1. Cloud → Users → Auth Settings → Providers → enable Google.
2. In `src/pages/Auth.tsx`, add a button that calls:
   ```ts
   await supabase.auth.signInWithOAuth({
     provider: 'google',
     options: { redirectTo: `${window.location.origin}/` },
   });
   ```

---

## 7. What the frontend already does for you

- `useAuth()` exposes `user`, `session`, `role`, `isAdmin`, plus `signIn / signUp / resetPassword / updatePassword / signOut`.
- `/auth` — unified sign in / sign up / forgot password page.
- `/reset-password` — landing page for the email reset link.
- `/admin/login` — redirects to `/auth` (legacy URLs keep working).
- `/admin` — `ProtectedRoute` requires `isAdmin`; non-admins are bounced back to `/` with a toast.
- `UserMenuDrawer` shows the **Admin Dashboard** row only for admins.

After the SQL above is run and `FALLBACK_ALLOW_ANY_USER_AS_ADMIN` is `false`, the role gate is fully enforced both in UI and (via RLS) in the database.
