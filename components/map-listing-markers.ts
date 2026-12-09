"use client";

import { useEffect, useMemo, useRef } from "react";
import { Marker, type Map as MapInstance } from "maplibre-gl";
import { buildListingIndex, type ListingPin } from "@/lib/map-listings";
import { formatPrice, locationLabel, markerPrice, type Listing } from "@/lib/listings";

function markerContent(button: HTMLButtonElement, pin: ListingPin, selected: boolean, drawing: boolean) {
  const listing = pin.kind === "listing" ? pin.listing : null;
  const approximate = listing?.locationPrecision === "approximate";
  const price = pin.kind === "listing" ? pin.listing.price : pin.price;
  const count = pin.kind === "cluster" ? pin.count : pin.kind === "nearby" ? pin.listings.length : 1;
  button.classList.add("price-marker");
  button.classList.toggle("is-selected", selected);
  button.classList.toggle("approximate-marker", approximate);
  button.classList.toggle("exact-marker", listing?.locationPrecision === "exact");
  button.classList.toggle("cluster-marker", !listing);
  button.disabled = drawing;
  button.dataset.propertyMarker = listing?.id ?? "group";
  button.dataset.markerCount = String(count);
  button.dataset.precision = listing?.locationPrecision ?? "";
  button.style.zIndex = selected ? "2" : "";
  if (listing) {
    button.setAttribute("aria-label", `${listing.title}, ${listing.locality}, ${formatPrice(price)}. ${locationLabel(listing)}.`);
    button.setAttribute("aria-pressed", String(selected));
  } else {
    button.setAttribute("aria-label", `${count} ${count === 1 ? "property" : "properties"} from ${formatPrice(price)}. ${pin.kind === "cluster" ? "Zoom in." : "Choose a property."}`);
    button.removeAttribute("aria-pressed");
  }
  button.replaceChildren(document.createTextNode(`${approximate ? "≈ " : pin.kind === "cluster" || pin.kind === "nearby" ? "From " : ""}${markerPrice(price)}`));
  if (count > 1) {
    const badge = document.createElement("span");
    badge.className = "marker-count";
    badge.textContent = String(count);
    button.append(badge);
  }
  if (listing) button.title = `${formatPrice(price)} · ${locationLabel(listing)}`;
  else button.removeAttribute("title");
}

interface Options {
  map: MapInstance | null;
  listings: Listing[];
  selected: string | null;
  drawing: boolean;
  onSelect: (id: string) => void;
  onNearby: (listings: Listing[]) => void;
}

export function useListingMarkers({ map, listings, selected, drawing, onSelect, onNearby }: Options) {
  const index = useMemo(() => buildListingIndex(listings), [listings]);
  const byId = useMemo(() => new Map(listings.map((item) => [item.id, item])), [listings]);
  const nodes = useRef(new Map<string, { marker: Marker; button: HTMLButtonElement }>());

  useEffect(() => {
    const currentNodes = nodes.current;
    return () => {
      for (const { marker } of currentNodes.values()) marker.remove();
      currentNodes.clear();
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const registry = nodes.current;

    function redraw() {
      if (!map) return;
      const bounds = map.getBounds();
      const pins = new Map<string, ListingPin>();
      const closePins = new Map<string, Listing[]>();
      const zoom = Math.floor(map.getZoom());

      for (const feature of index.getClusters([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()], zoom)) {
        const [lng, lat] = feature.geometry.coordinates;
        const properties = feature.properties;
        if ("cluster" in properties) {
          pins.set(`cluster-${properties.cluster_id}`, {
            kind: "cluster", coordinates: [lng, lat], clusterId: properties.cluster_id,
            count: properties.point_count, price: properties.minPrice,
          });
        } else {
          const listing = byId.get(properties.id);
          if (!listing) continue;
          if (zoom < 15 || listing.id === selected) {
            pins.set(listing.id, { kind: "listing", coordinates: [lng, lat], listing });
          } else {
            // At street zoom, keep coincident and crowded pins selectable without stacking buttons.
            const point = map.project([lng, lat]);
            const cell = `${Math.floor(point.x / 72)}:${Math.floor(point.y / 32)}`;
            const group = closePins.get(cell);
            if (group) group.push(listing);
            else closePins.set(cell, [listing]);
          }
        }
      }

      const selectedPin = selected ? pins.get(selected) : undefined;
      const selectedPoint = selectedPin ? map.project(selectedPin.coordinates) : null;
      for (const [cell, entries] of closePins) {
        const [first] = entries;
        const point = map.project(first.coordinates);
        const overlaps = selectedPoint !== null && Math.abs(point.x - selectedPoint.x) < 70 && Math.abs(point.y - selectedPoint.y) < 29;
        if (entries.length === 1 && !overlaps) {
          pins.set(first.id, { kind: "listing", coordinates: first.coordinates, listing: first });
        } else {
          pins.set(`nearby-${cell}`, {
            kind: "nearby", coordinates: first.coordinates, listings: entries, offsetY: overlaps ? 33 : 0,
            price: entries.reduce((min, listing) => Math.min(min, listing.price), Infinity),
          });
        }
      }

      for (const [key, { marker }] of registry) {
        if (!pins.has(key)) {
          marker.remove();
          registry.delete(key);
        }
      }

      for (const [key, pin] of pins) {
        let entry = registry.get(key);
        if (!entry) {
          const button = document.createElement("button");
          button.type = "button";
          const marker = new Marker({ element: button });
          entry = { marker, button };
          registry.set(key, entry);
          marker.setLngLat(pin.coordinates).addTo(map);
        } else {
          const position = entry.marker.getLngLat();
          if (position.lng !== pin.coordinates[0] || position.lat !== pin.coordinates[1]) entry.marker.setLngLat(pin.coordinates);
        }

        const offset = pin.kind === "nearby" ? pin.offsetY : 0;
        if (entry.marker.getOffset().y !== offset) entry.marker.setOffset([0, offset]);
        markerContent(entry.button, pin, pin.kind === "listing" && pin.listing.id === selected, drawing);
        entry.button.onclick = (event) => {
          event.stopPropagation();
          if (pin.kind === "listing") onSelect(pin.listing.id);
          else if (pin.kind === "nearby") onNearby(pin.listings);
          else map.easeTo({
            center: pin.coordinates,
            zoom: Math.min(map.getMaxZoom(), Math.max(map.getZoom() + 1, index.getClusterExpansionZoom(pin.clusterId) + 0.05)),
            duration: 380,
          });
        };
      }
    }

    redraw();
    map.on("moveend", redraw);
    map.on("resize", redraw);
    return () => {
      map.off("moveend", redraw);
      map.off("resize", redraw);
    };
  }, [map, index, byId, selected, drawing, onSelect, onNearby]);
}
