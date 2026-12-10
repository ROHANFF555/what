-- Remove Supabase default broad ACLs, then grant only operations used by the app.
revoke all privileges on public.profiles,public.centers,public.center_members,public.batches,public.students,public.fee_charges,public.payments,public.attendance,public.reminder_logs from anon,authenticated;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.centers,public.center_members,public.batches,public.students,public.fee_charges,public.attendance to authenticated;
grant select,insert on public.payments,public.reminder_logs to authenticated;
