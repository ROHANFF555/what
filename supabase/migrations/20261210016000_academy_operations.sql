-- Practical center operations: schedules, notices, expense records, exams/results and richer student profiles.
-- Every row is tenant-scoped and visible only to authenticated center members.
alter table public.students
  add column if not exists school_name text not null default '',
  add column if not exists class_name text not null default '',
  add column if not exists roll_number text not null default '',
  add column if not exists birth_date date,
  add column if not exists address text not null default '',
  add column if not exists student_phone text not null default '',
  add column if not exists alternate_guardian_phone text not null default '',
  add column if not exists internal_note text not null default '';
create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers(id) on delete cascade,
  batch_id uuid,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  room text not null default '',
  teacher_name text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  foreign key (batch_id, center_id) references public.batches(id, center_id) on delete set null (batch_id)
);
create index if not exists class_sessions_center_day_idx on public.class_sessions(center_id, weekday, starts_at);

create table if not exists public.center_announcements (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 160),
  body text not null check (length(trim(body)) between 1 and 5000),
  audience text not null default 'all' check (audience in ('all','parents','staff')),
  priority text not null default 'normal' check (priority in ('normal','important','urgent')),
  publish_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists center_announcements_recent_idx on public.center_announcements(center_id, publish_at desc);

create table if not exists public.center_expenses (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers(id) on delete cascade,
  category text not null check (length(trim(category)) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null default current_date,
  note text not null default '',
  receipt_reference text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists center_expenses_recent_idx on public.center_expenses(center_id, spent_on desc);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers(id) on delete cascade,
  batch_id uuid,
  title text not null check (length(trim(title)) between 2 and 160),
  subject text not null check (length(trim(subject)) between 1 and 100),
  exam_date date not null,
  total_marks numeric(8,2) not null check (total_marks > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (batch_id, center_id) references public.batches(id, center_id) on delete set null (batch_id),
  unique (id, center_id)
);
create index if not exists exams_center_date_idx on public.exams(center_id, exam_date desc);

create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null,
  marks numeric(8,2) not null check (marks >= 0),
  comment text not null default '',
  entered_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  foreign key (exam_id, center_id) references public.exams(id, center_id) on delete cascade,
  foreign key (student_id, center_id) references public.students(id, center_id) on delete cascade,
  unique (exam_id, student_id)
);
create index if not exists exam_results_exam_idx on public.exam_results(center_id, exam_id);
create or replace function public.validate_exam_result_marks() returns trigger
language plpgsql set search_path = '' as $$
declare maximum numeric;
begin
  select total_marks into maximum from public.exams where id = new.exam_id and center_id = new.center_id;
  if maximum is null or new.marks > maximum then
    raise exception 'Exam marks cannot exceed the exam maximum';
  end if;
  return new;
end;
$$;
create trigger exam_results_validate_marks before insert or update on public.exam_results
for each row execute function public.validate_exam_result_marks();

alter table public.class_sessions enable row level security;
alter table public.center_announcements enable row level security;
alter table public.center_expenses enable row level security;
alter table public.exams enable row level security;
alter table public.exam_results enable row level security;

do $$ declare t text; begin
  foreach t in array array['class_sessions','center_announcements','exams','exam_results'] loop
    execute format('create policy %I on public.%I for all to authenticated using(public.is_center_member(center_id)) with check(public.is_center_member(center_id))', t || '_center_access', t);
  end loop;
end $$;
create policy center_expenses_select_member on public.center_expenses for select to authenticated using (public.is_center_member(center_id));
create policy center_expenses_insert_member on public.center_expenses for insert to authenticated with check (public.is_center_member(center_id));

grant select, insert, update, delete on public.class_sessions, public.center_announcements, public.exams, public.exam_results to authenticated;
grant select, insert on public.center_expenses to authenticated;
revoke update, delete on public.center_expenses from authenticated;
revoke all on public.class_sessions, public.center_announcements, public.center_expenses, public.exams, public.exam_results from anon;
