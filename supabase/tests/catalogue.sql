\set ON_ERROR_STOP on
begin;

do $$
declare
  sample constant uuid := 'a0000000-0000-4000-8000-000000000001';
  other constant uuid := 'a0000000-0000-4000-8000-000000000002';
  matching constant uuid := 'd0000000-0000-4000-8000-000000000001';
  pub_count integer;
  events_before integer;
  initial_price integer;
  listing_property uuid;
  review_property uuid;
begin
  if has_table_privilege('anon', 'public.listings', 'SELECT')
     or has_table_privilege('authenticated', 'public.listing_images', 'INSERT')
     or has_table_privilege('anon', 'public.listing_price_history', 'SELECT')
     or has_function_privilege('anon', 'public.find_listing_duplicate_candidates(uuid)', 'EXECUTE') then
    raise exception 'Unexpected public table or duplicate-review access';
  end if;
  select count(*) into pub_count from public.get_catalogue(p_limit => 100);
  if pub_count <> 50 then raise exception 'Expected 50 demo listings, found %', pub_count; end if;
  if (select count(distinct property_id) from public.get_catalogue(p_limit => 100)) <> 50 then
    raise exception 'Each original sample should have its own property ID';
  end if;

  select price_eur, property_id into initial_price, listing_property from public.listings where id = sample;
  select count(*) into events_before from public.listing_price_history where listing_id = sample;
  update public.listings set price_eur = price_eur + 25000 where id = sample;
  update public.listings set price_eur = price_eur where id = sample;
  if (select count(*) from public.listing_price_history where listing_id = sample) <> events_before + 1
     or not exists (select 1 from public.listing_price_history where listing_id = sample and price_eur = initial_price + 25000)
     or (select price_per_m2_eur from public.get_catalogue(p_limit => 1)) <> round((initial_price + 25000)::numeric / 112) then
    raise exception 'Price history or generated unit price is wrong';
  end if;

  begin
    update public.listings set price_eur = 0 where id = sample;
    raise exception 'Zero asking price accepted';
  exception when check_violation then null;
  end;
  begin
    update public.listings set location = extensions.st_setsrid(extensions.st_makepoint(36, 14), 4326) where id = sample;
    raise exception 'Swapped coordinates accepted';
  exception when check_violation then null;
  end;
  begin
    update public.listings set external_id = (select external_id from public.listings where id = other) where id = sample;
    raise exception 'Duplicate agency reference accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.listings set last_verified_at = '2020-01-01' where id = sample;
    raise exception 'Verification before first-listing date accepted';
  exception when check_violation then null;
  end;
  begin
    update public.listing_images set permission_basis = 'unverified' where listing_id = sample;
    raise exception 'Unverified public image accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.listing_duplicate_candidates (listing_id_a, listing_id_b, evidence)
    values (sample, other, 'Test same-agency rejection');
    raise exception 'Same-agency potential duplicate accepted';
  exception when check_violation then null;
  end;

  update public.listing_images set is_public = false where listing_id = sample;
  if (select photo_url from public.get_catalogue(p_limit => 1)) is not null then
    raise exception 'A non-public photo leaked through the catalogue';
  end if;

  insert into public.properties default values returning id into review_property;
  insert into public.listings (
    id, property_id, agency_id, external_id, source_url, title, locality, island,
    property_type, price_eur, bedrooms, bathrooms, area_m2, location, location_precision, status, is_fictional
  )
  select matching, review_property, 'c0000000-0000-4000-8000-000000000002', external_id,
    'https://other.invalid/example', title, locality, island, property_type, price_eur,
    bedrooms, bathrooms, area_m2, location, location_precision, status, is_fictional
  from public.listings where id = sample;

  if not exists (
    select 1 from public.find_listing_duplicate_candidates(sample) where candidate_listing_id = matching
  ) then raise exception 'Similar cross-agency exact listing missed'; end if;

  insert into public.listing_duplicate_candidates (listing_id_a, listing_id_b, evidence)
  values (sample, matching, 'Close exact point, comparable price and matching specifications');
  update public.listings set property_id = listing_property where id = matching;
  update public.listing_duplicate_candidates set status = 'confirmed', reviewed_at = now()
  where listing_id_a = sample and listing_id_b = matching;
  if (select count(*) from public.listings where property_id = listing_property) <> 2 then
    raise exception 'Several agency listings could not share one property';
  end if;

  update public.listings set location_precision = 'approximate', status = 'withdrawn' where id = sample;
  if exists (select 1 from public.get_catalogue(p_limit => 100) c where c.id = sample) then
    raise exception 'A withdrawn listing appeared publicly';
  end if;
  if exists (
    select 1 from public.listings where id = sample
    and (abs(extensions.st_x(location) - round(extensions.st_x(location)::numeric, 3)) > 1e-10
      or abs(extensions.st_y(location) - round(extensions.st_y(location)::numeric, 3)) > 1e-10)
  ) then raise exception 'Approximate point was not generalized'; end if;
end;
$$;

set local role anon;
do $$
begin
  if (select count(*) from public.get_catalogue(p_bbox => array[14.15, 36.0, 14.35, 36.12]::double precision[])) <> 16 then
    raise exception 'The Gozo viewport should return 16 listings';
  end if;
  begin
    perform count(*) from public.listings;
    raise exception 'Anonymous direct read accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
