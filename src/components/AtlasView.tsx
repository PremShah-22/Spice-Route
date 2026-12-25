import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Moon,
  Pause,
  Play,
  Route,
  Stamp,
  Sun,
} from 'lucide-react';
import SpiceGlobe from './SpiceGlobe';
import DishPhoto from './DishPhoto';
import { CULINARY_QUOTES, HERO_IMAGE } from '../data/culinaryAtlas';
import type {
  AppSection,
  ContinentName,
  CulinaryRegion,
  DishRecord,
  SpiceTradeRoute,
} from '../types/culinary';
import { formatCoordinates } from '../utils/culinaryMath';

interface AtlasViewProps {
  regions: CulinaryRegion[];
  routes: SpiceTradeRoute[];
  featuredDishes: DishRecord[];
  selectedRegionId: string;
  stampedIds: string[];
  isDark: boolean;
  onToggleTheme: () => void;
  onSelectRegion: (id: string) => void;
  onStampRegion: (region: CulinaryRegion) => void;
  onOpenTravel: (regionId: string) => void;
  onOpenDish: (dish: DishRecord) => void;
  onGenerateDishByName: (name: string) => void;
  onNavigate: (section: AppSection) => void;
}

const CONTINENTS: ('All' | ContinentName)[] = [
  'All',
  'Asia',
  'Europe',
  'Africa',
  'North America',
  'Oceania',
];

export default function AtlasView({
  regions,
  routes,
  featuredDishes,
  selectedRegionId,
  stampedIds,
  isDark,
  onToggleTheme,
  onSelectRegion,
  onStampRegion,
  onOpenTravel,
  onOpenDish,
  onGenerateDishByName,
  onNavigate,
}: AtlasViewProps) {
  const [continentFilter, setContinentFilter] = useState<'All' | ContinentName>('All');
  const [showRoutes, setShowRoutes] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);

  const selectedRegion = useMemo(
    () => regions.find((r) => r.id === selectedRegionId) ?? regions[0],
    [regions, selectedRegionId]
  );

  const isStamped = stampedIds.includes(selectedRegion.id);

  const filteredRegions = useMemo(() => {
    if (continentFilter === 'All') return regions;
    return regions.filter((r) => r.continent === continentFilter);
  }, [regions, continentFilter]);

  const relatedRoutes = useMemo(
    () => routes.filter((rt) => rt.fromId === selectedRegion.id || rt.toId === selectedRegion.id),
    [routes, selectedRegion.id]
  );

  const regionDishes = useMemo(
    () => featuredDishes.filter((d) => d.regionId === selectedRegion.id),
    [featuredDishes, selectedRegion.id]
  );

  const regionNameById = useMemo(
    () => new Map(regions.map((r) => [r.id, r.name])),
    [regions]
  );

  const leadQuote = CULINARY_QUOTES[0];

  return (
    <div className="animate-view-in">
      {/* Main Interactive 3D Globe & Active Country Dossier */}
      <section className="border-b border-[#DED6C8] dark:border-[#26211D]">
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-8 lg:py-12">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left / Center: Editorial headline + 3D Interactive Globe */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <div className="space-y-3">
                <p className="text-xs tracking-wide text-[#6A5F55] dark:text-[#A5988B]">
                  Culinary Atlas · 20 Capitals · 14 Spice Trade Routes
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-medium leading-[1.06] tracking-tight text-[#171412] dark:text-[#F4EFE6]">
                  Explore the world through food and living spice routes.
                </h1>
              </div>

              <div className="space-y-3">
                <div className="relative h-[360px] sm:h-[440px] lg:h-[500px] w-full rounded-2xl overflow-hidden border border-[#DED6C8] dark:border-[#26211D] bg-gradient-to-b from-[#EBE4D8] to-[#DED5C5] dark:from-[#161311] dark:to-[#0E0C0B]">
                  <SpiceGlobe
                    regions={regions}
                    routes={routes}
                    selectedRegionId={selectedRegion.id}
                    stampedIds={stampedIds}
                    isDark={isDark}
                    onSelectRegion={onSelectRegion}
                    showRoutes={showRoutes}
                    autoRotate={autoRotate}
                  />
                </div>

                {/* Caption row cleanly beneath canvas frame */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#63594F] dark:text-[#A5988B] px-1">
                  <span>Drag to orbit · Scroll to zoom · Click any pin</span>
                  <span>{formatCoordinates(selectedRegion.lat, selectedRegion.lng)}</span>
                </div>
              </div>

              {/* Clean workspace toolbar beneath globe */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRoutes((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showRoutes
                        ? 'border-[#C85A26] text-[#C85A26] dark:text-[#E8834F] bg-[#C85A26]/10'
                        : 'border-[#D4CBBC] dark:border-[#302822] text-[#6A5F55] dark:text-[#A5988B]'
                    }`}
                  >
                    <Route className="w-3.5 h-3.5" />
                    {showRoutes ? 'Trade Routes On' : 'Trade Routes Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRotate((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4CBBC] dark:border-[#302822] text-[#4B423A] dark:text-[#C4B9AB] hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {autoRotate ? 'Pause Spin' : 'Auto Spin'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4CBBC] dark:border-[#302822] text-[#4B423A] dark:text-[#C4B9AB] hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {isDark ? 'Light Mode' : 'Dark Mode'}
                </button>
              </div>
            </div>

            {/* Right: Active Capital Editorial Dossier */}
            <aside className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-8 rounded-2xl bg-[#EFE9DE] dark:bg-[#191614] border border-[#DED6C8] dark:border-[#2A241F]">
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#6B6056] dark:text-[#A5988B]">
                      {selectedRegion.continent} · {selectedRegion.country}
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl font-medium mt-1 leading-tight">
                      {selectedRegion.city}
                    </h2>
                    <p className="text-sm text-[#C85A26] dark:text-[#E8834F] mt-1">
                      {selectedRegion.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStampRegion(selectedRegion)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isStamped
                        ? 'bg-[#5E7A52] text-white'
                        : 'bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] hover:bg-[#C85A26] hover:text-white dark:hover:bg-[#C85A26] dark:hover:text-white'
                    }`}
                  >
                    <Stamp className="w-3.5 h-3.5" />
                    {isStamped ? 'Stamped' : 'Stamp Passport'}
                  </button>
                </div>

                {selectedRegion.heroImage ? (
                  <div className="rounded-xl overflow-hidden">
                    <DishPhoto
                      dishName={selectedRegion.heroDish}
                      staticSrc={selectedRegion.heroImage}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl overflow-hidden">
                    <DishPhoto
                      dishName={selectedRegion.heroDish}
                      aspectClass="aspect-[16/10]"
                    />
                  </div>
                )}

                <div className="space-y-3">
                  <p className="text-sm leading-relaxed text-[#38312B] dark:text-[#D5CCC0]">
                    {selectedRegion.foodCulture}
                  </p>
                  <p className="text-xs leading-relaxed text-[#62584E] dark:text-[#A5988B]">
                    {selectedRegion.culinaryHistory}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#D8CFC0] dark:border-[#2E2722]">
                  <p className="text-xs text-[#6B6056] dark:text-[#A5988B] mb-1">
                    Signature Aromatics
                  </p>
                  <p className="text-sm text-[#1F1A16] dark:text-[#EFE8DC]">
                    {selectedRegion.signatureSpices.join(' · ')}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#D8CFC0] dark:border-[#2E2722] space-y-2.5">
                  <p className="text-xs text-[#6B6056] dark:text-[#A5988B]">
                    Popular Local Dishes
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedRegion.dishNames.slice(0, 6).map((dishName) => {
                      const curated = featuredDishes.find(
                        (d) =>
                          d.regionId === selectedRegion.id &&
                          (d.title.toLowerCase().includes(dishName.toLowerCase()) ||
                            dishName.toLowerCase().includes(d.title.toLowerCase().split(' ')[0]))
                      );
                      return (
                        <button
                          key={dishName}
                          type="button"
                          onClick={() =>
                            curated ? onOpenDish(curated) : onGenerateDishByName(`${dishName} (${selectedRegion.country})`)
                          }
                          className="text-xs px-3 py-1.5 rounded-md bg-white/80 dark:bg-[#241F1B] border border-[#D4CBBC] dark:border-[#342C26] hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {dishName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {relatedRoutes.length > 0 && (
                  <div className="pt-4 border-t border-[#D8CFC0] dark:border-[#2E2722] space-y-1.5">
                    <p className="text-xs text-[#6B6056] dark:text-[#A5988B]">
                      Connected Trade Route
                    </p>
                    {relatedRoutes.slice(0, 1).map((rt) => {
                      const otherId = rt.fromId === selectedRegion.id ? rt.toId : rt.fromId;
                      const otherName = regionNameById.get(otherId) ?? otherId;
                      return (
                        <button
                          key={rt.id}
                          type="button"
                          onClick={() => onSelectRegion(otherId)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="text-sm font-medium group-hover:text-[#C85A26] transition-colors">
                            {rt.name} <span className="text-[#8B7D6E] font-normal">→ {otherName}</span>
                          </div>
                          <div className="text-xs text-[#6B6056] dark:text-[#A5988B] mt-0.5">
                            {rt.era} · {rt.spices.join(', ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-[#D8CFC0] dark:border-[#2E2722] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenTravel(selectedRegion.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Enter Travel Mode
                </button>
                {regionDishes[0] && (
                  <button
                    type="button"
                    onClick={() => onOpenDish(regionDishes[0])}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#C7BDAE] dark:border-[#3A312B] text-xs font-medium hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cook {regionDishes[0].title}
                  </button>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* 20 Culinary Capitals Directory */}
      <section className="max-w-[1380px] mx-auto px-5 sm:px-8 py-14 lg:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="space-y-2">
            <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">01. Global Atlas Index</p>
            <h2 className="font-display text-3xl sm:text-4xl font-medium">
              Twenty Culinary Capitals
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBE4D8] dark:bg-[#1E1A17]">
            {CONTINENTS.map((cont) => {
              const active = continentFilter === cont;
              return (
                <button
                  key={cont}
                  type="button"
                  onClick={() => setContinentFilter(cont)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#2F2823] text-[#171412] dark:text-[#F4EFE6] shadow-xs'
                      : 'text-[#6A5F55] dark:text-[#A5988B] hover:text-[#171412] dark:hover:text-[#F4EFE6]'
                  }`}
                >
                  {cont}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-[#DED6C8] dark:border-[#26211D]">
          {filteredRegions.map((region) => {
            const active = region.id === selectedRegion.id;
            const stamped = stampedIds.includes(region.id);
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => {
                  onSelectRegion(region.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`text-left p-5 border-r border-b border-[#DED6C8] dark:border-[#26211D] transition-colors cursor-pointer group ${
                  active
                    ? 'bg-[#EFE9DE] dark:bg-[#211C18]'
                    : 'hover:bg-[#EFE9DE]/60 dark:hover:bg-[#191614]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#7C7165] dark:text-[#96897B] mb-2">
                  <span>{region.continent}</span>
                  <span>{stamped ? 'STAMPED' : region.countryCode}</span>
                </div>
                <div className="font-display text-lg font-medium group-hover:text-[#C85A26] dark:group-hover:text-[#E8834F] transition-colors">
                  {region.name}
                </div>
                <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] mt-1 leading-relaxed">
                  {region.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Editorial Manifesto Hero Banner */}
      <section className="max-w-[1380px] mx-auto px-5 sm:px-8 pb-16">
        <div className="relative rounded-2xl overflow-hidden border border-[#DED6C8] dark:border-[#26211D]">
          <img
            src={HERO_IMAGE}
            alt="Global spice route feast featuring whole saffron, cardamom, star anise, dried Kashmiri chilies, flatbread, and aromatic rice"
            referrerPolicy="no-referrer"
            className="w-full h-[380px] sm:h-[420px] object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />
          <div className="absolute inset-0 p-7 sm:p-12 flex flex-col justify-end max-w-2xl">
            <p className="font-display italic text-2xl sm:text-3xl text-[#F4EFE6] leading-snug">
              “{leadQuote.text}”
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Food Explorer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chef')}
                className="px-5 py-2.5 rounded-lg bg-[#F4EFE6]/15 hover:bg-[#F4EFE6]/25 text-[#F4EFE6] text-xs font-medium border border-[#F4EFE6]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Consult AI Chef
              </button>
              <button
                type="button"
                onClick={() => onNavigate('kitchen')}
                className="px-5 py-2.5 rounded-lg bg-[#F4EFE6]/15 hover:bg-[#F4EFE6]/25 text-[#F4EFE6] text-xs font-medium border border-[#F4EFE6]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Smart Kitchen
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
