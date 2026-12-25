import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scaleQuantity,
  calculateRecipeNutrition,
  matchPantryRecipes,
  buildShoppingListFromDish,
  computeAchievements,
  latLngToVector3,
  formatCoordinates,
  toSafeId,
  buildYouTubeSearchUrl,
  parseStepTimers,
  formatTimerSeconds,
  aggregateMealPlanIngredients,
  formatGroceryListText,
  computeSpiceChallenges,
} from './culinaryMath';
import type { CulinaryRegion, DishRecord, PassportStampRecord } from '../types/culinary';

const sampleDish: DishRecord = {
  id: 'hyderabadi-biryani',
  title: 'Hyderabadi Dum Biryani',
  regionId: 'hyderabad',
  regionName: 'Hyderabad, India',
  country: 'India',
  category: 'Signature',
  prepTime: '30 min',
  cookTime: '55 min',
  baseServings: 4,
  spiceLevel: 4,
  dietary: ['Gluten-Free'],
  summary: 'Saffron-infused basmati rice layered with spiced chicken and caramelized onions.',
  history: 'Royal Nizami kitchen tradition.',
  macros: { calories: 580, protein: 32, carbs: 64, fat: 21, fiber: 4 },
  ingredients: [
    { name: 'Basmati rice', amount: 2, unit: 'cups', aisle: 'Pantry' },
    { name: 'Chicken thighs', amount: 600, unit: 'g', aisle: 'Protein' },
    { name: 'Saffron threads', amount: 1, unit: 'tsp', aisle: 'Spices' },
    { name: 'Green cardamom', amount: 6, unit: 'pods', aisle: 'Spices' },
  ],
  steps: ['Marinate chicken.', 'Parboil rice.', 'Seal and steam on dum.'],
  keySpices: ['Saffron', 'Cardamom'],
};

const sampleRegions: CulinaryRegion[] = [
  {
    id: 'hyderabad',
    name: 'Hyderabad, India',
    city: 'Hyderabad',
    country: 'India',
    countryCode: 'IN',
    continent: 'Asia',
    lat: 17.385,
    lng: 78.4867,
    subtitle: 'Nizami Flavors & Royal Spices',
    signatureSpices: ['Saffron'],
    foodCulture: 'Royal hospitality.',
    culinaryHistory: 'Asaf Jahi era.',
    heroDish: 'Chicken Biryani',
    accentColor: '#c85a26',
    dishNames: ['Chicken Biryani'],
    markets: [],
    techniques: [],
    regionalExperiences: [],
    itinerary: [],
  },
  {
    id: 'naples',
    name: 'Naples, Italy',
    city: 'Naples',
    country: 'Italy',
    countryCode: 'IT',
    continent: 'Europe',
    lat: 40.8518,
    lng: 14.2681,
    subtitle: 'Woodfired Crusts',
    signatureSpices: ['Basil'],
    foodCulture: 'Coastal simplicity.',
    culinaryHistory: '18th century.',
    heroDish: 'Pizza Margherita',
    accentColor: '#b9482e',
    dishNames: ['Pizza Margherita'],
    markets: [],
    techniques: [],
    regionalExperiences: [],
    itinerary: [],
  },
];

test('scaleQuantity scales integer and fractional amounts cleanly', () => {
  assert.equal(scaleQuantity(2, 4, 8), '4');
  assert.equal(scaleQuantity(1, 4, 2), '½');
  assert.equal(scaleQuantity(1, 4, 1), '¼');
  assert.equal(scaleQuantity(600, 4, 6), '900');
  assert.equal(scaleQuantity(0, 4, 2), 'to taste');
});

test('calculateRecipeNutrition multiplies per-serving macros by target servings', () => {
  const result = calculateRecipeNutrition(sampleDish.macros, 6);
  assert.equal(result.perServing.calories, 580);
  assert.equal(result.total.calories, 3480);
  assert.equal(result.total.protein, 192);
  assert.equal(result.total.carbs, 384);
});

test('matchPantryRecipes ranks matched ingredients accurately', () => {
  const matches = matchPantryRecipes(['basmati rice', 'saffron'], [sampleDish]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].matchPercent, 50);
  assert.equal(matches[0].matchedIngredients.length, 2);
  assert.equal(matches[0].missingIngredients.length, 2);
});

test('buildShoppingListFromDish excludes pantry and already listed items', () => {
  const list = buildShoppingListFromDish(
    sampleDish.title,
    sampleDish.ingredients,
    ['basmati rice'],
    4,
    8,
    [
      {
        id: 'existing-1',
        name: 'Chicken thighs',
        quantity: '1200 g',
        aisle: 'Protein',
        checked: false,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'Saffron threads');
  assert.equal(list[0].quantity, '2 tsp');
  assert.equal(list[1].name, 'Green cardamom');
  assert.equal(list[1].quantity, '12 pods');
});

test('computeAchievements unlocks milestones accurately', () => {
  const stamps: PassportStampRecord[] = [
    {
      regionId: 'hyderabad',
      regionName: 'Hyderabad, India',
      country: 'India',
      stampedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const achievements = computeAchievements(stamps, 5, 10, sampleRegions);
  const firstDeparture = achievements.find((a) => a.id === 'first-stamp');
  const collector = achievements.find((a) => a.id === 'collector');
  const taster = achievements.find((a) => a.id === 'taster');
  const spiceMerchant = achievements.find((a) => a.id === 'spice-merchant');

  assert.equal(firstDeparture?.unlocked, true);
  assert.equal(collector?.unlocked, true);
  assert.equal(taster?.unlocked, true);
  assert.equal(spiceMerchant?.unlocked, false);
});

test('latLngToVector3 preserves sphere radius on arbitrary coordinates', () => {
  const p = latLngToVector3(17.385, 78.4867, 2.5);
  const len = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
  assert.ok(Math.abs(len - 2.5) < 0.0001);
});

test('formatCoordinates formats N/S/E/W properly', () => {
  assert.equal(formatCoordinates(17.385, 78.4867), '17.39° N, 78.49° E');
  assert.equal(formatCoordinates(-12.0464, -77.0428), '12.05° S, 77.04° W');
});

test('toSafeId sanitizes Firestore document identifiers', () => {
  assert.equal(toSafeId('Tacos al Pastor! (CDMX)'), 'tacos-al-pastor-cdmx');
});

test('buildYouTubeSearchUrl encodes dish and optional origin cleanly', () => {
  const url = buildYouTubeSearchUrl('Hyderabadi Dum Biryani', 'Hyderabad, India');
  assert.ok(url.startsWith('https://www.youtube.com/results?search_query='));
  assert.ok(url.includes('Hyderabadi'));
  assert.ok(url.includes('Biryani'));
  assert.ok(url.includes('recipe'));
});

test('parseStepTimers extracts durations and formatTimerSeconds formats cleanly', () => {
  const timers = parseStepTimers('Simmer for 25 minutes, then rest for 90 seconds before serving.');
  assert.equal(timers.length, 2);
  assert.equal(timers[0].seconds, 1500);
  assert.equal(timers[1].seconds, 90);
  assert.equal(formatTimerSeconds(1500), '25:00');
  assert.equal(formatTimerSeconds(3665), '1:01:05');
});

test('aggregateMealPlanIngredients combines duplicate ingredients across planned meals', () => {
  const items = aggregateMealPlanIngredients(
    [
      {
        id: 'm1',
        day: 'Monday',
        dishId: 'hyderabadi-biryani',
        dishTitle: 'Hyderabadi Dum Biryani',
        servings: 4,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'm2',
        day: 'Thursday',
        dishId: 'hyderabadi-biryani',
        dishTitle: 'Hyderabadi Dum Biryani',
        servings: 2,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    [sampleDish],
    ['basmati rice']
  );
  const chicken = items.find((i) => i.name === 'Chicken thighs');
  const rice = items.find((i) => i.name === 'Basmati rice');
  assert.equal(rice, undefined);
  assert.equal(chicken?.amount, 900);
  assert.equal(chicken?.quantityLabel, '900 g');
});

test('formatGroceryListText groups items by aisle', () => {
  const text = formatGroceryListText([
    {
      id: '1',
      name: 'Saffron threads',
      quantity: '1 tsp',
      aisle: 'Spices',
      checked: false,
      sourceDish: 'Biryani',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ]);
  assert.ok(text.includes('[SPICES]'));
  assert.ok(text.includes('[ ] Saffron threads — 1 tsp (Biryani)'));
});

test('computeSpiceChallenges tracks seasonal progress accurately', () => {
  const challenges = computeSpiceChallenges(
    [
      {
        regionId: 'hyderabad',
        regionName: 'Hyderabad, India',
        country: 'India',
        stampedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    3,
    6,
    2,
    sampleRegions
  );
  assert.equal(challenges.length, 3);
  assert.equal(challenges.find((c) => c.id === 'home-chef-journal')?.completed, true);
  assert.equal(challenges.find((c) => c.id === 'global-pantry-builder')?.completed, true);
  assert.equal(challenges.find((c) => c.id === 'silk-road-tasting')?.completed, false);
});

