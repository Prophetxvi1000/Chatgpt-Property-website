alter table public.listings
  add column location_precision text not null default 'approximate'
    check (location_precision in ('exact', 'approximate'));

comment on column public.listings.location is
  'Public display coordinates. For approximate locations use a coarse locality reference point.';
