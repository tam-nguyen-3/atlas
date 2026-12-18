import { type InsightDetail, MAX_INSIGHT_PLACES } from "@atlas/shared";
import {
  APIProvider,
  APILoadingStatus,
  useApiLoadingStatus,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  useCarousel,
} from "./ui/carousel";
import { Item } from "./ui/item";
import { Skeleton } from "./ui/skeleton";

const libraries = ["places"];
type Tags = InsightDetail["places"];
type Details = google.maps.places.Place;

async function lookup(library: google.maps.PlacesLibrary, id: string) {
  const place = new library.Place({ id });
  await place.fetchFields({
    fields: [
      "displayName",
      "addressComponents",
      "shortFormattedAddress",
      "attributions",
    ],
  });
  return place.displayName?.trim() ? place : null;
}

function usePlaceDetails(
  library: google.maps.PlacesLibrary | null,
  id: string,
) {
  const [details, setDetails] = useState<Details | null>();
  // The keyed slide owns the request, including across Strict Mode effect replays.
  const request = useRef<Promise<Details | null> | null>(null);
  useEffect(() => {
    if (!library) return;
    let active = true;
    request.current ??= lookup(library, id).catch(() => null);
    void request.current.then((result) => {
      if (active) setDetails(result);
    });
    return () => {
      active = false;
    };
  }, [library, id]);
  return details;
}

export function PlaceCard({
  id,
  place,
}: {
  id: string;
  place: Details | null | undefined;
}) {
  if (place === undefined)
    return (
      <Skeleton
        className="h-full min-h-24"
        role="status"
        aria-label="Loading place"
      />
    );
  if (!place?.displayName)
    return (
      <Item variant="outline" size="sm" className="place-card muted">
        <MapPin aria-hidden size={18} />
        Place unavailable
      </Item>
    );
  const subtitle =
    place.addressComponents?.find((component) =>
      component.types.includes("neighborhood"),
    )?.longText || place.shortFormattedAddress;
  const params = new URLSearchParams({
    api: "1",
    query: place.displayName,
    query_place_id: id,
  });
  return (
    <div className="flex h-full flex-col">
      <Item asChild variant="outline" size="sm" className="place-card grow">
        <a
          href={`https://www.google.com/maps/search/?${params.toString()}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="place-pin">
            <MapPin aria-hidden size={19} />
          </span>
          <span className="place-card-copy min-w-0 flex-1">
            <strong className="line-clamp-2">{place.displayName}</strong>
            {subtitle && (
              <>
                <span className="place-card-divider" aria-hidden="true">
                  ·
                </span>
                <span className="muted line-clamp-2">{subtitle}</span>
              </>
            )}
          </span>
          <ArrowUpRight className="shrink-0" aria-hidden size={18} />
          <span className="sr-only">Open in Google Maps (new tab)</span>
        </a>
      </Item>
      {place.attributions?.map(({ provider, providerURI }, index) => (
        <small key={index}>
          {providerURI && /^https?:\/\//i.test(providerURI) ? (
            <a href={providerURI} target="_blank" rel="noopener noreferrer">
              {provider || providerURI}
            </a>
          ) : (
            provider
          )}
        </small>
      ))}
    </div>
  );
}

function PlaceSlide({
  id,
  library,
  failed,
  loadOnView,
  canLoad,
}: {
  id: string;
  library: google.maps.PlacesLibrary | null;
  failed: boolean;
  loadOnView: boolean;
  canLoad: boolean;
}) {
  const details = usePlaceDetails(!failed && canLoad ? library : null, id);
  if (loadOnView && !failed && details === undefined) {
    return (
      <Skeleton
        className="h-full min-h-16"
        aria-hidden={!canLoad || undefined}
        role={canLoad ? "status" : undefined}
        aria-label={canLoad ? "Loading place" : undefined}
      />
    );
  }
  return <PlaceCard id={id} place={failed ? null : details} />;
}

function PlaceCarouselArrow({ direction }: { direction: "previous" | "next" }) {
  const { canScrollPrev, canScrollNext, scrollPrev, scrollNext } =
    useCarousel();
  const previous = direction === "previous";
  const available = previous ? canScrollPrev : canScrollNext;
  const Icon = previous ? ChevronLeft : ChevronRight;
  const scroll = previous ? scrollPrev : scrollNext;

  return (
    <Button
      type="button"
      variant="outline"
      className="place-carousel-arrow"
      data-direction={direction}
      aria-label={previous ? "Previous place" : "Next place"}
      aria-disabled={!available}
      tabIndex={available ? undefined : -1}
      onClick={() => {
        if (available) scroll();
      }}
    >
      <Icon data-icon="inline-start" aria-hidden="true" />
    </Button>
  );
}

function useVisiblePlaces(places: Tags, observe: boolean) {
  const track = useRef<HTMLDivElement>(null);
  const [visibility, setVisibility] = useState(() => ({
    visible: new Set<string>(),
    hasSeenCard: false,
  }));
  useEffect(() => {
    if (!observe || !track.current) return;
    let active = true;
    // The page viewport and the carousel's overflow both clip each entry.
    const observer = new IntersectionObserver(
      (entries) => {
        if (!active) return;
        setVisibility(({ visible, hasSeenCard }) => {
          const current = new Set(visible);
          for (const entry of entries) {
            const id = entry.target.getAttribute("data-place-id");
            if (id === null) continue;
            if (entry.isIntersecting && entry.intersectionRatio >= 0.5)
              current.add(id);
            else current.delete(id);
          }
          return {
            visible: current,
            hasSeenCard: hasSeenCard || current.size > 0,
          };
        });
      },
      { threshold: 0.5 },
    );
    for (const slide of track.current.querySelectorAll("[data-place-id]"))
      observer.observe(slide);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [places, observe]);
  return { track, ...visibility };
}

function PlacesLibrary({
  onLibrary,
  onFailure,
}: {
  onLibrary: (library: google.maps.PlacesLibrary) => void;
  onFailure: () => void;
}) {
  const status = useApiLoadingStatus();
  const library = useMapsLibrary("places");
  useEffect(() => {
    if (
      status === APILoadingStatus.FAILED ||
      status === APILoadingStatus.AUTH_FAILURE
    ) {
      onFailure();
    } else if (library) {
      onLibrary(library);
    }
  }, [library, onFailure, onLibrary, status]);
  return null;
}

export function TaggedPlaces({
  places,
  loadOnView = false,
  paused = false,
}: {
  places: Tags;
  loadOnView?: boolean;
  paused?: boolean;
}) {
  const rawKey: unknown = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const key = typeof rawKey === "string" ? rawKey.trim() : "";
  const tags = useMemo(() => places.slice(0, MAX_INSIGHT_PLACES), [places]);
  const [library, setLibrary] = useState<google.maps.PlacesLibrary | null>(
    null,
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const fail = useCallback(() => setLoadFailed(true), []);
  const failed =
    loadFailed ||
    !key ||
    key === "replace-me" ||
    (loadOnView && typeof IntersectionObserver === "undefined");
  const { track, visible, hasSeenCard } = useVisiblePlaces(
    tags,
    loadOnView && !failed,
  );
  if (!tags.length) return null;
  return (
    <Carousel
      aria-label="Tagged places"
      className="tagged-places"
      data-single-place={tags.length === 1}
      opts={{ align: "start" }}
      tabIndex={loadOnView && tags.length > 1 ? 0 : undefined}
    >
      <div className="place-carousel-track relative" ref={track}>
        <div className="place-carousel-controls">
          <PlaceCarouselArrow direction="previous" />
          <PlaceCarouselArrow direction="next" />
        </div>
        <CarouselContent>
          {tags.map(({ googlePlaceId }, index) => (
            <CarouselItem
              key={googlePlaceId}
              data-place-id={googlePlaceId}
              aria-label={`${index + 1} of ${tags.length}`}
              className={
                tags.length > 1 ? "basis-[88%] md:basis-1/2" : undefined
              }
            >
              <PlaceSlide
                id={googlePlaceId}
                library={library}
                failed={failed}
                loadOnView={loadOnView}
                canLoad={!paused && (!loadOnView || visible.has(googlePlaceId))}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
      </div>
      {!failed && (!loadOnView || hasSeenCard) && (
        <APIProvider apiKey={key} libraries={libraries} onError={fail}>
          <PlacesLibrary onLibrary={setLibrary} onFailure={fail} />
        </APIProvider>
      )}
      {!failed && (
        <div className="place-attribution" translate="no">
          Google Maps
        </div>
      )}
    </Carousel>
  );
}
