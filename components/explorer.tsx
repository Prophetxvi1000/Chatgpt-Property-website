"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  ArrowDownWideNarrow, ArrowUpRight, Bath, BedDouble, Building2, ChevronDown, Compass,
  FlaskConical, Heart, List, Map as MapIcon, MapPin, Maximize, Search, X,
} from "lucide-react";
import { formatPrice, propertyTypes, type Listing } from "@/lib/listings";

const PropertyMap = dynamic(() => import("./property-map"), {
  ssr: false,
  loading: () => <div className="map-panel map-loading" role="status">Loading the property map…</div>,
});

const savedKey = "ghar-malta-saved-v1";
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

function ListingCard({ listing, selected, saved, choose, toggleSaved, openDetails }: {
  listing: Listing;
  selected: boolean;
  saved: boolean;
  choose: (listing: Listing) => void;
  toggleSaved: (id: string) => void;
  openDetails: (listing: Listing) => void;
}) {
  return (
    <article id={listing.id} data-testid="listing-card" className={`listing-card${selected ? " card-selected" : ""}`}>
      <div className="card-photo">
        <Image src={listing.photoUrl} alt={`Illustrative photograph for ${listing.title.toLowerCase()}`} fill sizes="(max-width: 640px) 100vw, (max-width: 1100px) 45vw, 23vw" loading={Number(listing.id.slice(5)) <= 2 ? "eager" : "lazy"} unoptimized />
        <span className="fictional-tag">Fictional</span>
        <button type="button" className="heart-button" aria-label={`Save ${listing.title} in ${listing.locality}`} aria-pressed={saved} onClick={() => toggleSaved(listing.id)}>
          <Heart size={17} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-body">
        <div className="card-price">{formatPrice(listing.price)}</div>
        <h3><button type="button" className="card-title" aria-pressed={selected} aria-label={`Show ${listing.title} in ${listing.locality} on the map`} onClick={() => choose(listing)}>{listing.title}</button></h3>
        <p className="card-location"><MapPin size={14} aria-hidden="true" /> {listing.locality}, {listing.island}</p>
        <div className="card-footer">
          <Specs listing={listing} />
          <button type="button" className="detail-button" aria-label={`View details for ${listing.title} in ${listing.locality}`} onClick={() => openDetails(listing)}><ArrowUpRight size={17} /></button>
        </div>
      </div>
    </article>
  );
}

function normalize(value: string) {
  return value.toLocaleLowerCase("en-MT").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ħ/g, "h").replace(/’/g, "'");
}

export function Explorer({ listings }: { listings: Listing[] }) {
  const [query, setQuery] = useState("");
  const [island, setIsland] = useState("");
  const [type, setType] = useState("");
  const [budget, setBudget] = useState("");
  const [sort, setSort] = useState("featured");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ listing: Listing } | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [view, setView] = useState<"explore" | "saved">("explore");
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [details, setDetails] = useState<Listing | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pendingScroll = useRef<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const value: unknown = JSON.parse(localStorage.getItem(savedKey) ?? "[]");
        if (Array.isArray(value)) setSaved(listings.map(({ id }) => id).filter((id) => value.includes(id)));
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

  const visible = useMemo(() => {
    const search = normalize(query.trim());
    const results = listings.filter((listing) =>
      (view === "explore" || saved.includes(listing.id)) &&
      (!island || listing.island === island) &&
      (!type || listing.type === type) &&
      (!budget || listing.price <= Number(budget)) &&
      (!search || normalize(`${listing.title} ${listing.locality} ${listing.island}`).includes(search)),
    );
    if (sort === "low") results.sort((a, b) => a.price - b.price);
    if (sort === "high") results.sort((a, b) => b.price - a.price);
    return results;
  }, [listings, query, island, type, budget, sort, view, saved]);

  const selected = visible.some(({ id }) => id === selectedId) ? selectedId : null;
  const filtered = Boolean(query || island || type || budget);

  function clearFilters() {
    setQuery("");
    setIsland("");
    setType("");
    setBudget("");
  }

  const selectFromMap = useCallback((id: string) => {
    setSelectedId(id);
    setMobileView("list");
    pendingScroll.current = id;
    requestAnimationFrame(() => {
      if (pendingScroll.current !== id) return;
      document.getElementById(id)?.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      pendingScroll.current = null;
    });
  }, []);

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
      <header className="site-header">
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
        <section className="intro" aria-labelledby="page-title">
          <div className="intro-content">
            <p className="eyebrow"><MapPin size={15} /> MALTA &amp; GOZO</p>
            <h1 id="page-title">Find your place in the islands<span>.</span></h1>
            <p className="intro-copy">Explore properties across Malta and Gozo on one interactive map.</p>
          </div>
          <div className="demo-notice"><FlaskConical size={19} aria-hidden="true" /><div><strong>Fictional listings</strong><p>Properties and photos are illustrative.</p></div></div>
        </section>

        <div className="filter-bar" role="search" aria-label="Filter property listings">
          <div className="search-field">
            <Search size={20} aria-hidden="true" />
            <input type="search" aria-label="Search localities or properties" placeholder="Search localities or properties" value={query} onChange={(event) => setQuery(event.target.value)} />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={15} /></button>}
          </div>
          <label className="select-field"><MapPin size={17} aria-hidden="true" /><select aria-label="Island" value={island} onChange={(event) => setIsland(event.target.value)}><option value="">All islands</option><option>Malta</option><option>Gozo</option></select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="select-field type-field"><Building2 size={17} aria-hidden="true" /><select aria-label="Property type" value={type} onChange={(event) => setType(event.target.value)}><option value="">Property type</option>{propertyTypes.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="select-field budget-field"><span className="euro-icon" aria-hidden="true">€</span><select aria-label="Maximum price" value={budget} onChange={(event) => setBudget(event.target.value)}><option value="">Any price</option>{budgets.map((option) => <option value={option} key={option}>Up to {formatPrice(option)}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
          {filtered && <button type="button" className="clear-button" onClick={clearFilters}>Clear filters</button>}
        </div>

        <div className="mobile-switch" aria-label="Results view">
          <button type="button" aria-pressed={mobileView === "list"} onClick={() => setMobileView("list")}><List size={17} /> Listings</button>
          <button type="button" aria-pressed={mobileView === "map"} onClick={() => setMobileView("map")}><MapIcon size={17} /> Map</button>
        </div>

        <div className="split-view" data-mobile-view={mobileView}>
          <div className="map-column"><PropertyMap listings={visible} selected={selected} onSelect={selectFromMap} focusRequest={focusRequest} /></div>
          <section className="results" aria-labelledby="result-title">
            <div className="results-header">
              <div>
                <h2 id="result-title">{view === "saved" ? "Saved properties" : "Explore properties"}</h2>
                <p aria-live="polite">{visible.length} {visible.length === 1 ? "property" : "properties"} <span className="result-dot">·</span> {island || "Malta & Gozo"}</p>
              </div>
              <label className="sort-field"><ArrowDownWideNarrow size={16} aria-hidden="true" /><select aria-label="Sort properties" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="low">Price low to high</option><option value="high">Price high to low</option></select><ChevronDown size={14} aria-hidden="true" /></label>
            </div>
            {visible.length > 0 ? (
              <div className="cards-grid">
                {visible.map((listing) => <ListingCard key={listing.id} listing={listing} selected={listing.id === selected} saved={saved.includes(listing.id)} choose={selectFromCard} toggleSaved={toggleSaved} openDetails={showDetails} />)}
              </div>
            ) : (
              <div className="empty-state">
                {view === "saved" && !filtered ? <Heart size={28} /> : <Search size={28} />}
                <h3>{view === "saved" && !filtered ? "No saved properties yet" : "No matching properties"}</h3>
                <p>{view === "saved" && !filtered ? "Tap the heart on a property to save it here." : "Try another search or clear the filters."}</p>
                {filtered && <button type="button" className="clear-button" onClick={clearFilters}>Clear filters</button>}
              </div>
            )}
          </section>
        </div>
      </main>

      <dialog ref={dialog} className="property-dialog" aria-labelledby="details-title" onClose={() => setDetails(null)}>
        {details && <>
          <div className="dialog-image">
            <Image src={details.photoUrl} alt={`Illustrative photograph for ${details.title.toLowerCase()}`} fill sizes="560px" unoptimized />
            <span className="fictional-tag">Fictional</span>
            <button type="button" className="heart-button" aria-label="Close property details" onClick={() => dialog.current?.close()}><X size={19} /></button>
          </div>
          <div className="dialog-body">
            <div className="card-price">{formatPrice(details.price)}</div>
            <h2 id="details-title">{details.title}</h2>
            <p className="card-location"><MapPin size={15} aria-hidden="true" /> {details.locality}, {details.island}</p>
            <Specs listing={details} />
            <p className="dialog-note">This {details.type.toLowerCase()} is fictional. Its photo and position are illustrative.</p>
            <button type="button" className="primary-button" onClick={() => { selectFromCard(details); dialog.current?.close(); }}><MapPin size={17} /> Show on map</button>
          </div>
        </>}
      </dialog>
    </>
  );
}
