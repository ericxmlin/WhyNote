import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const db = new PGlite()
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
`)
try {
  await db.exec(readFileSync('supabase/migrations/001_whybook.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/002_sync_revision.sql', 'utf8'))
  console.log('Migration applied')
  await db.exec(readFileSync('supabase/test.sql', 'utf8'))
  console.log('RLS tests passed')
  await db.exec(readFileSync('tests/storage.sql', 'utf8'))
  console.log('Mock storage checks passed')
} catch (e) {
  console.error(e.message, e.detail, e.where, e.position, e.hint)
  process.exitCode = 1
} finally {
  await db.close()
}
