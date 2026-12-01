-- ============================================================
-- T-Invoice — database setup (fresh Supabase project)
--
-- 1. Supabase → Authentication → Users → "Add user": create the one
--    account the app signs in with (email + a long random password).
-- 2. Put that SAME email in the line marked  >>> YOUR EMAIL <<<  at
--    the bottom of this file.
-- 3. Supabase → SQL Editor → paste this whole file → Run.
--
-- Safe to re-run. Every table is locked to that one account (RLS);
-- the anon key alone can read nothing.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------
create table if not exists clients (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  name           text not null,
  contact_person text,
  phone          text,
  email          text,
  address        text,
  gst_number     text,
  pan_number     text,
  website        text,
  state_code     text,
  archived       boolean not null default false
);

create table if not exists services (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null,
  description text,
  rate        numeric not null
);

create table if not exists retainers (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  client_id         uuid not null references clients(id) on delete cascade,
  name              text not null,
  amount            numeric not null,
  start_date        date not null,
  end_date          date,
  is_active         boolean default true,
  next_invoice_date date,
  generation_day    integer check (generation_day between 1 and 31)
);

create table if not exists invoices (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  invoice_number    text not null constraint invoices_invoice_number_unique unique,
  date              date not null,
  due_date          date,
  client_id         uuid not null references clients(id) on delete restrict,
  retainer_id       uuid references retainers(id) on delete set null,
  subtotal          numeric not null,
  gst_total         numeric not null,
  grand_total       numeric not null,
  amount_paid       numeric not null default 0,
  paid_at           date,
  status            text default 'draft'
                    constraint invoices_status_check check (status in ('draft', 'sent', 'paid', 'overdue', 'cancelled')),
  type              text default 'one-time' check (type in ('one-time', 'retainer')),
  payment_terms     text,
  gst_type          text default 'cgst_sgst' check (gst_type in ('cgst_sgst', 'igst')),
  gst_rate          numeric,
  settings_snapshot jsonb,
  cancelled_at      timestamptz,
  cancel_reason     text
);
create index if not exists invoices_date_idx      on invoices (date desc);
create index if not exists invoices_client_id_idx on invoices (client_id);
create index if not exists invoices_status_idx    on invoices (status);

create table if not exists invoice_items (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references invoices(id) on delete cascade,
  service_name text not null,
  quantity     numeric not null,
  rate         numeric not null,
  amount       numeric not null
);
create index if not exists invoice_items_invoice_id_idx on invoice_items (invoice_id);

create table if not exists payments (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  invoice_id  uuid not null references invoices(id) on delete cascade,
  date        date not null default current_date,
  amount      numeric(14, 2) not null check (amount > 0),
  method      text,
  reference   text,
  note        text
);
create index if not exists payments_invoice_id_idx on payments (invoice_id);

create table if not exists expenses (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz default now(),
  date           date not null,
  category       text not null,
  description    text,
  amount         numeric not null,
  payment_method text
);

-- One row: your business details, bank, branding and invoice preferences.
create table if not exists settings (
  id                     uuid primary key default gen_random_uuid(),
  company_name           text,
  contact_email          text,
  contact_phone          text,
  website                text,
  address                text,
  bank_name              text,
  account_name           text,
  account_number         text,
  ifsc                   text,
  branch_name            text,
  signature_url          text,
  logo_url               text,
  upi_id                 text,
  upi_qr_url             text,
  gst_enabled            boolean default true,
  gst_rate               numeric default 18,
  state_code             text default '',
  gst_number             text,
  pan_number             text,
  hsn_code               text,
  terms_conditions       text,
  show_stamps            boolean default true,
  default_payment_terms  text,
  invoice_style          jsonb,
  invoice_prefix         text    default 'INV-',
  invoice_include_fy     boolean default false,
  invoice_number_padding integer default 3,
  invoice_next_number    integer default 1
);
insert into settings (company_name)
select null where not exists (select 1 from settings);

-- Login brute-force throttle (used by /api/auth/login before sign-in).
create table if not exists auth_throttle (
  ip           text primary key,
  fail_count   integer     not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);

-- The one account allowed to use the data.
create table if not exists app_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 2. Access control
-- ------------------------------------------------------------
create or replace function is_app_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where user_id = auth.uid());
$$;

create or replace function require_app_user()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_user() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function is_app_user()      from public, anon;
revoke execute on function require_app_user() from public, anon;
grant  execute on function is_app_user()      to authenticated;
grant  execute on function require_app_user() to authenticated;

alter table auth_throttle enable row level security;  -- no policies: functions only
alter table app_users     enable row level security;  -- no policies: not readable via the API

do $$
declare t text;
begin
  foreach t in array array['clients','services','retainers','invoices','invoice_items','payments','expenses','settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "app user full access" on %I', t);
    execute format(
      'create policy "app user full access" on %I for all to authenticated using (is_app_user()) with check (is_app_user())', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 3. Invoice status is derived from payments
-- ------------------------------------------------------------
create or replace function invoices_derive_status()
returns trigger language plpgsql as $$
begin
  new.amount_paid := round(coalesce(new.amount_paid, 0), 2);
  if new.status = 'overdue' then new.status := 'sent'; end if;   -- overdue is computed from due_date
  if new.status in ('draft', 'cancelled') then
    if new.status = 'draft' then new.paid_at := null; end if;
    return new;
  end if;
  if new.grand_total > 0 and new.amount_paid >= new.grand_total - 0.005 then
    new.status := 'paid';
  else
    new.status := 'sent';
    new.paid_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_derive_status on invoices;
create trigger invoices_derive_status
  before insert or update on invoices
  for each row execute function invoices_derive_status();

create or replace function sync_invoice_payments(p_invoice uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update invoices i
     set amount_paid = coalesce(s.total, 0),
         paid_at     = s.last_date
    from (select sum(amount) as total, max(date) as last_date from payments where invoice_id = p_invoice) s
   where i.id = p_invoice;
end;
$$;
revoke execute on function sync_invoice_payments(uuid) from public, anon, authenticated;

create or replace function payments_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform sync_invoice_payments(old.invoice_id); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform sync_invoice_payments(new.invoice_id); end if;
  return null;
end;
$$;

drop trigger if exists payments_after_change on payments;
create trigger payments_after_change
  after insert or update or delete on payments
  for each row execute function payments_after_change();

-- ------------------------------------------------------------
-- 4. Invoice numbering  (e.g. INV-001, or INV-26-27/001 with financial year)
-- ------------------------------------------------------------
create or replace function invoice_series_head(s settings, p_date date)
returns text language plpgsql immutable as $$
declare fy integer;
begin
  if not coalesce(s.invoice_include_fy, false) then
    return coalesce(s.invoice_prefix, 'INV-');
  end if;
  fy := case when extract(month from p_date) >= 4 then extract(year from p_date)::int else extract(year from p_date)::int - 1 end;
  return coalesce(s.invoice_prefix, 'INV-') || lpad((fy % 100)::text, 2, '0') || '-' || lpad(((fy + 1) % 100)::text, 2, '0') || '/';
end;
$$;

create or replace function allocate_invoice_number(p_date date default current_date)
returns text language plpgsql security definer set search_path = public as $$
declare
  s settings%rowtype; n integer; pad integer; head text; max_seq bigint; result text;
begin
  perform require_app_user();
  select * into s from settings limit 1 for update;
  if not found then
    return 'INV-' || to_char(p_date, 'YYYYMMDD') || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
  end if;
  n    := coalesce(s.invoice_next_number, 1);
  pad  := greatest(coalesce(s.invoice_number_padding, 3), 1);
  head := invoice_series_head(s, p_date);

  select max((substring(invoice_number from char_length(head) + 1))::bigint) into max_seq
    from invoices
   where invoice_number like head || '%'
     and substring(invoice_number from char_length(head) + 1) ~ '^[0-9]+$';
  if max_seq is not null then n := greatest(n, max_seq + 1); end if;

  loop
    -- lpad never truncates here: width is at least the number's own length
    result := head || lpad(n::text, greatest(pad, char_length(n::text)), '0');
    exit when not exists (select 1 from invoices where invoice_number = result);
    n := n + 1;
  end loop;

  update settings set invoice_next_number = n + 1 where id = s.id;
  return result;
end;
$$;

create or replace function invoice_series_status(p_date date default current_date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s settings%rowtype; n integer; pad integer; head text; max_seq bigint; last_no text; result text;
begin
  perform require_app_user();
  select * into s from settings limit 1;
  if not found then return null; end if;
  n    := coalesce(s.invoice_next_number, 1);
  pad  := greatest(coalesce(s.invoice_number_padding, 3), 1);
  head := invoice_series_head(s, p_date);

  select max((substring(invoice_number from char_length(head) + 1))::bigint) into max_seq
    from invoices
   where invoice_number like head || '%'
     and substring(invoice_number from char_length(head) + 1) ~ '^[0-9]+$';
  if max_seq is not null then
    select invoice_number into last_no
      from invoices
     where invoice_number like head || '%'
       and substring(invoice_number from char_length(head) + 1) ~ '^[0-9]+$'
       and (substring(invoice_number from char_length(head) + 1))::bigint = max_seq
     limit 1;
    n := greatest(n, max_seq + 1);
  end if;

  loop
    result := head || lpad(n::text, greatest(pad, char_length(n::text)), '0');
    exit when not exists (select 1 from invoices where invoice_number = result);
    n := n + 1;
  end loop;

  return jsonb_build_object('next', result, 'next_seq', n, 'head', head, 'last', last_no,
                            'last_seq', max_seq, 'counter', coalesce(s.invoice_next_number, 1), 'padding', pad);
end;
$$;

-- Creates an invoice and its lines in one transaction (number allocated atomically).
create or replace function create_invoice_with_items(p_invoice jsonb, p_items jsonb, p_invoice_number text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_number text;
begin
  perform require_app_user();
  v_number := coalesce(nullif(btrim(coalesce(p_invoice_number, '')), ''),
                       allocate_invoice_number((p_invoice->>'date')::date));

  insert into invoices (
    invoice_number, date, due_date, client_id, retainer_id, subtotal, gst_total, grand_total,
    status, type, gst_type, gst_rate, payment_terms, settings_snapshot
  ) values (
    v_number,
    (p_invoice->>'date')::date,
    nullif(p_invoice->>'due_date', '')::date,
    (p_invoice->>'client_id')::uuid,
    nullif(p_invoice->>'retainer_id', '')::uuid,
    round((p_invoice->>'subtotal')::numeric, 2),
    round((p_invoice->>'gst_total')::numeric, 2),
    round((p_invoice->>'grand_total')::numeric, 2),
    coalesce(p_invoice->>'status', 'draft'),
    coalesce(p_invoice->>'type', 'one-time'),
    coalesce(p_invoice->>'gst_type', 'cgst_sgst'),
    nullif(p_invoice->>'gst_rate', '')::numeric,
    nullif(p_invoice->>'payment_terms', ''),
    case when p_invoice ? 'settings_snapshot' and jsonb_typeof(p_invoice->'settings_snapshot') <> 'null'
         then p_invoice->'settings_snapshot' end
  )
  returning id into v_id;

  insert into invoice_items (invoice_id, service_name, quantity, rate, amount)
  select v_id, x.service_name, x.quantity, round(x.rate, 2), round(x.amount, 2)
    from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb))
         as x(service_name text, quantity numeric, rate numeric, amount numeric);

  return v_id;
end;
$$;

revoke execute on function invoice_series_head(settings, date)              from public, anon;
revoke execute on function allocate_invoice_number(date)                    from public, anon;
revoke execute on function invoice_series_status(date)                      from public, anon;
revoke execute on function create_invoice_with_items(jsonb, jsonb, text)    from public, anon;
grant  execute on function invoice_series_head(settings, date)              to authenticated;
grant  execute on function allocate_invoice_number(date)                    to authenticated;
grant  execute on function invoice_series_status(date)                      to authenticated;
grant  execute on function create_invoice_with_items(jsonb, jsonb, text)    to authenticated;

-- ------------------------------------------------------------
-- 5. Login throttle: 8 wrong passcodes per address → 15 min lock;
--    40 failures across all addresses → 15 min lock for everyone.
-- ------------------------------------------------------------
create or replace function login_is_locked(p_ip text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r auth_throttle%rowtype; global_fails integer;
begin
  select coalesce(sum(fail_count), 0) into global_fails
    from auth_throttle where window_start > now() - interval '15 minutes';
  if global_fails >= 40 then return true; end if;
  select * into r from auth_throttle where ip = p_ip;
  if not found then return false; end if;
  return r.locked_until is not null and r.locked_until > now();
end;
$$;

create or replace function record_login_result(p_ip text, p_success boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r auth_throttle%rowtype;
begin
  if p_success then
    if not is_app_user() then return; end if;  -- only a real sign-in clears a lockout
    delete from auth_throttle where ip = p_ip;
    return;
  end if;
  select * into r from auth_throttle where ip = p_ip for update;
  if not found then
    insert into auth_throttle (ip, fail_count, window_start) values (p_ip, 1, now());
    return;
  end if;
  if r.window_start < now() - interval '15 minutes' then
    update auth_throttle set fail_count = 1, window_start = now(), locked_until = null where ip = p_ip;
    return;
  end if;
  update auth_throttle
     set fail_count   = r.fail_count + 1,
         locked_until = case when r.fail_count + 1 >= 8 then now() + interval '15 minutes' else locked_until end
   where ip = p_ip;
end;
$$;

grant execute on function login_is_locked(text)              to anon, authenticated;
grant execute on function record_login_result(text, boolean) to anon, authenticated;

-- ------------------------------------------------------------
-- 6. Branding uploads (logo, seal, UPI QR): public read, app user writes,
--    small PNG/JPEG/WebP only.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "branding public read" on storage.objects;
drop policy if exists "branding auth insert" on storage.objects;
drop policy if exists "branding auth update" on storage.objects;
drop policy if exists "branding auth delete" on storage.objects;
create policy "branding public read" on storage.objects for select using (bucket_id = 'branding');
create policy "branding auth insert" on storage.objects for insert to authenticated with check (bucket_id = 'branding' and is_app_user());
create policy "branding auth update" on storage.objects for update to authenticated using (bucket_id = 'branding' and is_app_user());
create policy "branding auth delete" on storage.objects for delete to authenticated using (bucket_id = 'branding' and is_app_user());

-- ------------------------------------------------------------
-- 7. Your account  >>> YOUR EMAIL <<<
--    Must match the user you created in step 1 and SUPABASE_AUTH_EMAIL.
-- ------------------------------------------------------------
insert into app_users (user_id)
select id from auth.users where lower(email) = lower('you@example.com')
on conflict do nothing;

do $$
begin
  if not exists (select 1 from app_users) then
    raise exception 'No app user yet: create the user in Authentication → Users, put its email in section 7 above, and run this file again.';
  end if;
end $$;
