import { useState } from 'react';
import { ChefHat, ExternalLink, Sparkles } from 'lucide-react';
import { askAiChef, type ChefResponsePayload } from '../lib/aiClient';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../types/culinary';
import { buildYouTubeSearchUrl } from '../utils/culinaryMath';

interface ChefViewProps {
  pantryItems: string[];
  preferredLanguage: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onGenerateRecipeByName: (name: string) => void;
}

type ChefMode = 'recommend' | 'substitute' | 'history' | 'mood';

const MODES: { id: ChefMode; label: string; placeholder: string; example: string }[] = [
  {
    id: 'recommend',
    label: 'Recommend Dishes',
    placeholder: 'What flavors or ingredients are calling to you today?',
    example: 'Something warm and aromatic using chickpeas, garlic, and cumin',
  },
  {
    id: 'substitute',
    label: 'Substitutions',
    placeholder: 'Which ingredient are you missing from a recipe?',
    example: 'I want to cook Thai Khao Soi without galangal or kaffir lime leaves',
  },
  {
    id: 'history',
    label: 'Cultural History',
    placeholder: 'Name a dish whose roots you want to trace...',
    example: 'How did Lebanese shawarma become Mexico City tacos al pastor?',
  },
  {
    id: 'mood',
    label: 'Mood & Weather',
    placeholder: 'Describe your evening, appetite, or craving...',
    example: 'A quiet rainy night when I want comforting slow-simmered broth',
  },
];

const DIETS = ['No restriction', 'Vegetarian', 'Vegan', 'Gluten-Free', 'Dairy-Free', 'High-Protein'];
const MOODS = ['Any', 'Comforting', 'Energizing', 'Celebratory', 'Light & Bright', 'Bold & Spicy'];
const WEATHERS = ['Any', 'Rainy & Cool', 'Sunny & Warm', 'Crisp Autumn', 'Humid Summer', 'Cold Winter'];

export default function ChefView({
  pantryItems,
  preferredLanguage,
  onLanguageChange,
  onGenerateRecipeByName,
}: ChefViewProps) {
  const [mode, setMode] = useState<ChefMode>('recommend');
  const [prompt, setPrompt] = useState('');
  const [dietary, setDietary] = useState('No restriction');
  const [mood, setMood] = useState('Any');
  const [weather, setWeather] = useState('Any');
  const [usePantry, setUsePantry] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<ChefResponsePayload | null>(null);

  const activeMode = MODES.find((m) => m.id === mode)!;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = prompt.trim();
    if (!query) {
      setError('Enter a question, ingredient, or dish to ask the AI Chef.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await askAiChef({
        mode,
        prompt: query,
        ingredients: usePantry ? pantryItems : [],
        dietary,
        mood: mood === 'Any' ? '' : mood,
        weather: weather === 'Any' ? '' : weather,
        language: preferredLanguage,
      });
      setResponse(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Culinary Intelligence.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-view-in max-w-[1380px] mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-10">
      <div className="border-b border-[#DED6C8] dark:border-[#26211D] pb-8 space-y-2.5">
        <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
          04. AI Culinary Intelligence
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium">
          Ask a culinary historian & kitchen strategist.
        </h1>
        <p className="text-[15px] text-[#574E45] dark:text-[#B4A89A] max-w-2xl leading-relaxed">
          Real Gemini-powered culinary guidance for dish discovery, flavor-accurate substitutions, spice trade origins, and mood-based pairings across ten languages.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-10 items-start">
        {/* Left: Request Composer */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-[#EFE9DE] dark:bg-[#191614] border border-[#DED6C8] dark:border-[#2A241F] space-y-6"
        >
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#E4DCD0] dark:bg-[#241F1B]">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  setError(null);
                }}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === m.id
                    ? 'bg-white dark:bg-[#110F0E] text-[#171412] dark:text-[#F4EFE6] shadow-xs'
                    : 'text-[#6A5F55] dark:text-[#A5988B]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <label htmlFor="chef-prompt" className="text-xs font-medium text-[#4B423A] dark:text-[#C4B9AB]">
              Your Question
            </label>
            <textarea
              id="chef-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={activeMode.placeholder}
              className="w-full px-3.5 py-3 text-sm rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E] focus:outline-none focus:border-[#C85A26] resize-y"
            />
            <button
              type="button"
              onClick={() => setPrompt(activeMode.example)}
              className="text-xs text-[#C85A26] dark:text-[#E8834F] hover:underline text-left cursor-pointer"
            >
              Try example: “{activeMode.example}”
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="chef-diet" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Dietary Preference
              </label>
              <select
                id="chef-diet"
                value={dietary}
                onChange={(e) => setDietary(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {DIETS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="chef-lang" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Language
              </label>
              <select
                id="chef-lang"
                value={preferredLanguage}
                onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="chef-mood" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Mood
              </label>
              <select
                id="chef-mood"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="chef-weather" className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Weather
              </label>
              <select
                id="chef-weather"
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4CBBC] dark:border-[#342C26] bg-white dark:bg-[#110F0E]"
              >
                {WEATHERS.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#4B423A] dark:text-[#C4B9AB] cursor-pointer">
            <input
              type="checkbox"
              checked={usePantry}
              onChange={(e) => setUsePantry(e.target.checked)}
              className="accent-[#C85A26]"
            />
            Consider my home pantry ({pantryItems.length} item{pantryItems.length === 1 ? '' : 's'})
          </label>

          {error && (
            <p role="alert" className="text-xs text-[#B3391E] dark:text-[#F09175]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#C85A26] text-white text-sm font-medium hover:bg-[#B24D1D] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <ChefHat className="w-4 h-4" />
            {loading ? 'Consulting the Kitchen...' : 'Ask AI Chef'}
          </button>
        </form>

        {/* Right: Structured Editorial Response */}
        <section className="lg:col-span-7 min-h-[380px] p-6 sm:p-9 rounded-2xl border border-[#DED6C8] dark:border-[#26211D] bg-white/75 dark:bg-[#161311]">
          {loading ? (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-3">
              <Sparkles className="w-6 h-6 text-[#C85A26]" />
              <p className="font-display text-xl">Drafting culinary notes...</p>
              <p className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                Checking spice pairings, regional history, and substitutions.
              </p>
            </div>
          ) : response ? (
            <div className="space-y-8">
              <div className="space-y-3 pb-6 border-b border-[#DED6C8] dark:border-[#26211D]">
                <p className="text-xs text-[#C85A26] dark:text-[#E8834F]">
                  {activeMode.label} · {preferredLanguage}
                </p>
                <h2 className="font-display text-3xl leading-tight">{response.headline}</h2>
                <p className="text-[15px] leading-relaxed text-[#38312B] dark:text-[#D5CCC0] whitespace-pre-line max-w-prose">
                  {response.answer}
                </p>
              </div>

              {response.suggestions.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-display text-xl">Recommended Plates</h3>
                  <div className="divide-y divide-[#DED6C8] dark:divide-[#26211D] border-y border-[#DED6C8] dark:border-[#26211D]">
                    {response.suggestions.map((s, idx) => (
                      <div key={idx} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs text-[#6A5F55] dark:text-[#A5988B]">
                            {s.origin} · {s.keySpices.join(', ')}
                          </div>
                          <div className="font-display text-xl">{s.name}</div>
                          <p className="text-sm text-[#4F463D] dark:text-[#BEB3A5] max-w-lg">
                            {s.whyItFits}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={buildYouTubeSearchUrl(s.name, s.origin)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#D4CBBC] dark:border-[#342C26] text-xs font-medium hover:border-[#C85A26] hover:text-[#C85A26] dark:hover:text-[#E8834F] transition-colors whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            YouTube
                          </a>
                          <button
                            type="button"
                            onClick={() => onGenerateRecipeByName(s.name)}
                            className="px-4 py-2 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium hover:bg-[#C85A26] hover:text-white dark:hover:bg-[#C85A26] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Full Recipe
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {response.chefTip && (
                <div className="p-5 rounded-xl bg-[#EFE9DE] dark:bg-[#1E1A17]">
                  <p className="text-xs text-[#6A5F55] dark:text-[#A5988B] mb-1">Chef’s Note</p>
                  <p className="text-sm leading-relaxed text-[#2D2721] dark:text-[#E1D9CE]">
                    {response.chefTip}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full min-h-[300px] flex flex-col justify-center space-y-5 max-w-lg">
              <h2 className="font-display text-3xl text-[#171412] dark:text-[#F4EFE6]">
                Your table, anywhere on the map.
              </h2>
              <p className="text-sm leading-relaxed text-[#62584E] dark:text-[#A5988B]">
                Choose a mode on the left to ask about ingredient pairings, emergency substitutions, the migration stories behind famous dishes, or dinner matched to tonight’s weather.
              </p>
              <div className="pt-4 border-t border-[#DED6C8] dark:border-[#26211D] space-y-2 text-xs text-[#6A5F55] dark:text-[#A5988B]">
                <p>Available in 10 languages including Hindi, Spanish, French, Japanese, Arabic, and Gujarati.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
