-- Indexes for the lists and filters the portal reads most. Nothing else: no
-- table, column, policy or function changes. Safe to run more than once.
--
-- Already covered by the first migration: everything filtered by client
-- (client_id), by coach (clients.coach_id, payments.coach_id, profiles.coach_id),
-- client status, and the check-in review queue.

-- Dashboard, owner: payments since last month, newest first, across all coaches.
create index if not exists payments_created_idx on public.payments (created_at desc);

-- Dashboard: active and past-due plans.
create index if not exists plans_status_idx on public.plans (status);

-- Check-ins page: the most recently reviewed.
create index if not exists checkins_reviewed_idx on public.checkins (reviewed_at desc) where reviewed_at is not null;

-- Activity page: the whole log, newest first.
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- The coach list, and the owner lookup on a client's Documents tab.
create index if not exists profiles_role_idx on public.profiles (role);

-- Foreign keys with no index of their own: looked up when a plan or an
-- agreement version is joined, changed or removed.
create index if not exists payments_plan_idx on public.payments (plan_id) where plan_id is not null;
create index if not exists onboarding_contract_idx on public.onboarding (contract_version_id) where contract_version_id is not null;
