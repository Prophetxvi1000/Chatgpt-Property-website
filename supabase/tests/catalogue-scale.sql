\set ON_ERROR_STOP on
\timing on
begin;

insert into public.properties (id)
select ('e0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
from generate_series(1, 100000) as g(n);

insert into public.listings (
  id, property_id, agency_id, external_id, source_url, title, locality, island,
  property_type, price_eur, bedrooms, bathrooms, area_m2, location, location_precision, status, is_fictional
)
select ('f0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
  ('e0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
  'c0000000-0000-4000-8000-000000000001', 'scale-' || n,
  'https://scale.invalid/' || n, 'Capacity test', 'Mosta', 'Malta', 'Apartment',
  220000 + n, 2, 1, 100,
  extensions.st_setsrid(extensions.st_makepoint(14.20 + (n % 400) * 0.0009, 35.82 + (n / 400) * 0.0009), 4326),
  'exact', 'available', true
from generate_series(1, 100000) as g(n);

analyze public.listings;
do $$
declare
  plan json;
begin
  if (select count(*) from public.listings where status = 'available') < 100000 then
    raise exception 'Capacity fixtures missing';
  end if;
  if (select count(*) from public.get_catalogue(
    p_after_id => 'f0000000-0000-4000-8000-000000090000', p_limit => 500
  )) <> 500 then raise exception 'Deep UUID pagination returned the wrong count'; end if;
  execute $query$
    explain (format json) select id from public.listings
    where status = 'available'
      and extensions.st_intersects(location, extensions.st_makeenvelope(14.417, 35.913, 14.421, 35.917, 4326))
  $query$ into plan;
  if position('listings_available_location_idx' in plan::text) = 0 then
    raise exception 'The selective viewport did not use the spatial index';
  end if;
end;
$$;

explain (analyze, buffers)
select id from public.listings where status = 'available'
  and extensions.st_intersects(location, extensions.st_makeenvelope(14.417, 35.913, 14.421, 35.917, 4326));

rollback;
