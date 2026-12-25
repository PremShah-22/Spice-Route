import type {
  AchievementDefinition,
  ContinentName,
  CulinaryRegion,
  DishRecord,
  MacroProfile,
  MealPlanEntry,
  PassportStampRecord,
  ShoppingItemRecord,
  SpiceChallenge,
  StructuredIngredient,
} from '../types/culinary';

/**
 * Formats a scaled numeric ingredient quantity cleanly for kitchen display.
 */
export function scaleQuantity(amount: number, baseServings: number, targetServings: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'to taste';
  const safeBase = Math.max(1, baseServings);
  const safeTarget = Math.max(1, targetServings);
  const scaled = (amount * safeTarget) / safeBase;

  if (scaled >= 10) {
    return Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(1).replace(/\.0$/, '');
  }
  const roundedQuarter = Math.round(scaled * 4) / 4;
  if (roundedQuarter <= 0) return '¼';
  const whole = Math.floor(roundedQuarter);
  const frac = roundedQuarter - whole;
  const fracMap: Record<string, string> = {
    '0.25': '¼',
    '0.50': '½',
    '0.75': '¾',
  };
  const fracGlyph = fracMap[frac.toFixed(2)] ?? '';
  if (whole === 0 && fracGlyph) return fracGlyph;
  if (whole > 0 && fracGlyph) return `${whole}${fracGlyph}`;
  return String(Number(roundedQuarter.toFixed(2)));
}

/**
 * Computes approximate nutritional totals for a recipe at a target serving count.
 */
export function calculateRecipeNutrition(
  macrosPerServing: MacroProfile,
  targetServings: number
): { perServing: MacroProfile; total: MacroProfile } {
  const s = Math.max(1, Math.round(targetServings));
  return {
    perServing: {
      calories: Math.round(macrosPerServing.calories),
      protein: Math.round(macrosPerServing.protein),
      carbs: Math.round(macrosPerServing.carbs),
      fat: Math.round(macrosPerServing.fat),
      fiber: Math.round(macrosPerServing.fiber),
    },
    total: {
      calories: Math.round(macrosPerServing.calories * s),
      protein: Math.round(macrosPerServing.protein * s),
      carbs: Math.round(macrosPerServing.carbs * s),
      fat: Math.round(macrosPerServing.fat * s),
      fiber: Math.round(macrosPerServing.fiber * s),
    },
  };
}

export interface PantryMatchResult {
  dish: DishRecord;
  matchedIngredients: string[];
  missingIngredients: StructuredIngredient[];
  matchPercent: number;
}

function normalizeIngredientToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
}

/**
 * Scores dishes against the ingredients currently in the user's home pantry.
 */
export function matchPantryRecipes(pantry: string[], dishes: DishRecord[]): PantryMatchResult[] {
  const cleanedPantry = pantry
    .map(normalizeIngredientToken)
    .filter((item) => item.length >= 2);

  return dishes
    .map((dish) => {
      const matchedIngredients: string[] = [];
      const missingIngredients: StructuredIngredient[] = [];

      for (const ing of dish.ingredients) {
        const ingName = normalizeIngredientToken(ing.name);
        const isMatched =
          cleanedPantry.length > 0 &&
          cleanedPantry.some(
            (p) => ingName.includes(p) || p.includes(ingName)
          );
        if (isMatched) {
          matchedIngredients.push(ing.name);
        } else {
          missingIngredients.push(ing);
        }
      }

      const total = Math.max(1, dish.ingredients.length);
      const matchPercent = Math.round((matchedIngredients.length / total) * 100);
      return {
        dish,
        matchedIngredients,
        missingIngredients,
        matchPercent,
      };
    })
    .sort((a, b) => b.matchPercent - a.matchPercent || a.missingIngredients.length - b.missingIngredients.length);
}

/**
 * Converts missing ingredients from a dish into deduplicated shopping list records.
 */
export function buildShoppingListFromDish(
  dishTitle: string,
  ingredients: StructuredIngredient[],
  pantry: string[],
  baseServings: number,
  targetServings: number,
  existingItems: ShoppingItemRecord[]
): ShoppingItemRecord[] {
  const cleanedPantry = pantry.map(normalizeIngredientToken).filter(Boolean);
  const existingNames = new Set(existingItems.map((item) => normalizeIngredientToken(item.name)));
  const created: ShoppingItemRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const ing of ingredients) {
    const norm = normalizeIngredientToken(ing.name);
    const inPantry = cleanedPantry.some((p) => norm.includes(p) || p.includes(norm));
    if (inPantry || existingNames.has(norm)) continue;
    existingNames.add(norm);
    const qty = `${scaleQuantity(ing.amount, baseServings, targetServings)} ${ing.unit}`.trim();
    created.push({
      id: `shop-${norm.replace(/\s+/g, '-')}-${created.length}`,
      name: ing.name,
      quantity: qty,
      aisle: ing.aisle,
      checked: false,
      sourceDish: dishTitle,
      createdAt: nowIso,
    });
  }

  return created;
}

/**
 * Computes culinary passport achievements based on exploration milestones.
 */
export function computeAchievements(
  stamps: PassportStampRecord[],
  savedRecipeCount: number,
  discoveredDishesCount: number,
  regions: CulinaryRegion[]
): AchievementDefinition[] {
  const regionMap = new Map<string, CulinaryRegion>(regions.map((r) => [r.id, r]));
  const continents = new Set<ContinentName>();
  for (const stamp of stamps) {
    const region = regionMap.get(stamp.regionId);
    if (region) continents.add(region.continent);
  }

  const indiaCount = stamps.filter((s) => regionMap.get(s.regionId)?.country === 'India').length;

  return [
    {
      id: 'first-stamp',
      title: 'First Departure',
      description: 'Stamp your first culinary capital inside the atlas.',
      requirement: '1 capital stamped',
      unlocked: stamps.length >= 1,
      progress: Math.min(stamps.length, 1),
      target: 1,
    },
    {
      id: 'spice-merchant',
      title: 'Silk & Spice Merchant',
      description: 'Explore five distinct culinary capitals across the globe.',
      requirement: '5 capitals stamped',
      unlocked: stamps.length >= 5,
      progress: Math.min(stamps.length, 5),
      target: 5,
    },
    {
      id: 'subcontinent-scholar',
      title: 'Subcontinent Scholar',
      description: 'Stamp four regional kitchens across India.',
      requirement: '4 Indian regions',
      unlocked: indiaCount >= 4,
      progress: Math.min(indiaCount, 4),
      target: 4,
    },
    {
      id: 'intercontinental',
      title: 'Intercontinental Palate',
      description: 'Collect culinary stamps across at least three continents.',
      requirement: '3 continents visited',
      unlocked: continents.size >= 3,
      progress: Math.min(continents.size, 3),
      target: 3,
    },
    {
      id: 'collector',
      title: 'Kitchen Archivist',
      description: 'Bookmark five recipes to your Personal Food Passport.',
      requirement: '5 saved recipes',
      unlocked: savedRecipeCount >= 5,
      progress: Math.min(savedRecipeCount, 5),
      target: 5,
    },
    {
      id: 'taster',
      title: 'Curious Taster',
      description: 'Inspect ten traditional dishes in the Food Explorer.',
      requirement: '10 dishes discovered',
      unlocked: discoveredDishesCount >= 10,
      progress: Math.min(discoveredDishesCount, 10),
      target: 10,
    },
  ];
}

/**
 * Converts geographic latitude/longitude (degrees) into right-handed 3D Cartesian coordinates.
 * Matches equirectangular UV mapping (lng -180 at u=0, +180 at u=1, lat +90 at v=1).
 */
export function latLngToVector3(
  lat: number,
  lng: number,
  radius: number
): { x: number; y: number; z: number } {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return { x, y, z };
}

/**
 * Formats coordinates in compact editorial cartographic style.
 */
export function formatCoordinates(lat: number, lng: number): string {
  const latStr = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lngStr = `${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lngStr}`;
}

/**
 * Slugifies a dish or region title safely for Firestore document IDs.
 */
export function toSafeId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || 'item';
}

/**
 * Builds a safe YouTube recipe search URL for any dish name and optional origin.
 */
export function buildYouTubeSearchUrl(dishName: string, origin?: string): string {
  const cleanDish = dishName.trim();
  const cleanOrigin = origin?.trim() ?? '';
  const query = [cleanDish, cleanOrigin, 'authentic recipe tutorial']
    .filter(Boolean)
    .join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export interface ParsedStepTimer {
  label: string;
  seconds: number;
}

/**
 * Extracts explicit time durations (hours, minutes, seconds) mentioned in a cooking step.
 */
export function parseStepTimers(stepText: string): ParsedStepTimer[] {
  const timers: ParsedStepTimer[] = [];
  const seenSeconds = new Set<number>();
  const regex = /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)\b/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(stepText)) !== null) {
    const value = Number.parseFloat(match[1]);
    const unitRaw = match[2].toLowerCase();
    if (!Number.isFinite(value) || value <= 0) continue;

    let seconds = 0;
    let label = '';
    if (unitRaw.startsWith('h')) {
      seconds = Math.round(value * 3600);
      label = `${match[1]} hr`;
    } else if (unitRaw.startsWith('m')) {
      seconds = Math.round(value * 60);
      label = `${match[1]} min`;
    } else {
      seconds = Math.round(value);
      label = `${match[1]} sec`;
    }

    if (seconds > 0 && seconds <= 14400 && !seenSeconds.has(seconds)) {
      seenSeconds.add(seconds);
      timers.push({ label, seconds });
    }
  }

  return timers.slice(0, 3);
}

/**
 * Formats seconds cleanly as MM:SS or H:MM:SS for Cook Mode timers.
 */
export function formatTimerSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface AggregatedGroceryItem {
  name: string;
  amount: number;
  unit: string;
  aisle: StructuredIngredient['aisle'];
  quantityLabel: string;
  sourceDishes: string[];
}

/**
 * Combines overlapping ingredients across a weekly meal plan, excluding pantry staples.
 */
export function aggregateMealPlanIngredients(
  entries: MealPlanEntry[],
  dishes: DishRecord[],
  pantry: string[] = []
): AggregatedGroceryItem[] {
  const dishMap = new Map<string, DishRecord>(dishes.map((d) => [d.id, d]));
  const cleanedPantry = pantry.map(normalizeIngredientToken).filter(Boolean);
  const buckets = new Map<string, AggregatedGroceryItem>();

  for (const entry of entries) {
    const dish = dishMap.get(entry.dishId);
    if (!dish) continue;
    const scaleFactor = Math.max(1, entry.servings) / Math.max(1, dish.baseServings);

    for (const ing of dish.ingredients) {
      const normName = normalizeIngredientToken(ing.name);
      if (cleanedPantry.some((p) => normName.includes(p) || p.includes(normName))) {
        continue;
      }
      const normUnit = ing.unit.trim().toLowerCase();
      const key = `${normName}__${normUnit}`;
      const scaledAmount = ing.amount > 0 ? ing.amount * scaleFactor : 0;

      const existing = buckets.get(key);
      if (existing) {
        existing.amount += scaledAmount;
        if (!existing.sourceDishes.includes(dish.title)) {
          existing.sourceDishes.push(dish.title);
        }
        existing.quantityLabel = `${scaleQuantity(existing.amount, 1, 1)} ${existing.unit}`.trim();
      } else {
        buckets.set(key, {
          name: ing.name,
          amount: scaledAmount,
          unit: ing.unit,
          aisle: ing.aisle,
          quantityLabel: `${scaleQuantity(scaledAmount, 1, 1)} ${ing.unit}`.trim(),
          sourceDishes: [dish.title],
        });
      }
    }
  }

  return Array.from(buckets.values()).sort(
    (a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name)
  );
}

/**
 * Formats grocery list items into an aisle-grouped plain-text export for clipboard or .txt download.
 */
export function formatGroceryListText(items: ShoppingItemRecord[]): string {
  if (items.length === 0) return 'Spice Route Grocery List (empty)';
  const groups = new Map<string, ShoppingItemRecord[]>();
  for (const item of items) {
    const aisle = item.aisle || 'Pantry';
    const list = groups.get(aisle) ?? [];
    list.push(item);
    groups.set(aisle, list);
  }

  const lines: string[] = ['SPICE ROUTE — GROCERY LIST', '==========================', ''];
  const sortedAisles = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b));
  for (const aisle of sortedAisles) {
    lines.push(`[${aisle.toUpperCase()}]`);
    for (const item of groups.get(aisle) ?? []) {
      const check = item.checked ? '[x]' : '[ ]';
      const qty = item.quantity ? ` — ${item.quantity}` : '';
      const src = item.sourceDish ? ` (${item.sourceDish})` : '';
      lines.push(`${check} ${item.name}${qty}${src}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

/**
 * Computes seasonal spice challenges to encourage cross-regional cooking and journaling.
 */
export function computeSpiceChallenges(
  stamps: PassportStampRecord[],
  savedRecipeCount: number,
  discoveredDishesCount: number,
  dishLogsCount: number,
  regions: CulinaryRegion[]
): SpiceChallenge[] {
  const regionMap = new Map<string, CulinaryRegion>(regions.map((r) => [r.id, r]));
  const continents = new Set<ContinentName>();
  for (const s of stamps) {
    const reg = regionMap.get(s.regionId);
    if (reg) continents.add(reg.continent);
  }

  return [
    {
      id: 'silk-road-tasting',
      title: 'Silk Road Trail',
      seasonLabel: 'Seasonal Quest',
      description: 'Stamp 3 capitals spanning at least 2 continents on your passport.',
      progress: Math.min(continents.size, 2) + Math.min(stamps.length, 3),
      target: 5,
      completed: continents.size >= 2 && stamps.length >= 3,
    },
    {
      id: 'home-chef-journal',
      title: 'Kitchen Notebook',
      seasonLabel: 'Craft Challenge',
      description: 'Log 2 home-cooked dishes or tasting notes in your passport journal.',
      progress: Math.min(dishLogsCount, 2),
      target: 2,
      completed: dishLogsCount >= 2,
    },
    {
      id: 'global-pantry-builder',
      title: 'Recipe Archivist',
      seasonLabel: 'Monthly Goal',
      description: 'Save 3 global recipes and inspect 6 dishes across the Food Explorer.',
      progress: Math.min(savedRecipeCount, 3) + Math.min(discoveredDishesCount, 6),
      target: 9,
      completed: savedRecipeCount >= 3 && discoveredDishesCount >= 6,
    },
  ];
}

