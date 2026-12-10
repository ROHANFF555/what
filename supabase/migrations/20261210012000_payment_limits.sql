-- Bind every payment to a monthly charge and serialize payments per charge,
-- preventing duplicate concurrent inserts from overpaying the same bill.
alter table public.payments alter column fee_charge_id set not null;
create or replace function public.enforce_payment_limit()
returns trigger language plpgsql set search_path = '' as $$
declare
  charge_total numeric(12,2);
  already_paid numeric(12,2);
begin
  perform 1 from public.fee_charges
    where id = new.fee_charge_id and center_id = new.center_id and student_id = new.student_id
    for update;
  if not found then raise exception 'Fee charge does not belong to this student and center'; end if;
  select amount - discount into charge_total from public.fee_charges where id = new.fee_charge_id;
  select coalesce(sum(amount), 0) into already_paid from public.payments where fee_charge_id = new.fee_charge_id and id <> new.id;
  if new.amount > charge_total - already_paid then raise exception 'Payment exceeds the outstanding balance'; end if;
  return new;
end;
$$;
create trigger payments_enforce_charge_balance
before insert or update of amount,fee_charge_id,student_id,center_id on public.payments
for each row execute function public.enforce_payment_limit();
revoke all on function public.enforce_payment_limit() from public, anon, authenticated;
revoke update,delete on public.payments from authenticated;
revoke update,delete on public.reminder_logs from authenticated;
