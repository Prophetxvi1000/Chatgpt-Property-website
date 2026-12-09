"use client";

import { useId, useRef } from "react";
import { Bookmark, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { formatFloor, propertyConditions, tenures } from "@/lib/listings";
import { type FilterOptions, type SearchFilters, type TextFilter } from "@/lib/property-search";

function Localities({ label, all, value, onChange }: {
  label: string;
  all: string[];
  value: string[];
  onChange: (selection: string[]) => void;
}) {
  const id = useId();
  return (
    <div className="advanced-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value="" onChange={(event) => onChange([...value, event.target.value])}>
        <option value="" disabled>Add a locality</option>
        {all.filter((locality) => !value.includes(locality)).map((locality) =>
          <option key={locality}>{locality}</option>,
        )}
      </select>
      {value.length > 0 && <div className="locality-chips">
        {value.map((locality) => (
          <button type="button" key={locality} aria-label={`Remove ${locality} from ${label.toLowerCase()}`} onClick={() => onChange(value.filter((item) => item !== locality))}>
            {locality}<X size={13} aria-hidden="true" />
          </button>
        ))}
      </div>}
    </div>
  );
}

interface Props {
  filters: SearchFilters;
  options: FilterOptions;
  count: number;
  resultCount: number;
  onChange: <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => void;
  onReset: () => void;
  onSave: () => void;
  onLoad: () => void;
  savedSearch: boolean;
  status: string;
}

export function SearchFiltersPanel({ filters, options, count, resultCount, onChange, onReset, onSave, onLoad, savedSearch, status }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  function input(key: TextFilter, label: string, type: "number" | "date" = "number") {
    return (
      <label className="advanced-field">{label}
        <input type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? 1 : undefined} inputMode={type === "number" ? "numeric" : undefined}
          value={filters[key]} onChange={(event) => {
            if (type !== "number" || event.target.value === "" || event.target.validity.valid) {
              onChange(key, event.target.value);
            }
          }} />
      </label>
    );
  }

  function select(key: TextFilter, label: string, values: readonly (string | number)[], display: (value: string | number) => string = String) {
    return (
      <label className="advanced-field">{label}
        <select value={filters[key]} onChange={(event) => onChange(key, event.target.value)}>
          <option value="">Any</option>
          {values.map((value) => <option key={value} value={value}>{display(value)}</option>)}
        </select>
      </label>
    );
  }

  return (
    <>
      <button type="button" className="filter-launch" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <SlidersHorizontal size={17} aria-hidden="true" /> Filters {count > 0 && <span>{count}</span>}
      </button>
      <dialog ref={dialog} className="filter-dialog" aria-labelledby="filter-title">
        <div className="filter-dialog-header">
          <div><h2 id="filter-title">Property filters</h2><p aria-live="polite">{resultCount} {resultCount === 1 ? "matching property" : "matching properties"}</p></div>
          <button type="button" className="filter-icon-button" aria-label="Close filters" onClick={() => dialog.current?.close()}><X size={21} /></button>
        </div>
        <div className="filter-dialog-body">
          <fieldset>
            <legend>Location</legend>
            <div className="advanced-grid">
              <Localities label="Include localities" all={options.localities} value={filters.includeLocalities} onChange={(value) => onChange("includeLocalities", value)} />
              <Localities label="Exclude localities" all={options.localities} value={filters.excludeLocalities} onChange={(value) => onChange("excludeLocalities", value)} />
            </div>
          </fieldset>
          <fieldset>
            <legend>Price</legend>
            <div className="advanced-grid">
              {input("minPrice", "Minimum asking price (€)")}
              {input("maxPrice", "Maximum asking price (€)")}
              {input("minUnitPrice", "Minimum price per m² (€)")}
              {input("maxUnitPrice", "Maximum price per m² (€)")}
            </div>
          </fieldset>
          <fieldset>
            <legend>Floor area</legend>
            <div className="advanced-grid">
              {input("minInternal", "Minimum internal area (m²)")}
              {input("maxInternal", "Maximum internal area (m²)")}
              {input("minExternal", "Minimum external area (m²)")}
              {input("maxExternal", "Maximum external area (m²)")}
            </div>
          </fieldset>
          <fieldset>
            <legend>Property features</legend>
            <div className="advanced-grid">
              {select("bedrooms", "Bedrooms", options.beds)}
              {select("bathrooms", "Bathrooms", options.baths)}
              {select("condition", "Property condition", propertyConditions)}
              {select("floor", "Floor level", options.floors, (value) => formatFloor(Number(value)))}
              {select("garage", "Garage availability", ["yes", "no"], (value) => value === "yes" ? "Has garage" : "No garage")}
              {select("lift", "Lift availability", ["yes", "no"], (value) => value === "yes" ? "Has lift" : "No lift")}
              {select("tenure", "Tenure", tenures)}
              {select("agency", "Estate agency", options.agencies)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Date listed</legend>
            <div className="advanced-grid">
              {input("listedFrom", "Listed from", "date")}
              {input("listedTo", "Listed to", "date")}
            </div>
          </fieldset>
          <div className="search-preferences">
            <button type="button" className="secondary-button" onClick={onSave}><Bookmark size={16} aria-hidden="true" /> Save search</button>
            {savedSearch && <button type="button" className="secondary-button" onClick={onLoad}>Load saved search</button>}
            <p role="status">{status}</p>
          </div>
        </div>
        <div className="filter-dialog-footer">
          <button type="button" className="secondary-button" onClick={onReset}><RotateCcw size={16} aria-hidden="true" /> Reset filters</button>
          <button type="button" className="primary-button" onClick={() => dialog.current?.close()}>Show {resultCount} {resultCount === 1 ? "property" : "properties"}</button>
        </div>
      </dialog>
    </>
  );
}
