import type {
  AchievementDefinition,
  ContinentName,
  CulinaryRegion,
  DishRecord,
  MacroProfile,
  PassportStampRecord,
  ShoppingItemRecord,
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
