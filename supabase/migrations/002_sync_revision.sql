-- WhyBook 1.1. Apply once after 001. No payload or object changes.
-- Offline edits merge against the latest snapshot on the device. A concurrent
-- update between that read and the write must cause a fresh read, even when
-- the writer's clock is ahead. Versions increment only on accepted updates.
begin;
alter table public.questions add column revision bigint not null default 1 check (revision > 0);
alter table public.profiles add column revision bigint not null default 1 check (revision > 0);

create function public.whybook_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.revision is distinct from old.revision then
    raise exception 'Refresh before saving changes' using errcode = '40001';
  end if;
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function public.whybook_revision() from public,anon,authenticated;
-- Run before the existing guard (which may return OLD for a retry-only merge).
create trigger whybook_check_revision before update on public.questions
  for each row execute function public.whybook_revision();
create trigger whybook_check_revision before update on public.profiles
  for each row execute function public.whybook_revision();
commit;
