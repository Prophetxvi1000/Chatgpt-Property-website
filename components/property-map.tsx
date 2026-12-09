"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import * as maplibregl from "maplibre-gl";
import { type Map as MapInstance, type LngLatBoundsLike } from "maplibre-gl";
import { LocateFixed, Maximize, Minimize, Minus, Pentagon, Plus, Scan, X } from "lucide-react";
import { formatPrice, locationLabel, type Coordinates, type Listing } from "@/lib/listings";
import { validPolygon, type MapView } from "@/lib/geography";
import { MapLayers, useMapLayers, type Basemap } from "./map-layers";
import { useListingMarkers } from "./map-listing-markers";
import { useMapSearchArea } from "./map-search-area";

const islandBounds: LngLatBoundsLike = [[14.173, 35.806], [14.583, 36.090]];
const tileOrigin = "https://tiles.openfreemap.org";

interface Props {
  listings: Listing[];
  selected: string | null;
  onSelect: (id: string, reveal: boolean) => void;
  expanded: boolean;
  onExpanded: (expanded: boolean) => void;
  focusRequest: { listing: Listing } | Pick<MapView, "center" | "zoom"> | null;
  onMapView: (view: MapView) => void;
  withinView: boolean;
  onWithinView: () => void;
  polygon: Coordinates[];
  onPolygon: (polygon: Coordinates[]) => void;
  draft: Coordinates[] | null;
  onDraft: (draft: Coordinates[] | null) => void;
}

function fitIslands(map: MapInstance, duration = 0) {
  map.fitBounds(islandBounds, { padding: { left: 37, right: 37, top: 45, bottom: 30 }, duration });
}

export default function PropertyMap({
  listings, selected, onSelect, focusRequest, onMapView, withinView, onWithinView,
  polygon, onPolygon, draft, onDraft, expanded, onExpanded,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const interacted = useRef(false);
  const [basemap, setBasemap] = useState<Basemap>("street");
  const [boundaries, setBoundaries] = useState(false);
  const [nearby, setNearby] = useState<{ ids: string[]; limit: number } | null>(null);
  const focusSeen = useRef<Props["focusRequest"]>(null);
  const [map, setMap] = useState<MapInstance | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [tileError, setTileError] = useState(false);
  const drawing = draft !== null;
  const canFinish = draft !== null && validPolygon(draft);
  useMapLayers(map, basemap, boundaries);
  useMapSearchArea(map, polygon, draft, onDraft);
  const nearbyListings = nearby ? (() => {
    const ids = new Set(nearby.ids);
    return listings.filter(({ id }) => ids.has(id));
  })() : [];
  const selection = expanded && selected ? listings.find(({ id }) => id === selected) : null;

  const selectMarker = useCallback((id: string) => {
    setNearby(null);
    onSelect(id, !expanded);
  }, [onSelect, expanded]);
  const openNearby = useCallback((entries: Listing[]) => {
    setNearby({ ids: entries.map(({ id }) => id), limit: 20 });
  }, []);
  useListingMarkers({ map, listings, selected, drawing, onSelect: selectMarker, onNearby: openNearby });

  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [expanded]);

  function handleMapKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && nearby) {
      setNearby(null);
      event.stopPropagation();
    } else if (expanded && event.key === "Escape" && !drawing) {
      onExpanded(false);
      expandButton.current?.focus({ preventScroll: true });
    }
    if (event.key === "Tab" && expanded) {
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']") ?? [])
        .filter((element) => element.getClientRects().length > 0);
      if (items.length && event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (items.length && !event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    }
  }

  useEffect(() => {
    if (!container.current) return;
    let liveMap: MapInstance;
    try {
      maplibregl.setWorkerUrl("/vendor/maplibre-gl-worker.mjs");
      liveMap = new maplibregl.Map({
        container: container.current,
        style: "/api/basemap/styles/liberty",
        transformRequest: (url) => ({
          url: url.startsWith(`${tileOrigin}/`) ? url.replace(tileOrigin, "/api/basemap") : url,
        }),
        bounds: islandBounds,
        fitBoundsOptions: { padding: 38 },
        maxBounds: [[13.4, 35.25], [15.3, 36.6]],
        minZoom: 8,
        maxZoom: 18,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        rollEnabled: false,
        attributionControl: { compact: false },
      });
    } catch {
      queueMicrotask(() => setUnavailable(true));
      return;
    }
    liveMap.touchZoomRotate.disableRotation();
    fitIslands(liveMap);
    let disposed = false;
    queueMicrotask(() => { if (!disposed) setMap(liveMap); });
    liveMap.on("error", () => setTileError(true));
    liveMap.on("sourcedata", (event) => {
      if (event.sourceId === "openmaptiles" && event.isSourceLoaded) setTileError(false);
    });
    let initialWidth = container.current.clientWidth;
    let initialHeight = container.current.clientHeight;
    liveMap.on("movestart", (event) => {
      if (event.originalEvent) interacted.current = true;
      setNearby(null);
    });
    const observer = new ResizeObserver(() => {
      const element = container.current;
      if (!element || (element.clientWidth === initialWidth && element.clientHeight === initialHeight)) return;
      initialWidth = element.clientWidth;
      initialHeight = element.clientHeight;
      liveMap.resize();
      if (!interacted.current && !focusSeen.current) fitIslands(liveMap);
    });
    observer.observe(container.current);
    return () => {
      disposed = true;
      observer.disconnect();
      liveMap.remove();
    };
  }, []);

  useEffect(() => {
    if (!map || !focusRequest || focusSeen.current === focusRequest) return;
    focusSeen.current = focusRequest;
    if ("listing" in focusRequest) {
      map.easeTo({
        center: focusRequest.listing.coordinates,
        zoom: Math.max(map.getZoom(), focusRequest.listing.locationPrecision === "exact" ? 16 : 15),
        duration: 450,
      });
    } else {
      map.jumpTo(focusRequest);
    }
  }, [map, focusRequest]);

  useEffect(() => {
    if (!map) return;
    const reportView = () => {
      const bounds = map.getBounds();
      onMapView({
        bounds: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
        center: map.getCenter().toArray(),
        zoom: map.getZoom(),
      });
    };
    reportView();
    map.on("moveend", reportView);
    return () => { map.off("moveend", reportView); };
  }, [map, onMapView]);

  return (
    <section ref={panel} className="map-panel" role={expanded ? "dialog" : "region"} aria-label="Interactive property map"
      aria-modal={expanded || undefined} data-drawing={drawing} data-expanded={expanded} onKeyDown={handleMapKeys}>
      <div className="map-canvas" ref={container} data-testid="map-canvas" />
      {unavailable ? <p className="map-message" role="status">The map requires WebGL. You can still browse all listings.</p> : (
        <>
          <div className="map-caption"><span className="map-caption-dot" /> Malta &amp; Gozo</div>
          <div className="map-search-tools">
            <button type="button" className="map-search-button" disabled={!map} aria-pressed={withinView} onClick={onWithinView}>
              <Scan size={16} aria-hidden="true" /> Search visible map
            </button>
            {draft === null && <button type="button" className="map-search-button" disabled={!map} onClick={() => onDraft([])}>
              <Pentagon size={16} aria-hidden="true" /> {polygon.length ? "Redraw area" : "Draw area"}
            </button>}
            {!drawing && polygon.length > 0 && <button type="button" className="map-search-button" onClick={() => onPolygon([])}>
              <X size={15} aria-hidden="true" /> Clear area
            </button>}
            <button ref={expandButton} type="button" className="map-search-button map-expand-button" aria-label={expanded ? "Exit full-screen map" : "Full-screen map"}
              onClick={() => { interacted.current = true; onExpanded(!expanded); }}>
              {expanded ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
            </button>
          </div>
          {draft !== null && <div className="map-draw-panel">
            <p>Click or tap the map to add points. Use Enter to add a point at the map centre.</p>
            <p role="status">{draft.length} {draft.length === 1 ? "point" : "points"}{draft.length >= 3 && !canFinish ? " · Use a shape without crossing edges." : ""}</p>
            <div className="map-draw-actions">
              <button type="button" className="secondary-button" onClick={() => onDraft(null)}>Cancel</button>
              <button type="button" className="secondary-button" disabled={draft.length === 0} onClick={() => onDraft(draft.slice(0, -1))}>Undo point</button>
              <button type="button" className="primary-button" disabled={!canFinish} onClick={() => { onPolygon(draft); onDraft(null); }}>Search this area</button>
            </div>
          </div>}
          <div className="map-layer-dock">
            <MapLayers basemap={basemap} onBasemap={setBasemap} boundaries={boundaries} onBoundaries={() => setBoundaries((value) => !value)} />
            {basemap === "satellite" && <p className="satellite-credit">
              Contains modified <a href="https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice" target="_blank" rel="noreferrer">Copernicus Sentinel data</a> (2026)
            </p>}
            <div className="precision-legend" aria-label="Marker legend">
              <span><b className="legend-exact" aria-hidden="true" /> Exact location</span>
              <span title="Approximate markers show a general area, not an address"><b className="legend-approximate" aria-hidden="true">≈</b> Approximate area</span>
            </div>
          </div>
          {!drawing && nearby && nearbyListings.length > 0 && <div className="nearby-panel">
            <div className="nearby-header"><strong>{nearbyListings.length} nearby {nearbyListings.length === 1 ? "property" : "properties"}</strong>
              <button type="button" className="filter-icon-button" aria-label="Close nearby properties" onClick={() => setNearby(null)}><X size={15} /></button>
            </div>
            <div className="nearby-scroll">
              {nearbyListings.slice(0, nearby.limit).map((listing) => (
                <button type="button" key={listing.id} onClick={() => selectMarker(listing.id)}>
                  <span>{listing.title}, {listing.locality}</span><small>{formatPrice(listing.price)} · {locationLabel(listing)}</small>
                </button>
              ))}
              {nearby.limit < nearbyListings.length && <button type="button" onClick={() => setNearby({ ...nearby, limit: nearby.limit + 20 })}>Show more</button>}
            </div>
          </div>}
          {!drawing && !nearbyListings.length && selection && <div className="map-selection">
            <div><strong>{selection.title} · {formatPrice(selection.price)}</strong>
              <p>{selection.locality} · {locationLabel(selection)}</p>
            </div>
            <button type="button" className="primary-button" onClick={() => { onExpanded(false); onSelect(selection.id, true); }}>View listing</button>
          </div>}
          {tileError && <p className="map-message" role="status">Basemap tiles are temporarily unavailable.</p>}
          <div className="map-tools">
            <div className="zoom-tools">
              <button type="button" aria-label="Zoom in" disabled={!map} onClick={() => { interacted.current = true; map?.zoomIn(); }}><Plus size={19} /></button>
              <button type="button" aria-label="Zoom out" disabled={!map} onClick={() => { interacted.current = true; map?.zoomOut(); }}><Minus size={19} /></button>
            </div>
            <button type="button" className="map-reset" aria-label="Show Malta and Gozo" disabled={!map} onClick={() => { if (map) fitIslands(map, 450); }}><LocateFixed size={19} /></button>
          </div>
        </>
      )}
    </section>
  );
}
