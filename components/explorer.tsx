"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  ArrowDownWideNarrow, ArrowUpRight, Bath, BedDouble, Building2, ChevronDown, Compass,
  FlaskConical, Heart, List, Map as MapIcon, MapPin, Maximize, Search, X,
} from "lucide-react";
import { formatFloor, formatPrice, locationLabel, pricePerM2, propertyTypes, type Coordinates, type Listing } from "@/lib/listings";
import { activeFilterCount, defaultFilters, readSavedSearch, searchListings, searchStorageKey, sortOptions, type FilterOptions, type SearchFilters } from "@/lib/property-search";
import type { MapView } from "@/lib/geography";
import { SearchFiltersPanel } from "./search-filters";

const PropertyMap = dynamic(() => import("./property-map"), {
  ssr: false,
  loading: () => <div className="map-panel map-loading" role="status">Loading the property map…</div>,
});

const savedKey = "ghar-malta-saved-v1";
const resultsPerPage = 60;
const budgets = [300000, 400000, 500000, 650000, 800000, 1000000];

function Specs({ listing }: { listing: Listing }) {
  return (
    <div className="specs">
      <span><BedDouble aria-hidden="true" size={16} /> {listing.bedrooms} beds</span>
      <span><Bath aria-hidden="true" size={16} /> {listing.bathrooms} baths</span>
      <span><Maximize aria-hidden="true" size={14} /> {listing.areaM2} m²</span>
    </div>
  );
}

function ListingPhoto({ listing, sizes }: { listing: Listing; sizes: string }) {
  if (!listing.photoUrl) return <div className="photo-placeholder"><Building2 size={26} aria-hidden="true" /> Photo unavailable</div>;
  return <Image src={listing.photoUrl} alt={listing.photoAlt || listing.title} fill sizes={sizes} unoptimized />;
}

function ListingCard({ listing, selected, saved, choose, toggleSaved, openDetails }: {
  listing: Listing;
  selected: boolean;
  saved: boolean;
  choose: (listing: Listing) => void;
  toggleSaved: (id: string) => void;
  openDetails: (listing: Listing) => void;
}) {
  return (
    <article id={listing.id} data-testid="listing-card" className={`listing-card${selected ? " card-selected" : ""}`}
      onClick={(event) => { if (!(event.target as Element).closest("button")) choose(listing); }}>
      <div className="card-photo">
        <ListingPhoto listing={listing} sizes="(max-width: 640px) 100vw, (max-width: 1100px) 45vw, 23vw" />
        {listing.fictional && <span className="fictional-tag">Fictional</span>}
        <button type="button" className="heart-button" aria-label={`Save ${listing.title} in ${listing.locality}`} aria-pressed={saved} onClick={() => toggleSaved(listing.id)}>
          <Heart size={17} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-body">
        <div className="card-price">{formatPrice(listing.price)}</div>
        <h3><button type="button" className="card-title" aria-pressed={selected} aria-label={`Show ${listing.title} in ${listing.locality} on the map`} onClick={() => choose(listing)}>{listing.title}</button></h3>
        <p className="card-location"><MapPin size={14} aria-hidden="true" /> {listing.locality}, {listing.island}</p>
        <span className={`card-precision ${listing.locationPrecision}`}>{locationLabel(listing)}</span>
        <div className="card-footer">
          <Specs listing={listing} />
          <button type="button" className="detail-button" aria-label={`View details for ${listing.title} in ${listing.locality}`} onClick={() => openDetails(listing)}><ArrowUpRight size={17} /></button>
        </div>
      </div>
    </article>
  );
}

export function Explorer({ listings, options }: { listings: Listing[]; options: FilterOptions }) {
  const hasFictionalListings = listings.some(({ fictional }) => fictional);
  const [filters, setFilters] = useState<SearchFilters>(defaultFilters);
  const [expanded, setExpanded] = useState(false);
  const [resultPage, setResultPage] = useState(0);
  const [mapView, setMapView] = useState<MapView | null>(null);
  const [draft, setDraft] = useState<Coordinates[] | null>(null);
  const [savedSearch, setSavedSearch] = useState<ReturnType<typeof readSavedSearch>>(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ listing: Listing } | Pick<MapView, "center" | "zoom"> | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [view, setView] = useState<"explore" | "saved">("explore");
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [details, setDetails] = useState<Listing | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pendingScroll = useRef<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try { setSavedSearch(readSavedSearch(localStorage.getItem(searchStorageKey))); } catch {}
      try {
        const value: unknown = JSON.parse(localStorage.getItem(savedKey) ?? "[]");
        if (Array.isArray(value)) {
          const ids = new Set(value);
          setSaved(listings.filter((listing) => ids.has(listing.id) || (
            listing.fictional && /^demo-\d{3}$/.test(listing.reference) && ids.has(listing.reference)
          )).map(({ id }) => id));
        }
      } catch {
        // Browsing remains available when storage is disabled.
      }
    });
  }, [listings]);

  function toggleSaved(id: string) {
    const next = saved.includes(id) ? saved.filter((entry) => entry !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem(savedKey, JSON.stringify(next)); } catch {}
  }

  const available = useMemo(() => view === "explore" ? listings : listings.filter(({ id }) => saved.includes(id)), [listings, view, saved]);
  const extent = filters.withinView ? mapView : null;
  const visible = useMemo(() => searchListings(available, filters, extent), [available, filters, extent]);
  const pages = Math.ceil(visible.length / resultsPerPage);
  const currentPage = Math.min(resultPage, Math.max(0, pages - 1));
  const shown = visible.slice(currentPage * resultsPerPage, (currentPage + 1) * resultsPerPage);
  const selected = visible.some(({ id }) => id === selectedId) ? selectedId : null;
  const count = activeFilterCount(filters);
  const filtered = count > 0;
  const priceOptions = filters.maxPrice && !budgets.includes(Number(filters.maxPrice))
    ? [...budgets, Number(filters.maxPrice)].sort((a, b) => a - b) : budgets;

  function changeFilter<K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setSaveStatus("");
    setResultPage(0);
  }

  function clearFilters() {
    setFilters(defaultFilters);
    setDraft(null);
    setSaveStatus("");
    setResultPage(0);
  }

  function saveSearch() {
    const camera = mapView && (filters.withinView || filters.polygon.length > 0)
      ? { center: mapView.center, zoom: mapView.zoom } : null;
    const search = { filters, camera };
    try {
      localStorage.setItem(searchStorageKey, JSON.stringify(search));
      setSavedSearch(search);
      setSaveStatus("Search saved in this browser.");
    } catch {
      setSaveStatus("This browser could not save your search.");
    }
  }

  function loadSearch() {
    if (!savedSearch) return;
    setFilters(savedSearch.filters);
    setResultPage(0);
    setDraft(null);
    setView("explore");
    if (savedSearch.camera) setFocusRequest({ ...savedSearch.camera });
    setSaveStatus("Saved search loaded.");
  }

  const selectFromMap = useCallback((id: string, reveal: boolean) => {
    setSelectedId(id);
    if (!reveal) return;
    const index = visible.findIndex((entry) => entry.id === id);
    if (index >= 0) setResultPage(Math.floor(index / resultsPerPage));
    setMobileView("list");
    pendingScroll.current = id;
    requestAnimationFrame(() => {
      if (pendingScroll.current !== id) return;
      const card = document.getElementById(id);
      card?.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      card?.querySelector<HTMLButtonElement>(".card-title")?.focus({ preventScroll: true });
      pendingScroll.current = null;
    });
  }, [visible]);

  function selectFromCard(listing: Listing) {
    setSelectedId(listing.id);
    setMobileView("map");
    setFocusRequest({ listing });
  }

  function showDetails(listing: Listing) {
    setDetails(listing);
    dialog.current?.showModal();
  }

  return (
    <>
      <header className="site-header" inert={expanded}>
        <div className="header-inner">
          <button type="button" className="brand" onClick={() => { setView("explore"); setMobileView("list"); clearFilters(); }}>
            <span className="brand-mark"><Building2 size={22} strokeWidth={1.8} /></span>
            <span>Għar<span className="brand-accent"> Malta</span><small>PROPERTY DIRECTORY</small></span>
          </button>
          <nav aria-label="Main navigation">
            <button type="button" className={view === "explore" ? "nav-active" : ""} aria-current={view === "explore" ? "page" : undefined} onClick={() => { setView("explore"); setMobileView("list"); }}><Compass size={17} /> Explore</button>
            <button type="button" className={view === "saved" ? "nav-active" : ""} aria-current={view === "saved" ? "page" : undefined} onClick={() => { setView("saved"); setMobileView("list"); }}><Heart size={17} /> Saved {saved.length > 0 && <span className="saved-count">{saved.length}</span>}</button>
          </nav>
          <span className="prototype-label"><FlaskConical size={15} /> <span>Prototype</span></span>
        </div>
      </header>

      <main>
        <section className="intro" aria-labelledby="page-title" inert={expanded}>
          <div className="intro-content">
            <p className="eyebrow"><MapPin size={15} /> MALTA &amp; GOZO</p>
            <h1 id="page-title">Find your place in the islands<span>.</span></h1>
            <p className="intro-copy">Explore properties across Malta and Gozo on one interactive map.</p>
          </div>
          {hasFictionalListings && <div className="demo-notice"><FlaskConical size={19} aria-hidden="true" /><div><strong>Fictional listings</strong><p>Listings labelled fictional use illustrative photos.</p></div></div>}
        </section>

        <div className="filter-bar" inert={expanded} role="search" aria-label="Filter property listings">
          <div className="search-field">
            <Search size={20} aria-hidden="true" />
            <input type="search" aria-label="Search localities or properties" placeholder="Search localities or properties" value={filters.query} onChange={(event) => changeFilter("query", event.target.value)} />
            {filters.query && <button type="button" onClick={() => changeFilter("query", "")} aria-label="Clear search"><X size={15} /></button>}
          </div>
          <label className="select-field"><MapPin size={17} aria-hidden="true" /><select aria-label="Island" value={filters.island} onChange={(event) => changeFilter("island", event.target.value)}><option value="">All islands</option><option>Malta</option><option>Gozo</option></select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="select-field type-field"><Building2 size={17} aria-hidden="true" /><select aria-label="Property type" value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}><option value="">Property type</option>{propertyTypes.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="select-field budget-field"><span className="euro-icon" aria-hidden="true">€</span><select aria-label="Maximum price" value={filters.maxPrice} onChange={(event) => changeFilter("maxPrice", event.target.value)}><option value="">Any price</option>{priceOptions.map((option) => <option value={option} key={option}>Up to {formatPrice(option)}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
          <SearchFiltersPanel filters={filters} options={options} count={count} resultCount={visible.length}
            onChange={changeFilter} onReset={clearFilters} onSave={saveSearch} onLoad={loadSearch}
            savedSearch={savedSearch !== null} status={saveStatus} />
          {(filtered || filters.sort !== "featured") && <button type="button" className="clear-button" onClick={clearFilters}>Clear filters</button>}
        </div>

        <div className="mobile-switch" aria-label="Results view" inert={expanded}>
          <button type="button" aria-pressed={mobileView === "list"} onClick={() => setMobileView("list")}><List size={17} /> Listings</button>
          <button type="button" aria-pressed={mobileView === "map"} onClick={() => setMobileView("map")}><MapIcon size={17} /> Map</button>
        </div>

        <div className="split-view" data-mobile-view={mobileView}>
          <div className="map-column"><PropertyMap listings={visible} selected={selected} onSelect={selectFromMap} focusRequest={focusRequest}
            expanded={expanded} onExpanded={setExpanded} onMapView={setMapView} withinView={filters.withinView} onWithinView={() => changeFilter("withinView", !filters.withinView)}
            polygon={filters.polygon} onPolygon={(polygon) => changeFilter("polygon", polygon)} draft={draft} onDraft={setDraft} /></div>
          <section className="results" aria-labelledby="result-title" inert={expanded}>
            <div className="results-header">
              <div>
                <h2 id="result-title">{view === "saved" ? "Saved properties" : "Explore properties"}</h2>
                <p aria-live="polite">{visible.length} {visible.length === 1 ? "property" : "properties"} <span className="result-dot">·</span> {filters.island || "Malta & Gozo"}</p>
              </div>
              <label className="sort-field"><ArrowDownWideNarrow size={16} aria-hidden="true" /><select aria-label="Sort properties" value={filters.sort} onChange={(event) => changeFilter("sort", event.target.value)}>{sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>
            </div>
            {visible.length > 0 ? (
              <div className="cards-grid">
                {shown.map((listing) => <ListingCard key={listing.id} listing={listing} selected={listing.id === selected} saved={saved.includes(listing.id)} choose={selectFromCard} toggleSaved={toggleSaved} openDetails={showDetails} />)}
              </div>
            ) : (
              <div className="empty-state">
                {view === "saved" && !filtered ? <Heart size={28} /> : <Search size={28} />}
                <h3>{view === "saved" && !filtered ? "No saved properties yet" : "No matching properties"}</h3>
                <p>{view === "saved" && !filtered ? "Tap the heart on a property to save it here." : "Try another search or clear the filters."}</p>
                {filtered && <button type="button" className="clear-button" onClick={clearFilters}>Clear filters</button>}
              </div>
            )}
            {pages > 1 && <nav className="results-pagination" aria-label="Results pages">
              <button type="button" className="secondary-button" disabled={currentPage === 0} onClick={() => {
                setResultPage(currentPage - 1); document.getElementById("result-title")?.scrollIntoView();
              }}>Previous</button>
              <span>Page {currentPage + 1} of {pages}</span>
              <button type="button" className="secondary-button" disabled={currentPage + 1 === pages} onClick={() => {
                setResultPage(currentPage + 1); document.getElementById("result-title")?.scrollIntoView();
              }}>Next</button>
            </nav>}
          </section>
        </div>
      </main>

      <dialog ref={dialog} className="property-dialog" aria-labelledby="details-title" onClose={() => setDetails(null)}>
        {details && <>
          <div className="dialog-image">
            <ListingPhoto listing={details} sizes="560px" />
            {details.fictional && <span className="fictional-tag">Fictional</span>}
            <button type="button" className="heart-button" aria-label="Close property details" onClick={() => dialog.current?.close()}><X size={19} /></button>
          </div>
          <div className="dialog-body">
            <div className="card-price">{formatPrice(details.price)}</div>
            <h2 id="details-title">{details.title}</h2>
            <p className="card-location"><MapPin size={15} aria-hidden="true" /> {details.locality}, {details.island}</p>
            <p className="dialog-note">{details.locationPrecision === "approximate"
              ? "Approximate area. The marker shows the general locality and does not identify a property address."
              : details.fictional ? "Exact point for this fictional listing." : "Exact location supplied for this listing."}</p>
            <Specs listing={details} />
            <dl className="listing-facts">
              <div><dt>External area</dt><dd>{details.externalAreaM2 === null ? "Unknown" : `${details.externalAreaM2} m²`}</dd></div>
              <div><dt>Price per internal m²</dt><dd>{formatPrice(pricePerM2(details))}</dd></div>
              <div><dt>Condition</dt><dd>{details.condition ?? "Unknown"}</dd></div>
              <div><dt>Floor level</dt><dd>{details.floorLevel === null ? "Unknown" : formatFloor(details.floorLevel)}</dd></div>
              <div><dt>Garage</dt><dd>{details.hasGarage === null ? "Unknown" : details.hasGarage ? "Yes" : "No"}</dd></div>
              <div><dt>Lift</dt><dd>{details.hasLift === null ? "Unknown" : details.hasLift ? "Yes" : "No"}</dd></div>
              <div><dt>Tenure</dt><dd>{details.tenure ?? "Unknown"}</dd></div>
              <div><dt>Date listed</dt><dd>{details.listedOn ? new Intl.DateTimeFormat("en-MT", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(details.listedOn)) : "Unknown"}</dd></div>
              <div><dt>Agency</dt><dd>{details.agency ?? "Unknown"}</dd></div>
              <div><dt>Last verified</dt><dd>{details.lastVerifiedAt ? new Intl.DateTimeFormat("en-MT", { dateStyle: "medium", timeZone: "Europe/Malta" }).format(new Date(details.lastVerifiedAt)) : "Unknown"}</dd></div>
              <div><dt>Listing reference</dt><dd>{details.reference}</dd></div>
            </dl>
            {details.description && <p className="dialog-note whitespace-pre-line">{details.description}</p>}
            {!details.fictional && <a className="dialog-note underline" href={details.sourceUrl} target="_blank" rel="noreferrer">View original agency listing</a>}
            <button type="button" className="primary-button" onClick={() => { selectFromCard(details); dialog.current?.close(); }}><MapPin size={17} /> Show on map</button>
          </div>
        </>}
      </dialog>
    </>
  );
}
