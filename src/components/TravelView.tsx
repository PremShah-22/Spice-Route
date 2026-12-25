import { useMemo, useState } from 'react';
import { Compass, ExternalLink, MapPin, Stamp } from 'lucide-react';
import DishPhoto from './DishPhoto';
import TravelMarketMap from './TravelMarketMap';
import { generateTravelItinerary, type CustomItineraryPayload } from '../lib/aiClient';
import type { CulinaryRegion } from '../types/culinary';
import { buildYouTubeSearchUrl, formatCoordinates } from '../utils/culinaryMath';

interface TravelViewProps {
  regions: CulinaryRegion[];
  selectedRegionId: string;
  stampedIds: string[];
  onSelectRegion: (id: string) => void;
  onStampRegion: (region: CulinaryRegion) => void;
  onGenerateDish: (dishName: string) => void;
}

export default function TravelView({
  regions,
  selectedRegionId,
  stampedIds,
  onSelectRegion,
  onStampRegion,
  onGenerateDish,
}: TravelViewProps) {
  const region = useMemo(
    () => regions.find((r) => r.id === selectedRegionId) ?? regions[0],
    [regions, selectedRegionId]
  );

  const [focus, setFocus] = useState('Balanced street food and heritage dishes');
  const [dietary, setDietary] = useState('No restriction');
  const [customItinerary, setCustomItinerary] = useState<CustomItineraryPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStamped = stampedIds.includes(region.id);

  const handleRegionChange = (id: string) => {
    onSelectRegion(id);
    setCustomItinerary(null);
    setError(null);
  };

  const handleGenerateItinerary = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await generateTravelItinerary({
        regionName: region.name,
        country: region.country,
        focus,
        dietary,
      });
      setCustomItinerary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate custom itinerary.');
    } finally {
      setLoading(false);
    }
  };

  const stops = customItinerary?.stops ?? region.itinerary;

  return (
    <div className="animate-view-in max-w-[1380px] mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-12">
      {/* Header & Country Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#DED6C8] dark:border-[#26211D] pb-9">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
            05. Culinary Travel Mode
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-medium">
            {region.city}, {region.country}
          </h1>
          <p className="text-[15px] text-[#C85A26] dark:text-[#E8834F]">{region.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="travel-region-select" className="sr-only">
            Select destination
          </label>
          <select
            id="travel-region-select"
            value={region.id}
            onChange={(e) => handleRegionChange(e.target.value)}
            className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614] text-inherit"
          >
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onStampRegion(region)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isStamped
                ? 'bg-[#5E7A52] text-white'
                : 'bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] hover:bg-[#C85A26] hover:text-white dark:hover:bg-[#C85A26] dark:hover:text-white'
            }`}
          >
            <Stamp className="w-3.5 h-3.5" />
            {isStamped ? 'Stamped in Passport' : 'Stamp This Capital'}
          </button>
        </div>
      </div>

      {/* Hero split */}
      <div className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 rounded-2xl overflow-hidden">
          <DishPhoto
            dishName={region.heroDish}
            staticSrc={region.heroImage}
            aspectClass="aspect-[16/10] lg:h-full"
          />
        </div>
        <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 rounded-2xl bg-[#EFE9DE] dark:bg-[#191614] border border-[#DED6C8] dark:border-[#2A241F] space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#6A5F55] dark:text-[#A5988B]">
              <MapPin className="w-3.5 h-3.5 text-[#C85A26]" />
              <span>{formatCoordinates(region.lat, region.lng)}</span>
              <span aria-hidden="true">·</span>
              <span>{region.continent}</span>
            </div>
            <p className="text-[15px] leading-relaxed text-[#2F2923] dark:text-[#DED6CA]">
              {region.foodCulture}
            </p>
            <p className="text-sm leading-relaxed text-[#5F554B] dark:text-[#A5988B]">
              {region.culinaryHistory}
            </p>
          </div>

          <div className="pt-5 border-t border-[#D8CFC0] dark:border-[#2E2722] space-y-2.5">
            <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
              Famous Local Dishes — click any to craft its recipe
            </p>
            <div className="flex flex-wrap gap-2">
              {region.dishNames.map((dish) => (
                <div
                  key={dish}
                  className="inline-flex items-center rounded-md bg-white/85 dark:bg-[#241F1B] border border-[#D4CBBC] dark:border-[#342C26] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onGenerateDish(`${dish} (${region.country})`)}
                    className="text-xs px-3 py-1.5 hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors cursor-pointer"
                  >
                    {dish}
                  </button>
                  <a
                    href={buildYouTubeSearchUrl(dish, region.country)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Watch ${dish} tutorial on YouTube`}
                    title={`Watch ${dish} on YouTube`}
                    className="px-2 py-1.5 border-l border-[#D4CBBC] dark:border-[#342C26] text-[#6A5F55] dark:text-[#A5988B] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Real Google Maps Market & Street Food Explorer */}
      <TravelMarketMap region={region} />

      {/* Markets & Cooking Techniques */}
      <div className="grid md:grid-cols-2 gap-10 border-b border-[#DED6C8] dark:border-[#26211D] pb-12">
        <section className="space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl">Food Markets & Street Food</h2>
          <div className="divide-y divide-[#DED6C8] dark:divide-[#26211D] border-y border-[#DED6C8] dark:border-[#26211D]">
            {region.markets.map((m) => (
              <div key={m.name} className="py-5 space-y-1.5">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-xl">{m.name}</h3>
                  <span className="font-mono text-xs tabular-nums text-[#7C7165] dark:text-[#96897B] shrink-0">
                    {m.hours}
                  </span>
                </div>
                <p className="text-xs text-[#C85A26] dark:text-[#E8834F]">{m.neighborhood}</p>
                <p className="text-sm text-[#4D443C] dark:text-[#BEB3A5]">{m.bestFor}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl">Traditional Techniques</h2>
          <div className="divide-y divide-[#DED6C8] dark:divide-[#26211D] border-y border-[#DED6C8] dark:border-[#26211D]">
            {region.techniques.map((t) => (
              <div key={t.name} className="py-5 space-y-1.5">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-xl">{t.name}</h3>
                  <span className="text-xs text-[#7C7165] dark:text-[#96897B] shrink-0">
                    {t.vessel}
                  </span>
                </div>
                <p className="text-sm text-[#4D443C] dark:text-[#BEB3A5] leading-relaxed">
                  {t.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Virtual One-Day Culinary Itinerary */}
      <section className="space-y-7">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-3xl font-medium">
              {customItinerary ? customItinerary.title : `One Day Eating Through ${region.city}`}
            </h2>
            <p className="text-sm text-[#5E544B] dark:text-[#A5988B] max-w-2xl">
              {customItinerary
                ? customItinerary.overview
                : 'A curated morning-to-evening virtual food route — or personalize it with AI for your exact pace and diet.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Travel itinerary focus"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614]"
            >
              <option>Balanced street food and heritage dishes</option>
              <option>Street food night crawl</option>
              <option>Quiet markets and cooking workshops</option>
              <option>Vegetarian local traditions</option>
            </select>
            <select
              aria-label="Itinerary dietary preference"
              value={dietary}
              onChange={(e) => setDietary(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614]"
            >
              <option>No restriction</option>
              <option>Vegetarian</option>
              <option>Vegan</option>
              <option>Gluten-Free</option>
            </select>
            <button
              type="button"
              onClick={handleGenerateItinerary}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              {loading ? 'Planning...' : 'Personalize with AI'}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#B3391E] dark:text-[#F09175]">
            {error}
          </p>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-[#DED6C8] dark:border-[#26211D]">
          {stops.map((stop, idx) => (
            <div
              key={`${stop.timeOfDay}-${idx}`}
              className="p-6 border-r border-b border-[#DED6C8] dark:border-[#26211D] space-y-2.5 bg-white/60 dark:bg-[#161311]"
            >
              <p className="font-mono text-xs text-[#C85A26] dark:text-[#E8834F]">
                0{idx + 1} · {stop.timeOfDay}
              </p>
              <h3 className="font-display text-xl leading-snug">{stop.title}</h3>
              <p className="text-xs text-[#6A5F55] dark:text-[#9C8F82]">{stop.place}</p>
              <p className="text-sm text-[#4D443C] dark:text-[#C4B9AB] leading-relaxed">
                {stop.description}
              </p>
            </div>
          ))}
        </div>

        {customItinerary?.etiquetteTips && customItinerary.etiquetteTips.length > 0 && (
          <div className="p-6 rounded-xl bg-[#EFE9DE] dark:bg-[#191614] space-y-2">
            <h3 className="font-display text-lg">Local Table Etiquette</h3>
            <ul className="space-y-1.5 text-sm text-[#3E3730] dark:text-[#CFC5B8]">
              {customItinerary.etiquetteTips.map((tip, i) => (
                <li key={i}>— {tip}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
