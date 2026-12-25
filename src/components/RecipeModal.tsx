import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChefHat,
  Clock,
  ExternalLink,
  Minus,
  Play,
  Plus,
  ShoppingBag,
  X,
} from 'lucide-react';
import DishPhoto from './DishPhoto';
import CookModeModal from './CookModeModal';
import { SUPPORTED_LANGUAGES, type DishRecord, type GeneratedRecipePayload, type SupportedLanguage } from '../types/culinary';
import { buildYouTubeSearchUrl, calculateRecipeNutrition, scaleQuantity } from '../utils/culinaryMath';
import { generateAiRecipe } from '../lib/aiClient';

interface RecipeModalProps {
  dish: DishRecord | null;
  generated?: GeneratedRecipePayload | null;
  isSaved: boolean;
  preferredLanguage: SupportedLanguage;
  pantryItems: string[];
  onClose: () => void;
  onToggleSave: (dish: DishRecord) => void;
  onAddMissingToShopping: (
    dishTitle: string,
    ingredients: DishRecord['ingredients'],
    baseServings: number,
    targetServings: number
  ) => number;
}

export default function RecipeModal({
  dish,
  generated,
  isSaved,
  preferredLanguage,
  pantryItems,
  onClose,
  onToggleSave,
  onAddMissingToShopping,
}: RecipeModalProps) {
  const [servings, setServings] = useState<number>(dish?.baseServings ?? generated?.baseServings ?? 4);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [checkedIngs, setCheckedIngs] = useState<number[]>([]);
  const [language, setLanguage] = useState<SupportedLanguage>(preferredLanguage);
  const [aiVariant, setAiVariant] = useState<GeneratedRecipePayload | null>(generated ?? null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const [cookModeOpen, setCookModeOpen] = useState(false);

  useEffect(() => {
    setServings(dish?.baseServings ?? generated?.baseServings ?? 4);
    setCheckedSteps([]);
    setCheckedIngs([]);
    setAiVariant(generated ?? null);
    setAiError(null);
    setAddedNotice(null);
    setLanguage(generated?.language ?? preferredLanguage);
  }, [dish, generated, preferredLanguage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cookModeOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, cookModeOpen]);

  if (!dish && !aiVariant) return null;

  const activeTitle = aiVariant?.title ?? dish!.title;
  const activeOrigin = aiVariant?.origin ?? dish!.regionName;
  const activePrep = aiVariant?.prepTime ?? dish!.prepTime;
  const activeCook = aiVariant?.cookTime ?? dish!.cookTime;
  const activeBaseServings = aiVariant?.baseServings ?? dish!.baseServings;
  const activeSummary = aiVariant?.summary ?? dish!.summary;
  const activeHistory = aiVariant?.culturalHistory ?? dish!.history;
  const activeMacros = aiVariant?.macros ?? dish!.macros;
  const activeIngredients = aiVariant?.ingredients ?? dish!.ingredients;
  const activeSteps = aiVariant?.steps ?? dish!.steps;

  const nutrition = calculateRecipeNutrition(activeMacros, servings);

  const handleGenerateLocalized = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await generateAiRecipe({
        dishName: dish?.title ?? aiVariant?.title,
        ingredients: pantryItems.slice(0, 12),
        language,
        servings,
      });
      setAiVariant(result);
      setCheckedIngs([]);
      setCheckedSteps([]);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Unable to generate localized recipe.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddShopping = () => {
    const addedCount = onAddMissingToShopping(
      activeTitle,
      activeIngredients,
      activeBaseServings,
      servings
    );
    setAddedNotice(
      addedCount > 0
        ? `Added ${addedCount} missing item${addedCount === 1 ? '' : 's'} to your Smart Kitchen list.`
        : 'Every ingredient is already in your pantry or shopping list.'
    );
  };

  const toggleIndex = (arr: number[], idx: number, setter: (v: number[]) => void) => {
    setter(arr.includes(idx) ? arr.filter((n) => n !== idx) : [...arr, idx]);
  };

  const normalizedPantry = pantryItems.map((p) => p.toLowerCase());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activeTitle} recipe`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F6F2EB] dark:bg-[#161311] text-[#171412] dark:text-[#F4EFE6] border border-[#DDD5C7] dark:border-[#2E2722] shadow-2xl">
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 bg-[#F6F2EB]/95 dark:bg-[#161311]/95 border-b border-[#DDD5C7] dark:border-[#2E2722]">
          <div className="min-w-0">
            <p className="text-xs text-[#6B6056] dark:text-[#A99C8E] truncate">
              {activeOrigin} · {aiVariant ? `AI Edition (${aiVariant.language})` : dish!.category}
            </p>
            <h2 className="font-display text-xl sm:text-2xl leading-tight truncate">
              {activeTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {dish && (
              <button
                type="button"
                onClick={() => onToggleSave(dish)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSaved
                    ? 'bg-[#C85A26] text-white'
                    : 'bg-[#EBE4D8] dark:bg-[#241F1B] hover:bg-[#DFD6C7] dark:hover:bg-[#302924]'
                }`}
              >
                {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                {isSaved ? 'Saved' : 'Save Recipe'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close recipe dialog"
              className="p-2 rounded-lg bg-[#EBE4D8] dark:bg-[#241F1B] hover:bg-[#DFD6C7] dark:hover:bg-[#302924] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-8">
          {/* Lead Photo + Summary */}
          <div className="grid md:grid-cols-5 gap-6 items-stretch">
            <div className="md:col-span-2 rounded-xl overflow-hidden">
              <DishPhoto
                dishName={activeTitle}
                staticSrc={dish?.image}
                aspectClass="aspect-[4/3] md:h-full"
              />
            </div>
            <div className="md:col-span-3 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <p className="text-[15px] leading-relaxed text-[#3B342D] dark:text-[#D5CCC0]">
                  {activeSummary}
                </p>
                <p className="text-sm leading-relaxed text-[#62584E] dark:text-[#A99C8E] italic">
                  {activeHistory}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#595047] dark:text-[#B3A697] pt-3 border-t border-[#DDD5C7] dark:border-[#2E2722]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#C85A26]" />
                  Prep: <strong className="font-mono tabular-nums text-inherit">{activePrep}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Cook: <strong className="font-mono tabular-nums text-inherit">{activeCook}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {nutrition.perServing.calories} kcal / serving
                </span>
              </div>

              {/* Language regeneration */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <label htmlFor="recipe-lang-select" className="sr-only">
                  Recipe Language
                </label>
                <select
                  id="recipe-lang-select"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#1E1A17] text-inherit"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label} ({l.native})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleGenerateLocalized}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  {aiLoading ? 'Translating & Adapting...' : `Adapt in ${language}`}
                </button>
                <button
                  type="button"
                  onClick={() => setCookModeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#C85A26] text-white hover:bg-[#B24D1D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Cook Mode
                </button>
                <a
                  href={buildYouTubeSearchUrl(activeTitle, activeOrigin)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4CBBC] dark:border-[#3A312B] hover:border-[#C85A26] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Watch on YouTube
                </a>
              </div>
              {aiError && (
                <p role="alert" className="text-xs text-[#B3391E] dark:text-[#F09175]">
                  {aiError}
                </p>
              )}
            </div>
          </div>

          {/* Servings + Nutrition bar */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4 p-5 rounded-xl bg-[#EFE9DE] dark:bg-[#1E1A17] border border-[#DDD5C7] dark:border-[#2E2722]">
            <div className="sm:col-span-2 flex items-center justify-between gap-4 pr-2">
              <div>
                <div className="text-xs text-[#6B6056] dark:text-[#A99C8E]">Serving Size</div>
                <div className="text-sm font-semibold tabular-nums">
                  {servings} {servings === 1 ? 'portion' : 'portions'}
                </div>
              </div>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease servings"
                  onClick={() => setServings((s) => Math.max(1, s - 1))}
                  className="w-8 h-8 rounded-md flex items-center justify-center bg-white dark:bg-[#29231E] border border-[#D4CBBC] dark:border-[#3A312B] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center font-mono text-sm tabular-nums">{servings}</span>
                <button
                  type="button"
                  aria-label="Increase servings"
                  onClick={() => setServings((s) => Math.min(16, s + 1))}
                  className="w-8 h-8 rounded-md flex items-center justify-center bg-white dark:bg-[#29231E] border border-[#D4CBBC] dark:border-[#3A312B] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {[
              { label: 'Calories', val: `${nutrition.perServing.calories}`, sub: `${nutrition.total.calories} total` },
              { label: 'Protein', val: `${nutrition.perServing.protein}g`, sub: `${nutrition.total.protein}g total` },
              { label: 'Carbs', val: `${nutrition.perServing.carbs}g`, sub: `${nutrition.total.carbs}g total` },
              { label: 'Fat', val: `${nutrition.perServing.fat}g`, sub: `${nutrition.total.fat}g total` },
            ].map((m) => (
              <div key={m.label} className="sm:border-l sm:border-[#D4CBBC]/70 dark:sm:border-[#342C26] sm:pl-4">
                <div className="text-xs text-[#6B6056] dark:text-[#A99C8E]">{m.label}</div>
                <div className="font-mono text-base font-medium tabular-nums">{m.val}</div>
                <div className="text-[11px] font-mono tabular-nums text-[#7C7165] dark:text-[#8E8173]">
                  {m.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Ingredients + Steps */}
          <div className="grid md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl">Ingredients</h3>
                <button
                  type="button"
                  onClick={handleAddShopping}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C85A26] dark:text-[#E8834F] hover:underline cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Add missing
                </button>
              </div>
              {addedNotice && (
                <p className="text-xs text-[#4C6E42] dark:text-[#98BE8A]">{addedNotice}</p>
              )}
              <ul className="divide-y divide-[#DDD5C7]/70 dark:divide-[#2E2722]">
                {activeIngredients.map((ing, idx) => {
                  const inPantry = normalizedPantry.some(
                    (p) =>
                      ing.name.toLowerCase().includes(p) || p.includes(ing.name.toLowerCase())
                  );
                  const checked = checkedIngs.includes(idx);
                  return (
                    <li key={`${ing.name}-${idx}`} className="py-2.5">
                      <label className="flex items-start gap-3 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIndex(checkedIngs, idx, setCheckedIngs)}
                          className="mt-1 accent-[#C85A26]"
                        />
                        <div className={`flex-1 ${checked ? 'line-through opacity-55' : ''}`}>
                          <span className="font-mono text-xs tabular-nums text-[#C85A26] dark:text-[#E8834F] mr-2">
                            {scaleQuantity(ing.amount, activeBaseServings, servings)} {ing.unit}
                          </span>
                          <span>{ing.name}</span>
                          {ing.note && (
                            <span className="text-xs text-[#73675B] dark:text-[#96897B]">
                              {' '}
                              — {ing.note}
                            </span>
                          )}
                          {inPantry && (
                            <span className="block text-[11px] text-[#4C6E42] dark:text-[#98BE8A]">
                              In your pantry
                            </span>
                          )}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="md:col-span-7 space-y-4">
              <h3 className="font-display text-xl">Method</h3>
              <ol className="space-y-4">
                {activeSteps.map((step, idx) => {
                  const done = checkedSteps.includes(idx);
                  return (
                    <li key={idx} className="pb-4 border-b border-[#DDD5C7]/60 dark:border-[#2E2722] last:border-0">
                      <button
                        type="button"
                        onClick={() => toggleIndex(checkedSteps, idx, setCheckedSteps)}
                        className="w-full text-left flex gap-4 group cursor-pointer"
                      >
                        <span
                          className={`font-mono text-xs tabular-nums pt-0.5 shrink-0 ${
                            done ? 'text-[#5E7A52]' : 'text-[#C85A26] dark:text-[#E8834F]'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[15px] leading-relaxed ${
                            done
                              ? 'line-through opacity-55'
                              : 'text-[#2D2721] dark:text-[#E1D9CE] group-hover:text-[#110F0E] dark:group-hover:text-white'
                          }`}
                        >
                          {step}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>

              {aiVariant?.substitutions && aiVariant.substitutions.length > 0 && (
                <div className="pt-4 border-t border-[#DDD5C7] dark:border-[#2E2722] space-y-2.5">
                  <h4 className="font-display text-lg">Smart Substitutions</h4>
                  <ul className="space-y-2 text-sm text-[#4D443C] dark:text-[#C4B9AB]">
                    {aiVariant.substitutions.map((sub, i) => (
                      <li key={i}>
                        <strong className="text-inherit">{sub.missing}</strong> → {sub.alternative}{' '}
                        <span className="text-xs text-[#73675B] dark:text-[#96897B]">({sub.note})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {aiVariant?.pairingNote && (
                <div className="pt-4 border-t border-[#DDD5C7] dark:border-[#2E2722]">
                  <div className="text-xs text-[#6B6056] dark:text-[#A99C8E] mb-1">Serving Note</div>
                  <p className="text-sm text-[#3B342D] dark:text-[#D5CCC0]">{aiVariant.pairingNote}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {cookModeOpen && (
        <CookModeModal
          title={activeTitle}
          origin={activeOrigin}
          steps={activeSteps}
          ingredients={activeIngredients}
          baseServings={activeBaseServings}
          servings={servings}
          onClose={() => setCookModeOpen(false)}
        />
      )}
    </div>
  );
}
