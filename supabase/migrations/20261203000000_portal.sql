-- =====================================================================
-- Blackline portal: schema, row level security, storage, seed.
--
-- Run ONCE in the Supabase SQL Editor for the `blackline` project.
-- It is one transaction: if any statement fails, nothing is applied.
--
-- Access model (enforced here, in the database, not in the interface):
--   owner   sees and manages every client and all revenue
--   coach   sees and manages only rows where the client's coach_id is them
--   client  sees only their own data, and never the coach's private notes
-- Roles are assigned by the database from `staff_allowlist` and `clients`,
-- never from anything a user can type or edit.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. A private schema for access helpers (not reachable through the API)
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- Who is an admin. The only source of the owner and coach roles.
create table public.staff_allowlist (
  email        text primary key check (email = lower(email)),
  role         text not null check (role in ('owner', 'coach')),
  display_name text not null,
  created_at   timestamptz not null default now()
);

-- One row per signed-in person, created by trigger on their first invite.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         text not null check (role in ('owner', 'coach', 'client')),
  display_name text not null,
  email        text not null,
  coach_id     uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint profiles_coach_only_for_clients check (coach_id is null or role = 'client')
);
create index profiles_coach_id_idx on public.profiles (coach_id);

create table public.clients (
  id                  uuid primary key default gen_random_uuid(),
  profile_id          uuid unique references public.profiles (id) on delete set null,
  coach_id            uuid references public.profiles (id) on delete restrict,
  -- Seed only: the coach's email until that admin signs in for the first time.
  pending_coach_email text,
  full_name           text not null check (length(trim(full_name)) > 0),
  email               text,
  phone               text,
  status              text not null default 'lead'
                      check (status in ('lead', 'onboarding', 'active', 'paused', 'ended')),
  start_date          date,
  plan_type           text check (plan_type in ('monthly_subscription', 'session_pack', 'per_session')),
  notes               text,
  glide_username      text,
  checkin_day         smallint not null default 0 check (checkin_day between 0 and 6), -- 0 = Sunday
  stripe_customer_id  text unique,
  invited_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create unique index clients_email_key on public.clients (lower(email)) where email is not null;
create index clients_coach_id_idx on public.clients (coach_id);
create index clients_status_idx on public.clients (status);

-- Dated coach notes. Private to the admin who wrote them (and the owner).
create table public.client_notes (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id) on delete cascade,
  author_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_notes_client_idx on public.client_notes (client_id, created_at desc);

-- What a client pays. Amounts live here and nowhere else (server-authoritative).
create table public.plans (
  id                         uuid primary key default gen_random_uuid(),
  client_id                  uuid not null references public.clients (id) on delete cascade,
  type                       text not null
                             check (type in ('monthly_subscription', 'session_pack', 'per_session')),
  amount_cents               integer check (amount_cents is null or amount_cents >= 0),
  currency                   text not null default 'usd',
  billing_interval           text check (billing_interval in ('week', 'month', 'year')),
  sessions_included          integer check (sessions_included is null or sessions_included > 0),
  sessions_remaining         integer check (sessions_remaining is null or sessions_remaining >= 0),
  -- Moving off Trainerize: the day the first Stripe charge should land.
  first_charge_date          date,
  status                     text not null default 'draft'
                             check (status in ('draft', 'pending', 'active', 'past_due', 'canceled', 'ended')),
  stripe_product_id          text,
  stripe_price_id            text,
  stripe_subscription_id     text unique,
  stripe_checkout_session_id text,
  current_period_end         timestamptz,
  cancel_at_period_end       boolean not null default false,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint plans_subscription_has_interval
    check (type <> 'monthly_subscription' or billing_interval is not null)
);
-- A client has at most one current plan.
create unique index plans_one_current_per_client on public.plans (client_id)
  where status in ('draft', 'pending', 'active', 'past_due');
create index plans_client_idx on public.plans (client_id);

-- Reusable plan presets. Each admin has their own.
create table public.plan_templates (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name              text not null check (length(trim(name)) > 0),
  type              text not null
                    check (type in ('monthly_subscription', 'session_pack', 'per_session')),
  amount_cents      integer check (amount_cents is null or amount_cents >= 0),
  billing_interval  text check (billing_interval in ('week', 'month', 'year')),
  sessions_included integer check (sessions_included is null or sessions_included > 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- The service agreement, versioned. A published version can never be edited.
create table public.contract_versions (
  id           uuid primary key default gen_random_uuid(),
  version      integer not null unique,
  title        text not null default 'Client agreement',
  body         text not null,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.intake_questions (
  id         uuid primary key default gen_random_uuid(),
  prompt     text not null check (length(trim(prompt)) > 0),
  help_text  text,
  kind       text not null default 'long_text'
             check (kind in ('short_text', 'long_text', 'number', 'yes_no', 'single_choice', 'date')),
  options    jsonb not null default '[]'::jsonb,
  required   boolean not null default true,
  position   integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per client. Written only by the server (never from the browser),
-- so the signature time and IP cannot be forged.
create table public.onboarding (
  client_id            uuid primary key references public.clients (id) on delete cascade,
  step                 text not null default 'welcome'
                       check (step in ('welcome', 'intake', 'contract', 'payment', 'done')),
  intake_answers       jsonb not null default '[]'::jsonb,
  intake_submitted_at  timestamptz,
  contract_version_id  uuid references public.contract_versions (id) on delete restrict,
  contract_version     integer,
  signed_name          text,
  signed_at            timestamptz,
  signed_ip            inet,
  signed_user_agent    text,
  payment_completed_at timestamptz,
  completed_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- A mirror of Stripe charges and invoices. Written only by the server and
-- the Stripe webhook. coach_id is the coach at the time of the charge.
create table public.payments (
  id                         uuid primary key default gen_random_uuid(),
  client_id                  uuid not null references public.clients (id) on delete cascade,
  coach_id                   uuid references public.profiles (id) on delete set null,
  plan_id                    uuid references public.plans (id) on delete set null,
  kind                       text not null check (kind in ('subscription', 'one_time')),
  description                text,
  amount_cents               integer not null check (amount_cents >= 0),
  currency                   text not null default 'usd',
  status                     text not null default 'pending'
                             check (status in ('pending', 'paid', 'failed', 'refunded', 'void')),
  failure_reason             text,
  stripe_checkout_session_id text unique,
  stripe_invoice_id          text unique,
  stripe_payment_intent_id   text,
  stripe_charge_id           text,
  hosted_invoice_url         text,
  receipt_url                text,
  period_start               timestamptz,
  period_end                 timestamptz,
  paid_at                    timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index payments_client_idx on public.payments (client_id, created_at desc);
create index payments_coach_idx on public.payments (coach_id, created_at desc);
create index payments_status_idx on public.payments (status);

-- Webhook idempotency. Server only.
create table public.stripe_events (
  id           text primary key,
  type         text not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz
);

-- Lab markers the admins use, with default reference ranges. Editable.
create table public.marker_catalog (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) > 0),
  unit           text,
  reference_low  numeric,
  reference_high numeric,
  category       text,
  position       integer not null default 0,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint marker_catalog_range check (
    reference_low is null or reference_high is null or reference_low <= reference_high
  )
);
create unique index marker_catalog_name_key on public.marker_catalog (lower(name));

create table public.lab_reports (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete cascade,
  report_date date not null,
  lab_name    text,
  file_path   text,           -- object in the private `lab-files` bucket
  file_name   text,
  coach_note  text,           -- overall note for the report, shown to the client
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index lab_reports_client_idx on public.lab_reports (client_id, report_date desc);

create table public.lab_markers (
  id             uuid primary key default gen_random_uuid(),
  report_id      uuid not null references public.lab_reports (id) on delete cascade,
  client_id      uuid not null references public.clients (id) on delete cascade, -- set from the report by trigger
  catalog_id     uuid references public.marker_catalog (id) on delete set null,
  marker         text not null check (length(trim(marker)) > 0),
  value          numeric not null,
  unit           text,
  reference_low  numeric,
  reference_high numeric,
  coach_note     text,
  position       integer not null default 0,
  flag           text generated always as (
                   case
                     when reference_low is null and reference_high is null then null
                     when reference_low is not null and value < reference_low then 'below'
                     when reference_high is not null and value > reference_high then 'above'
                     else 'in_range'
                   end
                 ) stored,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint lab_markers_range check (
    reference_low is null or reference_high is null or reference_low <= reference_high
  )
);
create unique index lab_markers_report_marker_key on public.lab_markers (report_id, lower(marker));
create index lab_markers_client_marker_idx on public.lab_markers (client_id, lower(marker));

create table public.goals (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id) on delete cascade,
  title         text not null check (length(trim(title)) > 0),
  description   text,
  unit          text,
  start_value   numeric,
  target_value  numeric,
  current_value numeric,
  due_date      date,
  status        text not null default 'active'
                check (status in ('active', 'achieved', 'paused', 'dropped')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index goals_client_idx on public.goals (client_id, status);

create table public.checkins (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients (id) on delete cascade,
  week_start   date not null,                 -- the Monday of the week being reported
  weight       numeric(5, 1) check (weight is null or weight > 0),          -- pounds
  sleep_hours  numeric(3, 1) check (sleep_hours is null or sleep_hours between 0 and 24),
  energy       smallint check (energy is null or energy between 1 and 10),
  stress       smallint check (stress is null or stress between 1 and 10),
  adherence    smallint check (adherence is null or adherence between 1 and 10),
  notes        text,
  photo_paths  text[] not null default '{}'   -- objects in the private `checkin-photos` bucket
               check (cardinality(photo_paths) <= 3),
  coach_reply  text,
  replied_at   timestamptz,
  reviewed_at  timestamptz,
  reviewed_by  uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (client_id, week_start)
);
create index checkins_review_queue_idx on public.checkins (submitted_at) where reviewed_at is null;

-- A structured plan (content: days -> meals -> foods and macros) or an
-- uploaded PDF. Templates have no client and belong to the admin who made them.
create table public.meal_plans (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid references public.clients (id) on delete cascade,
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  is_template boolean not null default false,
  title       text not null check (length(trim(title)) > 0),
  kind        text not null default 'structured' check (kind in ('structured', 'pdf')),
  content     jsonb not null default '{"days": []}'::jsonb,
  pdf_path    text,           -- object in the private `documents` bucket, under meal-plans/<client_id>/
  pdf_name    text,
  coach_note  text,
  status      text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint meal_plans_template_has_no_client check (is_template = (client_id is null))
);
create index meal_plans_client_idx on public.meal_plans (client_id, status);
create index meal_plans_owner_templates_idx on public.meal_plans (owner_id) where is_template;

-- One row per protocol item.
create table public.protocols (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id) on delete cascade,
  kind       text not null check (kind in ('supplement', 'lifestyle')),
  name       text not null check (length(trim(name)) > 0),
  dose       text,
  timing     text,
  notes      text,
  position   integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index protocols_client_idx on public.protocols (client_id, kind, position);

-- Shared files. An admin's "all clients" means all of THEIR clients; the
-- owner's "all clients" means every client in the practice.
create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (length(trim(title)) > 0),
  description text,
  file_path   text not null unique,  -- object in the private `documents` bucket, under library/<owner_id>/
  file_name   text,
  mime_type   text,
  size_bytes  bigint,
  visibility  text not null default 'specific' check (visibility in ('all_clients', 'specific')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index documents_owner_idx on public.documents (owner_id);

create table public.document_clients (
  document_id uuid not null references public.documents (id) on delete cascade,
  client_id   uuid not null references public.clients (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (document_id, client_id)
);
create index document_clients_client_idx on public.document_clients (client_id);

-- Who viewed or changed lab and check-in data. Append-only. No foreign keys
-- on purpose: the record must outlive the rows it describes. Never holds a
-- health value, only what was touched, by whom, and when.
create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor_role text,
  action     text not null check (action in ('view', 'download', 'create', 'update', 'delete')),
  entity     text not null check (entity in (
               'lab_report', 'lab_marker', 'lab_file', 'checkin', 'checkin_photo'
             )),
  entity_id  uuid,
  client_id  uuid,
  meta       jsonb not null default '{}'::jsonb
);
create index audit_log_client_idx on public.audit_log (client_id, at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, at desc);

-- ---------------------------------------------------------------------
-- 3. Access helpers. SECURITY DEFINER so policies can ask "who is this"
--    without recursing into the tables they protect.
-- ---------------------------------------------------------------------

create function private.user_role() returns text
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.user_role() = 'owner', false)
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.user_role() in ('owner', 'coach'), false)
$$;

-- The signed-in client's own client row, or null for anyone else.
create function private.my_client_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select c.id
  from public.clients c
  join public.profiles p on p.id = c.profile_id
  where c.profile_id = (select auth.uid()) and p.role = 'client'
$$;

create function private.is_my_client(cid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select cid is not null and cid = private.my_client_id()
$$;

-- The coach scope: the owner reaches every client, a coach only their own.
create function private.can_access_client(cid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.clients c
    join public.profiles p on p.id = (select auth.uid())
    where c.id = cid
      and (p.role = 'owner' or (p.role = 'coach' and c.coach_id = p.id))
  )
$$;

create function private.can_manage_document(doc_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = doc_id
      and (private.is_owner() or (private.is_staff() and d.owner_id = (select auth.uid())))
  )
$$;

create function private.client_can_see_document(doc_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.documents d
    join public.clients c on c.id = private.my_client_id()
    where d.id = doc_id
      and (
        (
          d.visibility = 'all_clients'
          and (
            d.owner_id = c.coach_id
            or exists (select 1 from public.profiles o where o.id = d.owner_id and o.role = 'owner')
          )
        )
        or exists (
          select 1 from public.document_clients dc
          where dc.document_id = d.id and dc.client_id = c.id
        )
      )
  )
$$;

create function private.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = ''
as $$
begin
  return t::uuid;
exception when others then
  return null;
end
$$;

-- Storage: may the signed-in person read this object in the `documents` bucket?
create function private.can_read_document_object(obj text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case split_part(obj, '/', 1)
    when 'library' then
      private.is_owner()
      or (private.is_staff() and split_part(obj, '/', 2) = (select auth.uid())::text)
      or exists (
        select 1 from public.documents d
        where d.file_path = obj and private.client_can_see_document(d.id)
      )
    when 'meal-plans' then
      private.can_access_client(private.try_uuid(split_part(obj, '/', 2)))
      or exists (
        select 1 from public.meal_plans m
        where m.pdf_path = obj and m.status = 'active' and private.is_my_client(m.client_id)
      )
    else false
  end
$$;

-- Storage: may the signed-in person add, replace or remove this object?
create function private.can_write_document_object(obj text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case split_part(obj, '/', 1)
    when 'library' then
      private.is_staff() and split_part(obj, '/', 2) = (select auth.uid())::text
    when 'meal-plans' then
      private.can_access_client(private.try_uuid(split_part(obj, '/', 2)))
    else false
  end
$$;

-- ---------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'clients', 'client_notes', 'plans', 'plan_templates', 'contract_versions',
    'intake_questions', 'onboarding', 'payments', 'marker_catalog', 'lab_reports',
    'lab_markers', 'goals', 'checkins', 'meal_plans', 'protocols', 'documents'
  ] loop
    execute format(
      'create trigger touch_updated_at before update on public.%I
         for each row execute function private.touch_updated_at()', t);
  end loop;
end
$$;

-- First invite: create the profile. Admins come from staff_allowlist, clients
-- from a clients row with the same email. Anyone else gets no profile, and
-- with no profile every policy below denies them.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_email  text := lower(new.email);
  v_staff  public.staff_allowlist%rowtype;
  v_client public.clients%rowtype;
begin
  if v_email is null then
    return new;
  end if;

  select * into v_staff from public.staff_allowlist s where s.email = v_email;
  if found then
    insert into public.profiles (id, role, display_name, email)
    values (new.id, v_staff.role, v_staff.display_name, v_email)
    on conflict (id) do nothing;

    update public.clients
       set coach_id = new.id, pending_coach_email = null
     where coach_id is null and lower(pending_coach_email) = v_email;
    return new;
  end if;

  select * into v_client
    from public.clients c
   where lower(c.email) = v_email and c.profile_id is null;
  if found then
    insert into public.profiles (id, role, display_name, email, coach_id)
    values (new.id, 'client', v_client.full_name, v_email, v_client.coach_id)
    on conflict (id) do nothing;

    update public.clients
       set profile_id = new.id, invited_at = coalesce(invited_at, now())
     where id = v_client.id;

    insert into public.onboarding (client_id) values (v_client.id)
    on conflict (client_id) do nothing;
  end if;

  return new;
exception when others then
  -- Never block the auth system. A user without a profile has no access.
  raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  return new;
end
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- clients: a coach can only create clients for themselves and can never
-- reassign one. The login link and the Stripe customer are server-managed.
create function private.clients_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r text := private.user_role();
begin
  new.email := nullif(lower(trim(new.email)), '');

  if r = 'coach' then
    if tg_op = 'INSERT' then
      new.coach_id := (select auth.uid());
    elsif new.coach_id is distinct from old.coach_id then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
  end if;

  if r is not null then
    if tg_op = 'INSERT' then
      new.profile_id := null;
      new.stripe_customer_id := null;
      new.pending_coach_email := null;
    else
      new.profile_id := old.profile_id;
      new.stripe_customer_id := old.stripe_customer_id;
      new.pending_coach_email := old.pending_coach_email;
      if old.profile_id is not null and new.email is distinct from old.email then
        raise exception 'This client already has a login. Their email cannot be changed here.';
      end if;
    end if;
  end if;

  if new.coach_id is not null and not exists (
    select 1 from public.profiles p where p.id = new.coach_id and p.role in ('owner', 'coach')
  ) then
    raise exception 'coach_id must be an admin.';
  end if;

  return new;
end
$$;

create trigger clients_guard
  before insert or update on public.clients
  for each row execute function private.clients_guard();

-- Keep the client's profile pointing at their current coach.
create function private.clients_sync_profile_coach() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.profile_id is not null then
    update public.profiles set coach_id = new.coach_id
     where id = new.profile_id and coach_id is distinct from new.coach_id;
  end if;
  return new;
end
$$;

create trigger clients_sync_profile_coach
  after update of coach_id, profile_id on public.clients
  for each row execute function private.clients_sync_profile_coach();

-- plans: from the browser an admin may set type, amount, interval, sessions
-- and the first charge date. Status and every Stripe id belong to the server
-- and the webhook. A plan that is live in Stripe cannot be re-priced here.
create function private.plans_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new; -- the server (service role) and the webhook
  end if;

  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.stripe_product_id := null;
    new.stripe_price_id := null;
    new.stripe_subscription_id := null;
    new.stripe_checkout_session_id := null;
    new.current_period_end := null;
    new.cancel_at_period_end := false;
  else
    new.client_id := old.client_id;
    new.status := old.status;
    new.stripe_product_id := old.stripe_product_id;
    new.stripe_price_id := old.stripe_price_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.stripe_checkout_session_id := old.stripe_checkout_session_id;
    new.current_period_end := old.current_period_end;
    new.cancel_at_period_end := old.cancel_at_period_end;
    if old.status <> 'draft' and (
      new.type is distinct from old.type
      or new.amount_cents is distinct from old.amount_cents
      or new.currency is distinct from old.currency
      or new.billing_interval is distinct from old.billing_interval
    ) then
      raise exception 'This plan is already in billing. Change it from the Billing tab.';
    end if;
  end if;
  return new;
end
$$;

create trigger plans_guard
  before insert or update on public.plans
  for each row execute function private.plans_guard();

create function private.plans_sync_client_plan_type() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('draft', 'pending', 'active', 'past_due') then
    update public.clients set plan_type = new.type
     where id = new.client_id and plan_type is distinct from new.type;
  end if;
  return new;
end
$$;

create trigger plans_sync_client_plan_type
  after insert or update of type, status on public.plans
  for each row execute function private.plans_sync_client_plan_type();

-- contract versions: numbered automatically, frozen once published.
create function private.contract_versions_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then
      raise exception 'A published contract version cannot be deleted.';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.version := coalesce((select max(v.version) from public.contract_versions v), 0) + 1;
    new.published_at := case when new.status = 'published' then now() else null end;
    return new;
  end if;

  if old.status = 'published' then
    raise exception 'A published contract version cannot be edited. Create a new version.';
  end if;
  new.version := old.version;
  new.published_at := case when new.status = 'published' then now() else null end;
  return new;
end
$$;

create trigger contract_versions_guard
  before insert or update or delete on public.contract_versions
  for each row execute function private.contract_versions_guard();

-- lab markers always belong to their report's client.
create function private.lab_markers_set_client() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.client_id := (select r.client_id from public.lab_reports r where r.id = new.report_id);
  return new;
end
$$;

create trigger lab_markers_set_client
  before insert or update on public.lab_markers
  for each row execute function private.lab_markers_set_client();

-- check-ins: a client can never write the coach's reply or the review stamp,
-- and cannot edit a check-in once it has been reviewed.
create function private.checkins_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r text := private.user_role();
begin
  if r = 'client' then
    if tg_op = 'INSERT' then
      new.coach_reply := null;
      new.replied_at := null;
      new.reviewed_at := null;
      new.reviewed_by := null;
      new.submitted_at := now();
    else
      if old.reviewed_at is not null then
        raise exception 'This check-in has been reviewed and can no longer be edited.';
      end if;
      new.client_id := old.client_id;
      new.week_start := old.week_start;
      new.coach_reply := old.coach_reply;
      new.replied_at := old.replied_at;
      new.reviewed_at := old.reviewed_at;
      new.reviewed_by := old.reviewed_by;
      new.submitted_at := old.submitted_at;
    end if;
  elsif r in ('owner', 'coach') and tg_op = 'UPDATE' then
    new.client_id := old.client_id;
    if new.coach_reply is distinct from old.coach_reply then
      new.replied_at := case when new.coach_reply is null then null else now() end;
    end if;
    if new.reviewed_at is not null and old.reviewed_at is null then
      new.reviewed_at := now();
      new.reviewed_by := (select auth.uid());
    end if;
  end if;
  return new;
end
$$;

create trigger checkins_guard
  before insert or update on public.checkins
  for each row execute function private.checkins_guard();

-- audit: every row is stamped by the database, so nobody can log as someone else.
create function private.audit_stamp() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.at := now();
  if (select auth.uid()) is not null then
    new.actor_id := (select auth.uid());
    new.actor_role := private.user_role();
  else
    new.actor_role := coalesce(new.actor_role, 'system');
  end if;
  return new;
end
$$;

create trigger audit_stamp
  before insert on public.audit_log
  for each row execute function private.audit_stamp();

-- audit: every change to lab and check-in rows is recorded automatically.
create function private.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id     uuid;
  v_client uuid;
begin
  if tg_op = 'DELETE' then
    v_id := old.id; v_client := old.client_id;
  else
    v_id := new.id; v_client := new.client_id;
  end if;

  insert into public.audit_log (action, entity, entity_id, client_id)
  values (
    case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'update' else 'delete' end,
    tg_argv[0], v_id, v_client
  );
  return null;
end
$$;

create trigger audit_lab_reports
  after insert or update or delete on public.lab_reports
  for each row execute function private.audit_row('lab_report');
create trigger audit_lab_markers
  after insert or update or delete on public.lab_markers
  for each row execute function private.audit_row('lab_marker');
create trigger audit_checkins
  after insert or update or delete on public.checkins
  for each row execute function private.audit_row('checkin');

-- ---------------------------------------------------------------------
-- 5. Row level security
-- ---------------------------------------------------------------------

alter table public.staff_allowlist   enable row level security;
alter table public.profiles          enable row level security;
alter table public.clients           enable row level security;
alter table public.client_notes      enable row level security;
alter table public.plans             enable row level security;
alter table public.plan_templates    enable row level security;
alter table public.contract_versions enable row level security;
alter table public.intake_questions  enable row level security;
alter table public.onboarding        enable row level security;
alter table public.payments          enable row level security;
alter table public.stripe_events     enable row level security;
alter table public.marker_catalog    enable row level security;
alter table public.lab_reports       enable row level security;
alter table public.lab_markers       enable row level security;
alter table public.goals             enable row level security;
alter table public.checkins          enable row level security;
alter table public.meal_plans        enable row level security;
alter table public.protocols         enable row level security;
alter table public.documents         enable row level security;
alter table public.document_clients  enable row level security;
alter table public.audit_log         enable row level security;

-- Grants decide which operations a signed-in person may attempt at all;
-- the policies below decide on which rows. Signed-out visitors get nothing.
revoke all on
  public.staff_allowlist, public.profiles, public.clients, public.client_notes, public.plans,
  public.plan_templates, public.contract_versions, public.intake_questions, public.onboarding,
  public.payments, public.stripe_events, public.marker_catalog, public.lab_reports,
  public.lab_markers, public.goals, public.checkins, public.meal_plans, public.protocols,
  public.documents, public.document_clients, public.audit_log
from anon, authenticated;

grant all on
  public.staff_allowlist, public.profiles, public.clients, public.client_notes, public.plans,
  public.plan_templates, public.contract_versions, public.intake_questions, public.onboarding,
  public.payments, public.stripe_events, public.marker_catalog, public.lab_reports,
  public.lab_markers, public.goals, public.checkins, public.meal_plans, public.protocols,
  public.documents, public.document_clients, public.audit_log
to service_role;

grant select, insert, update, delete on
  public.staff_allowlist, public.clients, public.client_notes, public.plans, public.plan_templates,
  public.contract_versions, public.intake_questions, public.marker_catalog, public.lab_reports,
  public.lab_markers, public.goals, public.checkins, public.meal_plans, public.protocols,
  public.documents, public.document_clients
to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.onboarding, public.payments to authenticated;
grant select, insert on public.audit_log to authenticated;
-- stripe_events: no grant and no policy. Server only.

-- staff_allowlist: the owner only.
create policy staff_allowlist_owner on public.staff_allowlist
  for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

-- profiles: yourself; a coach also sees their own clients; the owner sees all.
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_owner()
    or (private.is_staff() and coach_id = (select auth.uid()))
  );
create policy profiles_update_owner on public.profiles
  for update to authenticated
  using (private.is_owner()) with check (private.is_owner());

-- clients: admins only (a client reads their own record through my_client(),
-- which leaves out the coach's notes). A coach's rows are their own clients.
create policy clients_select on public.clients
  for select to authenticated
  using (private.is_owner() or (private.is_staff() and coach_id = (select auth.uid())));
create policy clients_insert on public.clients
  for insert to authenticated
  with check (private.is_owner() or (private.is_staff() and coach_id = (select auth.uid())));
create policy clients_update on public.clients
  for update to authenticated
  using (private.is_owner() or (private.is_staff() and coach_id = (select auth.uid())))
  with check (private.is_owner() or (private.is_staff() and coach_id = (select auth.uid())));
create policy clients_delete_owner on public.clients
  for delete to authenticated
  using (private.is_owner());

-- client_notes: within the coach scope, and only the author's own notes
-- (the owner sees all). Never visible to the client.
create policy client_notes_select on public.client_notes
  for select to authenticated
  using (
    private.can_access_client(client_id)
    and (author_id = (select auth.uid()) or private.is_owner())
  );
create policy client_notes_insert on public.client_notes
  for insert to authenticated
  with check (private.can_access_client(client_id) and author_id = (select auth.uid()));
create policy client_notes_update on public.client_notes
  for update to authenticated
  using (private.can_access_client(client_id) and author_id = (select auth.uid()))
  with check (private.can_access_client(client_id) and author_id = (select auth.uid()));
create policy client_notes_delete on public.client_notes
  for delete to authenticated
  using (
    private.can_access_client(client_id)
    and (author_id = (select auth.uid()) or private.is_owner())
  );

-- plans: admins within scope; the client reads their own. A plan that has
-- left draft can only be removed by the server (it may exist in Stripe).
create policy plans_staff_select on public.plans
  for select to authenticated using (private.can_access_client(client_id));
create policy plans_staff_insert on public.plans
  for insert to authenticated with check (private.can_access_client(client_id));
create policy plans_staff_update on public.plans
  for update to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy plans_staff_delete on public.plans
  for delete to authenticated
  using (private.can_access_client(client_id) and status = 'draft');
create policy plans_client_select on public.plans
  for select to authenticated using (private.is_my_client(client_id));

-- plan_templates: each admin's own (the owner sees all).
create policy plan_templates_staff on public.plan_templates
  for all to authenticated
  using (private.is_staff() and (owner_id = (select auth.uid()) or private.is_owner()))
  with check (private.is_staff() and (owner_id = (select auth.uid()) or private.is_owner()));

-- Practice settings: admins manage; clients read what onboarding shows them.
create policy contract_versions_staff on public.contract_versions
  for all to authenticated
  using (private.is_staff()) with check (private.is_staff());
create policy contract_versions_client_select on public.contract_versions
  for select to authenticated
  using (status = 'published' and private.user_role() = 'client');

create policy intake_questions_staff on public.intake_questions
  for all to authenticated
  using (private.is_staff()) with check (private.is_staff());
create policy intake_questions_client_select on public.intake_questions
  for select to authenticated
  using (active and private.user_role() = 'client');

create policy marker_catalog_staff on public.marker_catalog
  for all to authenticated
  using (private.is_staff()) with check (private.is_staff());

-- onboarding and payments: read-only from the browser.
create policy onboarding_select on public.onboarding
  for select to authenticated
  using (private.can_access_client(client_id) or private.is_my_client(client_id));

-- payments: revenue is scoped by the coach on the charge, not by the interface.
create policy payments_select on public.payments
  for select to authenticated
  using (
    private.is_owner()
    or (private.is_staff() and coach_id = (select auth.uid()))
    or private.is_my_client(client_id)
  );

-- Labs: admins within scope manage; the client reads their own.
create policy lab_reports_staff on public.lab_reports
  for all to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy lab_reports_client_select on public.lab_reports
  for select to authenticated using (private.is_my_client(client_id));

create policy lab_markers_staff on public.lab_markers
  for all to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy lab_markers_client_select on public.lab_markers
  for select to authenticated using (private.is_my_client(client_id));

-- Goals.
create policy goals_staff on public.goals
  for all to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy goals_client_select on public.goals
  for select to authenticated using (private.is_my_client(client_id));

-- Check-ins: the client submits and edits their own (until reviewed, see
-- checkins_guard); admins within scope read, reply and mark reviewed.
create policy checkins_staff on public.checkins
  for all to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy checkins_client_select on public.checkins
  for select to authenticated using (private.is_my_client(client_id));
create policy checkins_client_insert on public.checkins
  for insert to authenticated with check (private.is_my_client(client_id));
create policy checkins_client_update on public.checkins
  for update to authenticated
  using (private.is_my_client(client_id)) with check (private.is_my_client(client_id));

-- Meal plans: templates belong to the admin who made them; a client's plan
-- follows the coach scope; the client sees only their active plan.
create policy meal_plans_staff on public.meal_plans
  for all to authenticated
  using (
    (is_template and private.is_staff() and (owner_id = (select auth.uid()) or private.is_owner()))
    or (not is_template and private.can_access_client(client_id))
  )
  with check (
    (is_template and private.is_staff() and (owner_id = (select auth.uid()) or private.is_owner()))
    or (not is_template and private.can_access_client(client_id))
  );
create policy meal_plans_client_select on public.meal_plans
  for select to authenticated
  using (not is_template and status = 'active' and private.is_my_client(client_id));

-- Protocols: the client sees their active items.
create policy protocols_staff on public.protocols
  for all to authenticated
  using (private.can_access_client(client_id)) with check (private.can_access_client(client_id));
create policy protocols_client_select on public.protocols
  for select to authenticated using (active and private.is_my_client(client_id));

-- Documents: an admin manages what they uploaded (the owner manages all).
create policy documents_staff on public.documents
  for all to authenticated
  using (private.is_owner() or (private.is_staff() and owner_id = (select auth.uid())))
  with check (private.is_owner() or (private.is_staff() and owner_id = (select auth.uid())));
create policy documents_client_select on public.documents
  for select to authenticated using (private.client_can_see_document(id));

create policy document_clients_staff on public.document_clients
  for all to authenticated
  using (private.can_manage_document(document_id) and private.can_access_client(client_id))
  with check (private.can_manage_document(document_id) and private.can_access_client(client_id));
create policy document_clients_client_select on public.document_clients
  for select to authenticated using (private.is_my_client(client_id));

-- Audit log: only the owner reads it. Anyone may record their own view of
-- data they are allowed to see; changes are recorded by trigger. No policy
-- allows update or delete, so it is append-only.
create policy audit_log_owner_select on public.audit_log
  for select to authenticated using (private.is_owner());
create policy audit_log_insert_view on public.audit_log
  for insert to authenticated
  with check (
    action in ('view', 'download')
    and (private.can_access_client(client_id) or private.is_my_client(client_id))
  );

-- ---------------------------------------------------------------------
-- 6. What a client may read about themselves (no coach notes, no Stripe ids)
-- ---------------------------------------------------------------------
create function public.my_client()
returns table (
  id uuid, full_name text, email text, status text, start_date date, plan_type text,
  glide_username text, checkin_day smallint, coach_name text
)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.full_name, c.email, c.status, c.start_date, c.plan_type,
         c.glide_username, c.checkin_day, p.display_name
  from public.clients c
  left join public.profiles p on p.id = c.coach_id
  where c.id = private.my_client_id()
$$;
revoke all on function public.my_client() from public, anon;
grant execute on function public.my_client() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 7. Storage: three private buckets. Files are only ever served through
--    short-lived signed URLs, and only to people these policies allow.
--      lab-files       <client_id>/<file>
--      checkin-photos  <client_id>/<file>
--      documents       library/<admin_id>/<file>  and  meal-plans/<client_id>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('lab-files', 'lab-files', false, 20971520,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('checkin-photos', 'checkin-photos', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('documents', 'documents', false, 52428800,
    array['application/pdf', 'image/jpeg', 'image/png',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "portal lab-files admin" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'lab-files'
    and private.can_access_client(private.try_uuid((storage.foldername(name))[1]))
  )
  with check (
    bucket_id = 'lab-files'
    and private.can_access_client(private.try_uuid((storage.foldername(name))[1]))
  );
create policy "portal lab-files client read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lab-files'
    and private.is_my_client(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "portal checkin-photos admin read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'checkin-photos'
    and private.can_access_client(private.try_uuid((storage.foldername(name))[1]))
  );
create policy "portal checkin-photos client read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'checkin-photos'
    and private.is_my_client(private.try_uuid((storage.foldername(name))[1]))
  );
create policy "portal checkin-photos client upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'checkin-photos'
    and private.is_my_client(private.try_uuid((storage.foldername(name))[1]))
  );
create policy "portal checkin-photos client remove" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'checkin-photos'
    and private.is_my_client(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "portal documents read" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and private.can_read_document_object(name));
create policy "portal documents admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and private.can_write_document_object(name));
create policy "portal documents admin replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'documents' and private.can_write_document_object(name))
  with check (bucket_id = 'documents' and private.can_write_document_object(name));
create policy "portal documents admin remove" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (private.can_write_document_object(name) or private.is_owner())
  );

-- ---------------------------------------------------------------------
-- 8. Seed
-- ---------------------------------------------------------------------

-- The two admins. Their profiles are created when each accepts their invite.
insert into public.staff_allowlist (email, role, display_name) values
  ('layne@blacklinemethod.com', 'owner', 'Layne'),
  ('spencer@blacklinemethod.com', 'coach', 'Spencer');

-- The three clients moving off Trainerize. Emails are added in the admin
-- before each is invited. Each is linked to their coach when that admin
-- first signs in.
with seeded as (
  insert into public.clients (full_name, status, pending_coach_email) values
    ('Alec', 'active', 'layne@blacklinemethod.com'),
    ('Cade', 'active', 'spencer@blacklinemethod.com'),
    ('Amal', 'active', 'layne@blacklinemethod.com')
  returning id, full_name
)
insert into public.plans (client_id, type, amount_cents, billing_interval)
select s.id, v.type, v.amount_cents, v.billing_interval
from seeded s
join (values
  ('Alec', 'monthly_subscription', 5000,          'month'),
  ('Cade', 'monthly_subscription', 31500,         'month'),
  ('Amal', 'per_session',          null::integer, null::text)  -- amount set later in the admin
) as v (full_name, type, amount_cents, billing_interval) on v.full_name = s.full_name;

-- A starter marker catalog. Ranges are common adult reference ranges and
-- differ between labs: always check them against the range printed on the
-- report. Markers whose range depends on sex or age are left blank, to be
-- entered from the report. Everything here is editable in Settings.
insert into public.marker_catalog (category, position, name, unit, reference_low, reference_high) values
  ('Hormones',     10, 'Total Testosterone',      'ng/dL',        null, null),
  ('Hormones',     20, 'Free Testosterone',       'pg/mL',        null, null),
  ('Hormones',     30, 'Estradiol',               'pg/mL',        null, null),
  ('Hormones',     40, 'SHBG',                    'nmol/L',       null, null),
  ('Hormones',     50, 'LH',                      'mIU/mL',       null, null),
  ('Hormones',     60, 'FSH',                     'mIU/mL',       null, null),
  ('Hormones',     70, 'Prolactin',               'ng/mL',        null, null),
  ('Hormones',     80, 'DHEA-S',                  'mcg/dL',       null, null),
  ('Hormones',     90, 'IGF-1',                   'ng/mL',        null, null),
  ('Hormones',    100, 'Cortisol (AM)',           'mcg/dL',       6.2,  19.4),
  ('Thyroid',     110, 'TSH',                     'mIU/L',        0.45, 4.5),
  ('Thyroid',     120, 'Free T4',                 'ng/dL',        0.82, 1.77),
  ('Thyroid',     130, 'Free T3',                 'pg/mL',        2.0,  4.4),
  ('Metabolic',   140, 'Glucose (fasting)',       'mg/dL',        70,   99),
  ('Metabolic',   150, 'Hemoglobin A1c',          '%',            4.8,  5.6),
  ('Metabolic',   160, 'Insulin (fasting)',       'uIU/mL',       2.6,  24.9),
  ('Lipids',      170, 'Total Cholesterol',       'mg/dL',        100,  199),
  ('Lipids',      180, 'LDL Cholesterol',         'mg/dL',        0,    99),
  ('Lipids',      190, 'HDL Cholesterol',         'mg/dL',        40,   null),
  ('Lipids',      200, 'Triglycerides',           'mg/dL',        0,    149),
  ('Lipids',      210, 'ApoB',                    'mg/dL',        null, 90),
  ('Inflammation',220, 'hs-CRP',                  'mg/L',         0,    3.0),
  ('Blood count', 230, 'Hemoglobin',              'g/dL',         null, null),
  ('Blood count', 240, 'Hematocrit',              '%',            null, null),
  ('Blood count', 250, 'Red Blood Cells',         'x10E6/uL',     null, null),
  ('Blood count', 260, 'White Blood Cells',       'x10E3/uL',     3.4,  10.8),
  ('Blood count', 270, 'Platelets',               'x10E3/uL',     150,  450),
  ('Liver',       280, 'ALT',                     'IU/L',         0,    44),
  ('Liver',       290, 'AST',                     'IU/L',         0,    40),
  ('Kidney',      300, 'Creatinine',              'mg/dL',        null, null),
  ('Kidney',      310, 'eGFR',                    'mL/min/1.73',  60,   null),
  ('Kidney',      320, 'BUN',                     'mg/dL',        6,    24),
  ('Nutrients',   330, 'Vitamin D, 25-Hydroxy',   'ng/mL',        30,   100),
  ('Nutrients',   340, 'Vitamin B12',             'pg/mL',        232,  1245),
  ('Nutrients',   350, 'Ferritin',                'ng/mL',        null, null),
  ('Other',       360, 'PSA',                     'ng/mL',        0,    4.0);

-- Starter intake questions. Editable in Settings.
insert into public.intake_questions (position, kind, required, prompt) values
  (10,  'long_text',  true,  'What are the main outcomes you want from this engagement?'),
  (20,  'long_text',  true,  'Describe your current training: what you do, how often, and for how long.'),
  (30,  'long_text',  true,  'Describe how you eat on a typical day.'),
  (40,  'number',     true,  'How many hours do you sleep on a typical night?'),
  (50,  'long_text',  false, 'Any injuries, surgeries, or physical limitations we should know about?'),
  (60,  'long_text',  false, 'List any medical conditions you have been diagnosed with.'),
  (70,  'long_text',  false, 'List any prescription medications and supplements you currently take.'),
  (80,  'yes_no',     true,  'Do you have a physician you see regularly?'),
  (90,  'short_text', false, 'When did you last have bloodwork done?'),
  (100, 'long_text',  false, 'Anything else you want your coach to know?');

-- No contract is seeded: paste your agreement in Settings and publish it.
-- Onboarding cannot reach the signing step until a version is published.

commit;
