create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
set search_path = public, extensions;

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website_url text not null unique
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id),
  external_id text not null,
  source_url text not null,
  title text not null,
  locality text not null,
  island text not null check (island in ('Malta', 'Gozo')),
  property_type text not null,
  price_eur integer not null check (price_eur > 0),
  bedrooms smallint not null check (bedrooms >= 0),
  bathrooms smallint not null check (bathrooms >= 0),
  area_m2 integer not null check (area_m2 > 0),
  location geometry(Point, 4326) not null,
  photo_url text not null,
  is_fictional boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'available', 'withdrawn')),
  last_seen_at timestamptz not null default now(),
  unique (agency_id, external_id)
);

create index listings_available_search_idx
  on public.listings (island, property_type, price_eur)
  where status = 'available';
create index listings_available_location_idx
  on public.listings using gist (location)
  where status = 'available';

alter table public.agencies enable row level security;
alter table public.listings enable row level security;

revoke all on public.agencies, public.listings from anon, authenticated;
grant select on public.agencies, public.listings to anon, authenticated;

create policy "Read available listings"
  on public.listings for select to anon, authenticated
  using (status = 'available');

create policy "Read agencies with available listings"
  on public.agencies for select to anon, authenticated
  using (exists (
    select 1 from public.listings
    where listings.agency_id = agencies.id and listings.status = 'available'
  ));
