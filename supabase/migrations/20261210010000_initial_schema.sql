-- Pathshala schema: tenant isolation is enforced by Postgres RLS.
create extension if not exists pgcrypto;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.centers (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120), phone text,
  currency text not null default 'BDT' check (currency = 'BDT'),
  fee_due_day integer not null default 10 check (fee_due_day between 1 and 28),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.center_members (
  center_id uuid not null references public.centers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','teacher','accountant')),
  created_at timestamptz not null default now(), primary key (center_id,user_id)
);
create or replace function public.is_center_member(target_center uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.center_members m where m.center_id=target_center and m.user_id=(select auth.uid()));
$$;
create or replace function public.is_center_owner(target_center uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.centers c where c.id=target_center and c.owner_id=(select auth.uid()));
$$;
create or replace function public.add_center_owner_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin insert into public.center_members(center_id,user_id,role) values(new.id,new.owner_id,'owner') on conflict do nothing; return new; end;
$$;
create trigger centers_add_owner_membership after insert on public.centers for each row execute function public.add_center_owner_membership();
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at=now(); return new; end;
$$;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profiles(user_id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(user_id) do nothing; return new; end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
create trigger centers_touch_updated_at before update on public.centers for each row execute function public.touch_updated_at();

create table public.batches (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  name text not null check(length(trim(name)) between 1 and 100), subject text, schedule text, teacher_name text,
  created_at timestamptz not null default now(), unique(center_id,name), unique(id,center_id)
);
create table public.students (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  batch_id uuid, name text not null check(length(trim(name)) between 1 and 120), guardian_name text not null default '',
  guardian_phone text not null default '', student_phone text, monthly_fee numeric(12,2) not null default 0 check(monthly_fee>=0),
  joined_on date not null default current_date, active boolean not null default true,
  reminder_consent boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(batch_id,center_id) references public.batches(id,center_id) on delete set null(batch_id), unique(id,center_id)
);
create index students_center_active_idx on public.students(center_id,active,name);
create trigger students_touch_updated_at before update on public.students for each row execute function public.touch_updated_at();
create table public.fee_charges (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  student_id uuid not null, billing_month date not null check(extract(day from billing_month)=1),
  amount numeric(12,2) not null check(amount>=0), discount numeric(12,2) not null default 0 check(discount>=0 and discount<=amount),
  due_date date, created_at timestamptz not null default now(),
  foreign key(student_id,center_id) references public.students(id,center_id) on delete cascade,
  unique(student_id,billing_month), unique(id,center_id)
);
create index fee_charges_center_month_idx on public.fee_charges(center_id,billing_month);
create table public.payments (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  student_id uuid not null, fee_charge_id uuid, billing_month date not null check(extract(day from billing_month)=1),
  amount numeric(12,2) not null check(amount>0), payment_method text not null default 'cash' check(payment_method in ('cash','bkash','nagad','rocket','bank','other')),
  reference text, note text, paid_at timestamptz not null default now(), recorded_by uuid references auth.users(id) on delete set null,
  foreign key(student_id,center_id) references public.students(id,center_id) on delete cascade,
  foreign key(fee_charge_id,center_id) references public.fee_charges(id,center_id) on delete set null(fee_charge_id)
);
create index payments_center_month_idx on public.payments(center_id,billing_month,paid_at desc);
create table public.attendance (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  student_id uuid not null, batch_id uuid, attendance_date date not null default current_date,
  status text not null check(status in ('present','absent','late')), note text,
  marked_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(student_id,center_id) references public.students(id,center_id) on delete cascade,
  foreign key(batch_id,center_id) references public.batches(id,center_id) on delete set null(batch_id), unique(student_id,attendance_date)
);
create index attendance_center_date_idx on public.attendance(center_id,attendance_date,batch_id);
create trigger attendance_touch_updated_at before update on public.attendance for each row execute function public.touch_updated_at();
create table public.reminder_logs (
  id uuid primary key default gen_random_uuid(), center_id uuid not null references public.centers(id) on delete cascade,
  student_id uuid not null, fee_charge_id uuid, channel text not null check(channel in ('sms','whatsapp','share')),
  destination text not null, message text not null, status text not null default 'prepared' check(status in ('prepared','sent','failed','cancelled')),
  provider_reference text, sent_at timestamptz, created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
  foreign key(student_id,center_id) references public.students(id,center_id) on delete cascade,
  foreign key(fee_charge_id,center_id) references public.fee_charges(id,center_id) on delete set null(fee_charge_id)
);

alter table public.profiles enable row level security;
alter table public.centers enable row level security;
alter table public.center_members enable row level security;
alter table public.batches enable row level security;
alter table public.students enable row level security;
alter table public.fee_charges enable row level security;
alter table public.payments enable row level security;
alter table public.attendance enable row level security;
alter table public.reminder_logs enable row level security;
create policy profiles_select_self on public.profiles for select to authenticated using(user_id=(select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy centers_select_member on public.centers for select to authenticated using(public.is_center_member(id));
create policy centers_insert_owner on public.centers for insert to authenticated with check(owner_id=(select auth.uid()));
create policy centers_update_owner on public.centers for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy centers_delete_owner on public.centers for delete to authenticated using(owner_id=(select auth.uid()));
create policy members_select_center on public.center_members for select to authenticated using(public.is_center_member(center_id));
create policy members_insert_owner on public.center_members for insert to authenticated with check(public.is_center_owner(center_id) and (role<>'owner' or user_id=(select auth.uid())));
create policy members_update_owner on public.center_members for update to authenticated using(public.is_center_owner(center_id)) with check(public.is_center_owner(center_id));
create policy members_delete_owner on public.center_members for delete to authenticated using(public.is_center_owner(center_id) and role<>'owner');
do $$ declare t text; begin
  foreach t in array array['batches','students','fee_charges','payments','attendance','reminder_logs'] loop
    execute format('create policy %I on public.%I for all to authenticated using(public.is_center_member(center_id)) with check(public.is_center_member(center_id))',t||'_center_access',t);
  end loop;
end $$;
revoke all on function public.is_center_member(uuid), public.is_center_owner(uuid), public.add_center_owner_membership(), public.touch_updated_at(), public.handle_new_user() from public, anon;
grant execute on function public.is_center_member(uuid), public.is_center_owner(uuid) to authenticated;
revoke all privileges on public.profiles,public.centers,public.center_members,public.batches,public.students,public.fee_charges,public.payments,public.attendance,public.reminder_logs from anon,authenticated;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.centers,public.center_members,public.batches,public.students,public.fee_charges,public.attendance to authenticated;
grant select,insert on public.payments,public.reminder_logs to authenticated;
