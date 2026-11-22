-- Pet-Feb: Buy Small Customer Management, Agreements, Installments, Payments,
-- Notifications, Configurable Policies, and Granular Buy Small RBAC.
--
-- Additive local migration ready for PGlite verification and review before
-- any remote deployment. Never invents unapproved commercial rules.

-- ============================================================
-- 1. Granular Staff Permissions (Buy Small RBAC)
-- ============================================================
create table if not exists public.staff_permissions (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  permission text not null check (
    permission in (
      'buy_small.view',
      'buy_small.review',
      'buy_small.approve',
      'buy_small.manage',
      'buy_small.payments.view',
      'buy_small.reports.view'
    )
  ),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, permission)
);

-- True when the signed-in user is staff AND either holds all 6 admin sections
-- (Super Admin) OR holds the explicit granular permission.
create or replace function public.has_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles pr
    where pr.id = auth.uid()
      and pr.is_staff = true
      and (
        public.has_all_sections()
        or exists (
          select 1
          from public.staff_permissions sp
          where sp.user_id = auth.uid()
            and sp.permission = p
        )
      )
  );
$$;

-- True when the signed-in staff user is Super Admin or holds at least one buy_small.* permission.
create or replace function public.has_any_buy_small_permission() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles pr
    where pr.id = auth.uid()
      and pr.is_staff = true
      and (
        public.has_all_sections()
        or exists (
          select 1
          from public.staff_permissions sp
          where sp.user_id = auth.uid()
            and sp.permission like 'buy_small.%'
        )
      )
  );
$$;

-- Returns all granular permissions held by the signed-in staff member.
create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select perm from (
    select unnest(array[
      'buy_small.view',
      'buy_small.review',
      'buy_small.approve',
      'buy_small.manage',
      'buy_small.payments.view',
      'buy_small.reports.view'
    ]) as perm
    where public.has_all_sections()
    union
    select sp.permission as perm
    from public.staff_permissions sp
    join public.profiles pr on pr.id = sp.user_id
    where sp.user_id = auth.uid()
      and pr.is_staff = true
  ) t
  order by perm;
$$;

alter table public.staff_permissions enable row level security;

drop policy if exists staff_permissions_select on public.staff_permissions;
create policy staff_permissions_select on public.staff_permissions for select
  to authenticated
  using (user_id = auth.uid() or public.has_all_sections());

-- Extend profile read policy for Buy Small staff without loosening kyc-documents storage RLS
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (
    id = auth.uid()
    or public.has_section('verifications')
    or public.has_any_buy_small_permission()
  );

-- Allow Buy Small staff to write and read their own operational audit entries
drop policy if exists activity_logs_select on public.activity_logs;
create policy activity_logs_select on public.activity_logs for select
  using (
    (exists (select 1 from public.my_sections()) and user_id = auth.uid())
    or (public.has_any_buy_small_permission() and user_id = auth.uid())
    or public.has_all_sections()
  );

drop policy if exists activity_logs_insert on public.activity_logs;
create policy activity_logs_insert on public.activity_logs for insert
  with check (
    user_id = auth.uid()
    and (
      public.has_section(section)
      or (section = 'other_updates' and public.has_any_buy_small_permission())
    )
  );

-- ============================================================
-- 2. Buy Small Enums
-- ============================================================
do $$ begin
  create type public.buy_small_frequency as enum ('weekly', 'biweekly', 'monthly');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buy_small_application_status as enum (
    'submitted',
    'under_review',
    'approved',
    'rejected',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buy_small_agreement_status as enum (
    'awaiting_initial_payment',
    'active',
    'completed',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buy_small_installment_status as enum (
    'scheduled',
    'pending_payment',
    'paid',
    'payment_failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buy_small_payment_status as enum (
    'pending',
    'successful',
    'failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buy_small_payment_type as enum (
    'initial_deposit',
    'installment'
  );
exception when duplicate_object then null; end $$;

-- ============================================================
-- 3. Configurable Policy Configuration Table
-- ============================================================
-- Business rules marked *_approved = false require formal Pet-Feb approval
-- before production enforcement. No unapproved grace period, late fee,
-- penalty, cancellation, refund, or overdue rules are hardcoded.
create table if not exists public.buy_small_policy_config (
  id                                text primary key default 'default',
  deposit_options                   integer[] not null default array[30, 40, 50],
  repayment_frequencies             text[] not null default array['weekly', 'biweekly', 'monthly'],
  prototype_installment_counts      jsonb not null default '{"weekly": 26, "biweekly": 13, "monthly": 6}'::jsonb,
  overdue_policy_approved           boolean not null default false,
  grace_period_days                 integer,
  late_fee_percent                  numeric(5, 2),
  early_repayment_approved          boolean not null default false,
  cancellation_policy_approved      boolean not null default false,
  refund_policy_approved            boolean not null default false,
  ownership_transfer_policy_approved boolean not null default false,
  reminder_policy_approved          boolean not null default false,
  is_production_approved            boolean not null default false,
  updated_at                        timestamptz not null default now()
);

drop trigger if exists buy_small_policy_config_updated_at on public.buy_small_policy_config;
create trigger buy_small_policy_config_updated_at
  before update on public.buy_small_policy_config
  for each row execute function public.set_updated_at();

insert into public.buy_small_policy_config (id)
values ('default')
on conflict (id) do nothing;

alter table public.buy_small_policy_config enable row level security;
drop policy if exists buy_small_policy_config_read on public.buy_small_policy_config;
create policy buy_small_policy_config_read on public.buy_small_policy_config for select
  using (true);

-- ============================================================
-- 4. Buy Small Applications
-- ============================================================
create table if not exists public.buy_small_applications (
  id                    uuid primary key default gen_random_uuid(),
  application_ref       text not null unique,
  user_id               uuid not null references public.profiles (id) on delete cascade,
  product_id            uuid references public.products (id) on delete set null,
  product_name          text not null,
  product_price         numeric(12, 2) not null check (product_price > 0),
  installation_included boolean not null default false,
  installation_fee      numeric(12, 2) not null default 0 check (installation_fee >= 0),
  total_plan_amount     numeric(12, 2) not null check (total_plan_amount > 0),
  deposit_percent       integer not null check (deposit_percent > 0 and deposit_percent < 100),
  deposit_amount        numeric(12, 2) not null check (deposit_amount > 0 and deposit_amount < total_plan_amount),
  financed_balance      numeric(12, 2) not null check (financed_balance > 0),
  repayment_frequency   public.buy_small_frequency not null,
  installment_count     integer not null check (installment_count >= 1),
  installment_amount    numeric(12, 2) not null check (installment_amount > 0),
  installation_address  text not null,
  installation_state    text not null,
  customer_notes        text,
  terms_accepted_at     timestamptz not null default now(),
  status                public.buy_small_application_status not null default 'submitted',
  reviewed_by           uuid references public.profiles (id) on delete set null,
  reviewed_at           timestamptz,
  approved_by           uuid references public.profiles (id) on delete set null,
  approved_at           timestamptz,
  rejection_reason      text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint buy_small_app_rejection_reason
    check (status <> 'rejected' or nullif(trim(rejection_reason), '') is not null)
);

create index if not exists buy_small_applications_user_idx
  on public.buy_small_applications (user_id, created_at desc);
create index if not exists buy_small_applications_status_idx
  on public.buy_small_applications (status, created_at desc);

drop trigger if exists buy_small_applications_updated_at on public.buy_small_applications;
create trigger buy_small_applications_updated_at
  before update on public.buy_small_applications
  for each row execute function public.set_updated_at();

alter table public.buy_small_applications enable row level security;

drop policy if exists buy_small_applications_select on public.buy_small_applications;
create policy buy_small_applications_select on public.buy_small_applications for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.view')
    or public.has_permission('buy_small.review')
    or public.has_permission('buy_small.approve')
    or public.has_permission('buy_small.manage')
    or public.has_permission('buy_small.reports.view')
  );

drop policy if exists buy_small_applications_insert_own on public.buy_small_applications;
create policy buy_small_applications_insert_own on public.buy_small_applications for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'submitted'
    and reviewed_by is null
    and reviewed_at is null
    and approved_by is null
    and approved_at is null
    and rejection_reason is null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.is_staff = false
        and p.verification_status = 'verified'
    )
  );

drop policy if exists buy_small_applications_staff_update on public.buy_small_applications;
create policy buy_small_applications_staff_update on public.buy_small_applications for update
  to authenticated
  using (
    public.has_permission('buy_small.review')
    or public.has_permission('buy_small.approve')
    or public.has_permission('buy_small.manage')
  )
  with check (
    public.has_permission('buy_small.approve')
    or public.has_permission('buy_small.manage')
    or (
      public.has_permission('buy_small.review')
      and status = 'under_review'
      and approved_by is null
      and approved_at is null
    )
  );

-- ============================================================
-- 5. Buy Small Agreements
-- ============================================================
create table if not exists public.buy_small_agreements (
  id                          uuid primary key default gen_random_uuid(),
  agreement_ref               text not null unique,
  application_id              uuid not null unique references public.buy_small_applications (id) on delete restrict,
  user_id                     uuid not null references public.profiles (id) on delete cascade,
  product_id                  uuid references public.products (id) on delete set null,
  product_name                text not null,
  total_plan_amount           numeric(12, 2) not null check (total_plan_amount > 0),
  deposit_percent             integer not null check (deposit_percent > 0 and deposit_percent < 100),
  deposit_amount              numeric(12, 2) not null check (deposit_amount > 0),
  financed_amount             numeric(12, 2) not null check (financed_amount >= 0),
  amount_paid                 numeric(12, 2) not null default 0 check (amount_paid >= 0),
  outstanding_balance         numeric(12, 2) not null check (outstanding_balance >= 0),
  repayment_frequency         public.buy_small_frequency not null,
  installment_count           integer not null check (installment_count >= 1),
  installment_amount          numeric(12, 2) not null check (installment_amount > 0),
  kyc_submission_id           uuid references public.verification_submissions (id) on delete set null,
  terms_accepted_at           timestamptz not null,
  approved_by                 uuid not null references public.profiles (id) on delete restrict,
  approved_at                 timestamptz not null,
  activated_at                timestamptz,
  initial_payment_verified_at timestamptz,
  next_payment_date           date,
  expected_completion_date    date,
  completed_at                timestamptz,
  status                      public.buy_small_agreement_status not null default 'awaiting_initial_payment',
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint buy_small_agreement_completed_zero_balance
    check (status <> 'completed' or (outstanding_balance = 0 and completed_at is not null))
);

create index if not exists buy_small_agreements_user_idx
  on public.buy_small_agreements (user_id, created_at desc);
create index if not exists buy_small_agreements_status_idx
  on public.buy_small_agreements (status, next_payment_date);

drop trigger if exists buy_small_agreements_updated_at on public.buy_small_agreements;
create trigger buy_small_agreements_updated_at
  before update on public.buy_small_agreements
  for each row execute function public.set_updated_at();

alter table public.buy_small_agreements enable row level security;

drop policy if exists buy_small_agreements_select on public.buy_small_agreements;
create policy buy_small_agreements_select on public.buy_small_agreements for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.view')
    or public.has_permission('buy_small.review')
    or public.has_permission('buy_small.approve')
    or public.has_permission('buy_small.manage')
    or public.has_permission('buy_small.payments.view')
    or public.has_permission('buy_small.reports.view')
  );

-- ============================================================
-- 6. Buy Small Installments
-- ============================================================
create table if not exists public.buy_small_installments (
  id                 uuid primary key default gen_random_uuid(),
  agreement_id       uuid not null references public.buy_small_agreements (id) on delete cascade,
  user_id            uuid not null references public.profiles (id) on delete cascade,
  installment_number integer not null check (installment_number >= 1),
  due_date           date not null,
  expected_amount    numeric(12, 2) not null check (expected_amount > 0),
  paid_amount        numeric(12, 2) not null default 0 check (paid_amount >= 0),
  status             public.buy_small_installment_status not null default 'scheduled',
  paid_at            timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (agreement_id, installment_number)
);

create index if not exists buy_small_installments_due_idx
  on public.buy_small_installments (status, due_date);
create index if not exists buy_small_installments_user_idx
  on public.buy_small_installments (user_id, due_date);

drop trigger if exists buy_small_installments_updated_at on public.buy_small_installments;
create trigger buy_small_installments_updated_at
  before update on public.buy_small_installments
  for each row execute function public.set_updated_at();

alter table public.buy_small_installments enable row level security;

drop policy if exists buy_small_installments_select on public.buy_small_installments;
create policy buy_small_installments_select on public.buy_small_installments for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.view')
    or public.has_permission('buy_small.manage')
    or public.has_permission('buy_small.payments.view')
    or public.has_permission('buy_small.reports.view')
  );

-- ============================================================
-- 7. Buy Small Payments (Verified Server-Side Ledger)
-- ============================================================
create table if not exists public.buy_small_payments (
  id                      uuid primary key default gen_random_uuid(),
  payment_reference       text not null unique,
  agreement_id            uuid not null references public.buy_small_agreements (id) on delete restrict,
  installment_id          uuid references public.buy_small_installments (id) on delete set null,
  user_id                 uuid not null references public.profiles (id) on delete cascade,
  payment_type            public.buy_small_payment_type not null,
  amount                  numeric(12, 2) not null check (amount > 0),
  currency                text not null default 'NGN',
  provider                text not null default 'paystack',
  provider_transaction_id text,
  payment_method          text,
  status                  public.buy_small_payment_status not null default 'pending',
  failure_reason          text,
  remaining_balance_after numeric(12, 2),
  verified_at             timestamptz,
  verification_source     text,
  provider_payload        jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint buy_small_payment_verified_ts
    check (status <> 'successful' or verified_at is not null)
);

create index if not exists buy_small_payments_agreement_idx
  on public.buy_small_payments (agreement_id, created_at desc);
create index if not exists buy_small_payments_user_idx
  on public.buy_small_payments (user_id, created_at desc);

drop trigger if exists buy_small_payments_updated_at on public.buy_small_payments;
create trigger buy_small_payments_updated_at
  before update on public.buy_small_payments
  for each row execute function public.set_updated_at();

alter table public.buy_small_payments enable row level security;

drop policy if exists buy_small_payments_select on public.buy_small_payments;
create policy buy_small_payments_select on public.buy_small_payments for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.payments.view')
    or public.has_permission('buy_small.manage')
    or public.has_permission('buy_small.reports.view')
  );

-- ============================================================
-- 8. Webhook Idempotency Log (Server / Service Role Only)
-- ============================================================
create table if not exists public.payment_webhook_events (
  id                uuid primary key default gen_random_uuid(),
  provider          text not null default 'paystack',
  provider_event_id text not null,
  event_type        text not null,
  payment_reference text,
  signature_valid   boolean not null default false,
  processed         boolean not null default false,
  processed_at      timestamptz,
  payload_summary   jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  unique (provider, provider_event_id)
);

alter table public.payment_webhook_events enable row level security;
-- Intentionally zero policies for anon/authenticated: service_role bypasses RLS.

-- ============================================================
-- 9. Append-Only Buy Small Event Audit Timeline
-- ============================================================
create table if not exists public.buy_small_events (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid references public.buy_small_applications (id) on delete cascade,
  agreement_id   uuid references public.buy_small_agreements (id) on delete cascade,
  payment_id     uuid references public.buy_small_payments (id) on delete set null,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  actor_id       uuid references public.profiles (id) on delete set null,
  event_type     text not null,
  summary        text not null,
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index if not exists buy_small_events_agreement_idx
  on public.buy_small_events (agreement_id, created_at desc);
create index if not exists buy_small_events_user_idx
  on public.buy_small_events (user_id, created_at desc);

alter table public.buy_small_events enable row level security;

drop policy if exists buy_small_events_select on public.buy_small_events;
create policy buy_small_events_select on public.buy_small_events for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.view')
    or public.has_permission('buy_small.manage')
    or public.has_permission('buy_small.reports.view')
  );

-- ============================================================
-- 10. Customer Buy Small Notifications
-- ============================================================
create table if not exists public.buy_small_notifications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  application_id    uuid references public.buy_small_applications (id) on delete cascade,
  agreement_id      uuid references public.buy_small_agreements (id) on delete cascade,
  payment_id        uuid references public.buy_small_payments (id) on delete set null,
  event_type        text not null,
  title             text not null,
  message           text not null,
  email_status      text not null default 'not_configured' check (
    email_status in ('not_configured', 'sent', 'failed', 'skipped')
  ),
  email_provider_id text,
  email_error       text,
  read_at           timestamptz,
  created_at        timestamptz not null default now()
);

create index if not exists buy_small_notifications_user_idx
  on public.buy_small_notifications (user_id, created_at desc);

alter table public.buy_small_notifications enable row level security;

drop policy if exists buy_small_notifications_select on public.buy_small_notifications;
create policy buy_small_notifications_select on public.buy_small_notifications for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('buy_small.view')
    or public.has_permission('buy_small.manage')
  );

drop policy if exists buy_small_notifications_update_own on public.buy_small_notifications;
create policy buy_small_notifications_update_own on public.buy_small_notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ============================================================
-- 11. Least-Privilege Grants
-- ============================================================
grant select on public.buy_small_policy_config to anon, authenticated;

grant select on public.staff_permissions to authenticated;
grant select, insert on public.buy_small_applications to authenticated;
grant update (status, reviewed_by, reviewed_at, approved_by, approved_at, rejection_reason, updated_at)
  on public.buy_small_applications to authenticated;

grant select on
  public.buy_small_agreements,
  public.buy_small_installments,
  public.buy_small_payments,
  public.buy_small_events,
  public.buy_small_notifications
to authenticated;

grant update (read_at) on public.buy_small_notifications to authenticated;

grant all on
  public.staff_permissions,
  public.buy_small_policy_config,
  public.buy_small_applications,
  public.buy_small_agreements,
  public.buy_small_installments,
  public.buy_small_payments,
  public.payment_webhook_events,
  public.buy_small_events,
  public.buy_small_notifications
to service_role;

grant execute on function
  public.has_permission(text),
  public.has_any_buy_small_permission(),
  public.my_permissions()
to anon, authenticated;

grant execute on function
  public.has_permission(text),
  public.has_any_buy_small_permission(),
  public.my_permissions()
to service_role;
