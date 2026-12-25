import { useMemo, useState } from 'react';
import { Award, LogIn, LogOut, Stamp, Trash2 } from 'lucide-react';
import type { User } from '../lib/firebase';
import {
  SUPPORTED_LANGUAGES,
  type CulinaryRegion,
  type DishRecord,
  type PassportProfile,
  type PassportStampRecord,
  type SavedRecipeRecord,
  type SupportedLanguage,
} from '../types/culinary';
import { computeAchievements, formatCoordinates } from '../utils/culinaryMath';

interface PassportViewProps {
  user: User | null;
  authReady: boolean;
  syncError: string | null;
  profile: PassportProfile;
  regions: CulinaryRegion[];
  stamps: PassportStampRecord[];
  savedRecipes: SavedRecipeRecord[];
  dishes: DishRecord[];
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (partial: Partial<PassportProfile>) => void;
  onToggleFavoriteCuisine: (regionId: string) => void;
  onStampRegion: (region: CulinaryRegion) => void;
  onRemoveSavedRecipe: (recipeId: string) => void;
  onOpenDish: (dish: DishRecord) => void;
  onGenerateRecipeByName: (name: string) => void;
}

export default function PassportView({
  user,
  authReady,
  syncError,
  profile,
  regions,
  stamps,
  savedRecipes,
  dishes,
  onSignIn,
  onSignOut,
  onUpdateProfile,
  onToggleFavoriteCuisine,
  onStampRegion,
  onRemoveSavedRecipe,
  onOpenDish,
  onGenerateRecipeByName,
}: PassportViewProps) {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [cityInput, setCityInput] = useState(profile.homeCity);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const stampedSet = useMemo(() => new Set(stamps.map((s) => s.regionId)), [stamps]);
  const achievements = useMemo(
    () => computeAchievements(stamps, savedRecipes.length, profile.discoveredDishes.length, regions),
    [stamps, savedRecipes.length, profile.discoveredDishes.length, regions]
  );

  const continentsCount = useMemo(() => {
    const map = new Map(regions.map((r) => [r.id, r.continent]));
    const set = new Set<string>();
    for (const s of stamps) {
      const c = map.get(s.regionId);
      if (c) set.add(c);
    }
    return set.size;
  }, [stamps, regions]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      displayName: nameInput.trim() || 'Culinary Explorer',
      homeCity: cityInput.trim(),
    });
    setSavedMsg('Passport profile updated.');
    window.setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="animate-view-in max-w-[1380px] mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-12">
      {/* Luxury Editorial Passport Cover */}
      <section className="rounded-2xl bg-[#191512] text-[#F4EFE6] border border-[#3B3026] p-7 sm:p-10 lg:p-12">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="font-mono text-xs tracking-[0.16em] text-[#D9A24E]">
              PERSONAL FOOD PASSPORT
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-medium">
              {profile.displayName}
            </h1>
            <p className="text-sm text-[#BFB3A4] max-w-xl leading-relaxed">
              {profile.homeCity ? `Home kitchen: ${profile.homeCity} · ` : ''}
              {user
                ? `Synced to cloud account (${user.email})`
                : 'Stored on this device. Sign in with Google to sync your stamps and recipes everywhere.'}
            </p>
            {syncError && (
              <p role="alert" className="text-xs text-[#F09175]">
                {syncError}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {authReady && (user ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2C241E] hover:bg-[#3A2F27] text-xs font-medium text-[#F4EFE6] border border-[#473B30] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C85A26] hover:bg-[#B24D1D] text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In with Google
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-4 sm:gap-6 border-t lg:border-t-0 lg:border-l border-[#352C24] pt-6 lg:pt-0 lg:pl-8">
            <div>
              <div className="font-mono text-3xl sm:text-4xl font-medium tabular-nums text-[#E8A559]">
                {stamps.length}/{regions.length}
              </div>
              <div className="text-xs text-[#A99C8E] mt-1">Capitals Stamped</div>
            </div>
            <div>
              <div className="font-mono text-3xl sm:text-4xl font-medium tabular-nums text-[#F4EFE6]">
                {continentsCount}/5
              </div>
              <div className="text-xs text-[#A99C8E] mt-1">Continents Explored</div>
            </div>
            <div>
              <div className="font-mono text-3xl sm:text-4xl font-medium tabular-nums text-[#F4EFE6]">
                {savedRecipes.length}
              </div>
              <div className="text-xs text-[#A99C8E] mt-1">Saved Recipes</div>
            </div>
            <div>
              <div className="font-mono text-3xl sm:text-4xl font-medium tabular-nums text-[#F4EFE6]">
                {profile.discoveredDishes.length}
              </div>
              <div className="text-xs text-[#A99C8E] mt-1">Dishes Discovered</div>
            </div>
          </div>
        </div>
      </section>

      {/* Profile Editor & Achievements */}
      <div className="grid lg:grid-cols-12 gap-10">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-[#EFE9DE] dark:bg-[#191614] border border-[#DED6C8] dark:border-[#2A241F] space-y-5"
        >
          <h2 className="font-display text-2xl">Traveler Profile</h2>
          <div className="space-y-1.5">
            <label htmlFor="passport-name" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
              Display Name
            </label>
            <input
              id="passport-name"
              type="text"
              maxLength={80}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="passport-city" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
              Home City
            </label>
            <input
              id="passport-city"
              type="text"
              maxLength={80}
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="e.g. Ahmedabad, Mumbai, London"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="passport-lang" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
              Preferred Recipe Language
            </label>
            <select
              id="passport-lang"
              value={profile.preferredLanguage}
              onChange={(e) =>
                onUpdateProfile({ preferredLanguage: e.target.value as SupportedLanguage })
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label} ({l.native})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium cursor-pointer"
            >
              Save Profile
            </button>
            {savedMsg && <span className="text-xs text-[#4C6E42] dark:text-[#98BE8A]">{savedMsg}</span>}
          </div>

          <div className="pt-4 border-t border-[#D8CFC0] dark:border-[#2E2722] space-y-2.5">
            <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
              Favorite Cuisines ({profile.favoriteCuisines.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {regions.slice(0, 12).map((r) => {
                const active = profile.favoriteCuisines.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onToggleFavoriteCuisine(r.id)}
                    className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C85A26] border-[#C85A26] text-white'
                        : 'border-[#D4CBBC] dark:border-[#342C26] text-[#595047] dark:text-[#B3A697]'
                    }`}
                  >
                    {r.city}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        <section className="lg:col-span-7 space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl">Culinary Achievements</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {achievements.map((ach) => {
              const pct = Math.round((ach.progress / ach.target) * 100);
              return (
                <div
                  key={ach.id}
                  className={`p-5 rounded-xl border space-y-2.5 ${
                    ach.unlocked
                      ? 'border-[#C85A26]/60 bg-[#EFE9DE] dark:bg-[#1E1915]'
                      : 'border-[#DED6C8] dark:border-[#26211D] bg-white/50 dark:bg-[#161311]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award
                        className={`w-4 h-4 shrink-0 ${
                          ach.unlocked ? 'text-[#C85A26]' : 'text-[#96897B]'
                        }`}
                      />
                      <h3 className="font-display text-lg leading-tight">{ach.title}</h3>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#6A5F55] dark:text-[#A5988B]">
                      {ach.progress}/{ach.target}
                    </span>
                  </div>
                  <p className="text-xs text-[#595047] dark:text-[#B3A697] leading-relaxed">
                    {ach.description}
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-[#DED6C8] dark:bg-[#2A241F] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        ach.unlocked ? 'bg-[#C85A26]' : 'bg-[#8D7F70]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Visual Stamp Grid */}
      <section className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl sm:text-3xl">Visa Stamp Collection</h2>
          <span className="font-mono text-xs tabular-nums text-[#6A5F55] dark:text-[#A5988B]">
            {stamps.length} of {regions.length} stamped
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {regions.map((region) => {
            const stamp = stamps.find((s) => s.regionId === region.id);
            const active = stampedSet.has(region.id);
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => onStampRegion(region)}
                className={`p-4 rounded-xl text-left transition-colors cursor-pointer border ${
                  active
                    ? 'border-[#C85A26] bg-[#C85A26]/10 dark:bg-[#C85A26]/15'
                    : 'border-dashed border-[#C7BDAE] dark:border-[#342C26] hover:border-[#C85A26]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7C7165] dark:text-[#96897B] mb-2">
                  <span>{region.countryCode}</span>
                  <Stamp className={`w-3.5 h-3.5 ${active ? 'text-[#C85A26]' : 'opacity-35'}`} />
                </div>
                <div className="font-display text-base leading-snug">{region.city}</div>
                <div className="text-[11px] font-mono tabular-nums text-[#6A5F55] dark:text-[#A5988B] mt-1">
                  {stamp
                    ? new Date(stamp.stampedAt).toLocaleDateString()
                    : formatCoordinates(region.lat, region.lng).split(',')[0]}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Recipes */}
      <section className="space-y-5">
        <h2 className="font-display text-2xl sm:text-3xl">Saved Recipes</h2>
        {savedRecipes.length === 0 ? (
          <div className="py-12 px-6 text-center rounded-2xl border border-[#DED6C8] dark:border-[#26211D] bg-[#EFE9DE]/40 dark:bg-[#191614] text-sm text-[#6A5F55] dark:text-[#A5988B]">
            No recipes saved yet. Bookmark dishes in the Food Explorer or Recipe Reader to build your kitchen archive.
          </div>
        ) : (
          <div className="divide-y divide-[#DED6C8] dark:divide-[#26211D] border-y border-[#DED6C8] dark:border-[#26211D]">
            {savedRecipes.map((rec) => {
              const matchedDish = dishes.find((d) => d.id === rec.id);
              return (
                <div key={rec.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                      {rec.origin} · {rec.category}
                      {rec.caloriesPerServing ? ` · ${rec.caloriesPerServing} kcal` : ''}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        matchedDish ? onOpenDish(matchedDish) : onGenerateRecipeByName(rec.title)
                      }
                      className="font-display text-xl text-left hover:text-[#C85A26] transition-colors cursor-pointer"
                    >
                      {rec.title}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        matchedDish ? onOpenDish(matchedDish) : onGenerateRecipeByName(rec.title)
                      }
                      className="px-3.5 py-2 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove saved recipe ${rec.title}`}
                      onClick={() => onRemoveSavedRecipe(rec.id)}
                      className="p-2 text-[#8A7E71] hover:text-[#B3391E] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
