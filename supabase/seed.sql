-- Fictional sample catalogue. Stable UUIDs make reseeding repeatable.

insert into public.agencies (id, name, website_url) values
  ('c0000000-0000-4000-8000-000000000001', 'Demo Agency – Harbour', 'https://demo-agency-1.invalid'),
  ('c0000000-0000-4000-8000-000000000002', 'Demo Agency – Limestone', 'https://demo-agency-2.invalid'),
  ('c0000000-0000-4000-8000-000000000003', 'Demo Agency – Islands', 'https://demo-agency-3.invalid'),
  ('c0000000-0000-4000-8000-000000000004', 'Demo Agency – Coast', 'https://demo-agency-4.invalid')
on conflict (id) do nothing;

insert into public.properties (id)
select ('b0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
from generate_series(1, 50) as g(n)
on conflict (id) do nothing;

with sample (
  row_number, agency_number, title, locality, island, property_type, price_eur, bedrooms, bathrooms,
  area_m2, external_area_m2, property_condition, floor_level, has_garage, has_lift, tenure,
  first_listed_on, longitude, latitude, location_precision
) as (values
  (1, 1, 'Seafront Apartment', 'Sliema', 'Malta', 'Apartment', 495000, 2, 2, 112, 0, 'Finished', 0, true, false, 'Freehold', '2026-12-09', 14.5038, 35.9113, 'exact'),
  (2, 1, 'Limestone Townhouse', 'Valletta', 'Malta', 'Townhouse', 685000, 3, 2, 188, 11, 'Furnished', 1, false, false, 'Freehold', '2026-11-22', 14.512, 35.899, 'approximate'),
  (3, 1, 'Villa with Pool', 'Mellieħa', 'Malta', 'Villa', 895000, 4, 3, 265, 18, 'Shell form', 2, false, true, 'Freehold', '2026-11-05', 14.361, 35.96, 'approximate'),
  (4, 2, 'Courtyard Farmhouse', 'Għarb', 'Gozo', 'Farmhouse', 580000, 3, 3, 218, 25, 'On plan', 3, true, true, 'Freehold', '2026-10-19', 14.209, 36.061, 'approximate'),
  (5, 2, 'Terrace Penthouse', 'St Julian’s', 'Malta', 'Penthouse', 550000, 2, 2, 137, 32, 'Finished', 4, false, true, 'Freehold', '2026-12-06', 14.4907, 35.9212, 'exact'),
  (6, 2, 'Renovated Maisonette', 'Rabat', 'Malta', 'Maisonette', 320000, 2, 1, 106, 39, 'Furnished', 5, false, false, 'Ground rent', '2026-11-19', 14.398, 35.883, 'approximate'),
  (7, 3, 'Traditional Townhouse', 'Victoria', 'Gozo', 'Townhouse', 395000, 3, 2, 155, 46, 'Shell form', 0, true, false, 'Ground rent', '2026-11-02', 14.24, 36.045, 'approximate'),
  (8, 3, 'Light-filled Apartment', 'Marsaskala', 'Malta', 'Apartment', 285000, 2, 1, 88, 53, 'On plan', 1, false, true, 'Freehold', '2026-10-16', 14.567, 35.863, 'approximate'),
  (9, 3, 'Garden Villa', 'Birżebbuġa', 'Malta', 'Villa', 780000, 4, 3, 240, 0, 'Finished', 2, false, true, 'Freehold', '2026-12-03', 14.5287, 35.8258, 'exact'),
  (10, 4, 'Seafront Apartment', 'Mdina', 'Malta', 'Apartment', 521000, 2, 2, 113, 67, 'Furnished', 3, true, true, 'Freehold', '2026-11-16', 14.403, 35.886, 'approximate'),
  (11, 4, 'Limestone Townhouse', 'Xagħra', 'Gozo', 'Townhouse', 717500, 3, 2, 190, 74, 'Shell form', 4, false, false, 'Freehold', '2026-10-30', 14.264, 36.05, 'approximate'),
  (12, 4, 'Villa with Pool', 'Żebbuġ', 'Malta', 'Villa', 862500, 4, 3, 268, 81, 'On plan', -1, false, false, 'Freehold', '2026-10-13', 14.441, 35.872, 'approximate'),
  (13, 1, 'Courtyard Farmhouse', 'Gżira', 'Malta', 'Farmhouse', 554000, 3, 3, 222, 8, 'Finished', 0, true, true, 'Ground rent', '2026-11-30', 14.4934, 35.9052, 'exact'),
  (14, 1, 'Terrace Penthouse', 'Nadur', 'Gozo', 'Penthouse', 530500, 2, 2, 142, 15, 'Furnished', 1, false, true, 'Ground rent', '2026-11-13', 14.296, 36.038, 'approximate'),
  (15, 1, 'Renovated Maisonette', 'Siġġiewi', 'Malta', 'Maisonette', 307000, 2, 1, 112, 22, 'Shell form', 2, false, true, 'Freehold', '2026-10-27', 14.439, 35.856, 'approximate'),
  (16, 2, 'Traditional Townhouse', 'St Paul’s Bay', 'Malta', 'Townhouse', 388500, 3, 2, 162, 29, 'On plan', 3, true, false, 'Freehold', '2026-10-10', 14.4, 35.949, 'approximate'),
  (17, 2, 'Light-filled Apartment', 'Għajnsielem', 'Gozo', 'Apartment', 285000, 2, 1, 96, 0, 'Finished', 4, false, false, 'Freehold', '2026-11-27', 14.29, 36.0258, 'exact'),
  (18, 2, 'Garden Villa', 'Birgu', 'Malta', 'Villa', 786500, 4, 3, 232, 43, 'Furnished', 5, false, true, 'Freehold', '2026-11-10', 14.521, 35.889, 'approximate'),
  (19, 3, 'Seafront Apartment', 'Mosta', 'Malta', 'Apartment', 508000, 2, 2, 105, 50, 'Shell form', 0, true, true, 'Freehold', '2026-10-24', 14.426, 35.91, 'approximate'),
  (20, 3, 'Limestone Townhouse', 'Qala', 'Gozo', 'Townhouse', 704500, 3, 2, 182, 57, 'On plan', 1, false, true, 'Ground rent', '2026-10-07', 14.311, 36.035, 'approximate'),
  (21, 3, 'Villa with Pool', 'Naxxar', 'Malta', 'Villa', 921000, 4, 3, 260, 64, 'Finished', 2, false, false, 'Ground rent', '2026-11-24', 14.4447, 35.9138, 'exact'),
  (22, 4, 'Courtyard Farmhouse', 'Sannat', 'Gozo', 'Farmhouse', 612500, 3, 3, 214, 71, 'Furnished', 3, true, false, 'Freehold', '2026-11-07', 14.244, 36.025, 'approximate'),
  (23, 4, 'Terrace Penthouse', 'Marsaxlokk', 'Malta', 'Penthouse', 517500, 2, 2, 134, 78, 'Shell form', 4, false, true, 'Freehold', '2026-10-21', 14.544, 35.842, 'approximate'),
  (24, 4, 'Renovated Maisonette', 'Kalkara', 'Malta', 'Maisonette', 294000, 2, 1, 104, 5, 'On plan', -1, false, true, 'Freehold', '2026-12-08', 14.529, 35.89, 'approximate'),
  (25, 1, 'Traditional Townhouse', 'San Lawrenz', 'Gozo', 'Townhouse', 375500, 3, 2, 154, 0, 'Finished', 0, true, true, 'Freehold', '2026-11-21', 14.2034, 36.054, 'exact'),
  (26, 1, 'Light-filled Apartment', 'Sliema', 'Malta', 'Apartment', 272000, 2, 1, 88, 19, 'Furnished', 1, false, false, 'Freehold', '2026-11-04', 14.504, 35.911, 'approximate'),
  (27, 1, 'Garden Villa', 'Valletta', 'Malta', 'Villa', 773500, 4, 3, 241, 26, 'Shell form', 2, false, false, 'Ground rent', '2026-10-18', 14.512, 35.899, 'approximate'),
  (28, 2, 'Seafront Apartment', 'Mellieħa', 'Malta', 'Apartment', 495000, 2, 2, 114, 33, 'On plan', 3, true, true, 'Ground rent', '2026-12-05', 14.361, 35.96, 'approximate'),
  (29, 2, 'Limestone Townhouse', 'Għarb', 'Gozo', 'Townhouse', 691500, 3, 2, 191, 40, 'Finished', 4, false, true, 'Freehold', '2026-11-18', 14.20835, 36.0612, 'exact'),
  (30, 2, 'Villa with Pool', 'St Julian’s', 'Malta', 'Villa', 908000, 4, 3, 269, 47, 'Furnished', 5, false, true, 'Freehold', '2026-11-01', 14.491, 35.921, 'approximate'),
  (31, 3, 'Courtyard Farmhouse', 'Rabat', 'Malta', 'Farmhouse', 599500, 3, 3, 223, 54, 'Shell form', 0, true, false, 'Freehold', '2026-10-15', 14.398, 35.883, 'approximate'),
  (32, 3, 'Terrace Penthouse', 'Victoria', 'Gozo', 'Penthouse', 576000, 2, 2, 143, 61, 'On plan', 1, false, false, 'Freehold', '2026-12-02', 14.24, 36.045, 'approximate'),
  (33, 3, 'Renovated Maisonette', 'Marsaskala', 'Malta', 'Maisonette', 352500, 2, 1, 113, 0, 'Finished', 2, false, true, 'Freehold', '2026-11-15', 14.56665, 35.863, 'exact'),
  (34, 4, 'Traditional Townhouse', 'Birżebbuġa', 'Malta', 'Townhouse', 362500, 3, 2, 163, 75, 'Furnished', 3, true, true, 'Ground rent', '2026-10-29', 14.529, 35.826, 'approximate'),
  (35, 4, 'Light-filled Apartment', 'Mdina', 'Malta', 'Apartment', 259000, 2, 1, 80, 82, 'Shell form', 4, false, true, 'Ground rent', '2026-10-12', 14.403, 35.886, 'approximate'),
  (36, 4, 'Garden Villa', 'Xagħra', 'Gozo', 'Villa', 760500, 4, 3, 233, 9, 'On plan', -1, false, false, 'Freehold', '2026-11-29', 14.264, 36.05, 'approximate'),
  (37, 1, 'Seafront Apartment', 'Żebbuġ', 'Malta', 'Apartment', 482000, 2, 2, 106, 16, 'Finished', 0, true, false, 'Freehold', '2026-11-12', 14.44065, 35.8725, 'exact'),
  (38, 1, 'Limestone Townhouse', 'Gżira', 'Malta', 'Townhouse', 678500, 3, 2, 183, 23, 'Furnished', 1, false, true, 'Freehold', '2026-10-26', 14.493, 35.905, 'approximate'),
  (39, 1, 'Villa with Pool', 'Nadur', 'Gozo', 'Villa', 895000, 4, 3, 261, 30, 'Shell form', 2, false, true, 'Freehold', '2026-10-09', 14.296, 36.038, 'approximate'),
  (40, 2, 'Courtyard Farmhouse', 'Siġġiewi', 'Malta', 'Farmhouse', 586500, 3, 3, 215, 37, 'On plan', 3, true, true, 'Freehold', '2026-11-26', 14.439, 35.856, 'approximate'),
  (41, 2, 'Terrace Penthouse', 'St Paul’s Bay', 'Malta', 'Penthouse', 563000, 2, 2, 135, 0, 'Finished', 4, false, false, 'Ground rent', '2026-11-09', 14.39945, 35.9493, 'exact'),
  (42, 2, 'Renovated Maisonette', 'Għajnsielem', 'Gozo', 'Maisonette', 339500, 2, 1, 105, 51, 'Furnished', 5, false, false, 'Ground rent', '2026-10-23', 14.29, 36.026, 'approximate'),
  (43, 3, 'Traditional Townhouse', 'Birgu', 'Malta', 'Townhouse', 421000, 3, 2, 155, 58, 'Shell form', 0, true, true, 'Freehold', '2026-10-06', 14.521, 35.889, 'approximate'),
  (44, 3, 'Light-filled Apartment', 'Mosta', 'Malta', 'Apartment', 317500, 2, 1, 89, 65, 'On plan', 1, false, true, 'Freehold', '2026-11-23', 14.426, 35.91, 'approximate'),
  (45, 3, 'Garden Villa', 'Qala', 'Gozo', 'Villa', 747500, 4, 3, 242, 72, 'Finished', 2, false, true, 'Freehold', '2026-11-06', 14.31025, 36.0357, 'exact'),
  (46, 4, 'Seafront Apartment', 'Naxxar', 'Malta', 'Apartment', 469000, 2, 2, 115, 79, 'Furnished', 3, true, false, 'Freehold', '2026-10-20', 14.445, 35.914, 'approximate'),
  (47, 4, 'Limestone Townhouse', 'Sannat', 'Gozo', 'Townhouse', 665500, 3, 2, 192, 6, 'Shell form', 4, false, false, 'Freehold', '2026-12-07', 14.244, 36.025, 'approximate'),
  (48, 4, 'Villa with Pool', 'Marsaxlokk', 'Malta', 'Villa', 882000, 4, 3, 270, 13, 'On plan', -1, false, true, 'Ground rent', '2026-11-20', 14.544, 35.842, 'approximate'),
  (49, 1, 'Courtyard Farmhouse', 'Kalkara', 'Malta', 'Farmhouse', 573500, 3, 3, 224, 0, 'Finished', 0, true, true, 'Ground rent', '2026-11-03', 14.52805, 35.8907, 'exact'),
  (50, 1, 'Terrace Penthouse', 'San Lawrenz', 'Gozo', 'Penthouse', 550000, 2, 2, 144, 27, 'Furnished', 1, false, true, 'Freehold', '2026-10-17', 14.203, 36.054, 'approximate')
)
insert into public.listings (
  id, property_id, agency_id, external_id, source_url, title, description, locality, island,
  property_type, price_eur, bedrooms, bathrooms, area_m2, external_area_m2, property_condition,
  floor_level, has_garage, has_lift, tenure, first_listed_on, last_verified_at, last_seen_at,
  location, location_precision, is_fictional, status
)
select ('a0000000-0000-4000-8000-' || lpad(row_number::text, 12, '0'))::uuid,
  ('b0000000-0000-4000-8000-' || lpad(row_number::text, 12, '0'))::uuid,
  ('c0000000-0000-4000-8000-' || lpad(agency_number::text, 12, '0'))::uuid,
  'demo-' || lpad(row_number::text, 3, '0'),
  'https://demo-agency-' || agency_number || '.invalid/listings/demo-' || lpad(row_number::text, 3, '0'),
  title, 'Fictional ' || lower(property_type) || ' in ' || locality || ', created to demonstrate the property catalogue.',
  locality, island, property_type, price_eur, bedrooms, bathrooms, area_m2, external_area_m2,
  property_condition, floor_level, has_garage, has_lift, tenure, first_listed_on::date,
  timestamptz '2026-12-09 10:00:00+00', timestamptz '2026-12-09 10:00:00+00',
  extensions.st_setsrid(extensions.st_makepoint(longitude, latitude), 4326),
  location_precision, true, 'available'
from sample
on conflict (id) do nothing;

insert into public.listing_images (listing_id, image_url, alt_text, permission_basis, is_public)
select l.id, '/images/home-' || (((g.n - 1) % 9) + 1) || '.webp', 'Illustrative photograph for ' || lower(l.title), 'demo', true
from generate_series(1, 50) as g(n)
join public.listings l on l.id = ('a0000000-0000-4000-8000-' || lpad(g.n::text, 12, '0'))::uuid
where l.is_fictional
on conflict (listing_id, position) do nothing;

insert into public.listing_price_history (listing_id, price_eur, recorded_at)
select l.id, l.price_eur + 15000, l.last_verified_at - interval '7 days'
from public.listings l
where l.id in ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004')
  and l.is_fictional
  and not exists (
    select 1 from public.listing_price_history h
    where h.listing_id = l.id and h.recorded_at = l.last_verified_at - interval '7 days'
  );
