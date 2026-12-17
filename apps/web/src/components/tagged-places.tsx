import { type InsightDetail, MAX_INSIGHT_PLACES } from "@atlas/shared";
import {
  APIProvider,
  APILoadingStatus,
  useApiLoadingStatus,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
          <span className="min-w-0 flex-1">
            <strong className="line-clamp-2">{place.displayName}</strong>
            {subtitle && <span className="muted line-clamp-2">{subtitle}</span>}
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
}: {
  id: string;
  library: google.maps.PlacesLibrary | null;
  failed: boolean;
}) {
  const details = usePlaceDetails(failed ? null : library, id);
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

function PlaceCarousel({
  places,
  library = null,
  failed = false,
}: {
  places: Tags;
  library?: google.maps.PlacesLibrary | null;
  failed?: boolean;
}) {
  return (
    <Carousel
      aria-label="Tagged places"
      className="tagged-places"
      opts={{ align: "start" }}
    >
      <div className="relative">
        {places.length > 1 && (
          <>
            <PlaceCarouselArrow direction="previous" />
            <PlaceCarouselArrow direction="next" />
          </>
        )}
        <CarouselContent>
          {places.map(({ googlePlaceId }, index) => (
            <CarouselItem
              key={googlePlaceId}
              aria-label={`${index + 1} of ${places.length}`}
              className={
                places.length > 1 ? "basis-[88%] md:basis-1/2" : undefined
              }
            >
              <PlaceSlide
                id={googlePlaceId}
                library={library}
                failed={failed}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
      </div>
      {!failed && (
        <div className="place-attribution" translate="no">
          Google Maps
        </div>
      )}
    </Carousel>
  );
}

function ConnectedPlaces({ places }: { places: Tags }) {
  const status = useApiLoadingStatus();
  const library = useMapsLibrary("places");
  return (
    <PlaceCarousel
      places={places}
      library={library}
      failed={
        status === APILoadingStatus.FAILED ||
        status === APILoadingStatus.AUTH_FAILURE
      }
    />
  );
}

export function TaggedPlaces({ places }: { places: Tags }) {
  const key: unknown = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const [failed, setFailed] = useState(false);
  const tags = places.slice(0, MAX_INSIGHT_PLACES);
  if (!tags.length) return null;
  if (
    failed ||
    typeof key !== "string" ||
    !key.trim() ||
    key.trim() === "replace-me"
  )
    return <PlaceCarousel places={tags} failed />;
  return (
    <APIProvider
      apiKey={key.trim()}
      libraries={libraries}
      onError={() => setFailed(true)}
    >
      <ConnectedPlaces places={tags} />
    </APIProvider>
  );
}
