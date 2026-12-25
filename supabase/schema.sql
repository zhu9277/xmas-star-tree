-- ============================================================
--  圣诞星光树 · Supabase 初始化脚本
--  用法：Supabase 控制台 → 左侧 SQL Editor → New query → 整段粘贴 → Run
--  可以重复执行（幂等）
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. 表结构 ----------
create table if not exists public.photos (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  seed        float8 not null default random(),
  is_public   boolean not null default true,
  uploader_id text not null,            -- 上传浏览器的随机标识（不对外返回）
  owner_hash  text,                     -- 私密照片主人的口令校验哈希（不对外返回）
  nickname    text not null default '',
  blessing    text not null default '',
  pub_path    text,                     -- 公开原图在存储桶里的路径
  blur_path   text,                     -- 私密照片的模糊剪影路径（公开）
  enc_path    text,                     -- 私密照片的密文路径（公开可下载，但是没有口令解不开）
  iv          text,                     -- AES-GCM 的随机 iv（base64）
  width       int not null default 0,
  height      int not null default 0
);
create index if not exists photos_created_at_idx on public.photos (created_at desc);
create index if not exists photos_uploader_idx on public.photos (uploader_id);

-- 口令库：每个口令一条随机盐（用来派生加密密钥）
create table if not exists public.vaults (
  verifier   text primary key,
  salt       text not null,
  created_at timestamptz not null default now()
);

-- 站点配置（管理员口令哈希）
create table if not exists public.app_config (
  key   text primary key,
  value text not null
);
insert into public.app_config (key, value)
values ('admin_hash', 'e222c5597a5ddce4fddf51985784c51f8d7228adfb13f7492bc38e89c8e11f0d')
on conflict (key) do update set value = excluded.value;

-- 表全部开启 RLS 且「不建任何直接访问策略」：浏览器只能通过下面的 RPC 函数读写
alter table public.photos enable row level security;
alter table public.vaults enable row level security;
alter table public.app_config enable row level security;

-- ---------- 2. RPC 函数 ----------
-- 2.1 列出全部照片（只返回安全字段：不含 uploader_id / owner_hash）
create or replace function public.list_photos(p_uploader text default null, p_verifier text default null)
returns table (
  id uuid,
  created_at timestamptz,
  seed float8,
  is_public boolean,
  nickname text,
  blessing text,
  pub_path text,
  blur_path text,
  enc_path text,
  iv text,
  width int,
  height int,
  is_mine boolean,
  is_owner boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id, p.created_at, p.seed, p.is_public, p.nickname, p.blessing,
    p.pub_path, p.blur_path, p.enc_path, p.iv, p.width, p.height,
    (p_uploader is not null and p.uploader_id = p_uploader) as is_mine,
    (p_verifier is not null and p.owner_hash is not null and p.owner_hash = p_verifier) as is_owner
  from public.photos p
  order by p.created_at desc;
$$;

-- 2.2 新建一张照片（带全站上限 / 单浏览器上限校验）
create or replace function public.create_photo(
  p_seed float8,
  p_is_public boolean,
  p_uploader text,
  p_owner_hash text default null,
  p_nickname text default '',
  p_blessing text default '',
  p_pub_path text default null,
  p_blur_path text default null,
  p_enc_path text default null,
  p_iv text default null,
  p_width int default 0,
  p_height int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.photos;
  total int;
  mine int;
  new_id uuid := gen_random_uuid();
begin
  if p_uploader is null or length(p_uploader) < 8 then
    raise exception 'BAD_REQUEST';
  end if;

  select count(*) into total from public.photos;
  if total >= 220 then
    raise exception 'WALL_FULL';
  end if;

  select count(*) into mine from public.photos where uploader_id = p_uploader;
  if mine >= 35 then
    raise exception 'LIMIT_REACHED';
  end if;

  if coalesce(p_is_public, true) then
    if coalesce(p_pub_path, '') = '' then
      raise exception 'BAD_REQUEST';
    end if;
  else
    if coalesce(p_enc_path, '') = '' or coalesce(p_blur_path, '') = '' or coalesce(p_iv, '') = '' or coalesce(p_owner_hash, '') = '' then
      raise exception 'BAD_REQUEST';
    end if;
  end if;

  insert into public.photos (
    id, seed, is_public, uploader_id, owner_hash, nickname, blessing,
    pub_path, blur_path, enc_path, iv, width, height
  ) values (
    new_id,
    coalesce(p_seed, random()),
    coalesce(p_is_public, true),
    p_uploader,
    nullif(p_owner_hash, ''),
    left(coalesce(p_nickname, ''), 24),
    left(coalesce(p_blessing, ''), 100),
    case when coalesce(p_is_public, true) then p_pub_path else null end,
    nullif(p_blur_path, ''),
    case when coalesce(p_is_public, true) then null else p_enc_path end,
    case when coalesce(p_is_public, true) then null else p_iv end,
    greatest(0, coalesce(p_width, 0)),
    greatest(0, coalesce(p_height, 0))
  )
  returning * into r;

  return jsonb_build_object(
    'id', r.id,
    'created_at', r.created_at,
    'seed', r.seed,
    'is_public', r.is_public,
    'nickname', r.nickname,
    'blessing', r.blessing,
    'pub_path', r.pub_path,
    'blur_path', r.blur_path,
    'enc_path', r.enc_path,
    'iv', r.iv,
    'width', r.width,
    'height', r.height,
    'is_mine', true,
    'is_owner', (r.owner_hash is not null)
  );
end $$;

-- 2.3 删除照片：本人（口令）或 本机上传者 或 管理员
create or replace function public.delete_photo(
  p_id uuid,
  p_verifier text default null,
  p_uploader text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.photos;
  ok boolean := false;
begin
  select * into r from public.photos where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'paths', '[]'::jsonb);
  end if;

  if p_verifier is not null and p_verifier <> '' and (
       (r.owner_hash is not null and r.owner_hash = p_verifier)
       or exists (select 1 from public.app_config c where c.key = 'admin_hash' and c.value = p_verifier)
     ) then
    ok := true;
  elsif p_uploader is not null and p_uploader <> '' and r.uploader_id = p_uploader then
    ok := true;
  end if;

  if not ok then
    return jsonb_build_object('ok', false, 'paths', '[]'::jsonb);
  end if;

  delete from public.photos where id = p_id;

  return jsonb_build_object(
    'ok', true,
    'paths', to_jsonb(array_remove(array[r.pub_path, r.blur_path, r.enc_path], null))
  );
end $$;

-- 2.4 公开 ⇄ 私密切换：换掉存储路径并返回旧路径（给客户端清理旧文件）
create or replace function public.update_photo_media(
  p_id uuid,
  p_verifier text,
  p_uploader text,
  p_is_public boolean,
  p_pub_path text default null,
  p_blur_path text default null,
  p_enc_path text default null,
  p_iv text default null,
  p_owner_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.photos;
  ok boolean := false;
begin
  select * into r from public.photos where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'old_paths', '[]'::jsonb);
  end if;

  if p_verifier is not null and p_verifier <> '' and (
       (r.owner_hash is not null and r.owner_hash = p_verifier)
       or exists (select 1 from public.app_config c where c.key = 'admin_hash' and c.value = p_verifier)
     ) then
    ok := true;
  elsif p_uploader is not null and p_uploader <> '' and r.uploader_id = p_uploader then
    ok := true;
  end if;

  if not ok then
    return jsonb_build_object('ok', false, 'old_paths', '[]'::jsonb);
  end if;

  if coalesce(p_is_public, true) then
    if coalesce(p_pub_path, '') = '' then
      return jsonb_build_object('ok', false, 'old_paths', '[]'::jsonb);
    end if;
  else
    if coalesce(p_enc_path, '') = '' or coalesce(p_blur_path, '') = '' or coalesce(p_iv, '') = '' or coalesce(p_owner_hash, '') = '' then
      return jsonb_build_object('ok', false, 'old_paths', '[]'::jsonb);
    end if;
  end if;

  update public.photos set
    is_public  = coalesce(p_is_public, true),
    pub_path   = case when coalesce(p_is_public, true) then p_pub_path else null end,
    blur_path  = p_blur_path,
    enc_path   = case when coalesce(p_is_public, true) then null else p_enc_path end,
    iv         = case when coalesce(p_is_public, true) then null else p_iv end,
    owner_hash = nullif(p_owner_hash, '')
  where id = p_id;

  return jsonb_build_object(
    'ok', true,
    'old_paths', to_jsonb(array_remove(array[r.pub_path, r.blur_path, r.enc_path], null))
  );
end $$;

-- 2.5 口令库
create or replace function public.get_vault(p_verifier text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('salt', v.salt) from public.vaults v where v.verifier = p_verifier;
$$;

create or replace function public.create_vault(p_verifier text, p_salt text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_verifier, '') = '' or coalesce(p_salt, '') = '' then
    raise exception 'BAD_REQUEST';
  end if;
  insert into public.vaults (verifier, salt) values (p_verifier, p_salt)
  on conflict (verifier) do nothing;
  return true;
end $$;

-- 2.6 是否管理员
create or replace function public.is_admin(p_verifier text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_config where key = 'admin_hash' and value = p_verifier);
$$;

-- ---------- 3. 权限 ----------
revoke all on function public.list_photos(text, text) from public;
revoke all on function public.create_photo(float8, boolean, text, text, text, text, text, text, text, text, int, int) from public;
revoke all on function public.delete_photo(uuid, text, text) from public;
revoke all on function public.update_photo_media(uuid, text, text, boolean, text, text, text, text, text) from public;
revoke all on function public.get_vault(text) from public;
revoke all on function public.create_vault(text, text) from public;
revoke all on function public.is_admin(text) from public;

grant execute on function public.list_photos(text, text) to anon, authenticated;
grant execute on function public.create_photo(float8, boolean, text, text, text, text, text, text, text, text, int, int) to anon, authenticated;
grant execute on function public.delete_photo(uuid, text, text) to anon, authenticated;
grant execute on function public.update_photo_media(uuid, text, text, boolean, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_vault(text) to anon, authenticated;
grant execute on function public.create_vault(text, text) to anon, authenticated;
grant execute on function public.is_admin(text) to anon, authenticated;

-- ---------- 4. 存储桶 photos（公开读；匿名只允许上传与删除对象）----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "xmas_photos_insert" on storage.objects;
create policy "xmas_photos_insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'photos');

drop policy if exists "xmas_photos_read" on storage.objects;
create policy "xmas_photos_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'photos');

drop policy if exists "xmas_photos_delete" on storage.objects;
create policy "xmas_photos_delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'photos');

-- 完成！
