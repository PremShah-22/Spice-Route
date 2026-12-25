import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Footprints, Loader2, MapPin, Star } from 'lucide-react';
import type { CulinaryRegion } from '../types/culinary';

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const MAP_ID = 'DEMO_MAP_ID';

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  googleMapsURI?: string;
}

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  targetName: string;
}

interface MapsPolylineLike {
  setOptions: (opts: { strokeColor: string; strokeWeight: number; strokeOpacity: number }) => void;
  setMap: (map: unknown) => void;
}

interface PlaceResultLike {
  id?: string;
  displayName?: string;
  formattedAddress?: string;
  location?: { lat: (() => number) | number; lng: (() => number) | number };
  rating?: number;
  userRatingCount?: number;
  googleMapsURI?: string;
}

interface RouteResultLike {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  createPolylines: () => MapsPolylineLike[];
}

function isQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('over_query_limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('429')
  );
}

interface MapInnerProps {
  regionId: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  searchFilter: string;
}

function MarketMapScene({ regionId, city, country, lat, lng, searchFilter }: MapInnerProps) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<DiscoveredPlace | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [routeTarget, setRouteTarget] = useState<DiscoveredPlace | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const lastPlacesKeyRef = useRef<string | null>(null);
  const inFlightPlacesRef = useRef<{
    key: string;
    promise: Promise<{ places?: PlaceResultLike[] }>;
  } | null>(null);

  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{
    key: string;
    promise: Promise<{ routes?: RouteResultLike[] }>;
  } | null>(null);
  const polylinesRef = useRef<MapsPolylineLike[]>([]);

  const clearPolylines = () => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  };

  // Cleanup polylines on unmount
  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, []);

  // Re-center map when region changes
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
    map.setZoom(13);
    setSelectedPlace(null);
    setRouteTarget(null);
    setRouteSummary(null);
    setRouteError(null);
    clearPolylines();
  }, [map, regionId, lat, lng]);

  // Fetch real food markets & street food spots via Place.searchByText
  useEffect(() => {
    if (!placesLib || !map) return;
    const queryText = `${searchFilter} in ${city}, ${country}`;
    const requestKey = `${regionId}::${queryText}`;
    if (lastPlacesKeyRef.current === requestKey) return;

    let cancelled = false;
    let activePromise: Promise<{ places?: PlaceResultLike[] }>;

    if (inFlightPlacesRef.current?.key === requestKey) {
      activePromise = inFlightPlacesRef.current.promise;
    } else {
      const placeClass = placesLib.Place as unknown as {
        searchByText: (req: Record<string, unknown>) => Promise<{ places?: PlaceResultLike[] }>;
      };
      activePromise = placeClass.searchByText({
        textQuery: queryText,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'googleMapsURI',
        ],
        maxResultCount: 8,
        locationBias: {
          center: { lat, lng },
          radius: 9000,
        },
      });
      inFlightPlacesRef.current = { key: requestKey, promise: activePromise };
    }

    setLoadingPlaces(true);
    setPlacesError(null);

    activePromise
      .then((response) => {
        if (cancelled) return;
        if (inFlightPlacesRef.current?.key === requestKey) inFlightPlacesRef.current = null;
        lastPlacesKeyRef.current = requestKey;
        setLoadingPlaces(false);

        const found: DiscoveredPlace[] = [];
        for (const p of response.places ?? []) {
          const loc = p.location;
          if (!loc || !p.displayName) continue;
          found.push({
            id: p.id || p.displayName,
            name: p.displayName,
            address: p.formattedAddress || '',
            lat: typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat),
            lng: typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng),
            rating: typeof p.rating === 'number' ? p.rating : undefined,
            userRatingCount:
              typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
            googleMapsURI: p.googleMapsURI || undefined,
          });
        }
        setPlaces(found);

        if (found.length > 0 && coreLib?.LatLngBounds) {
          const bounds = new coreLib.LatLngBounds();
          bounds.extend({ lat, lng });
          found.forEach((fp) => bounds.extend({ lat: fp.lat, lng: fp.lng }));
          map.fitBounds(bounds, 56);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightPlacesRef.current?.key === requestKey) inFlightPlacesRef.current = null;
        lastPlacesKeyRef.current = requestKey;
        setLoadingPlaces(false);
        setPlaces([]);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setPlacesError('Map search quota reached temporarily. Please try again later.');
        } else {
          setPlacesError(`Live market pins are currently unavailable for ${city}.`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, coreLib, map, regionId, city, country, lat, lng, searchFilter]);

  // Compute walking route from city center to selected market using Route.computeRoutes
  const routeTargetId = routeTarget?.id ?? '';
  const routeTargetLat = routeTarget?.lat ?? 0;
  const routeTargetLng = routeTarget?.lng ?? 0;
  const routeTargetName = routeTarget?.name ?? '';

  useEffect(() => {
    clearPolylines();
    if (!routesLib || !map || !routeTargetId) return;

    const requestKey = `${regionId}:${lat.toFixed(4)},${lng.toFixed(4)}->${routeTargetLat.toFixed(4)},${routeTargetLng.toFixed(4)}`;
    if (lastRouteKeyRef.current === requestKey) return;

    let cancelled = false;
    let activePromise: Promise<{ routes?: RouteResultLike[] }>;

    if (inFlightRouteRef.current?.key === requestKey) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      const routeClass = routesLib.Route as unknown as {
        computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: RouteResultLike[] }>;
      };
      activePromise = routeClass.computeRoutes({
        origin: { lat, lng },
        destination: { lat: routeTargetLat, lng: routeTargetLng },
        travelMode: 'WALKING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    setLoadingRoute(true);
    setRouteError(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) inFlightRouteRef.current = null;
        lastRouteKeyRef.current = requestKey;
        setLoadingRoute(false);

        const primary = routes?.[0];
        if (!primary) {
          setRouteSummary(null);
          setRouteError('No walking route found between these points.');
          return;
        }

        const newPolylines = primary.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#C85A26',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primary.viewport) {
          map.fitBounds(primary.viewport as Parameters<typeof map.fitBounds>[0], 64);
        }

        setRouteSummary({
          distanceMeters: primary.distanceMeters ?? 0,
          durationMillis: primary.durationMillis ?? 0,
          targetName: routeTargetName,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) inFlightRouteRef.current = null;
        lastRouteKeyRef.current = requestKey;
        setLoadingRoute(false);
        setRouteSummary(null);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setRouteError('Walking route quota reached temporarily.');
        } else {
          setRouteError('Could not calculate a walking route for this location.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, regionId, lat, lng, routeTargetId, routeTargetLat, routeTargetLng, routeTargetName]);

  return (
    <>
      {/* Center city pin */}
      <AdvancedMarker position={{ lat, lng }} title={`${city} Culinary Center`}>
        <Pin background="#171412" borderColor="#F4EFE6" glyphColor="#F4EFE6" scale={1.0} />
      </AdvancedMarker>

      {/* Real Google Places food market / street food pins */}
      {places.map((place) => (
        <AdvancedMarker
          key={place.id}
          position={{ lat: place.lat, lng: place.lng }}
          title={place.name}
          onClick={() => setSelectedPlace(place)}
        >
          <Pin
            background={selectedPlace?.id === place.id ? '#E8834F' : '#C85A26'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            scale={selectedPlace?.id === place.id ? 1.15 : 0.95}
          />
        </AdvancedMarker>
      ))}

      {selectedPlace && (
        <InfoWindow
          position={{ lat: selectedPlace.lat, lng: selectedPlace.lng }}
          onCloseClick={() => setSelectedPlace(null)}
        >
          <div className="max-w-[230px] text-[#171412] space-y-1.5 p-0.5">
            <h4 className="font-semibold text-sm leading-snug">{selectedPlace.name}</h4>
            {selectedPlace.address && (
              <p className="text-[11px] text-[#595047] leading-snug">{selectedPlace.address}</p>
            )}
            {typeof selectedPlace.rating === 'number' && (
              <div className="flex items-center gap-1 text-[11px] font-medium text-[#C85A26]">
                <Star className="w-3 h-3 fill-[#C85A26] text-[#C85A26]" />
                <span>{selectedPlace.rating.toFixed(1)}</span>
                {typeof selectedPlace.userRatingCount === 'number' && (
                  <span className="text-[#6A5F55]">({selectedPlace.userRatingCount})</span>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRouteTarget(selectedPlace)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#C85A26] text-white text-[11px] font-medium cursor-pointer"
              >
                <Footprints className="w-3 h-3" />
                Walk Here
              </button>
              {selectedPlace.googleMapsURI && (
                <a
                  href={selectedPlace.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#171412] underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Maps
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}

      {/* Subtle Map Status Overlay inside top-left corner (keeps Google logo/attribution clear) */}
      <div className="pointer-events-none absolute top-3 left-3 right-16 flex flex-wrap items-start gap-2 z-10">
        {loadingPlaces && (
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#110F0E]/88 text-[#F4EFE6] text-xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E8834F]" />
            Searching real spots in {city}...
          </div>
        )}
        {!loadingPlaces && placesError && (
          <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-[#110F0E]/90 text-[#F09175] text-xs">
            {placesError}
          </div>
        )}
        {!loadingPlaces && !placesError && places.length > 0 && (
          <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#110F0E]/85 text-[#F4EFE6] text-xs">
            <MapPin className="w-3.5 h-3.5 text-[#E8834F]" />
            {places.length} places found · click any pin for details & walking route
          </div>
        )}
        {loadingRoute && (
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#C85A26] text-white text-xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Calculating walking route...
          </div>
        )}
        {!loadingRoute && routeSummary && (
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#110F0E]/90 text-[#F4EFE6] border border-[#C85A26]/60 text-xs">
            <Footprints className="w-3.5 h-3.5 text-[#E8834F]" />
            <span>
              To {routeSummary.targetName}: {(routeSummary.distanceMeters / 1000).toFixed(2)} km ·{' '}
              {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min walk
            </span>
          </div>
        )}
        {!loadingRoute && routeError && (
          <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-[#110F0E]/90 text-[#F09175] text-xs">
            {routeError}
          </div>
        )}
      </div>
    </>
  );
}

interface TravelMarketMapProps {
  region: CulinaryRegion;
}

const FILTER_OPTIONS = [
  { id: 'food market', label: 'Food Markets' },
  { id: 'street food', label: 'Street Food' },
  { id: 'spice market', label: 'Spice Markets' },
  { id: 'traditional restaurant', label: 'Local Kitchens' },
];

export default function TravelMarketMap({ region }: TravelMarketMapProps) {
  const [searchFilter, setSearchFilter] = useState(FILTER_OPTIONS[0].id);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();

  if (!apiKey) {
    return (
      <div className="rounded-2xl border border-[#DED6C8] dark:border-[#26211D] bg-[#EFE9DE]/60 dark:bg-[#191614] p-8 text-center space-y-2">
        <p className="font-display text-xl">Interactive Market Map Unavailable</p>
        <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
          Maps key is not configured for this environment yet. Use the curated market directory below to explore {region.city}.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl">Live Market & Street Food Map</h2>
          <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] mt-0.5">
            Real places around {region.city}, {region.country} with walking routes from the culinary center.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBE4D8] dark:bg-[#1E1A17]">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSearchFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                searchFilter === opt.id
                  ? 'bg-white dark:bg-[#2F2823] text-[#171412] dark:text-[#F4EFE6] shadow-xs'
                  : 'text-[#6A5F55] dark:text-[#A5988B] hover:text-[#171412] dark:hover:text-[#F4EFE6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative h-[400px] sm:h-[460px] w-full rounded-2xl overflow-hidden border border-[#DED6C8] dark:border-[#2A241F] bg-[#EFE9DE] dark:bg-[#191614]">
        <APIProvider apiKey={apiKey} libraries={['core', 'places', 'routes', 'marker']}>
          <GoogleMap
            mapId={MAP_ID}
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            defaultCenter={{ lat: region.lat, lng: region.lng }}
            defaultZoom={13}
            gestureHandling="cooperative"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            className="w-full h-full"
          >
            <MarketMapScene
              regionId={region.id}
              city={region.city}
              country={region.country}
              lat={region.lat}
              lng={region.lng}
              searchFilter={searchFilter}
            />
          </GoogleMap>
        </APIProvider>
      </div>
    </section>
  );
}
