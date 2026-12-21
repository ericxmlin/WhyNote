-- WhyBook 1.0 | Execute once in a fresh Supabase project.
-- Profiles carry the selected course snapshots and independent preferences.
-- Each question is an atomic revision. Its JSONB payload records the curriculum
-- snapshot, initial submission, editable answer, versioned analysis, solution
-- steps, linked concepts, personal notes, correction state and retry history.
-- Private image paths reside in media. The payload carries only image roles.
begin;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  updated_at timestamptz not null,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and payload ?& array['courses','prefs','nickname']
    and jsonb_typeof(payload->'courses') = 'array' and not (payload ? 'avatar')
    and octet_length(payload::text) <= 1048576
  ),
  media jsonb not null default '{}' check (
    jsonb_typeof(media) = 'object' and (media - 'avatar') = '{}'::jsonb
  )
);

create table public.questions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  payload jsonb,
  media jsonb not null default '{}' check (
    jsonb_typeof(media) = 'object' and
    (media - array['original','enhanced','original0','enhanced0','original1','enhanced1',
                   'original2','enhanced2','original3','enhanced3']) = '{}'::jsonb
  ),
  primary key(user_id,id),
  check (
    (deleted and payload is null and media = '{}'::jsonb)
    or (not deleted and payload is not null
       and jsonb_typeof(payload) = 'object'
       and payload ?& array['course','title','body','createdAt','favorite','difficulty','status','retries','photos','concepts']
       and jsonb_typeof(payload->'favorite') = 'boolean'
       and jsonb_typeof(payload->'difficulty') = 'number'
       and jsonb_typeof(payload->'status') = 'string'
       and (payload->>'status') in ('Unreviewed','Needs Correction','Corrected')
       and jsonb_typeof(payload->'retries') = 'array'
       and jsonb_typeof(payload->'concepts') = 'array'
       and jsonb_typeof(payload->'photos') = 'array' and jsonb_array_length(payload->'photos') <= 4
       and (not payload ? 'primaryRole' or
            (jsonb_typeof(payload->'primaryRole') = 'string' and
             (payload->>'primaryRole') in ('question','working','answer','reference','combined')))
       and (not payload ? 'submission' or
            (jsonb_typeof(payload->'submission') = 'object'
             and (payload->'submission') ?& array['myAnswer','myWork']
             and jsonb_typeof(payload#>'{submission,myAnswer}') = 'string'
             and jsonb_typeof(payload#>'{submission,myWork}') = 'string'))
       and (not payload ? 'diagnosis' or (
            (payload->'diagnosis') @> '{"version":1}' and
            (payload->'diagnosis') ?& array['analysisStatus','steps','firstIncorrectStep','mistakeCategory'] and
            jsonb_typeof(payload#>'{diagnosis,steps}') = 'array' and
            jsonb_typeof(payload#>'{diagnosis,analysisStatus}') = 'string' and
            (payload#>>'{diagnosis,analysisStatus}') in
              ('correct','mistake_identified','possible_mistake','insufficient_evidence','incomplete_question','recognition_uncertain')))
       and jsonb_typeof(payload->'course') = 'object'
       and (payload->'course') ?& array['id','system','grade','version']
       and (payload->>'difficulty') in ('1','2','3','4','5')
       and not (payload ?| array['userId','id','original','enhanced','updatedAt'])
       and octet_length(payload::text) <= 2097152)
  )
);
create index questions_updated_idx on public.questions(user_id,updated_at desc);
create index questions_course_idx on public.questions(user_id,(payload#>>'{course,system}'),(payload#>>'{course,id}'))
  where not deleted;
create index questions_status_idx on public.questions(user_id,(payload->>'status'),updated_at desc)
  where not deleted;
create index questions_star_idx on public.questions(user_id,updated_at desc)
  where not deleted and payload->>'favorite' = 'true';
create index questions_metadata_idx on public.questions using gin (payload jsonb_path_ops)
  where not deleted;

-- Register private objects before upload. A staged but uncommitted upload expires
-- after one day. Attached rows have NULL reclaim_after. Replaced images become
-- reclaimable in the SAME transaction as the row change, even across retries.
create table public.question_images (
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null,
  reclaim_after timestamptz default (now() + interval '24 hours'),
  primary key(user_id,path),
  check (path ~ ('^' || user_id::text || '/[a-f0-9]{32}-[a-f0-9]{64}[.](png|jpg|webp)$'))
);
create index question_images_gc_idx on public.question_images(user_id,reclaim_after)
  where reclaim_after is not null;

-- No photos, prompts or answers in telemetry. This is an activity log, not
-- an authoritative billing or throttling mechanism.
create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('recognize','solve','diagnose')),
  status text not null check (status in ('success','error','timeout')),
  created_at timestamptz not null default now()
);
create index ai_requests_user_time_idx on public.ai_requests(user_id,created_at desc);

alter table public.profiles enable row level security;
alter table public.questions enable row level security;
alter table public.question_images enable row level security;
alter table public.ai_requests enable row level security;

revoke all on public.profiles, public.questions, public.question_images, public.ai_requests
  from public, anon, authenticated;
grant select,insert,update on public.profiles,public.questions to authenticated;
grant select,insert(user_id,path),delete on public.question_images to authenticated;
grant select,insert(user_id,action,status) on public.ai_requests to authenticated;

create policy whybook_profiles_owner on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy whybook_questions_owner on public.questions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy whybook_ai_owner on public.ai_requests for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy whybook_media_read on public.question_images for select to authenticated
  using ((select auth.uid()) = user_id);
create policy whybook_media_stage on public.question_images for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy whybook_media_collect on public.question_images for delete to authenticated
  using ((select auth.uid()) = user_id and reclaim_after <= now());

-- Conflict rule: latest client update wins within a profile or a question.
-- Deletion is final for this UUID, so an offline client cannot restore it.
create function public.whybook_guard_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  incoming jsonb;
  prior jsonb;
  combined jsonb;
begin
  if old.user_id <> new.user_id then raise exception 'Cannot transfer records'; end if;
  if tg_table_name = 'questions' then
    if old.id <> new.id then raise exception 'Cannot change question id'; end if;
    if old.deleted then return null; end if;
    if new.deleted then return new; end if;
  end if;
  if tg_table_name <> 'questions' then
    if new.updated_at <= old.updated_at then return null; end if;
    return new;
  end if;
  -- Append-only attempts survive simultaneous edits. The latest timestamp
  -- still controls the answer, note, correction status, and photo references.
  incoming := new.payload->'retries';
  prior := old.payload->'retries';
  if incoming is null or jsonb_typeof(incoming) <> 'array'
    or (select count(distinct value->>'id') from jsonb_array_elements(incoming)) <> jsonb_array_length(incoming)
  then raise exception 'Invalid or duplicate retry'; end if;
  if incoming = prior then
    combined := prior;
  else
    select jsonb_agg(entry order by entry->>'createdAt' desc, entry->>'id')
    into combined from (
      select value as entry from jsonb_array_elements(prior)
      union all
      select value from jsonb_array_elements(incoming)
      where value->>'id' not in (select p->>'id' from jsonb_array_elements(prior) p)
    ) merged;
  end if;
  if new.updated_at <= old.updated_at then
    if jsonb_array_length(combined) = jsonb_array_length(prior) then return null; end if;
    new := old;
  end if;
  new.payload := jsonb_set(new.payload,'{retries}',combined);
  -- A later edit or retry must not overwrite the first recorded work.
  if old.payload ? 'submission' then
    new.payload := jsonb_set(new.payload, '{submission}', old.payload->'submission');
  end if;
  return new;
end;
$$;
revoke all on function public.whybook_guard_update() from public,anon,authenticated;
create trigger whybook_profiles_guard before update on public.profiles
  for each row execute function public.whybook_guard_update();
create trigger whybook_questions_guard before update on public.questions
  for each row execute function public.whybook_guard_update();

create function public.whybook_link_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous jsonb := '{}'::jsonb;
  item record;
  role_name text;
begin
  -- Check the supplementary role-to-file mapping before claiming uploads.
  if tg_table_name = 'questions' and new.payload is not null then
    if (select count(distinct attempt->>'id') from jsonb_array_elements(new.payload->'retries') as attempt
        where jsonb_typeof(attempt->'id') = 'string' and length(attempt->>'id') > 0
          and jsonb_typeof(attempt->'createdAt') = 'string'
          and jsonb_typeof(attempt->'myWork') = 'string'
          and jsonb_typeof(attempt->'myAnswer') = 'string'
          and jsonb_typeof(attempt->'corrected') = 'boolean')
       <> jsonb_array_length(new.payload->'retries')
    then raise exception 'Invalid or duplicate retry'; end if;
    for i in 0..3 loop
      if i < jsonb_array_length(new.payload->'photos') then
        role_name := new.payload->'photos'->i->>'role';
        if role_name is null or role_name not in ('question','working','answer','reference','combined')
          or new.payload->'photos'->i <> jsonb_build_object('role',role_name)
          or not (new.media ? ('original'||i))
        then raise exception 'Invalid photo role or missing photo'; end if;
      elsif new.media ?| array['original'||i,'enhanced'||i] then
        raise exception 'Photo requires a role';
      end if;
    end loop;
  end if;
  if tg_op = 'UPDATE' then previous := old.media; end if;
  for item in select * from jsonb_each_text(new.media) loop
    if item.value is null then raise exception 'Missing media path'; end if;
    if item.value is distinct from previous->>item.key then
      update public.question_images set reclaim_after = null
        where user_id = new.user_id and path = item.value and reclaim_after > now();
      if not found then raise exception 'Missing or expired upload'; end if;
    end if;
  end loop;
  for item in select * from jsonb_each_text(previous) loop
    if item.value is distinct from new.media->>item.key then
      update public.question_images set reclaim_after = now()
        where user_id = new.user_id and path = item.value;
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.whybook_link_media() from public,anon,authenticated;
create trigger whybook_profiles_images after insert or update on public.profiles
  for each row execute function public.whybook_link_media();
create trigger whybook_questions_images after insert or update on public.questions
  for each row execute function public.whybook_link_media();

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('whybook-images','whybook-images',false,8388608,array['image/jpeg','image/png','image/webp']);

-- Flat object keys: owner UUID/random nonce-content hash.ext. No public URL.
-- Use Storage's API for object deletion, never delete from storage.objects.
create policy whybook_storage_read on storage.objects for select to authenticated
  using (bucket_id = 'whybook-images' and split_part(name,'/',1) = (select auth.uid())::text);
create policy whybook_storage_write on storage.objects for insert to authenticated
  with check (bucket_id = 'whybook-images' and split_part(name,'/',1) = (select auth.uid())::text
    and exists (select 1 from public.question_images i where i.user_id = (select auth.uid())
      and i.path = name and i.reclaim_after > now()));
create policy whybook_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'whybook-images' and split_part(name,'/',1) = (select auth.uid())::text);

-- Explicit account closure only after Storage cleanup. The caller cannot
-- nominate another account, even using a previously opened browser tab.
create function public.whybook_delete_account(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    raise exception 'Authentication required';
  end if;
  if exists (select 1 from storage.objects
             where bucket_id = 'whybook-images' and split_part(name,'/',1) = p_user_id::text)
  then raise exception 'Remove private files first'; end if;
  delete from auth.users where id = p_user_id;
end;
$$;
revoke all on function public.whybook_delete_account(uuid) from public,anon,authenticated;
grant execute on function public.whybook_delete_account(uuid) to authenticated;
commit;
