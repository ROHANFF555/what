-- Explicit opt-in record before any parent fee reminder is shared or sent.
alter table public.students add column reminder_consent boolean not null default false;
