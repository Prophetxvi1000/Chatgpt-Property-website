create schema if not exists catalogue_private;
revoke all on schema catalogue_private from public, anon, authenticated;

-- One property can be advertised by several agencies. Unconfirmed matches stay separate.
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.listings rename column listed_on to first_listed_on;
alter table public.listings
  add column property_id uuid references public.properties (id),
  add column description text not null default '',
  add column last_verified_at timestamptz,
  add column price_per_m2_eur integer generated always as
    (round(price_eur::numeric / nullif(area_m2, 0))::integer) stored;

insert into public.properties (id) select id from public.listings;
update public.listings set property_id = id;
alter table public.listings alter column property_id set not null;

alter table public.listings drop constraint listings_status_check;
alter table public.listings
  add constraint listings_status_check check (status in ('draft', 'available', 'under_offer', 'sold', 'withdrawn', 'unavailable')),
  add constraint listings_reference_check check (external_id = btrim(external_id) and length(external_id) between 1 and 150),
  add constraint listings_title_check check (length(btrim(title)) between 1 and 220),
  add constraint listings_locality_check check (length(btrim(locality)) between 1 and 120),
  add constraint listings_description_check check (length(description) <= 12000),
  add constraint listings_type_check check (property_type in ('Apartment', 'Townhouse', 'Villa', 'Farmhouse', 'Penthouse', 'Maisonette')),
  add constraint listings_source_url_check check (length(source_url) <= 2048 and source_url ~ '^https://[^[:space:]@/?#]+([/?#][^[:space:]]*)?$'),
  add constraint listings_location_bounds_check check (
    not extensions.st_isempty(location)
    and extensions.st_x(location) between 14.1 and 14.65
    and extensions.st_y(location) between 35.75 and 36.16
  ),
  add constraint listings_verified_on_check check (
    first_listed_on is null or last_verified_at is null
    or first_listed_on <= (last_verified_at at time zone 'UTC')::date
  );
alter table public.agencies
  add constraint agencies_name_check check (length(btrim(name)) between 1 and 160),
  add constraint agencies_website_check check (length(website_url) <= 2048 and website_url ~ '^https://[^[:space:]@/?#]+([/?#][^[:space:]]*)?$');

create function catalogue_private.generalize_listing_location()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.location_precision = 'approximate' then
    new.location := extensions.st_snaptogrid(new.location, 0.001);
  end if;
  return new;
end;
$$;

create trigger generalize_listing_location
  before insert or update of location, location_precision on public.listings
  for each row execute function catalogue_private.generalize_listing_location();

update public.listings set location = location where location_precision = 'approximate';

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  position smallint not null default 0 check (position >= 0),
  image_url text not null,
  alt_text text not null default '' check (length(alt_text) <= 300),
  permission_basis text not null default 'unverified' check (
    permission_basis in ('unverified', 'agency_permission', 'licensed', 'owned', 'demo')
  ),
  is_public boolean not null default false,
  unique (listing_id, position),
  check (not is_public or (
    length(image_url) <= 2048 and (
      (permission_basis = 'demo' and image_url ~ '^/images/home-[1-9]\.webp$')
      or (
        permission_basis in ('agency_permission', 'licensed', 'owned')
        and image_url ~ '^https://[^[:space:]@/?#]+([/?#][^[:space:]]*)?$'
      )
    )
  ))
);

-- Preserve previous image references for rights review, with publication disabled.
insert into public.listing_images (listing_id, image_url)
select id, photo_url from public.listings;
alter table public.listings drop column photo_url;

create table public.listing_price_history (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.listings (id) on delete cascade,
  price_eur integer not null check (price_eur > 0),
  recorded_at timestamptz not null default clock_timestamp()
);

insert into public.listing_price_history (listing_id, price_eur)
select id, price_eur from public.listings;

create function catalogue_private.record_listing_price()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.price_eur is distinct from old.price_eur then
    insert into public.listing_price_history (listing_id, price_eur)
    values (new.id, new.price_eur);
  end if;
  return new;
end;
$$;

create trigger record_listing_price
  after insert or update of price_eur on public.listings
  for each row execute function catalogue_private.record_listing_price();

create table public.listing_duplicate_candidates (
  listing_id_a uuid not null references public.listings (id) on delete cascade,
  listing_id_b uuid not null references public.listings (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  evidence text not null check (length(btrim(evidence)) between 1 and 1000),
  detected_at timestamptz not null default now(),
  reviewed_at timestamptz,
  primary key (listing_id_a, listing_id_b),
  check (listing_id_a < listing_id_b),
  check ((status = 'pending') = (reviewed_at is null))
);

create function catalogue_private.validate_duplicate_pair()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.listings a
    join public.listings b on a.agency_id = b.agency_id
    where a.id = new.listing_id_a and b.id = new.listing_id_b
  ) then
    raise exception 'Duplicate candidates must come from different agencies' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_duplicate_pair
  before insert or update of listing_id_a, listing_id_b on public.listing_duplicate_candidates
  for each row execute function catalogue_private.validate_duplicate_pair();

create index listings_property_idx on public.listings (property_id);
create index listings_available_id_idx on public.listings (id) where status = 'available';
create index listings_available_price_idx on public.listings (price_eur, id) where status = 'available';
create index listings_available_unit_price_idx on public.listings (price_per_m2_eur, id) where status = 'available';
create index listings_available_area_idx on public.listings (area_m2, id) where status = 'available';
create index listings_available_locality_specs_idx
  on public.listings (lower(locality), property_type, bedrooms, area_m2)
  where status = 'available';
create index listings_available_exact_geography_idx
  on public.listings using gist ((location::extensions.geography))
  where status = 'available' and location_precision = 'exact';
create index listing_price_history_lookup_idx
  on public.listing_price_history (listing_id, recorded_at desc, id desc);
create index listing_duplicate_candidates_reverse_idx on public.listing_duplicate_candidates (listing_id_b);

alter table public.properties enable row level security;
alter table public.listing_images enable row level security;
alter table public.listing_price_history enable row level security;
alter table public.listing_duplicate_candidates enable row level security;

drop policy "Read agencies with available listings" on public.agencies;
drop policy "Read available listings" on public.listings;

revoke all on public.properties, public.agencies, public.listings, public.listing_images,
  public.listing_price_history, public.listing_duplicate_candidates from public, anon, authenticated;
revoke all on public.listing_price_history from service_role;
grant select on public.listing_price_history to service_role;
grant select, insert, update, delete on public.properties, public.agencies,
  public.listings, public.listing_images, public.listing_duplicate_candidates to service_role;
revoke all on all functions in schema catalogue_private from public, anon, authenticated;

-- Deliberately exposed read surface. The UUID cursor gives deterministic keyset pagination.
create function public.get_catalogue(
  p_after_id uuid default null,
  p_limit integer default 100,
  p_bbox double precision[] default null,
  p_polygon jsonb default null
)
returns table (
  id uuid, property_id uuid, agency_id uuid, agency text, reference text, source_url text,
  title text, description text, locality text, island text, property_type text, price_eur integer,
  price_per_m2_eur integer, bedrooms smallint, bathrooms smallint, area_m2 integer,
  external_area_m2 integer, property_condition text, floor_level smallint, has_garage boolean,
  has_lift boolean, tenure text, listed_on date, last_verified_at timestamptz, status text,
  longitude double precision, latitude double precision, location_precision text,
  photo_url text, photo_alt text, is_fictional boolean
)
language plpgsql stable security definer
set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  viewport extensions.geometry;
  drawn_area extensions.geometry;
begin
  if p_limit is null or p_limit not between 1 and 500 then
    raise exception 'Page size must be between 1 and 500' using errcode = '22023';
  end if;
  if p_bbox is not null then
    if array_ndims(p_bbox) is distinct from 1 or array_length(p_bbox, 1) is distinct from 4
       or array_lower(p_bbox, 1) is distinct from 1
       or (p_bbox[1] >= -180 and p_bbox[2] >= -90
       and p_bbox[3] <= 180 and p_bbox[4] <= 90
       and p_bbox[1] < p_bbox[3] and p_bbox[2] < p_bbox[4]) is not true then
      raise exception 'Invalid bounding box' using errcode = '22023';
    end if;
    viewport := extensions.st_makeenvelope(p_bbox[1], p_bbox[2], p_bbox[3], p_bbox[4], 4326);
  end if;
  if p_polygon is not null then
    if octet_length(p_polygon::text) > 16000 or p_polygon->>'type' is distinct from 'Polygon' then
      raise exception 'Expected a GeoJSON Polygon with up to 200 coordinates' using errcode = '22023';
    end if;
    begin
      drawn_area := extensions.st_setsrid(extensions.st_geomfromgeojson(p_polygon), 4326);
    exception when data_exception or internal_error then
      raise exception 'Invalid GeoJSON polygon' using errcode = '22023';
    end;
    if extensions.st_isempty(drawn_area) or extensions.st_npoints(drawn_area) > 200
       or extensions.st_ndims(drawn_area) <> 2
       or not extensions.st_isvalid(drawn_area)
       or not extensions.st_coveredby(drawn_area, extensions.st_makeenvelope(-180, -90, 180, 90, 4326)) then
      raise exception 'Invalid search polygon' using errcode = '22023';
    end if;
  end if;

  return query
    with page as materialized (
      select l.*
      from public.listings l
      where l.status = 'available'
        and (p_after_id is null or l.id > p_after_id)
        and (viewport is null or extensions.st_intersects(l.location, viewport))
        and (drawn_area is null or extensions.st_intersects(l.location, drawn_area))
      order by l.id limit p_limit
    )
    select l.id, l.property_id, l.agency_id, a.name, l.external_id, l.source_url,
      l.title, l.description, l.locality, l.island, l.property_type, l.price_eur,
      l.price_per_m2_eur, l.bedrooms, l.bathrooms, l.area_m2, l.external_area_m2,
      l.property_condition, l.floor_level, l.has_garage, l.has_lift, l.tenure,
      l.first_listed_on, l.last_verified_at, l.status,
      extensions.st_x(l.location), extensions.st_y(l.location), l.location_precision,
      image.image_url, image.alt_text, l.is_fictional
    from page l
    join public.agencies a on a.id = l.agency_id
    left join lateral (
      select i.image_url, i.alt_text from public.listing_images i
      where i.listing_id = l.id and i.is_public
        and (i.permission_basis <> 'demo' or l.is_fictional)
      order by i.position limit 1
    ) image on true
    order by l.id;
end;
$$;

revoke all on function public.get_catalogue(uuid, integer, double precision[], jsonb) from public, anon, authenticated;
grant execute on function public.get_catalogue(uuid, integer, double precision[], jsonb) to anon, authenticated, service_role;

-- A review hint only. Approximate locations are excluded from proximity matching.
create function public.find_listing_duplicate_candidates(p_listing_id uuid)
returns table (candidate_listing_id uuid, distance_metres double precision)
language sql stable security definer set search_path = '' as $$
  select b.id, extensions.st_distance(a.location::extensions.geography, b.location::extensions.geography)
  from public.listings a
  join public.listings b on b.agency_id <> a.agency_id and b.property_id <> a.property_id
    and b.is_fictional = a.is_fictional
    and lower(b.locality) = lower(a.locality) and b.property_type = a.property_type
    and b.bedrooms = a.bedrooms
    and b.area_m2 between a.area_m2 * 0.95 and a.area_m2 * 1.05
    and b.price_eur between a.price_eur * 0.85 and a.price_eur * 1.15
    and extensions.st_dwithin(a.location::extensions.geography, b.location::extensions.geography, 75)
  where a.id = p_listing_id and a.status = 'available' and b.status = 'available'
    and a.location_precision = 'exact' and b.location_precision = 'exact'
  order by 2, b.id
  limit 100;
$$;

revoke all on function public.find_listing_duplicate_candidates(uuid) from public, anon, authenticated;
grant execute on function public.find_listing_duplicate_candidates(uuid) to service_role;
