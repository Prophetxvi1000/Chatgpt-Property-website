alter table public.listings
  add column external_area_m2 integer check (external_area_m2 >= 0),
  add column property_condition text check (property_condition in ('Finished', 'Furnished', 'Shell form', 'On plan')),
  add column floor_level smallint,
  add column has_garage boolean,
  add column has_lift boolean,
  add column tenure text check (tenure in ('Freehold', 'Ground rent')),
  add column listed_on date;

create index listings_available_listed_on_idx
  on public.listings (listed_on desc)
  where status = 'available';
