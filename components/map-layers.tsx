"use client";

import { useEffect } from "react";
import type { Map } from "maplibre-gl";
import { Layers3 } from "lucide-react";

export type Basemap = "street" | "satellite";
const image = "malta-satellite";
const sea = "satellite-coverage-background";
const councils = "local-councils";
const outlines = "local-council-outlines";
const labels = "local-council-labels";

export function useMapLayers(map: Map | null, basemap: Basemap, boundaries: boolean) {
  useEffect(() => {
    if (!map) return;
    function apply() {
      if (!map) return;
      const satellite = basemap === "satellite";
      const before = [outlines, "search-area-fill"].find((id) => map.getLayer(id));
      if (satellite && !map.getSource(image)) {
        map.addSource(image, {
          type: "image",
          url: "/maps/malta-sentinel-2.webp",
          coordinates: [[14.06, 36.115], [14.70, 36.115], [14.70, 35.76], [14.06, 35.76]],
        });
        map.addLayer({ id: sea, type: "background", paint: { "background-color": "#343840" } }, before);
        map.addLayer({ id: image, source: image, type: "raster", paint: { "raster-fade-duration": 0 } }, before);
      }
      if (map.getLayer(image)) {
        for (const id of [sea, image]) map.setLayoutProperty(id, "visibility", satellite ? "visible" : "none");
      }

      if (boundaries && !map.getSource(councils)) {
        map.addSource(councils, {
          type: "geojson",
          data: "/maps/malta-local-councils.geojson",
          attribution: 'Local council boundaries © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        });
        const beforeSearch = map.getLayer("search-area-fill") ? "search-area-fill" : undefined;
        map.addLayer({
          id: outlines, source: councils, type: "line",
          paint: { "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1, 15, 2.2], "line-dasharray": [3, 2] },
        }, beforeSearch);
        map.addLayer({
          id: labels, source: councils, type: "symbol", minzoom: 11,
          layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-max-width": 9 },
          paint: { "text-halo-width": 1.3 },
        }, beforeSearch);
      }
      if (map.getLayer(outlines)) {
        for (const id of [outlines, labels]) map.setLayoutProperty(id, "visibility", boundaries ? "visible" : "none");
        map.setPaintProperty(outlines, "line-color", satellite ? "#f5e6ae" : "#296959");
        map.setPaintProperty(labels, "text-color", satellite ? "#ffffff" : "#18463a");
        map.setPaintProperty(labels, "text-halo-color", satellite ? "#292e2e" : "#ffffff");
      }
    }

    if (map.isStyleLoaded() || map.getLayer("background")) apply();
    else map.on("load", apply);
    return () => { map.off("load", apply); };
  }, [map, basemap, boundaries]);
}

export function MapLayers({ basemap, onBasemap, boundaries, onBoundaries }: {
  basemap: Basemap;
  onBasemap: (value: Basemap) => void;
  boundaries: boolean;
  onBoundaries: () => void;
}) {
  return (
    <div className="map-layers" role="group" aria-label="Map layers">
      <div className="map-layer-options" role="group" aria-label="Basemap">
        <button type="button" aria-pressed={basemap === "street"} onClick={() => onBasemap("street")}>Street</button>
        <button type="button" aria-pressed={basemap === "satellite"} onClick={() => onBasemap("satellite")}>Satellite</button>
      </div>
      <button type="button" className="map-search-button" aria-pressed={boundaries} onClick={onBoundaries}>
        <Layers3 size={15} aria-hidden="true" /> Locality boundaries
      </button>
    </div>
  );
}
