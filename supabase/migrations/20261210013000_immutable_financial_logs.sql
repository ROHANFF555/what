-- Keep the ledger append-only in normal authenticated clients.
revoke update,delete on public.payments from authenticated;
revoke update,delete on public.reminder_logs from authenticated;
