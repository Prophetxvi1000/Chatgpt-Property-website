"use client";

import { useEffect } from "react";
import type { GeoJSONSource, Map, MapMouseEvent } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import type { Coordinates } from "@/lib/listings";

const sourceId = "property-search-area";

function areaFeatures(points: Coordinates[], drawing: boolean): FeatureCollection {
  const features: FeatureCollection["features"] = [];
  if (points.length >= 3) {
    features.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...points, points[0]]] } });
  }
  if (drawing && points.length >= 2) {
    features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } });
  }
  if (drawing) {
    for (const point of points) {
      features.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: point } });
    }
  }
  return { type: "FeatureCollection", features };
}

export function useMapSearchArea(map: Map | null, polygon: Coordinates[], draft: Coordinates[] | null, onDraft: (draft: Coordinates[] | null) => void) {
  useEffect(() => {
    if (!map) return;
    const updateArea = () => {
      const data = areaFeatures(draft ?? polygon, draft !== null);
      const source = map.getSource<GeoJSONSource>(sourceId);
      if (source) {
        source.setData(data);
        return;
      }
      map.addSource(sourceId, { type: "geojson", data });
      map.addLayer({ id: "search-area-fill", source: sourceId, type: "fill", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#227962", "fill-opacity": 0.22 } });
      map.addLayer({ id: "search-area-edge", source: sourceId, type: "line", paint: { "line-color": "#194f45", "line-width": 2 } });
      map.addLayer({ id: "search-area-points", source: sourceId, type: "circle", filter: ["==", "$type", "Point"], paint: { "circle-color": "#215e54", "circle-radius": 5, "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } });
    };

    if (map.getSource(sourceId) || map.isStyleLoaded()) updateArea();
    else map.on("load", updateArea);
    return () => { map.off("load", updateArea); };
  }, [map, polygon, draft]);

  const drawing = draft !== null;
  useEffect(() => {
    if (!map || !drawing) return;
    map.doubleClickZoom.disable();
    const canvas = map.getCanvas();
    canvas.style.cursor = "crosshair";
    return () => {
      canvas.style.cursor = "";
      map.doubleClickZoom.enable();
    };
  }, [map, drawing]);

  useEffect(() => {
    if (!map || draft === null) return;
    function addPoint(lng: number, lat: number) {
      const point: Coordinates = [+lng.toFixed(7), +lat.toFixed(7)];
      if (draft && !draft.some(([x, y]) => x === point[0] && y === point[1])) onDraft([...draft, point]);
    }
    const addClick = ({ lngLat }: MapMouseEvent) => addPoint(lngLat.lng, lngLat.lat);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onDraft(null);
      if (event.key === "Enter" && event.target === map?.getCanvas()) {
        event.preventDefault();
        const center = map.getCenter();
        addPoint(center.lng, center.lat);
      }
    }

    map.on("click", addClick);
    window.addEventListener("keydown", onKey);
    return () => {
      map.off("click", addClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [map, draft, onDraft]);
}
