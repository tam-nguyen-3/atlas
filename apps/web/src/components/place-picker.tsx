import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import {
  APILoadingStatus,
  APIProvider,
  useApiLoadingStatus,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { MAX_INSIGHT_PLACES } from "@atlas/shared";
import { Command } from "cmdk";
import { Minus, Plus, X } from "lucide-react";
import type { DraftPlace } from "@/lib/contribution-validation";
import { Input } from "./ui/input";

const placesLibraries = ["places"];
const unavailable =
  "Place search is unavailable. You can still post your insight.";

type SearchResult =
  | { query: string; predictions: google.maps.places.PlacePrediction[] }
  | { query: string; failed: true };

type PlacePickerProps = {
  value: DraftPlace[];
  onChange: (places: DraftPlace[]) => void;
  disabled: boolean;
};

export function PlacePicker({ value, onChange, disabled }: PlacePickerProps) {
  const [open, setOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const key: unknown = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const apiKey = typeof key === "string" ? key.trim() : "";
  const atLimit = value.length >= MAX_INSIGHT_PLACES;

  function hideSearch() {
    setOpen(false);
    trigger.current?.focus();
  }

  function removePlace(
    googlePlaceId: string,
    event: MouseEvent<HTMLButtonElement>,
  ) {
    const chip = event.currentTarget.parentElement;
    const adjacent = chip?.nextElementSibling ?? chip?.previousElementSibling;
    (adjacent?.querySelector("button") ?? trigger.current)?.focus();
    onChange(value.filter((place) => place.googlePlaceId !== googlePlaceId));
  }

  return (
    <div className="place-picker" data-expanded={open || value.length > 0}>
      <button
        ref={trigger}
        className="place-picker-trigger"
        type="button"
        aria-expanded={open}
        aria-controls={searchId}
        disabled={disabled}
        onClick={() => {
          setLoadFailed(false);
          if (open) hideSearch();
          else setOpen(true);
        }}
      >
        {open ? (
          <Minus size={15} aria-hidden="true" />
        ) : (
          <Plus size={15} aria-hidden="true" />
        )}
        {open ? "Hide place search" : "Tag places"}
      </button>
      <div id={searchId} hidden={!open}>
        {open &&
          (apiKey && apiKey !== "replace-me" ? (
            <APIProvider
              apiKey={apiKey}
              libraries={placesLibraries}
              onError={() => setLoadFailed(true)}
            >
              <PlaceSearch
                value={value}
                disabled={disabled || atLimit}
                loadFailed={loadFailed}
                onClose={hideSearch}
                onSelect={(place) => onChange([...value, place])}
              />
            </APIProvider>
          ) : (
            <p className="field-help" role="status">
              {unavailable}
            </p>
          ))}
      </div>
      {value.length > 0 && (
        <>
          <ul className="place-tags" aria-label="Tagged places">
            {value.map(({ googlePlaceId, name }) => (
              <li key={googlePlaceId}>
                <button
                  className="place-tag"
                  type="button"
                  aria-label={`Remove ${name}`}
                  disabled={disabled}
                  onClick={(event) => removePlace(googlePlaceId, event)}
                >
                  <span>{name}</span>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="place-attribution">Google Maps</p>
        </>
      )}
      {atLimit && (
        <p className="field-help" role="status">
          {MAX_INSIGHT_PLACES} places tagged. Remove one to add another.
        </p>
      )}
    </div>
  );
}

function PlaceSearch({
  value,
  disabled,
  loadFailed,
  onClose,
  onSelect,
}: Pick<PlacePickerProps, "value" | "disabled"> & {
  loadFailed: boolean;
  onClose: () => void;
  onSelect: (place: DraftPlace) => void;
}) {
  const library = useMapsLibrary("places");
  const status = useApiLoadingStatus();
  const failed =
    loadFailed ||
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE;
  const token = useRef<google.maps.places.AutocompleteSessionToken | null>(
    null,
  );
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const searchTerm = query.trim();
  const hasSearchTerm = searchTerm.length >= 3;
  const currentResult = result?.query === searchTerm ? result : null;
  const predictions =
    currentResult && "predictions" in currentResult
      ? currentResult.predictions.filter(
          ({ placeId }) =>
            !value.some(({ googlePlaceId }) => googlePlaceId === placeId),
        )
      : [];

  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    if (!library || !hasSearchTerm || disabled || failed) return;
    let active = true;
    const timer = window.setTimeout(() => {
      token.current ??= new library.AutocompleteSessionToken();
      void library.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: searchTerm,
        sessionToken: token.current,
      }).then(
        ({ suggestions }) => {
          if (!active) return;
          setResult({
            query: searchTerm,
            predictions: suggestions.flatMap(({ placePrediction }) =>
              placePrediction ? [placePrediction] : [],
            ),
          });
        },
        () => {
          if (active) setResult({ query: searchTerm, failed: true });
        },
      );
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [library, searchTerm, hasSearchTerm, disabled, failed]);

  function select(prediction: google.maps.places.PlacePrediction) {
    if (disabled || failed) return;
    const name = prediction.mainText?.text ?? prediction.text.text;
    onSelect({ googlePlaceId: prediction.placeId, name });
    setQuery("");
    setResult(null);
    token.current = null;
    input.current?.focus();

    // The prediction already contains the ID, so a failed address lookup cannot block saving it.
    void prediction
      .toPlace()
      .fetchFields({ fields: ["formattedAddress"] })
      .catch(() => {});
  }

  const showResults = !failed && !disabled && predictions.length > 0;
  let feedback = "";
  if (failed) feedback = unavailable;
  else if (!library) feedback = "Loading place search…";
  else if (hasSearchTerm && !disabled && !currentResult)
    feedback = "Searching for places…";
  else if (currentResult && "failed" in currentResult)
    feedback = "Couldn’t search for places. Try another search.";
  else if (hasSearchTerm && !disabled && !showResults)
    feedback = "No new places found.";

  return (
    <Command
      data-place-search=""
      className="place-search"
      label="Places"
      shouldFilter={false}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
        if (
          event.key === "Enter" &&
          (!showResults || event.nativeEvent.isComposing)
        )
          event.preventDefault();
      }}
    >
      <p className="field-label" aria-hidden="true">
        Places <span className="muted">(optional)</span>
      </p>
      <Command.Input
        asChild
        ref={input}
        placeholder="Search for a place"
        value={query}
        disabled={disabled || failed}
        onValueChange={(text) => {
          if (text.trim() !== searchTerm) setResult(null);
          if (text.trim() === "") token.current = null;
          setQuery(text);
        }}
      >
        <Input aria-expanded={showResults} />
      </Command.Input>
      <Command.List
        className="place-suggestions"
        label="Place suggestions"
        hidden={!showResults}
      >
        {showResults &&
          predictions.map((prediction) => (
            <Command.Item
              key={prediction.placeId}
              value={prediction.placeId}
              onSelect={() => select(prediction)}
            >
              <span>{prediction.mainText?.text ?? prediction.text.text}</span>
              {prediction.mainText && prediction.secondaryText && (
                <span className="place-suggestion-context">
                  {prediction.secondaryText.text}
                </span>
              )}
            </Command.Item>
          ))}
      </Command.List>
      {feedback && (
        <p className="field-help" role="status">
          {feedback}
        </p>
      )}
      {showResults && value.length === 0 && (
        <p className="place-attribution">Google Maps</p>
      )}
    </Command>
  );
}
