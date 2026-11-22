-- Pet-Feb: Customer KYC Document Type Detection, Quality Checks,
-- Authenticity Verification Separation, Replacement Workflow & Review Audit Trail.
--
-- Additive migration designed for local PGlite verification and explicit
-- review before any remote database execution.

-- ============================================================
-- 1. Extend verification_submissions with distinct verification stages
-- ============================================================
alter table public.verification_submissions
  add column if not exists selected_document_type text
    check (
      selected_document_type is null or selected_document_type in (
        'nin',
        'international_passport',
        'drivers_license',
        'voters_card'
      )
    ),
  add column if not exists detected_document_type text
    check (
      detected_document_type is null or detected_document_type in (
        'nin',
        'international_passport',
        'drivers_license',
        'voters_card',
        'unrelated_or_photo',
        'unknown'
      )
    ),
  add column if not exists document_type_status text not null default 'not_checked'
    check (
      document_type_status in (
        'not_checked',
        'matched',
        'mismatch',
        'manual_review',
        'unreadable'
      )
    ),
  add column if not exists document_detection_confidence numeric(4, 3)
    check (
      document_detection_confidence is null or (
        document_detection_confidence >= 0 and document_detection_confidence <= 1
      )
    ),
  add column if not exists document_detection_reason text,
  add column if not exists document_detection_signals jsonb not null default '{}'::jsonb,
  add column if not exists document_quality_status text not null default 'not_checked'
    check (
      document_quality_status in (
        'not_checked',
        'passed',
        'blurry',
        'low_resolution',
        'cropped_or_incomplete',
        'poor_contrast',
        'suspected_manipulation',
        'unreadable'
      )
    ),
  add column if not exists document_quality_issues jsonb not null default '[]'::jsonb,
  add column if not exists authenticity_status text not null default 'pending_authenticity_check'
    check (
      authenticity_status in (
        'pending_authenticity_check',
        'authenticity_verified',
        'authenticity_failed'
      )
    ),
  add column if not exists authenticity_provider text,
  add column if not exists authenticity_reference text,
  add column if not exists authenticity_checked_at timestamptz,
  add column if not exists authenticity_notes text,
  add column if not exists replacement_requested boolean not null default false,
  add column if not exists replacement_request_reason text,
  add column if not exists replacement_requested_by uuid references public.profiles (id) on delete set null,
  add column if not exists replacement_requested_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_notes text,
  add column if not exists manual_override_used boolean not null default false,
  add column if not exists manual_override_reason text,
  add column if not exists previous_submission_id uuid references public.verification_submissions (id) on delete set null;

do $$ begin
  alter table public.verification_submissions
    add constraint verification_override_requires_reason
    check (not manual_override_used or char_length(trim(coalesce(manual_override_reason, ''))) >= 10);
exception when duplicate_object then null; end $$;

create index if not exists verification_doc_status_idx
  on public.verification_submissions (document_type_status, decision, submitted_at desc);

-- ============================================================
-- 2. Prevent silent or policy-violating KYC approval in DB
-- ============================================================
-- Mirrors server-side approval policy:
-- - Authenticity failures block approval unconditionally.
-- - Flagged/mismatched/unreadable/manipulated checks require explicit
--   verifications-staff authorization + manual_override_used + reason >= 10 chars.
-- - When authenticity_status = 'pending_authenticity_check', an authorized
--   verifications officer MUST record manual review attribution + review note (>= 10 chars)
--   (pending_authenticity_check is never silently treated as verified).
create or replace function public.guard_verification_review_override() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  has_flagged_check boolean;
begin
  if new.decision = 'approved' then
    if auth.uid() is not null then
      if not public.has_section('verifications') then
        raise exception 'Only staff with verifications permission may approve KYC submissions';
      end if;
      if new.reviewer_id is distinct from auth.uid() then
        raise exception 'reviewer_id must match authenticated reviewer';
      end if;
    end if;

    if new.reviewer_id is null or new.decided_at is null then
      raise exception 'reviewer_id and decided_at are required for KYC approval';
    end if;

    if new.authenticity_status = 'authenticity_failed' then
      raise exception 'Cannot approve KYC submission because identity authenticity verification failed';
    end if;

    has_flagged_check :=
      new.document_type_status in ('mismatch', 'unreadable', 'manual_review')
      or new.document_quality_status in (
        'blurry',
        'low_resolution',
        'cropped_or_incomplete',
        'poor_contrast',
        'suspected_manipulation',
        'unreadable'
      );

    if has_flagged_check then
      if not coalesce(new.manual_override_used, false)
         or char_length(trim(coalesce(new.manual_override_reason, ''))) < 10
         or new.reviewer_id is null then
        raise exception 'Cannot silently approve KYC submission with flagged/uncertain checks without an explicit logged manual override reason (min 10 chars)';
      end if;
    elsif new.authenticity_status = 'pending_authenticity_check' then
      if new.reviewed_by is null
         or new.reviewed_at is null
         or (
           char_length(trim(coalesce(new.review_notes, ''))) < 10
           and not (
             coalesce(new.manual_override_used, false)
             and char_length(trim(coalesce(new.manual_override_reason, ''))) >= 10
           )
         ) then
        raise exception 'Cannot silently approve KYC submission while authenticity_status is pending_authenticity_check without explicit authorized manual review attribution and inspection note (min 10 chars)';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists verification_review_override_guard on public.verification_submissions;
create trigger verification_review_override_guard
  before update on public.verification_submissions
  for each row execute function public.guard_verification_review_override();

-- ============================================================
-- 3. Append-Only KYC Verification Audit Events
-- ============================================================
create table if not exists public.verification_events (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.verification_submissions (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  actor_id      uuid references public.profiles (id) on delete set null,
  event_type    text not null,
  summary       text not null,
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists verification_events_sub_idx
  on public.verification_events (submission_id, created_at desc);

alter table public.verification_events enable row level security;

drop policy if exists verification_events_select on public.verification_events;
create policy verification_events_select on public.verification_events for select
  to authenticated
  using (public.has_section('verifications'));

-- Append-only tamper protection for verification_events (CASCADE parent delete still works)
create or replace function public.prevent_verification_event_mutation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'verification_events audit records are immutable and cannot be modified';
end;
$$;

drop trigger if exists verification_events_immutable on public.verification_events;
create trigger verification_events_immutable
  before update on public.verification_events
  for each row execute function public.prevent_verification_event_mutation();

-- ============================================================
-- 4. Update Submission & Storage RLS for Mismatch / Replacement Uploads
-- ============================================================
-- Allows a customer to submit/upload ONLY when KYC is not_started/rejected,
-- OR when their latest pending submission was explicitly flagged as mismatch,
-- unreadable, or replacement_requested. Ordinary pending users remain blocked.
create or replace function public.can_customer_submit_kyc(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = uid
      and p.is_staff = false
      and (
        p.verification_status in ('not_started', 'rejected')
        or (
          p.verification_status = 'pending'
          and exists (
            select 1
            from (
              select vs.id, vs.decision, vs.document_type_status, vs.replacement_requested
              from public.verification_submissions vs
              where vs.user_id = uid
              order by vs.submitted_at desc, vs.id desc
              limit 1
            ) latest
            where latest.decision = 'pending'
              and (
                latest.replacement_requested = true
                or latest.document_type_status in ('mismatch', 'unreadable')
              )
              and not exists (
                select 1
                from public.verification_submissions child
                where child.previous_submission_id = latest.id
              )
          )
        )
      )
  );
$$;

create or replace function public.is_own_verification_submission(uid uuid, sub_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sub_id is null or exists (
    select 1
    from public.verification_submissions vs
    where vs.id = sub_id
      and vs.user_id = uid
  );
$$;

drop policy if exists verification_insert_own on public.verification_submissions;
create policy verification_insert_own on public.verification_submissions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and decision = 'pending'
    and reviewer_id is null
    and decided_at is null
    and rejection_reason is null
    and selected_document_type is null
    and detected_document_type is null
    and document_type_status = 'not_checked'
    and document_detection_confidence is null
    and document_detection_reason is null
    and document_detection_signals = '{}'::jsonb
    and document_quality_status = 'not_checked'
    and document_quality_issues = '[]'::jsonb
    and authenticity_status = 'pending_authenticity_check'
    and authenticity_provider is null
    and authenticity_reference is null
    and authenticity_checked_at is null
    and authenticity_notes is null
    and replacement_requested = false
    and replacement_request_reason is null
    and replacement_requested_by is null
    and replacement_requested_at is null
    and reviewed_by is null
    and reviewed_at is null
    and review_notes is null
    and manual_override_used = false
    and manual_override_reason is null
    and public.is_own_verification_submission(auth.uid(), previous_submission_id)
    and public.can_customer_submit_kyc(auth.uid())
  );

drop policy if exists kyc_docs_customer_insert on storage.objects;
create policy kyc_docs_customer_insert on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.can_customer_submit_kyc(auth.uid())
  );

-- ============================================================
-- 5. Least-Privilege Grants
-- ============================================================
grant select, insert on public.verification_submissions to authenticated;
grant update (
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  reviewed_by,
  reviewed_at,
  review_notes,
  replacement_requested,
  replacement_request_reason,
  replacement_requested_by,
  replacement_requested_at,
  manual_override_used,
  manual_override_reason
) on public.verification_submissions to authenticated;

grant select on public.verification_events to authenticated;
grant all on public.verification_events to service_role;
grant all on public.verification_submissions to service_role;

grant execute on function
  public.can_customer_submit_kyc(uuid),
  public.is_own_verification_submission(uuid, uuid)
  to authenticated, service_role;

revoke execute on function public.guard_verification_review_override()
  from public, anon, authenticated;
revoke execute on function public.prevent_verification_event_mutation()
  from public, anon, authenticated;
