\set ON_ERROR_STOP on
begin;

do $$
<<listing_import_test>>
declare
  agency uuid;
  source uuid;
  batch uuid;
  update_batch uuid;
  listing_id uuid;
  property_id uuid;
  observed integer;
  snapshot jsonb := '{
    "external_id":"SYN-IMPORT-1", "source_url":"https://synthetic-agency.invalid/listing/SYN-IMPORT-1",
    "transaction_type":"sale", "title":"Synthetic importer test", "description":"A fixture for rollback-only testing",
    "locality":"Sliema","island":"Malta","property_type":"Apartment","price_eur":475000,"bedrooms":2,
    "bathrooms":2,"area_m2":108,"external_area_m2":null,"floor_level":null,"has_garage":false,
    "has_lift":null,"longitude":14.5038,"latitude":35.9113,"location_precision":"approximate",
    "first_listed_on":"2025-01-01","status":"available",
    "image_url":"https://synthetic-images.invalid/example.webp", "image_alt":"Synthetic test photo"
  }'::jsonb;
  changed jsonb;
  reply jsonb;
begin
  if has_function_privilege('anon', 'public.stage_listing_import(text,text,jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.publish_reviewed_listing_import(uuid,jsonb,text,timestamptz)', 'EXECUTE')
    or has_table_privilege('anon', 'public.listing_import_candidates', 'SELECT') then
    raise exception 'Import is exposed to public roles';
  end if;
  insert into public.agencies(name,website_url)
    values ('Synthetic fixture agency','https://synthetic-agency.invalid') returning id into agency;
  insert into public.listing_import_sources(agency_id, slug, authorization_reference, listing_origins)
    values (agency,'synthetic-test','Synthetic agreement for rollback-only test',
      array['https://synthetic-agency.invalid']) returning id into source;
  begin
    perform public.stage_listing_import('synthetic-test', repeat('0',64), jsonb_build_array(snapshot));
    raise exception 'Disabled source accepted';
  exception when raise_exception then
    if sqlerrm <> 'Import: source is not enabled' then raise; end if;
  end;

  update public.listing_import_sources set enabled = true where id = source;
  begin
    perform public.stage_listing_import('synthetic-test', repeat('0',64), jsonb_build_array(snapshot));
    raise exception 'Unlicensed image accepted';
  exception when raise_exception then
    if sqlerrm not like 'Import: invalid reference or listing or image URL%' then raise; end if;
  end;

  update public.listing_import_sources set image_origins = array['https://synthetic-images.invalid'],
    image_permission_basis = 'agency_permission' where id = source;
  batch := public.stage_listing_import('synthetic-test', repeat('a',64), jsonb_build_array(snapshot));
  if public.stage_listing_import('synthetic-test', repeat('a',64), jsonb_build_array(snapshot)) <> batch then
    raise exception 'Restaging the same checksum did not return the existing batch';
  end if;
  if exists (select 1 from public.get_catalogue(p_limit => 100) where reference = 'SYN-IMPORT-1') then
    raise exception 'Unreviewed listing became public';
  end if;
  begin
    perform public.publish_reviewed_listing_import(batch, jsonb_build_array(snapshot || '{"price_eur":499000}'::jsonb),
      'Synthetic reviewer', now() - interval '1 minute');
    raise exception 'Different original price accepted';
  exception when raise_exception then
    if sqlerrm <> 'Import: original verification does not match the staged record' then raise; end if;
  end;

  reply := public.publish_reviewed_listing_import(batch, jsonb_build_array(snapshot), 'Synthetic reviewer', now() - interval '1 minute');
  if (reply->>'applied')::integer <> 1 then raise exception 'Reviewed import did not publish'; end if;
  select c.id, c.property_id into listing_id, property_id from public.get_catalogue(p_limit => 100) c
  where c.reference = 'SYN-IMPORT-1' and c.price_eur = 475000 and c.photo_url = 'https://synthetic-images.invalid/example.webp'
    and c.longitude = 14.504 and c.floor_level is null and c.external_area_m2 is null and not c.is_fictional;
  if listing_id is null then raise exception 'Published values or unknown fields are wrong'; end if;

  reply := public.publish_reviewed_listing_import(batch, jsonb_build_array(snapshot), 'Synthetic reviewer', now() - interval '1 minute');
  if (reply->>'already_applied')::integer <> 1 then raise exception 'Replay reapplied the record'; end if;

  changed := snapshot || '{"price_eur":480000,"source_url":"https://synthetic-agency.invalid/new-link/SYN-IMPORT-1"}'::jsonb;
  update_batch := public.stage_listing_import('synthetic-test', repeat('b',64), jsonb_build_array(changed));
  begin
    perform public.publish_reviewed_listing_import(update_batch, jsonb_build_array(changed), 'Synthetic reviewer', now() - interval '2 minutes');
    raise exception 'Stale review accepted';
  exception when raise_exception then
    if sqlerrm <> 'Import: a newer or equally recent review already exists' then raise; end if;
  end;
  perform public.publish_reviewed_listing_import(update_batch, jsonb_build_array(changed), 'Synthetic reviewer', now());
  if not exists (
    select 1 from public.get_catalogue(p_limit => 100) c where c.id = listing_id
      and c.property_id = listing_import_test.property_id and c.price_eur = 480000
      and c.source_url = 'https://synthetic-agency.invalid/new-link/SYN-IMPORT-1'
  ) then raise exception 'Price or source URL update changed the stable listing identity'; end if;
  select count(*) into observed from public.listing_price_history h where h.listing_id = listing_import_test.listing_id;
  if observed <> 2 then raise exception 'Expected one initial amount and one price change'; end if;

  update public.listing_import_sources set enabled = false where id = source;
  if exists (select 1 from public.get_catalogue(p_limit => 100) c where c.id = listing_id) then
    raise exception 'Revoked record is still public';
  end if;
end;
$$;

rollback;
