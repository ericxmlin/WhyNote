-- Run with the SQL Editor only in a disposable test project. Everything rolls
-- back. The Auth and Storage APIs additionally require separate live testing.
begin;
insert into auth.users(id) values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.profiles(user_id,updated_at,payload) values
  (auth.uid(),now(),'{"courses":[],"prefs":{},"nickname":"A"}');
insert into public.ai_requests(user_id,action,status) values (auth.uid(),'diagnose','success');
insert into public.question_images(user_id,path) values
  (auth.uid(),auth.uid()::text || '/' || repeat('1',32) || '-' || repeat('a',64) || '.png');
insert into public.questions(user_id,id,updated_at,payload,media)
  select auth.uid(),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),
    '{"course":{"id":"demo","system":"ap","grade":"Grade 9","version":"Generic"},"title":"A","body":"abc","createdAt":"2026-01-01","favorite":false,"difficulty":3,"status":"Needs Correction","photos":[],"concepts":["Counting"],"retries":[],"submission":{"myAnswer":"4","myWork":"2+3=4"},"diagnosis":{"version":1,"analysisStatus":"mistake_identified","steps":[],"firstIncorrectStep":null,"mistakeCategory":"Calculation Error"}}',
    jsonb_build_object('original',path)
  from public.question_images;
do $$
begin
  if (select count(*) from public.question_images where reclaim_after is null) <> 1 then
    raise exception 'Missing image linkage';
  end if;
  if (select count(*) from public.questions) <> 1 then raise exception 'Missing question'; end if;
  update public.questions set updated_at = now() - interval '1 second', payload = payload || '{"title":"Old"}'::jsonb;
  if found then raise exception 'Stale write accepted'; end if;
end;
$$;

-- The first answer is immutable. Retry history and additional photo roles
-- are independent and survive an ordinary update.
insert into public.question_images(user_id,path) values
  (auth.uid(), auth.uid()::text || '/' || repeat('2',32) || '-' || repeat('b',64) || '.png');
update public.questions
  set updated_at = now() + interval '1 minute',
      payload = payload || '{"status":"Corrected","primaryRole":"question","photos":[{"role":"working"}],
        "submission":{"myAnswer":"5","myWork":"edited"},
        "retries":[{"id":"r1","createdAt":"2026-01-02","myAnswer":"5","myWork":"2+3=5","corrected":true}]}'::jsonb,
      media = media || jsonb_build_object('original0',auth.uid()::text || '/' || repeat('2',32) || '-' || repeat('b',64) || '.png');
do $$
begin
  if not exists (select 1 from public.questions where payload#>>'{submission,myAnswer}' = '4'
    and payload#>>'{retries,0,myAnswer}' = '5' and payload->>'status' = 'Corrected')
  then raise exception 'Retry overwrote the submission'; end if;
  if (select count(*) from public.question_images where reclaim_after is null) <> 2
  then raise exception 'Additional image not attached'; end if;
  begin
    update public.questions set updated_at = now() + interval '1 hour',
      payload = jsonb_set(payload,'{retries}',(payload->'retries') || (payload->'retries'));
    raise exception 'Duplicate retry accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid or duplicate retry' then raise; end if;
  end;
  begin
    update public.questions set updated_at = now() + interval '1 hour', payload = payload || '{"status":"invalid"}'::jsonb;
    raise exception 'Unknown correction status accepted';
  exception when check_violation then null; end;
  begin
    update public.questions set updated_at = now() + interval '1 hour', media = media - 'original0';
    raise exception 'Missing photo accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid photo role or missing photo' then raise; end if;
  end;
end;
$$;

-- A concurrent update after a snapshot invalidates optimistic writes to
-- both profiles and questions, even when a device supplies a later date.
do $$
declare
  prior bigint;
begin
  select revision into prior from public.questions;
  if prior <> 2 then raise exception 'Unexpected initial revision'; end if;
  begin
    update public.questions set revision = prior - 1, updated_at = now() + interval '1 day',
      payload = payload || '{"title":"Unseen edit"}'::jsonb;
    raise exception 'Concurrent question overwritten';
  exception when serialization_failure then null; end;
  select revision into prior from public.profiles;
  update public.profiles set revision = prior, updated_at = now() + interval '5 seconds';
  begin
    update public.profiles set revision = prior, updated_at = now() + interval '1 day';
    raise exception 'Concurrent profile overwritten';
  exception when serialization_failure then null; end;
end;
$$;

-- A stale device adds its independent retry without changing newer data.
update public.questions set updated_at = now() - interval '1 hour',
  payload = payload || '{"title":"Stale","status":"Unreviewed",
    "retries":[{"id":"r2","createdAt":"2026-01-01","myWork":"2+3","myAnswer":"4","corrected":false}]}'::jsonb;
do $$
begin
  if not exists(select 1 from public.questions where payload->>'title' = 'A'
    and payload->>'status' = 'Corrected' and jsonb_array_length(payload->'retries') = 2
    and payload#>>'{retries,1,id}' = 'r2') then raise exception 'Retry merge failed'; end if;
end;
$$;

select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$
begin
  if exists(select 1 from public.profiles) or exists(select 1 from public.questions)
     or exists(select 1 from public.ai_requests) or exists(select 1 from public.question_images)
  then raise exception 'Cross-account read'; end if;
  update public.questions set updated_at = now() + interval '1 hour';
  if found then raise exception 'Cross-account update'; end if;
  begin
    insert into public.ai_requests(user_id,action,status)
      values ('11111111-1111-4111-8111-111111111111','solve','success');
    raise exception 'Cross-account insert';
  exception when insufficient_privilege then null; end;
  begin
    perform public.whybook_delete_account('11111111-1111-4111-8111-111111111111');
    raise exception 'Cross-account deletion';
  exception when raise_exception then
    if sqlerrm <> 'Authentication required' then raise; end if;
  end;
end;
$$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
update public.questions set updated_at = now(), deleted = true, media = '{}', payload = null;
do $$
begin
  if not exists (select 1 from public.questions where deleted and payload is null)
     or (select count(*) from public.question_images where reclaim_after <= now()) <> 2
  then raise exception 'Deletion did not detach image and remove content'; end if;
  update public.questions set updated_at = now() + interval '1 hour', deleted = false;
  if found then raise exception 'Deleted record could be restored'; end if;
end;
$$;
select public.whybook_delete_account(auth.uid());
reset role;
do $$
begin
  if exists(select 1 from public.profiles where user_id = '11111111-1111-4111-8111-111111111111')
    or exists(select 1 from public.questions where user_id = '11111111-1111-4111-8111-111111111111')
    or exists(select 1 from public.question_images where user_id = '11111111-1111-4111-8111-111111111111')
    or exists(select 1 from public.ai_requests where user_id = '11111111-1111-4111-8111-111111111111')
  then raise exception 'Account cleanup failed'; end if;
end;
$$;
rollback;
