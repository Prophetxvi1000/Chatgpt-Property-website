create table public.listing_import_sources (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  authorization_reference text not null check (length(btrim(authorization_reference)) between 1 and 1000),
  listing_origins text[] not null check (cardinality(listing_origins) > 0),
  image_origins text[] not null default array[]::text[],
  image_permission_basis text check (image_permission_basis in ('agency_permission', 'licensed', 'owned')),
  enabled boolean not null default false,
  check (cardinality(image_origins) = 0 or image_permission_basis is not null)
);

create table public.listing_import_batches (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.listing_import_sources (id),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  received_at timestamptz not null default now(),
  unique (source_id, sha256)
);

create table public.listing_import_candidates (
  batch_id uuid not null references public.listing_import_batches (id) on delete cascade,
  external_id text not null check (length(external_id) between 1 and 150),
  payload jsonb not null,
  reviewed_by text,
  verified_at timestamptz,
  applied_at timestamptz,
  primary key (batch_id, external_id),
  check (jsonb_typeof(payload) = 'object' and payload->>'external_id' is not distinct from external_id),
  check ((applied_at is null and reviewed_by is null and verified_at is null) or
    (applied_at is not null and reviewed_by is not null and verified_at is not null))
);

alter table public.listings add column import_source_id uuid references public.listing_import_sources (id);
alter table public.listing_images add column import_source_id uuid references public.listing_import_sources (id);
create index listings_import_source_idx on public.listings (import_source_id) where import_source_id is not null;
create index images_import_source_idx on public.listing_images (import_source_id) where import_source_id is not null;

alter table public.listing_import_sources enable row level security;
alter table public.listing_import_batches enable row level security;
alter table public.listing_import_candidates enable row level security;
revoke all on public.listing_import_sources, public.listing_import_batches, public.listing_import_candidates
  from public, anon, authenticated, service_role;
grant select on public.listing_import_sources, public.listing_import_batches, public.listing_import_candidates to service_role;

create function catalogue_private.withdraw_revoked_import()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.enabled and (
    not new.enabled or new.authorization_reference is distinct from old.authorization_reference
    or new.listing_origins is distinct from old.listing_origins or new.agency_id is distinct from old.agency_id
  ) then
    update public.listings set status = 'withdrawn'
    where import_source_id = old.id and status = 'available';
    update public.listing_images set is_public = false where import_source_id = old.id and is_public;
  elsif old.enabled and (new.image_origins is distinct from old.image_origins
    or new.image_permission_basis is distinct from old.image_permission_basis) then
    update public.listing_images set is_public = false where import_source_id = old.id and is_public;
  end if;
  return new;
end;
$$;
create trigger withdraw_revoked_import after update on public.listing_import_sources
  for each row execute function catalogue_private.withdraw_revoked_import();
revoke all on function catalogue_private.withdraw_revoked_import() from public, anon, authenticated;

create function catalogue_private.import_url_allowed(p_url text, p_origins text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    length(p_url) <= 2048 and p_url ~ '^https://[^[:space:]@/?#]+/[^[:space:]#]*$'
    and exists (
      select 1 from unnest(p_origins) as allowed(origin)
      where allowed.origin ~ '^https://[^[:space:]@/?#]+$' and starts_with(p_url, allowed.origin || '/')
    ), false
  );
$$;
revoke all on function catalogue_private.import_url_allowed(text, text[]) from public, anon, authenticated;

create function public.stage_listing_import(p_source text, p_sha256 text, p_rows jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  source public.listing_import_sources%rowtype;
  batch uuid;
begin
  select * into source from public.listing_import_sources where slug = p_source and enabled for share;
  if not found then raise exception 'Import: source is not enabled'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Import: invalid feed metadata';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Import: use between 1 and 500 rows per file';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_rows) r(item)
    where jsonb_typeof(item) <> 'object'
      or coalesce(length(btrim(item->>'external_id')), 0) not between 1 and 150
      or not catalogue_private.import_url_allowed(item->>'source_url', source.listing_origins)
      or ((item->>'image_url') is not null and
        (source.image_permission_basis is null
          or not catalogue_private.import_url_allowed(item->>'image_url', source.image_origins)))
  ) then
    raise exception 'Import: invalid reference or listing or image URL outside the authorised origins';
  end if;
  if (select count(distinct item->>'external_id') from jsonb_array_elements(p_rows) r(item)) <> jsonb_array_length(p_rows) then
    raise exception 'Import: duplicate reference in feed';
  end if;

  insert into public.listing_import_batches (source_id, sha256) values (source.id, p_sha256)
  on conflict (source_id, sha256) do nothing returning id into batch;
  if batch is null then
    select id into batch from public.listing_import_batches where source_id = source.id and sha256 = p_sha256;
    if (select count(*) from public.listing_import_candidates where batch_id = batch) <> jsonb_array_length(p_rows)
      or exists (
        select 1 from jsonb_array_elements(p_rows) r(item)
        where not exists (
          select 1 from public.listing_import_candidates c where c.batch_id = batch
            and c.external_id = item->>'external_id' and c.payload = item
        )
      ) then raise exception 'Import: this file checksum already has a different staged payload'; end if;
  else
    insert into public.listing_import_candidates (batch_id, external_id, payload)
    select batch, item->>'external_id', item from jsonb_array_elements(p_rows) r(item);
  end if;
  return batch;
end;
$$;

create function public.publish_reviewed_listing_import(
  p_batch uuid, p_reviewed jsonb, p_reviewer text, p_verified_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  source public.listing_import_sources%rowtype;
  candidate public.listing_import_candidates%rowtype;
  original public.listings%rowtype;
  listing public.listings%rowtype;
  snapshot jsonb;
  property uuid;
  imported_listing_id uuid;
  applied integer := 0;
  unchanged integer := 0;
  seen text[] := array[]::text[];
begin
  if jsonb_typeof(p_reviewed) is distinct from 'array'
    or coalesce(length(btrim(p_reviewer)), 0) not between 1 and 160
    or p_verified_at is null or not isfinite(p_verified_at) or p_verified_at > now() then
    raise exception 'Import: supply verified rows, reviewer and a non-future verification timestamp';
  end if;
  if jsonb_array_length(p_reviewed) not between 1 and 500 then raise exception 'Import: review 1 to 500 records'; end if;

  select s.* into source
  from public.listing_import_sources s join public.listing_import_batches b on b.source_id = s.id
  where b.id = p_batch and s.enabled for share of s;
  if not found then raise exception 'Import: batch source is not enabled'; end if;

  for snapshot in select item from jsonb_array_elements(p_reviewed) r(item) order by item->>'external_id' loop
    select * into candidate from public.listing_import_candidates
    where batch_id = p_batch and external_id = snapshot->>'external_id' for update;
    if not found or candidate.payload is distinct from snapshot then
      raise exception 'Import: original verification does not match the staged record';
    end if;
    if candidate.external_id = any(seen) then raise exception 'Import: duplicate reference in verification'; end if;
    seen := array_append(seen, candidate.external_id);
    if candidate.applied_at is not null then unchanged := unchanged + 1; continue; end if;
    if not catalogue_private.import_url_allowed(snapshot->>'source_url', source.listing_origins)
      or ((snapshot->>'image_url') is not null and
        (source.image_permission_basis is null or not catalogue_private.import_url_allowed(snapshot->>'image_url', source.image_origins))) then
      raise exception 'Import: listing or image URL outside the current authorised origins';
    end if;

    if snapshot->>'transaction_type' is distinct from 'sale' then
      raise exception 'Import: only reviewed sale listings can be applied';
    end if;
    listing := jsonb_populate_record(null::public.listings, snapshot);

    perform pg_advisory_xact_lock(hashtextextended(source.agency_id::text || '/' || candidate.external_id, 0));
    select * into original from public.listings
    where agency_id = source.agency_id and external_id = candidate.external_id for update;
    if found and (original.is_fictional
      or (original.import_source_id is null and original.source_url is distinct from listing.source_url)
      or (original.import_source_id is not null and original.import_source_id <> source.id)) then
      raise exception 'Import: existing reference belongs to a different source';
    end if;
    if original.last_verified_at >= p_verified_at then raise exception 'Import: a newer or equally recent review already exists'; end if;

    if listing.status = 'available' then
      if coalesce(length(btrim(listing.title)), 0) = 0 or coalesce(length(btrim(listing.locality)), 0) = 0
        or listing.island is null or listing.property_type is null or listing.price_eur is null
        or listing.bedrooms is null or listing.bathrooms is null or listing.area_m2 is null
        or snapshot->>'longitude' is null or snapshot->>'latitude' is null or listing.location_precision is null then
        raise exception 'Import: available listing is missing required specifications or a publishable map location';
      end if;
      property := original.property_id;
      if property is null then insert into public.properties default values returning id into property; end if;

      insert into public.listings as existing (
        property_id, agency_id, external_id, source_url, title, description, locality, island,
        property_type, price_eur, bedrooms, bathrooms, area_m2, external_area_m2,
        property_condition, floor_level, has_garage, has_lift, tenure, location, location_precision,
        first_listed_on, last_verified_at, last_seen_at, status, is_fictional, import_source_id
      )
      values (
        property, source.agency_id, candidate.external_id, listing.source_url, listing.title,
        coalesce(listing.description, ''), listing.locality, listing.island, listing.property_type,
        listing.price_eur, listing.bedrooms, listing.bathrooms, listing.area_m2, listing.external_area_m2,
        listing.property_condition, listing.floor_level, listing.has_garage, listing.has_lift, listing.tenure,
        extensions.st_setsrid(extensions.st_makepoint((snapshot->>'longitude')::float8, (snapshot->>'latitude')::float8), 4326),
        listing.location_precision, coalesce(listing.first_listed_on, original.first_listed_on),
        p_verified_at, p_verified_at, 'available', false, source.id
      )
      on conflict (agency_id, external_id) do update set
        source_url = excluded.source_url, title = excluded.title, description = excluded.description, locality = excluded.locality, island = excluded.island,
        property_type = excluded.property_type, price_eur = excluded.price_eur, bedrooms = excluded.bedrooms,
        bathrooms = excluded.bathrooms, area_m2 = excluded.area_m2, external_area_m2 = excluded.external_area_m2,
        property_condition = excluded.property_condition, floor_level = excluded.floor_level, has_garage = excluded.has_garage,
        has_lift = excluded.has_lift, tenure = excluded.tenure, location = excluded.location,
        location_precision = excluded.location_precision, first_listed_on = excluded.first_listed_on,
        last_verified_at = excluded.last_verified_at, last_seen_at = excluded.last_seen_at,
        status = excluded.status, import_source_id = excluded.import_source_id
      where not existing.is_fictional
        and (existing.import_source_id = source.id or
          (existing.import_source_id is null and existing.source_url = excluded.source_url))
        and (existing.last_verified_at is null or existing.last_verified_at < p_verified_at)
      returning id into imported_listing_id;
      if not found then raise exception 'Import: existing reference changed during review'; end if;

      update public.listing_images set is_public = false
      where listing_images.listing_id = imported_listing_id and import_source_id = source.id and is_public;
      if snapshot->>'image_url' is not null then
        insert into public.listing_images as image (listing_id, position, image_url, alt_text, permission_basis, is_public, import_source_id)
        values (imported_listing_id, 30000, snapshot->>'image_url', coalesce(snapshot->>'image_alt', ''), source.image_permission_basis, true, source.id)
        on conflict (listing_id, position) do update set image_url = excluded.image_url, alt_text = excluded.alt_text,
          permission_basis = excluded.permission_basis, is_public = true
        where image.import_source_id = source.id;
        if not found then raise exception 'Import: reserved import image position is already in use'; end if;
      end if;
    elsif listing.status in ('withdrawn', 'sold', 'under_offer', 'unavailable') then
      if original.id is null or original.import_source_id is distinct from source.id then
        raise exception 'Import: availability changes require a previous import from this source';
      end if;
      update public.listings set status = listing.status, source_url = listing.source_url,
        last_verified_at = p_verified_at, last_seen_at = p_verified_at where id = original.id;
    else
      raise exception 'Import: the original listing availability must be recorded';
    end if;

    update public.listing_import_candidates set reviewed_by = btrim(p_reviewer), verified_at = p_verified_at, applied_at = now()
    where batch_id = p_batch and external_id = candidate.external_id;
    applied := applied + 1;
  end loop;
  return jsonb_build_object('applied', applied, 'already_applied', unchanged);
end;
$$;

revoke all on function public.stage_listing_import(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.publish_reviewed_listing_import(uuid, jsonb, text, timestamptz) from public, anon, authenticated;
grant execute on function public.stage_listing_import(text, text, jsonb) to service_role;
grant execute on function public.publish_reviewed_listing_import(uuid, jsonb, text, timestamptz) to service_role;
