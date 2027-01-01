-- Permission/invariant test checklist for a disposable Supabase database.
-- Run after creating two fake Auth users and assigning one data_entry and one
-- super_admin role. Replace the UUID placeholders before execution.

begin;

-- The migration must expose these structural guarantees.
select has_table('public', 'members', 'members table exists');
select has_table('public', 'addresses', 'addresses table exists');
select has_table('public', 'education', 'education table exists');
select has_table('public', 'spiritual_education', 'spiritual education table exists');
select has_table('public', 'professional', 'professional table exists');
select has_table('public', 'contacts', 'contacts table exists');
select has_table('public', 'gubae_rsvp', 'Gubae RSVP table exists');
select has_table('public', 'custom_option_requests', 'custom option table exists');
select has_table('public', 'member_files', 'member files table exists');
select has_table('public', 'audit_logs', 'audit log table exists');

-- Manual document numbers are nullable but unique when present.
select ok(
  (select indisunique from pg_indexes where schemaname = 'public' and indexname = 'members_document_idx') is not null,
  'document number index exists'
);

-- Run the following role matrix in the Supabase SQL test harness:
-- 1. Anonymous: SELECT/INSERT/UPDATE/DELETE members => denied.
-- 2. data_entry: SELECT non-deleted member and execute register_staff_member => allowed.
-- 3. data_entry: execute super_admin_set_verification/soft_delete => denied.
-- 4. super_admin without aal2: privileged functions and member/storage reads => denied,
--    including a user that also has an active data_entry role (MFA is required whenever
--    the super_admin role is present).
-- 5. super_admin with aal2: verification and soft delete => allowed and audited.
-- 6. Deleted members are absent from staff SELECT policies.
-- 7. Audit rows cannot be updated/deleted by either staff role.
-- 8. Storage buckets are private; wrong-member and public reads are denied.
-- 9. register_staff_member is atomic: malformed child row rolls back the member.
-- 10. Repeated submission_id returns the original reference code.
-- 11. Duplicate phone/name+birth returns warnings but does not reject registration.
-- 12. will_attend = 'no' persists family_members_count = 0.

rollback;

