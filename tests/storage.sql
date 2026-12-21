begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
do $$
begin
  if not exists(select 1 from storage.buckets where id='whybook-images' and not public and file_size_limit=8388608
    and allowed_mime_types = array['image/jpeg','image/png','image/webp'])
  then raise exception 'Unsafe bucket configuration'; end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.question_images(user_id,path) values
  (auth.uid(),auth.uid()::text || '/' || repeat('1',32) || '-' || repeat('a',64) || '.png');
insert into storage.objects(bucket_id,name) select 'whybook-images',path from public.question_images;
insert into public.questions(user_id,id,updated_at,payload,media)
  select auth.uid(),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),
    '{"course":{"id":"demo","system":"ap","grade":"Grade 9","version":"Generic"},"title":"A","body":"abc","createdAt":"2026-01-01","favorite":false,"difficulty":3,"status":"Needs Correction","photos":[],"concepts":["Counting"],"retries":[],"submission":{"myAnswer":"4","myWork":"2+3=4"},"diagnosis":{"version":1,"analysisStatus":"mistake_identified","steps":[],"firstIncorrectStep":null,"mistakeCategory":"Calculation Error"}}',
    jsonb_build_object('original',path)
  from public.question_images;
insert into public.questions(user_id,id,updated_at,payload,media)
  select auth.uid(),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now()+interval '1 hour',
    '{"course":{"id":"demo","system":"ap","grade":"Grade 9","version":"Generic"},"title":"B","body":"abc","createdAt":"2026-01-01","favorite":false,"difficulty":3,"status":"Needs Correction","photos":[],"concepts":["Counting"],"retries":[],"submission":{"myAnswer":"4","myWork":"2+3=4"},"diagnosis":{"version":1,"analysisStatus":"mistake_identified","steps":[],"firstIncorrectStep":null,"mistakeCategory":"Calculation Error"}}',
    jsonb_build_object('original',path)
  from public.question_images on conflict(user_id,id) do update set updated_at=excluded.updated_at,payload=excluded.payload,media=excluded.media;
-- Even the owner must have a staged upload and cannot overwrite objects.
do $$
begin
  update storage.objects set name = name;
  if found then raise exception 'Object is not immutable'; end if;
  begin
    insert into storage.objects(bucket_id,name)
      values ('whybook-images',auth.uid()::text || '/' || repeat('2',32) || '-' || repeat('f',64) || '.png');
    raise exception 'Unregistered upload accepted';
  exception when insufficient_privilege then null; end;
end;
$$;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  if exists(select 1 from storage.objects) then raise exception 'Anonymous object read'; end if;
  begin
    perform 1 from public.questions;
    raise exception 'Anonymous question read permitted';
  exception when insufficient_privilege then null; end;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$
begin
  if exists(select 1 from storage.objects) then raise exception 'Cross account object read'; end if;
  delete from storage.objects;
  if found then raise exception 'Cross account delete'; end if;
  begin
    insert into storage.objects(bucket_id,name) values ('whybook-images','11111111-1111-4111-8111-111111111111/' || repeat('2',32) || '-' || repeat('f',64) || '.png');
    raise exception 'Cross account write';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
begin
 if (select count(*) from storage.objects) <> 1 then raise exception 'Owner storage read failed'; end if;
 if (select payload->>'title' from public.questions) <> 'B' then raise exception 'On conflict update failed'; end if;
 begin
   perform public.whybook_delete_account(auth.uid());
   raise exception 'Account deletion allowed without cleanup';
 exception when raise_exception then
   if sqlerrm <> 'Remove private files first' then raise; end if;
 end;
end;
$$;
rollback;
