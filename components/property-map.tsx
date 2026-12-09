"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { type Map as MapInstance, type LngLatBoundsLike } from "maplibre-gl";
import { LocateFixed, Minus, Pentagon, Plus, Scan, X } from "lucide-react";
import { formatPrice, markerPrice, type Coordinates, type Listing } from "@/lib/listings";
import { validPolygon, type MapView } from "@/lib/geography";
import { useMapSearchArea } from "./map-search-area";

const islandBounds: LngLatBoundsLike = [[14.173, 35.806], [14.583, 36.090]];
const tileOrigin = "https://tiles.openfreemap.org";

interface Props {
  listings: Listing[];
  selected: string | null;
  onSelect: (id: string) => void;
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
  polygon, onPolygon, draft, onDraft,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const focusSeen = useRef<Props["focusRequest"]>(null);
  const [map, setMap] = useState<MapInstance | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [tileError, setTileError] = useState(false);
  const drawing = draft !== null;
  const canFinish = draft !== null && validPolygon(draft);
  useMapSearchArea(map, polygon, draft, onDraft);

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
    let hasInteracted = false;
    liveMap.on("movestart", (event) => { if (event.originalEvent) hasInteracted = true; });
    const observer = new ResizeObserver(() => {
      const element = container.current;
      if (!element || (element.clientWidth === initialWidth && element.clientHeight === initialHeight)) return;
      initialWidth = element.clientWidth;
      initialHeight = element.clientHeight;
      liveMap.resize();
      if (!hasInteracted && !focusSeen.current) fitIslands(liveMap);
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
        zoom: Math.max(map.getZoom(), 11.7),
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

  useEffect(() => {
    if (!map) return;
    let markers: maplibregl.Marker[] = [];
    const redraw = () => {
      const focusedId = document.activeElement?.getAttribute("data-marker-key");
      markers.forEach((marker) => marker.remove());
      const sorted = [...listings].sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
      const groups: { point: maplibregl.Point; items: Listing[] }[] = [];
      const width = map.getCanvas().clientWidth;
      const height = map.getCanvas().clientHeight;

      for (const listing of sorted) {
        const point = map.project(listing.coordinates);
        if (point.x < -55 || point.x > width + 55 || point.y < -35 || point.y > height + 35) continue;
        const group = map.getZoom() < 17.5 && groups.find(({ point: other, items }) =>
          items[0].id !== selected && Math.abs(other.x - point.x) < 70 && Math.abs(other.y - point.y) < 33,
        );
        if (group) group.items.push(listing);
        else groups.push({ point, items: [listing] });
      }

      markers = groups.map(({ items }) => {
        const [first] = items;
        const isGroup = items.length > 1;
        const price = Math.min(...items.map((item) => item.price));
        const el = document.createElement("button");
        el.type = "button";
        el.className = `price-marker${first.id === selected ? " is-selected" : ""}`;
        el.dataset.markerKey = first.id;
        el.dataset.listingIds = items.map((item) => item.id).join(" ");
        el.disabled = drawing;
        el.dataset.propertyMarker = isGroup ? "group" : first.id;
        el.setAttribute("aria-label", isGroup
          ? `${items.length} properties from ${formatPrice(price)} near ${first.locality}. Zoom in.`
          : `${first.title}, ${first.locality}, ${formatPrice(first.price)}`);
        if (!isGroup) el.setAttribute("aria-pressed", String(first.id === selected));
        el.append(document.createTextNode(markerPrice(price)));
        if (isGroup) {
          const count = document.createElement("span");
          count.className = "marker-count";
          count.textContent = `+${items.length - 1}`;
          el.append(count);
        }
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          if (!isGroup) onSelect(first.id);
          else {
            const bounds = new maplibregl.LngLatBounds();
            items.forEach((item) => bounds.extend(item.coordinates));
            map.fitBounds(bounds, { padding: 65, maxZoom: Math.min(18, map.getZoom() + 2.4), duration: 420 });
          }
        });
        const marker = new maplibregl.Marker({ element: el }).setLngLat(first.coordinates).addTo(map);
        if (first.id === selected) el.style.zIndex = "2";
        if (first.id === focusedId) el.focus({ preventScroll: true });
        return marker;
      });
    };
    redraw();
    map.on("moveend", redraw);
    map.on("resize", redraw);
    return () => {
      map.off("moveend", redraw);
      map.off("resize", redraw);
      markers.forEach((marker) => marker.remove());
    };
  }, [map, listings, onSelect, selected, drawing]);

  return (
    <section className="map-panel" aria-label="Interactive property map" data-drawing={drawing}>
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
          {tileError && <p className="map-message" role="status">Basemap tiles are temporarily unavailable.</p>}
          <div className="map-tools">
            <div className="zoom-tools">
              <button type="button" aria-label="Zoom in" disabled={!map} onClick={() => map?.zoomIn()}><Plus size={19} /></button>
              <button type="button" aria-label="Zoom out" disabled={!map} onClick={() => map?.zoomOut()}><Minus size={19} /></button>
            </div>
            <button type="button" className="map-reset" aria-label="Show Malta and Gozo" disabled={!map} onClick={() => { if (map) fitIslands(map, 450); }}><LocateFixed size={19} /></button>
          </div>
        </>
      )}
    </section>
  );
}
