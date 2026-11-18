-- Pet-Feb: Customer Email Ownership Verification, Profile Provisioning & Private KYC Storage
--
-- 1. Staff-safe trigger on auth.users when email_confirmed_at becomes non-null:
--    creates baseline public.profiles row (is_staff = false, verification_status = 'not_started')
--    and on conflict ONLY backfills null full_name/phone (never alters is_staff or verification_status).
-- 2. RLS policy allowing an authenticated user to insert their own baseline customer profile row.
-- 3. Tightened verification_insert_own RLS policy blocking duplicate submissions while 'pending' or 'verified'.
-- 4. Private 'kyc-documents' storage bucket with owner/verifications-reviewer RLS policies.

create or replace function public.handle_verified_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    insert into public.profiles (id, email, full_name, phone, is_staff, verification_status)
    values (
      new.id,
      lower(new.email),
      nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'phone', '')), ''),
      false,
      'not_started'
    )
    on conflict (id) do update
      set full_name = coalesce(public.profiles.full_name, excluded.full_name),
          phone     = coalesce(public.profiles.phone, excluded.phone);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_verified on auth.users;
create trigger on_auth_user_verified
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.handle_verified_auth_user();

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert
  to authenticated
  with check (
    id = auth.uid()
    and is_staff = false
    and verification_status = 'not_started'
  );

drop policy if exists verification_insert_own on public.verification_submissions;
create policy verification_insert_own on public.verification_submissions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and decision = 'pending'
    and reviewer_id is null
    and rejection_reason is null
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.is_staff = false
        and p.verification_status in ('not_started', 'rejected')
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kyc-documents',
  'kyc-documents',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists kyc_docs_customer_insert on storage.objects;
create policy kyc_docs_customer_insert on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.is_staff = false
        and p.verification_status in ('not_started', 'rejected')
    )
  );

drop policy if exists kyc_docs_select_owner_or_reviewer on storage.objects;
create policy kyc_docs_select_owner_or_reviewer on storage.objects for select
  to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.has_section('verifications')
    )
  );
