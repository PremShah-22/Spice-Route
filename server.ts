import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const SUPPORTED_LANGS = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'Arabic',
  'Japanese',
  'Portuguese',
  'German',
  'Mandarin Chinese',
  'Gujarati',
] as const;

const RecipeRequestSchema = z.object({
  dishName: z.string().trim().max(120).optional().default(''),
  ingredients: z.array(z.string().trim().min(1).max(60)).max(30).optional().default([]),
  dietary: z.string().trim().max(60).optional().default('No restriction'),
  language: z.enum(SUPPORTED_LANGS).optional().default('English'),
  servings: z.number().int().min(1).max(16).optional().default(4),
  moodOrWeather: z.string().trim().max(120).optional().default(''),
});

const ChefRequestSchema = z.object({
  mode: z.enum(['recommend', 'substitute', 'history', 'mood']),
  prompt: z.string().trim().min(2).max(500),
  ingredients: z.array(z.string().trim().min(1).max(60)).max(30).optional().default([]),
  dietary: z.string().trim().max(60).optional().default('No restriction'),
  mood: z.string().trim().max(60).optional().default(''),
  weather: z.string().trim().max(60).optional().default(''),
  language: z.enum(SUPPORTED_LANGS).optional().default('English'),
});

const ItineraryRequestSchema = z.object({
  regionName: z.string().trim().min(2).max(100),
  country: z.string().trim().min(2).max(80),
  focus: z.string().trim().max(100).optional().default('Balanced street food and heritage dishes'),
  dietary: z.string().trim().max(60).optional().default('No restriction'),
});

const ScanPantrySchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  imageBase64: z.string().trim().min(64).max(5_500_000),
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sendGeminiError(res: Response, error: unknown): void {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = rawMessage.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    res.status(403).json({
      error: 'Please check your Gemini API key in Settings > Secrets to enable AI culinary intelligence.',
    });
    return;
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    res.status(429).json({
      error: 'AI request quota reached temporarily. Please wait a moment or check your billing key in Settings > Secrets.',
    });
    return;
  }
  console.error('Gemini backend error:', rawMessage);
  res.status(502).json({
    error: 'The culinary assistant could not complete this request right now. Please try again.',
  });
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      const retryable = msg.includes('503') || msg.includes('timeout') || msg.includes('econnreset');
      if (!retryable || attempt === maxRetries) {
        throw error;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
      attempt += 1;
    }
  }
  throw lastError;
}

const app = express();
app.set('trust proxy', 1);

// Route-scoped higher limit strictly for compressed fridge/pantry photo scanning
app.post('/api/ai/scan-pantry', express.json({ limit: '6mb' }), async (req: Request, res: Response) => {
  const parsed = ScanPantrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP kitchen photo under 4MB.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to scan pantry photos.',
    });
    return;
  }

  const { mimeType, imageBase64 } = parsed.data;
  const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
    res.status(400).json({ error: 'Invalid image encoding. Please try another photo.' });
    return;
  }

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a sharp culinary vision assistant for Spice Route. Identify only real, clearly visible edible ingredients, produce, spices, jars, or pantry staples. Do not invent unseen items.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: 'List up to 16 distinct edible cooking ingredients or spices clearly visible in this photo (short lowercase names, e.g. "garlic", "red onion", "cumin"). Also provide a short confidence note and one global dish suggestion using what you see.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedIngredients: {
                type: 'array',
                items: { type: 'string' },
              },
              confidenceNote: { type: 'string' },
              suggestedDish: { type: 'string' },
            },
            required: ['detectedIngredients', 'confidenceNote', 'suggestedDish'],
          },
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Could not read ingredients from this photo. Try a brighter angle.' });
      return;
    }

    const result = JSON.parse(text) as {
      detectedIngredients?: unknown;
      confidenceNote?: unknown;
      suggestedDish?: unknown;
    };
    const detected = Array.isArray(result.detectedIngredients)
      ? result.detectedIngredients
          .filter((item): item is string => typeof item === 'string')
          .map((s) => s.trim().toLowerCase().slice(0, 48))
          .filter(Boolean)
          .slice(0, 18)
      : [];

    res.json({
      detectedIngredients: Array.from(new Set(detected)),
      confidenceNote:
        typeof result.confidenceNote === 'string'
          ? result.confidenceNote.slice(0, 220)
          : 'Review and select the items to add to your pantry.',
      suggestedDish:
        typeof result.suggestedDish === 'string' ? result.suggestedDish.slice(0, 100) : '',
    });
  } catch (error) {
    sendGeminiError(res, error);
  }
});

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/ai/recipe', async (req: Request, res: Response) => {
  const parsed = RecipeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recipe request details.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to generate live personalized recipes.',
    });
    return;
  }

  const { dishName, ingredients, dietary, language, servings, moodOrWeather } = parsed.data;
  if (!dishName && ingredients.length === 0) {
    res.status(400).json({ error: 'Provide either a dish name or at least one home ingredient.' });
    return;
  }

  const prompt = [
    dishName
      ? `Generate an authentic, restaurant-grade yet home-cookable recipe for "${dishName}".`
      : `Recommend and generate the best authentic global dish using these available home ingredients: ${ingredients.join(', ')}.`,
    ingredients.length > 0 ? `Prioritize incorporating: ${ingredients.join(', ')}.` : '',
    `Dietary preference: ${dietary}.`,
    `Target servings: ${servings}.`,
    moodOrWeather ? `Mood or weather context: ${moodOrWeather}.` : '',
    `Write all user-facing prose (title, summary, culturalHistory, ingredient notes, steps, substitutions, pairingNote) in ${language}.`,
    `Keep aisle strictly one of: Produce, Spices, Pantry, Protein, Dairy, Bakery. Provide realistic approximate per-serving nutrition macros.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an acclaimed culinary historian, cookbook editor, and test-kitchen chef writing for Spice Route. Be concise, authentic, accurate with spice balances, and strictly practical for home cooks.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              origin: { type: 'string' },
              regionId: { type: 'string' },
              prepTime: { type: 'string' },
              cookTime: { type: 'string' },
              baseServings: { type: 'integer' },
              summary: { type: 'string' },
              culturalHistory: { type: 'string' },
              pairingNote: { type: 'string' },
              substitutions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    missing: { type: 'string' },
                    alternative: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['missing', 'alternative', 'note'],
                },
              },
              macros: {
                type: 'object',
                properties: {
                  calories: { type: 'number' },
                  protein: { type: 'number' },
                  carbs: { type: 'number' },
                  fat: { type: 'number' },
                  fiber: { type: 'number' },
                },
                required: ['calories', 'protein', 'carbs', 'fat', 'fiber'],
              },
              ingredients: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    amount: { type: 'number' },
                    unit: { type: 'string' },
                    aisle: {
                      type: 'string',
                      enum: ['Produce', 'Spices', 'Pantry', 'Protein', 'Dairy', 'Bakery'],
                    },
                    note: { type: 'string' },
                  },
                  required: ['name', 'amount', 'unit', 'aisle'],
                },
              },
              steps: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'title',
              'origin',
              'regionId',
              'prepTime',
              'cookTime',
              'baseServings',
              'summary',
              'culturalHistory',
              'pairingNote',
              'substitutions',
              'macros',
              'ingredients',
              'steps',
            ],
          },
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Received an empty recipe response. Please try again.' });
      return;
    }

    const recipe = JSON.parse(text);
    res.json({ ...recipe, language });
  } catch (error) {
    sendGeminiError(res, error);
  }
});

app.post('/api/ai/chef', async (req: Request, res: Response) => {
  const parsed = ChefRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid culinary question.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to use AI Culinary Intelligence.',
    });
    return;
  }

  const { mode, prompt, ingredients, dietary, mood, weather, language } = parsed.data;
  const modeGuidance: Record<string, string> = {
    recommend: 'Recommend 3 specific traditional dishes matching the user query and available ingredients, explaining briefly why each fits.',
    substitute: 'Suggest practical, flavor-accurate ingredient substitutions preserving aroma, acidity, texture, and spice chemistry.',
    history: 'Explain the authentic cultural origin, trade-route influences, and regional evolution of the dish.',
    mood: 'Match specific global dishes to the user’s mood, weather, and dietary preference with warm editorial prose.',
  };

  const fullInput = [
    `Task: ${modeGuidance[mode]}`,
    `User query: ${prompt}`,
    ingredients.length > 0 ? `Available home ingredients: ${ingredients.join(', ')}` : '',
    `Dietary preference: ${dietary}`,
    mood ? `Mood: ${mood}` : '',
    weather ? `Weather: ${weather}` : '',
    `Respond in ${language}. Keep the answer focused, rich, and easy to scan (max 4 short paragraphs or 3 structured recommendations).`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: fullInput,
        system_instruction:
          'You are the Spice Route culinary intelligence guide—warm, deeply knowledgeable about global food history, spice chemistry, and practical substitutions. Respond with structured JSON only.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              answer: { type: 'string' },
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    origin: { type: 'string' },
                    whyItFits: { type: 'string' },
                    keySpices: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['name', 'origin', 'whyItFits', 'keySpices'],
                },
              },
              chefTip: { type: 'string' },
            },
            required: ['headline', 'answer', 'suggestions', 'chefTip'],
          },
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Received an empty response. Please try again.' });
      return;
    }

    res.json(JSON.parse(text));
  } catch (error) {
    sendGeminiError(res, error);
  }
});

app.post('/api/ai/itinerary', async (req: Request, res: Response) => {
  const parsed = ItineraryRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid travel itinerary request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to generate custom culinary itineraries.',
    });
    return;
  }

  const { regionName, country, focus, dietary } = parsed.data;
  try {
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Craft a vivid one-day virtual culinary travel itinerary for ${regionName} (${country}). Focus: ${focus}. Dietary preference: ${dietary}. Include 4 realistic chronological stops (Morning, Midday, Afternoon, Evening) plus 2 insider food etiquette tips.`,
        system_instruction:
          'You are a world-class culinary travel writer. Give grounded neighborhood names, iconic local dishes, and crisp editorial copy.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              overview: { type: 'string' },
              stops: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    timeOfDay: {
                      type: 'string',
                      enum: ['Morning', 'Midday', 'Afternoon', 'Evening'],
                    },
                    title: { type: 'string' },
                    place: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['timeOfDay', 'title', 'place', 'description'],
                },
              },
              etiquetteTips: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['title', 'overview', 'stops', 'etiquetteTips'],
          },
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Received an empty itinerary response.' });
      return;
    }

    res.json(JSON.parse(text));
  } catch (error) {
    sendGeminiError(res, error);
  }
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Spice Route server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start Spice Route server:', error);
  process.exit(1);
});
