drop policy if exists members_super_admin_delete_trashed on public.members;
create policy members_super_admin_delete_trashed on public.members for delete
using (public.current_user_is_super_admin() and deleted_at is not null);

drop policy if exists member_files_super_admin_read_deleted on public.member_files;
create policy member_files_super_admin_read_deleted on public.member_files for select
using (public.current_user_is_super_admin() and exists (
  select 1 from public.members m where m.id = member_id and m.deleted_at is not null
));
