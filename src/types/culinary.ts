export type SupportedLanguage =
  | 'English'
  | 'Hindi'
  | 'Spanish'
  | 'French'
  | 'Arabic'
  | 'Japanese'
  | 'Portuguese'
  | 'German'
  | 'Mandarin Chinese'
  | 'Gujarati';

export const SUPPORTED_LANGUAGES: { value: SupportedLanguage; label: string; native: string }[] = [
  { value: 'English', label: 'English', native: 'EN' },
  { value: 'Hindi', label: 'Hindi', native: 'हिं' },
  { value: 'Spanish', label: 'Spanish', native: 'ES' },
  { value: 'French', label: 'French', native: 'FR' },
  { value: 'Arabic', label: 'Arabic', native: 'AR' },
  { value: 'Japanese', label: 'Japanese', native: 'JA' },
  { value: 'Portuguese', label: 'Portuguese', native: 'PT' },
  { value: 'German', label: 'German', native: 'DE' },
  { value: 'Mandarin Chinese', label: 'Mandarin', native: '中' },
  { value: 'Gujarati', label: 'Gujarati', native: 'ગુ' },
];

export type DishCategory = 'Signature' | 'Trending' | 'Street Food' | 'Rare Traditional' | 'AI Generated';

export type ContinentName = 'Asia' | 'Europe' | 'Africa' | 'North America' | 'Oceania';

export interface StructuredIngredient {
  name: string;
  amount: number;
  unit: string;
  aisle: 'Produce' | 'Spices' | 'Pantry' | 'Protein' | 'Dairy' | 'Bakery';
  note?: string;
}

export interface MacroProfile {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface DishRecord {
  id: string;
  title: string;
  regionId: string;
  regionName: string;
  country: string;
  category: DishCategory;
  prepTime: string;
  cookTime: string;
  baseServings: number;
  spiceLevel: 1 | 2 | 3 | 4 | 5;
  dietary: ('Vegetarian' | 'Vegan' | 'Gluten-Free' | 'Dairy-Free')[];
  summary: string;
  history: string;
  image?: string;
  macros: MacroProfile;
  ingredients: StructuredIngredient[];
  steps: string[];
  keySpices: string[];
}

export interface MarketSpot {
  name: string;
  neighborhood: string;
  bestFor: string;
  hours: string;
}

export interface CookingTechnique {
  name: string;
  description: string;
  vessel: string;
}

export interface ItineraryStop {
  timeOfDay: 'Morning' | 'Midday' | 'Afternoon' | 'Evening';
  title: string;
  place: string;
  description: string;
}

export interface CulinaryRegion {
  id: string;
  name: string;
  city: string;
  country: string;
  countryCode: string;
  continent: ContinentName;
  lat: number;
  lng: number;
  subtitle: string;
  signatureSpices: string[];
  foodCulture: string;
  culinaryHistory: string;
  heroDish: string;
  heroImage?: string;
  accentColor: string;
  dishNames: string[];
  markets: MarketSpot[];
  techniques: CookingTechnique[];
  regionalExperiences: string[];
  itinerary: ItineraryStop[];
}

export interface SpiceTradeRoute {
  id: string;
  name: string;
  era: string;
  fromId: string;
  toId: string;
  spices: string[];
  story: string;
}

export interface SavedRecipeRecord {
  id: string;
  title: string;
  regionId: string;
  origin: string;
  category: DishCategory;
  prepTime?: string;
  cookTime?: string;
  language?: string;
  caloriesPerServing?: number;
  summary?: string;
  createdAt: string;
}

export interface PassportStampRecord {
  regionId: string;
  regionName: string;
  country: string;
  note?: string;
  stampedAt: string;
}

export interface ShoppingItemRecord {
  id: string;
  name: string;
  quantity: string;
  aisle: string;
  checked: boolean;
  sourceDish?: string;
  createdAt: string;
}

export interface PassportProfile {
  displayName: string;
  homeCity: string;
  preferredLanguage: SupportedLanguage;
  favoriteCuisines: string[];
  pantryItems: string[];
  discoveredDishes: string[];
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  requirement: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export type AppSection = 'atlas' | 'explorer' | 'kitchen' | 'chef' | 'travel' | 'passport';

export interface GeneratedRecipePayload {
  title: string;
  origin: string;
  regionId: string;
  language: SupportedLanguage;
  prepTime: string;
  cookTime: string;
  baseServings: number;
  summary: string;
  culturalHistory: string;
  substitutions: { missing: string; alternative: string; note: string }[];
  macros: MacroProfile;
  ingredients: StructuredIngredient[];
  steps: string[];
  pairingNote: string;
}

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export interface MealPlanEntry {
  id: string;
  day: DayOfWeek;
  dishId: string;
  dishTitle: string;
  servings: number;
  createdAt: string;
}

export interface DishLogEntry {
  id: string;
  title: string;
  origin: string;
  regionId: string;
  rating: number;
  notes: string;
  photoUrl?: string;
  sharedToCommunity?: boolean;
  createdAt: string;
}

export interface CommunityDishRecord {
  id: string;
  ownerId: string;
  authorName: string;
  title: string;
  origin: string;
  regionId: string;
  notes: string;
  youtubeUrl?: string;
  createdAt: string;
}

export interface ScannedPantryResult {
  detectedIngredients: string[];
  confidenceNote: string;
  suggestedDish: string;
}

export interface SpiceChallenge {
  id: string;
  title: string;
  seasonLabel: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
}

