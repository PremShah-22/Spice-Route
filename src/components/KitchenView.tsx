import { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Camera,
  Check,
  ChefHat,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type DishRecord,
  type MealPlanEntry,
  type ScannedPantryResult,
  type ShoppingItemRecord,
} from '../types/culinary';
import {
  aggregateMealPlanIngredients,
  buildYouTubeSearchUrl,
  calculateRecipeNutrition,
  formatGroceryListText,
  matchPantryRecipes,
} from '../utils/culinaryMath';
import { scanPantryPhoto } from '../lib/aiClient';

interface KitchenViewProps {
  pantryItems: string[];
  dishes: DishRecord[];
  shoppingList: ShoppingItemRecord[];
  mealPlan: MealPlanEntry[];
  onAddPantryItem: (item: string) => void;
  onRemovePantryItem: (item: string) => void;
  onOpenDish: (dish: DishRecord) => void;
  onAddShoppingItems: (
    dishTitle: string,
    ingredients: DishRecord['ingredients'],
    baseServings: number,
    targetServings: number
  ) => number;
  onAddAggregatedItems: (
    items: {
      name: string;
      quantity: string;
      aisle: string;
      sourceDish: string;
    }[]
  ) => number;
  onAddCustomShoppingItem: (name: string, quantity: string) => void;
  onToggleShoppingItem: (id: string) => void;
  onDeleteShoppingItem: (id: string) => void;
  onAddMealPlanEntry: (day: DayOfWeek, dish: DishRecord, servings: number) => void;
  onRemoveMealPlanEntry: (id: string) => void;
  onGenerateFromPantry: (ingredients: string[]) => void;
  isGenerating: boolean;
}

const PANTRY_SUGGESTIONS = [
  'ginger',
  'basmati rice',
  'chicken thighs',
  'chickpeas',
  'coconut milk',
  'saffron',
  'cilantro',
  'lemon',
  'yogurt',
  'cardamom',
];

async function compressImageToJpegBase64(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = objectUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not available in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function KitchenView({
  pantryItems,
  dishes,
  shoppingList,
  mealPlan,
  onAddPantryItem,
  onRemovePantryItem,
  onOpenDish,
  onAddShoppingItems,
  onAddAggregatedItems,
  onAddCustomShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
  onAddMealPlanEntry,
  onRemoveMealPlanEntry,
  onGenerateFromPantry,
  isGenerating,
}: KitchenViewProps) {
  const [newPantry, setNewPantry] = useState('');
  const [targetServings, setTargetServings] = useState(4);
  const [newShopName, setNewShopName] = useState('');
  const [newShopQty, setNewShopQty] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Photo-to-Recipe Pantry Scanner state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScannedPantryResult | null>(null);
  const [selectedScanned, setSelectedScanned] = useState<string[]>([]);

  // Weekly Meal Planner state
  const [planDay, setPlanDay] = useState<DayOfWeek>('Monday');
  const [planDishId, setPlanDishId] = useState<string>(dishes[0]?.id ?? '');
  const [planServings, setPlanServings] = useState<number>(4);
  const [plannerMsg, setPlannerMsg] = useState<string | null>(null);

  // Export state
  const [copiedList, setCopiedList] = useState(false);

  const matches = useMemo(
    () => matchPantryRecipes(pantryItems, dishes),
    [pantryItems, dishes]
  );

  const groupedShopping = useMemo(() => {
    const groups = new Map<string, ShoppingItemRecord[]>();
    for (const item of shoppingList) {
      const key = item.aisle || 'Pantry';
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [shoppingList]);

  const handleAddPantry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPantry.trim();
    if (!cleaned) return;
    cleaned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((item) => onAddPantryItem(item));
    setNewPantry('');
  };

  const handleAddShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    onAddCustomShoppingItem(newShopName.trim(), newShopQty.trim() || '1 unit');
    setNewShopName('');
    setNewShopQty('');
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanning(true);
    setScanError(null);
    setScanResult(null);
    try {
      const imageBase64 = await compressImageToJpegBase64(file);
      const data = await scanPantryPhoto({ imageBase64, mimeType: 'image/jpeg' });
      setScanResult(data);
      setSelectedScanned(data.detectedIngredients);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Unable to scan ingredients from that photo.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleApplyScanned = () => {
    selectedScanned.forEach((item) => onAddPantryItem(item));
    setFeedback(`Added ${selectedScanned.length} scanned ingredient${selectedScanned.length === 1 ? '' : 's'} to your pantry.`);
    setScanResult(null);
    setSelectedScanned([]);
  };

  const handleBuildWeeklyList = () => {
    const aggregated = aggregateMealPlanIngredients(mealPlan, dishes, pantryItems);
    if (aggregated.length === 0) {
      setPlannerMsg('Every planned ingredient is already in your pantry or plan is empty.');
      return;
    }
    const added = onAddAggregatedItems(
      aggregated.map((item) => ({
        name: item.name,
        quantity: item.quantityLabel,
        aisle: item.aisle,
        sourceDish: item.sourceDishes.join(', '),
      }))
    );
    setPlannerMsg(
      added > 0
        ? `Added ${added} combined grocery item${added === 1 ? '' : 's'} from your weekly plan.`
        : 'All planned grocery items are already on your Shopping List.'
    );
  };

  const handleCopyGroceryList = async () => {
    const text = formatGroceryListText(shoppingList);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedList(true);
      window.setTimeout(() => setCopiedList(false), 2200);
    } catch {
      setFeedback('Clipboard unavailable — use Download .txt to save your list.');
    }
  };

  const handleDownloadGroceryList = () => {
    const text = formatGroceryListText(shoppingList);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spice-route-grocery-list.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const topMatch = matches[0];
  const topNutrition = topMatch
    ? calculateRecipeNutrition(topMatch.dish.macros, targetServings)
    : null;

  return (
    <div className="animate-view-in max-w-[1380px] mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-12">
      <div className="border-b border-[#DED6C8] dark:border-[#26211D] pb-8 space-y-2.5">
        <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">03. Smart Kitchen</p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium">
          Cook from what is already on your counter.
        </h1>
        <p className="text-[15px] text-[#574E45] dark:text-[#B4A89A] max-w-2xl leading-relaxed">
          Type or scan fridge ingredients, plan your weekly menu, combine duplicate grocery quantities automatically, and export your aisle-grouped list.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-10 items-start">
        {/* Left column: Pantry Input + Photo Scanner + Recipe Matches */}
        <div className="lg:col-span-7 space-y-10">
          {/* Home Pantry */}
          <section className="p-6 sm:p-7 rounded-2xl bg-[#EFE9DE] dark:bg-[#191614] border border-[#DED6C8] dark:border-[#2A241F] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl">Home Pantry</h2>
                <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] mt-0.5 tabular-nums">
                  {pantryItems.length} ingredient{pantryItems.length === 1 ? '' : 's'} ready to cook
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C85A26]/70 text-[#C85A26] dark:text-[#E8834F] text-xs font-medium hover:bg-[#C85A26]/10 disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {scanning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  {scanning ? 'Scanning...' : 'Scan Photo'}
                </button>
                <button
                  type="button"
                  onClick={() => onGenerateFromPantry(pantryItems)}
                  disabled={pantryItems.length === 0 || isGenerating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  {isGenerating ? 'Inventing...' : 'AI Pantry Recipe'}
                </button>
              </div>
            </div>

            {scanError && (
              <p role="alert" className="text-xs text-[#B3391E] dark:text-[#F09175]">
                {scanError}
              </p>
            )}

            {scanResult && (
              <div className="p-4 rounded-xl bg-white/90 dark:bg-[#110F0E] border border-[#C85A26]/50 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-[#C85A26] dark:text-[#E8834F]">
                      Detected {scanResult.detectedIngredients.length} ingredients
                    </p>
                    <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                      {scanResult.confidenceNote}
                      {scanResult.suggestedDish ? ` · Suggested: ${scanResult.suggestedDish}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanResult(null)}
                    className="text-xs text-[#6A5F55] hover:text-[#B3391E] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>

                {scanResult.detectedIngredients.length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {scanResult.detectedIngredients.map((item) => {
                        const checked = selectedScanned.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() =>
                              setSelectedScanned((prev) =>
                                prev.includes(item)
                                  ? prev.filter((x) => x !== item)
                                  : [...prev, item]
                              )
                            }
                            className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                              checked
                                ? 'bg-[#C85A26] border-[#C85A26] text-white'
                                : 'border-[#D4CBBC] dark:border-[#342C26] text-[#6A5F55] dark:text-[#A5988B]'
                            }`}
                          >
                            {checked ? '✓ ' : '+ '}
                            {item}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={selectedScanned.length === 0}
                      onClick={handleApplyScanned}
                      className="px-4 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium disabled:opacity-45 cursor-pointer"
                    >
                      Add {selectedScanned.length} Selected to Pantry
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                    No clear ingredients were visible. Try a closer, well-lit photo of your fridge or spice rack.
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleAddPantry} className="flex gap-2.5">
              <label htmlFor="pantry-input" className="sr-only">
                Add pantry ingredient
              </label>
              <input
                id="pantry-input"
                type="text"
                value={newPantry}
                onChange={(e) => setNewPantry(e.target.value)}
                placeholder="Add ingredients (comma-separated, e.g. ginger, rice, tomato)..."
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E] focus:outline-none focus:border-[#C85A26]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add
              </button>
            </form>

            {pantryItems.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {pantryItems.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Remove ${item} from pantry`}
                    onClick={() => onRemovePantryItem(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-white dark:bg-[#241F1B] border border-[#D4CBBC] dark:border-[#342C26] hover:border-[#B3391E] hover:text-[#B3391E] transition-colors cursor-pointer"
                  >
                    <span>{item}</span>
                    <span aria-hidden="true" className="opacity-60">×</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Your pantry is empty. Add a few staples above or scan a photo to unlock recipe matches.
              </p>
            )}

            <div className="pt-3 border-t border-[#D8CFC0] dark:border-[#2E2722]">
              <p className="text-[11px] text-[#6A5F55] dark:text-[#A5988B] mb-2">
                Quick add staples
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PANTRY_SUGGESTIONS.filter(
                  (s) => !pantryItems.some((p) => p.toLowerCase() === s)
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onAddPantryItem(s)}
                    className="text-xs px-2.5 py-1 rounded border border-dashed border-[#C7BDAE] dark:border-[#3A312B] text-[#595047] dark:text-[#B3A697] hover:border-[#C85A26] hover:text-[#C85A26] transition-colors cursor-pointer"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Weekly Meal Planner */}
          <section className="p-6 sm:p-7 rounded-2xl border border-[#DED6C8] dark:border-[#2A241F] bg-white/60 dark:bg-[#161311] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-2 text-xs text-[#C85A26] dark:text-[#E8834F] mb-0.5">
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Weekly Meal Planner</span>
                </div>
                <h2 className="font-display text-2xl">Plan Your Week</h2>
              </div>
              <button
                type="button"
                onClick={handleBuildWeeklyList}
                disabled={mealPlan.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C85A26] text-white text-xs font-medium hover:bg-[#B24D1D] disabled:opacity-45 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Combine into Grocery List
              </button>
            </div>

            <div className="grid sm:grid-cols-12 gap-2.5 items-center">
              <select
                aria-label="Day of week"
                value={planDay}
                onChange={(e) => setPlanDay(e.target.value as DayOfWeek)}
                className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select dish to plan"
                value={planDishId}
                onChange={(e) => setPlanDishId(e.target.value)}
                className="sm:col-span-5 px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {dishes.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={12}
                aria-label="Planned servings"
                value={planServings}
                onChange={(e) => setPlanServings(Math.max(1, Math.min(12, Number(e.target.value) || 4)))}
                className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E] font-mono tabular-nums"
              />
              <button
                type="button"
                onClick={() => {
                  const chosen = dishes.find((d) => d.id === planDishId);
                  if (chosen) {
                    onAddMealPlanEntry(planDay, chosen, planServings);
                    setPlannerMsg(`Added ${chosen.title} to ${planDay} (${planServings} servings).`);
                  }
                }}
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium cursor-pointer"
              >
                Add
              </button>
            </div>

            {plannerMsg && (
              <p className="text-xs text-[#4C6E42] dark:text-[#98BE8A]">{plannerMsg}</p>
            )}

            {mealPlan.length === 0 ? (
              <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] py-4 border-t border-[#DED6C8] dark:border-[#26211D]">
                Add dishes across Monday–Sunday to combine overlapping ingredients automatically into one smart grocery run.
              </p>
            ) : (
              <div className="divide-y divide-[#DED6C8]/70 dark:divide-[#26211D] border-t border-[#DED6C8] dark:border-[#26211D]">
                {DAYS_OF_WEEK.flatMap((day) =>
                  mealPlan
                    .filter((entry) => entry.day === day)
                    .map((entry) => (
                      <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-[#C85A26] dark:text-[#E8834F] mr-2">
                            {entry.day.slice(0, 3).toUpperCase()}
                          </span>
                          <span className="text-sm font-medium">{entry.dishTitle}</span>
                          <span className="ml-2 text-xs font-mono tabular-nums text-[#7C7165] dark:text-[#96897B]">
                            ({entry.servings} servings)
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${entry.dishTitle} from ${entry.day}`}
                          onClick={() => onRemoveMealPlanEntry(entry.id)}
                          className="p-1.5 text-[#8A7E71] hover:text-[#B3391E] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}
          </section>

          {/* Serving Scaler + Nutrition Spotlight */}
          {topMatch && topNutrition && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-2xl">Best Matches</h2>
                <div className="inline-flex items-center gap-2.5 text-xs">
                  <span className="text-[#6A5F55] dark:text-[#A5988B]">Scale servings</span>
                  <button
                    type="button"
                    aria-label="Decrease target servings"
                    onClick={() => setTargetServings((s) => Math.max(1, s - 1))}
                    className="w-7 h-7 rounded border border-[#D4CBBC] dark:border-[#342C26] flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-mono tabular-nums font-medium">
                    {targetServings}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase target servings"
                    onClick={() => setTargetServings((s) => Math.min(12, s + 1))}
                    className="w-7 h-7 rounded border border-[#D4CBBC] dark:border-[#342C26] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {feedback && (
                <p className="text-xs text-[#4C6E42] dark:text-[#98BE8A]">{feedback}</p>
              )}

              <div className="divide-y divide-[#DED6C8] dark:divide-[#26211D] border-y border-[#DED6C8] dark:border-[#26211D]">
                {matches.slice(0, 6).map((m) => {
                  const nutr = calculateRecipeNutrition(m.dish.macros, targetServings);
                  return (
                    <div key={m.dish.id} className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6A5F55] dark:text-[#A5988B] font-mono tabular-nums">
                          <span className="text-[#C85A26] dark:text-[#E8834F] font-medium">
                            {m.matchPercent}% match
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{m.dish.regionName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{nutr.total.calories} kcal total</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenDish(m.dish)}
                          className="font-display text-xl text-left hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors cursor-pointer"
                        >
                          {m.dish.title}
                        </button>
                        <p className="text-xs text-[#5E544B] dark:text-[#A5988B]">
                          Have: {m.matchedIngredients.length > 0 ? m.matchedIngredients.join(', ') : 'None yet'} ·{' '}
                          Missing: {m.missingIngredients.length}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={buildYouTubeSearchUrl(m.dish.title, m.dish.regionName)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch ${m.dish.title} tutorial on YouTube`}
                          className="p-2 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-[#6A5F55] dark:text-[#A5988B] hover:text-[#C85A26] hover:border-[#C85A26] transition-colors"
                          title="Watch on YouTube"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const added = onAddShoppingItems(
                              m.dish.title,
                              m.dish.ingredients,
                              m.dish.baseServings,
                              targetServings
                            );
                            setFeedback(
                              added > 0
                                ? `Added ${added} missing ingredient${added === 1 ? '' : 's'} for ${m.dish.title}.`
                                : `All items for ${m.dish.title} are already covered.`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Shop Missing
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDish(m.dish)}
                          className="px-3.5 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          View
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right column: Persistent Shopping List with Copy & Export */}
        <aside className="lg:col-span-5 p-6 sm:p-7 rounded-2xl border border-[#DED6C8] dark:border-[#26211D] bg-white/70 dark:bg-[#191614] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl">Shopping List</h2>
              <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] mt-0.5 tabular-nums">
                {shoppingList.filter((i) => !i.checked).length} remaining · {shoppingList.length} total
              </p>
            </div>
            {shoppingList.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyGroceryList}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs hover:border-[#C85A26] transition-colors cursor-pointer"
                >
                  {copiedList ? <Check className="w-3.5 h-3.5 text-[#5E7A52]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedList ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadGroceryList}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs hover:border-[#C85A26] transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  .txt
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleAddShop} className="grid grid-cols-12 gap-2">
            <label htmlFor="shop-name-input" className="sr-only">
              Grocery item name
            </label>
            <input
              id="shop-name-input"
              type="text"
              value={newShopName}
              onChange={(e) => setNewShopName(e.target.value)}
              placeholder="Add item..."
              className="col-span-6 px-3 py-2 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
            />
            <label htmlFor="shop-qty-input" className="sr-only">
              Quantity
            </label>
            <input
              id="shop-qty-input"
              type="text"
              value={newShopQty}
              onChange={(e) => setNewShopQty(e.target.value)}
              placeholder="Qty"
              className="col-span-3 px-3 py-2 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
            />
            <button
              type="submit"
              className="col-span-3 px-3 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium cursor-pointer"
            >
              Add
            </button>
          </form>

          {shoppingList.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6A5F55] dark:text-[#A5988B] border-t border-[#DED6C8] dark:border-[#26211D]">
              Click “Shop Missing” on any recipe or combine your weekly meal plan to build your aisle-grouped list.
            </div>
          ) : (
            <div className="space-y-6">
              {groupedShopping.map(([aisle, items]) => (
                <div key={aisle} className="space-y-2">
                  <h3 className="text-xs font-medium text-[#C85A26] dark:text-[#E8834F] pb-1 border-b border-[#DED6C8] dark:border-[#26211D]">
                    {aisle}
                  </h3>
                  <ul className="divide-y divide-[#DED6C8]/60 dark:divide-[#26211D]">
                    {items.map((item) => (
                      <li key={item.id} className="py-2 flex items-center justify-between gap-3">
                        <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0 text-sm">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => onToggleShoppingItem(item.id)}
                            className="mt-1 accent-[#C85A26]"
                          />
                          <div className={item.checked ? 'line-through opacity-50' : ''}>
                            <span>{item.name}</span>
                            <span className="ml-2 font-mono text-xs tabular-nums text-[#7C7165] dark:text-[#96897B]">
                              {item.quantity}
                            </span>
                            {item.sourceDish && (
                              <span className="block text-[11px] text-[#7C7165] dark:text-[#8E8173]">
                                For {item.sourceDish}
                              </span>
                            )}
                          </div>
                        </label>
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => onDeleteShoppingItem(item.id)}
                          className="p-1.5 text-[#8A7E71] hover:text-[#B3391E] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
