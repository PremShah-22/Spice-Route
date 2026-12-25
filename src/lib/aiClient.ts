import type {
  GeneratedRecipePayload,
  ItineraryStop,
  SupportedLanguage,
} from '../types/culinary';

export interface ChefResponsePayload {
  headline: string;
  answer: string;
  suggestions: {
    name: string;
    origin: string;
    whyItFits: string;
    keySpices: string[];
  }[];
  chefTip: string;
}

export interface CustomItineraryPayload {
  title: string;
  overview: string;
  stops: ItineraryStop[];
  etiquetteTips: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function generateAiRecipe(params: {
  dishName?: string;
  ingredients?: string[];
  dietary?: string;
  language: SupportedLanguage;
  servings: number;
  moodOrWeather?: string;
}): Promise<GeneratedRecipePayload> {
  return postJson<GeneratedRecipePayload>('/api/ai/recipe', params);
}

export async function askAiChef(params: {
  mode: 'recommend' | 'substitute' | 'history' | 'mood';
  prompt: string;
  ingredients?: string[];
  dietary?: string;
  mood?: string;
  weather?: string;
  language: SupportedLanguage;
}): Promise<ChefResponsePayload> {
  return postJson<ChefResponsePayload>('/api/ai/chef', params);
}

export async function generateTravelItinerary(params: {
  regionName: string;
  country: string;
  focus?: string;
  dietary?: string;
}): Promise<CustomItineraryPayload> {
  return postJson<CustomItineraryPayload>('/api/ai/itinerary', params);
}

export async function scanPantryPhoto(params: {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}): Promise<{
  detectedIngredients: string[];
  confidenceNote: string;
  suggestedDish: string;
}> {
  return postJson('/api/ai/scan-pantry', params);
}

