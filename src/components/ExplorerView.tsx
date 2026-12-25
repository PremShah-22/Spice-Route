import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, ChefHat, ExternalLink, Search } from 'lucide-react';
import DishPhoto from './DishPhoto';
import { buildYouTubeSearchUrl } from '../utils/culinaryMath';
import {
  SUPPORTED_LANGUAGES,
  type CulinaryRegion,
  type DishCategory,
  type DishRecord,
  type SupportedLanguage,
} from '../types/culinary';

interface ExplorerViewProps {
  dishes: DishRecord[];
  regions: CulinaryRegion[];
  savedIds: string[];
  preferredLanguage: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onOpenDish: (dish: DishRecord) => void;
  onToggleSave: (dish: DishRecord) => void;
  onGenerateCustomDish: (query: string, language: SupportedLanguage) => void;
  isGenerating: boolean;
}

const CATEGORIES: ('All' | DishCategory)[] = [
  'All',
  'Signature',
  'Trending',
  'Street Food',
  'Rare Traditional',
];

export default function ExplorerView({
  dishes,
  regions,
  savedIds,
  preferredLanguage,
  onLanguageChange,
  onOpenDish,
  onToggleSave,
  onGenerateCustomDish,
  isGenerating,
}: ExplorerViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | DishCategory>('All');
  const [countryFilter, setCountryFilter] = useState('All');

  const countries = useMemo(
    () => ['All', ...Array.from(new Set(regions.map((r) => r.country))).sort()],
    [regions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (countryFilter !== 'All' && d.country !== countryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.regionName.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.keySpices.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [dishes, category, countryFilter, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) {
      onGenerateCustomDish(search.trim(), preferredLanguage);
    }
  };

  const leadDish = filtered[0];
  const gridDishes = filtered.slice(1);

  return (
    <div className="animate-view-in max-w-[1380px] mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-12">
      {/* Header & Search */}
      <div className="grid lg:grid-cols-12 gap-8 items-end border-b border-[#DED6C8] dark:border-[#26211D] pb-10">
        <div className="lg:col-span-6 space-y-2.5">
          <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
            02. Food Explorer
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-medium leading-[1.08]">
            Discover iconic plates, street eats & rare traditions.
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-6 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#807468] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="explorer-dish-search" className="sr-only">
                Search any global dish or spice
              </label>
              <input
                id="explorer-dish-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search any dish (e.g. Biryani, Ramen, Shakshuka, Pho)..."
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614] text-inherit placeholder:text-[#8E8173] focus:outline-none focus:border-[#C85A26]"
              />
            </div>
            <label htmlFor="explorer-lang-select" className="sr-only">
              Recipe language
            </label>
            <select
              id="explorer-lang-select"
              value={preferredLanguage}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
              className="px-3 py-3 text-xs font-medium rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614] text-inherit"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!search.trim() || isGenerating}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChefHat className="w-3.5 h-3.5" />
              {isGenerating ? 'Crafting...' : 'Generate Recipe'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A5F55] dark:text-[#A5988B]">
            <span>
              Filter curated plates below, or submit any dish name to craft a fresh recipe in {preferredLanguage}.
            </span>
            {search.trim() && (
              <a
                href={buildYouTubeSearchUrl(search.trim())}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#C85A26] dark:text-[#E8834F] hover:underline shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Watch “{search.trim()}” on YouTube
              </a>
            )}
          </div>
        </form>
      </div>

      {/* Category & Country Filter Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EBE4D8] dark:bg-[#1E1A17]">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#2F2823] text-[#171412] dark:text-[#F4EFE6] shadow-xs'
                    : 'text-[#6A5F55] dark:text-[#A5988B] hover:text-[#171412] dark:hover:text-[#F4EFE6]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <label htmlFor="explorer-country-filter" className="text-[#6A5F55] dark:text-[#A5988B]">
            Country
          </label>
          <select
            id="explorer-country-filter"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#191614] text-inherit"
          >
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Lead Editorial Feature */}
      {leadDish ? (
        <div className="space-y-12">
          <article className="group grid lg:grid-cols-12 gap-8 items-stretch border-b border-[#DED6C8] dark:border-[#26211D] pb-12">
            <button
              type="button"
              onClick={() => onOpenDish(leadDish)}
              className="lg:col-span-7 rounded-2xl overflow-hidden text-left cursor-pointer"
            >
              <DishPhoto
                dishName={leadDish.title}
                staticSrc={leadDish.image}
                aspectClass="aspect-[16/10] lg:h-full"
              />
            </button>

            <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-6">
              <div className="space-y-4">
                <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                  Lead Feature · {leadDish.category} · {leadDish.regionName}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-medium leading-tight">
                  <button
                    type="button"
                    onClick={() => onOpenDish(leadDish)}
                    className="text-left hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors cursor-pointer"
                  >
                    {leadDish.title}
                  </button>
                </h2>
                <p className="text-[15px] leading-relaxed text-[#3B342D] dark:text-[#D5CCC0]">
                  {leadDish.summary}
                </p>
                <p className="text-sm text-[#6B6056] dark:text-[#A5988B] italic leading-relaxed">
                  {leadDish.history}
                </p>
              </div>

              <div className="space-y-5 pt-4 border-t border-[#DED6C8] dark:border-[#26211D]">
                <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] font-mono tabular-nums">
                  {leadDish.prepTime} prep · {leadDish.cookTime} cook · {leadDish.macros.calories} kcal
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenDish(leadDish)}
                    className="px-5 py-2.5 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium hover:bg-[#C85A26] hover:text-white dark:hover:bg-[#C85A26] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Read Full Recipe
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSave(leadDish)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {savedIds.includes(leadDish.id) ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5 text-[#C85A26]" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        Save
                      </>
                    )}
                  </button>
                  <a
                    href={buildYouTubeSearchUrl(leadDish.title, leadDish.regionName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Watch on YouTube
                  </a>
                </div>
              </div>
            </div>
          </article>

          {/* Secondary Grid */}
          {gridDishes.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-11">
              {gridDishes.map((dish) => {
                const isSaved = savedIds.includes(dish.id);
                return (
                  <article key={dish.id} className="group flex flex-col justify-between space-y-4">
                    <div className="space-y-3.5">
                      <button
                        type="button"
                        onClick={() => onOpenDish(dish)}
                        className="block w-full rounded-xl overflow-hidden cursor-pointer"
                      >
                        <DishPhoto
                          dishName={dish.title}
                          staticSrc={dish.image}
                          aspectClass="aspect-[4/3]"
                        />
                      </button>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#6A5F55] dark:text-[#A5988B]">
                          <span className="truncate">
                            {dish.category} · {dish.country}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {dish.macros.calories} kcal
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-medium leading-snug">
                          <button
                            type="button"
                            onClick={() => onOpenDish(dish)}
                            className="text-left hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors cursor-pointer"
                          >
                            {dish.title}
                          </button>
                        </h3>
                        <p className="text-sm text-[#574E45] dark:text-[#B4A89A] line-clamp-2 leading-relaxed">
                          {dish.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#DED6C8]/80 dark:border-[#26211D] text-xs">
                      <a
                        href={buildYouTubeSearchUrl(dish.title, dish.regionName)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#6A5F55] dark:text-[#A5988B] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        YouTube Tutorial
                      </a>
                      <button
                        type="button"
                        aria-label={isSaved ? `Remove ${dish.title} from saved recipes` : `Save ${dish.title}`}
                        onClick={() => onToggleSave(dish)}
                        className="inline-flex items-center gap-1 font-medium text-[#4B423A] dark:text-[#C4B9AB] hover:text-[#C85A26] transition-colors shrink-0 cursor-pointer"
                      >
                        {isSaved ? (
                          <BookmarkCheck className="w-3.5 h-3.5 text-[#C85A26]" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                        {isSaved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="py-16 text-center space-y-4 rounded-2xl border border-[#DED6C8] dark:border-[#26211D] bg-[#EFE9DE]/50 dark:bg-[#191614]">
          <p className="font-display text-2xl">No curated dishes match “{search}”.</p>
          <p className="text-sm text-[#6A5F55] dark:text-[#A5988B]">
            Generate a fresh authentic recipe directly with our AI Chef.
          </p>
          {search.trim() && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onGenerateCustomDish(search.trim(), preferredLanguage)}
                disabled={isGenerating}
                className="px-5 py-2.5 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] transition-colors cursor-pointer"
              >
                {isGenerating ? 'Crafting Recipe...' : `Create Recipe for "${search.trim()}"`}
              </button>
              <a
                href={buildYouTubeSearchUrl(search.trim())}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Watch on YouTube
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
