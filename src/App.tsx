import { Component, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import Header from './components/Header';
import AtlasView from './components/AtlasView';
import ExplorerView from './components/ExplorerView';
import KitchenView from './components/KitchenView';
import ChefView from './components/ChefView';
import TravelView from './components/TravelView';
import PassportView from './components/PassportView';
import RecipeModal from './components/RecipeModal';
import { CULINARY_REGIONS, FEATURED_DISHES, SPICE_TRADE_ROUTES } from './data/culinaryAtlas';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
  type User,
} from './lib/firebase';
import {
  DEFAULT_PASSPORT_STATE,
  loadCommunityDishes,
  loadLocalPassport,
  loadRemotePassport,
  remoteAddDishLog,
  remoteAddMealPlanEntry,
  remoteAddStamp,
  remoteDeleteCommunityDish,
  remoteDeleteDishLog,
  remoteDeleteMealPlanEntry,
  remoteDeleteRecipe,
  remoteDeleteShoppingItem,
  remotePublishCommunityDish,
  remoteSaveRecipe,
  remoteUpdateProfile,
  remoteUpsertShoppingItem,
  saveLocalPassport,
  type PassportStateData,
} from './lib/passportStore';
import { generateAiRecipe } from './lib/aiClient';
import type {
  AppSection,
  CommunityDishRecord,
  CulinaryRegion,
  DayOfWeek,
  DishLogEntry,
  DishRecord,
  GeneratedRecipePayload,
  MealPlanEntry,
  PassportProfile,
  PassportStampRecord,
  SavedRecipeRecord,
  ShoppingItemRecord,
  SupportedLanguage,
} from './types/culinary';
import { buildShoppingListFromDish, toSafeId } from './utils/culinaryMath';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-8 text-center bg-[#F6F2EB] dark:bg-[#110F0E] text-[#171412] dark:text-[#F4EFE6]">
          <div className="space-y-4 max-w-md">
            <h1 className="font-display text-3xl">Something interrupted Spice Route.</h1>
            <p className="text-sm text-[#6A5F55] dark:text-[#A5988B]">
              Refresh the page to return to the culinary atlas.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#C85A26] text-white text-xs font-medium cursor-pointer"
            >
              Reload Atlas
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('atlas');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('hyderabad');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('spice_route_theme');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [passport, setPassport] = useState<PassportStateData>(() => {
    if (typeof window === 'undefined') return DEFAULT_PASSPORT_STATE;
    return loadLocalPassport();
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [openDish, setOpenDish] = useState<DishRecord | null>(null);
  const [openGenerated, setOpenGenerated] = useState<GeneratedRecipePayload | null>(null);
  const [isGeneratingRecipe, setIsGeneratingRecipe] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [communityDishes, setCommunityDishes] = useState<CommunityDishRecord[]>([]);
  const [gmpQuotaBanner, setGmpQuotaBanner] = useState(false);

  // Listen for Case A Google Maps demo-key quota exceeded events
  useEffect(() => {
    const onQuota = () => setGmpQuotaBanner(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Sync Tailwind v4 class-based dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('spice_route_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  // Persist guest passport changes locally
  useEffect(() => {
    if (!user) {
      saveLocalPassport(passport);
    }
  }, [passport, user]);

  // Test Firestore connection and subscribe to Firebase Auth
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setSyncError(null);
        try {
          const [remote, community] = await Promise.all([
            loadRemotePassport(
              nextUser.uid,
              nextUser.displayName || nextUser.email?.split('@')[0] || 'Culinary Explorer'
            ),
            loadCommunityDishes(),
          ]);
          setPassport(remote);
          setCommunityDishes(community);
        } catch {
          setSyncError('Cloud passport sync encountered a temporary issue. Showing local state.');
        }
      } else {
        setPassport(loadLocalPassport());
        setCommunityDishes([]);
      }
    });
    return unsub;
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithGoogle();
      showToast('Signed in. Your Food Passport is now synced to the cloud.');
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/popup-blocked') {
        setSyncError('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setSyncError('Google sign-in window was closed before completing sign-in.');
      } else if (code === 'auth/unauthorized-domain') {
        setSyncError('This domain is not authorized for Google sign-in yet. Add it in Firebase Authentication settings.');
      } else if (code === 'auth/network-request-failed') {
        setSyncError('Network error during Google sign-in. Check your connection and try again.');
      } else {
        setSyncError('Google sign-in could not complete. Try opening the app in a fresh browser window or clearing site cookies.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Signed out.');
  };

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateProfile = (partial: Partial<PassportProfile>) => {
    setPassport((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...partial },
    }));
    if (user) {
      remoteUpdateProfile(user.uid, partial).catch(() => {
        setSyncError('Could not save profile change to cloud.');
      });
    }
  };

  const handleToggleFavoriteCuisine = (regionId: string) => {
    const exists = passport.profile.favoriteCuisines.includes(regionId);
    const next = exists
      ? passport.profile.favoriteCuisines.filter((id) => id !== regionId)
      : [...passport.profile.favoriteCuisines, regionId].slice(0, 20);
    handleUpdateProfile({ favoriteCuisines: next });
  };

  const handleStampRegion = (region: CulinaryRegion) => {
    if (passport.stamps.some((s) => s.regionId === region.id)) {
      showToast(`${region.city} is already stamped in your passport.`);
      return;
    }
    const stamp: PassportStampRecord = {
      regionId: region.id,
      regionName: region.name,
      country: region.country,
      stampedAt: new Date().toISOString(),
    };
    setPassport((prev) => ({
      ...prev,
      stamps: [...prev.stamps, stamp],
    }));
    if (user) {
      remoteAddStamp(user.uid, stamp).catch(() => {
        setSyncError('Could not sync passport stamp to cloud.');
      });
    }
    showToast(`Stamped ${region.city}, ${region.country} in your Food Passport.`);
  };

  const recordDiscoveredDish = (dishSlug: string) => {
    if (passport.profile.discoveredDishes.includes(dishSlug)) return;
    const next = [...passport.profile.discoveredDishes, dishSlug].slice(0, 100);
    handleUpdateProfile({ discoveredDishes: next });
  };

  const handleOpenDish = (dish: DishRecord) => {
    setOpenGenerated(null);
    setOpenDish(dish);
    recordDiscoveredDish(dish.id);
  };

  const handleToggleSaveDish = (dish: DishRecord) => {
    const exists = passport.savedRecipes.some((r) => r.id === dish.id);
    if (exists) {
      setPassport((prev) => ({
        ...prev,
        savedRecipes: prev.savedRecipes.filter((r) => r.id !== dish.id),
      }));
      if (user) {
        remoteDeleteRecipe(user.uid, dish.id).catch(() => {
          setSyncError('Could not remove saved recipe from cloud.');
        });
      }
      showToast(`Removed ${dish.title} from saved recipes.`);
    } else {
      const rec: SavedRecipeRecord = {
        id: dish.id,
        title: dish.title,
        regionId: dish.regionId,
        origin: dish.regionName,
        category: dish.category,
        prepTime: dish.prepTime,
        cookTime: dish.cookTime,
        language: passport.profile.preferredLanguage,
        caloriesPerServing: dish.macros.calories,
        summary: dish.summary,
        createdAt: new Date().toISOString(),
      };
      setPassport((prev) => ({
        ...prev,
        savedRecipes: [rec, ...prev.savedRecipes],
      }));
      if (user) {
        remoteSaveRecipe(user.uid, rec).catch(() => {
          setSyncError('Could not save recipe to cloud.');
        });
      }
      showToast(`Saved ${dish.title} to your Food Passport.`);
    }
  };

  const handleRemoveSavedRecipe = (recipeId: string) => {
    setPassport((prev) => ({
      ...prev,
      savedRecipes: prev.savedRecipes.filter((r) => r.id !== recipeId),
    }));
    if (user) {
      remoteDeleteRecipe(user.uid, recipeId).catch(() => {
        setSyncError('Could not delete saved recipe from cloud.');
      });
    }
  };

  const handleAddPantryItem = (raw: string) => {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned || passport.profile.pantryItems.includes(cleaned)) return;
    const next = [...passport.profile.pantryItems, cleaned].slice(0, 40);
    handleUpdateProfile({ pantryItems: next });
  };

  const handleRemovePantryItem = (item: string) => {
    const next = passport.profile.pantryItems.filter((p) => p !== item);
    handleUpdateProfile({ pantryItems: next });
  };

  const handleAddMissingToShopping = (
    dishTitle: string,
    ingredients: DishRecord['ingredients'],
    baseServings: number,
    targetServings: number
  ): number => {
    const toAdd = buildShoppingListFromDish(
      dishTitle,
      ingredients,
      passport.profile.pantryItems,
      baseServings,
      targetServings,
      passport.shoppingList
    );
    if (toAdd.length === 0) return 0;

    setPassport((prev) => ({
      ...prev,
      shoppingList: [...toAdd, ...prev.shoppingList],
    }));

    if (user) {
      toAdd.forEach((item) => {
        remoteUpsertShoppingItem(user.uid, item, true).catch(() => {
          setSyncError('Could not sync shopping list item.');
        });
      });
    }
    return toAdd.length;
  };

  const handleAddCustomShoppingItem = (name: string, quantity: string) => {
    const item: ShoppingItemRecord = {
      id: `shop-${toSafeId(name)}-${Date.now().toString(36).slice(-4)}`,
      name,
      quantity,
      aisle: 'Pantry',
      checked: false,
      createdAt: new Date().toISOString(),
    };
    setPassport((prev) => ({
      ...prev,
      shoppingList: [item, ...prev.shoppingList],
    }));
    if (user) {
      remoteUpsertShoppingItem(user.uid, item, true).catch(() => {
        setSyncError('Could not sync shopping list item.');
      });
    }
  };

  const handleToggleShoppingItem = (id: string) => {
    const existing = passport.shoppingList.find((i) => i.id === id);
    if (!existing) return;
    const updated = { ...existing, checked: !existing.checked };
    setPassport((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.map((i) => (i.id === id ? updated : i)),
    }));
    if (user) {
      remoteUpsertShoppingItem(user.uid, updated, false).catch(() => {
        setSyncError('Could not update shopping item.');
      });
    }
  };

  const handleDeleteShoppingItem = (id: string) => {
    setPassport((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.filter((i) => i.id !== id),
    }));
    if (user) {
      remoteDeleteShoppingItem(user.uid, id).catch(() => {
        setSyncError('Could not delete shopping item.');
      });
    }
  };

  const handleAddAggregatedItems = (
    items: { name: string; quantity: string; aisle: string; sourceDish: string }[]
  ): number => {
    const existingNames = new Set(
      passport.shoppingList.map((i) => i.name.trim().toLowerCase())
    );
    const nowIso = new Date().toISOString();
    const toAdd: ShoppingItemRecord[] = [];
    for (const item of items) {
      const key = item.name.trim().toLowerCase();
      if (!key || existingNames.has(key)) continue;
      existingNames.add(key);
      toAdd.push({
        id: `shop-wk-${toSafeId(item.name)}-${Date.now().toString(36).slice(-4)}-${toAdd.length}`,
        name: item.name,
        quantity: item.quantity,
        aisle: item.aisle,
        checked: false,
        sourceDish: item.sourceDish,
        createdAt: nowIso,
      });
    }
    if (toAdd.length === 0) return 0;
    setPassport((prev) => ({
      ...prev,
      shoppingList: [...toAdd, ...prev.shoppingList],
    }));
    if (user) {
      toAdd.forEach((item) => {
        remoteUpsertShoppingItem(user.uid, item, true).catch(() => {
          setSyncError('Could not sync combined grocery item.');
        });
      });
    }
    return toAdd.length;
  };

  const handleAddMealPlanEntry = (day: DayOfWeek, dish: DishRecord, servings: number) => {
    const entry: MealPlanEntry = {
      id: `meal-${toSafeId(day)}-${toSafeId(dish.id)}-${Date.now().toString(36).slice(-4)}`,
      day,
      dishId: dish.id,
      dishTitle: dish.title,
      servings,
      createdAt: new Date().toISOString(),
    };
    setPassport((prev) => ({
      ...prev,
      mealPlan: [...prev.mealPlan, entry],
    }));
    if (user) {
      remoteAddMealPlanEntry(user.uid, entry).catch(() => {
        setSyncError('Could not sync weekly meal plan entry.');
      });
    }
  };

  const handleRemoveMealPlanEntry = (id: string) => {
    setPassport((prev) => ({
      ...prev,
      mealPlan: prev.mealPlan.filter((m) => m.id !== id),
    }));
    if (user) {
      remoteDeleteMealPlanEntry(user.uid, id).catch(() => {
        setSyncError('Could not remove meal plan entry from cloud.');
      });
    }
  };

  const handleAddDishLog = async (payload: {
    title: string;
    origin: string;
    regionId: string;
    rating: number;
    notes: string;
    photoUrl?: string;
    shareToCommunity: boolean;
  }) => {
    const entry: DishLogEntry = {
      id: `log-${toSafeId(payload.title)}-${Date.now().toString(36).slice(-5)}`,
      title: payload.title,
      origin: payload.origin,
      regionId: payload.regionId,
      rating: payload.rating,
      notes: payload.notes,
      photoUrl: payload.photoUrl,
      sharedToCommunity: payload.shareToCommunity,
      createdAt: new Date().toISOString(),
    };
    setPassport((prev) => ({
      ...prev,
      dishLogs: [entry, ...prev.dishLogs],
    }));
    if (user) {
      remoteAddDishLog(user.uid, entry).catch(() => {
        setSyncError('Could not sync dish log entry to cloud.');
      });
      if (payload.shareToCommunity) {
        try {
          const published = await remotePublishCommunityDish(
            user.uid,
            passport.profile.displayName || user.displayName || 'Culinary Explorer',
            entry
          );
          setCommunityDishes((prev) => [published, ...prev]);
        } catch {
          setSyncError('Dish saved privately, but sharing to Community Cookbook failed.');
        }
      }
    }
  };

  const handleDeleteDishLog = (id: string) => {
    setPassport((prev) => ({
      ...prev,
      dishLogs: prev.dishLogs.filter((l) => l.id !== id),
    }));
    if (user) {
      remoteDeleteDishLog(user.uid, id).catch(() => {
        setSyncError('Could not delete dish log from cloud.');
      });
    }
  };

  const handleDeleteCommunityDish = (id: string) => {
    setCommunityDishes((prev) => prev.filter((c) => c.id !== id));
    if (user) {
      remoteDeleteCommunityDish(id).catch(() => {
        setSyncError('Could not remove community dish.');
      });
    }
  };

  const handleGenerateCustomDish = async (
    query: string,
    language: SupportedLanguage = passport.profile.preferredLanguage
  ) => {
    setIsGeneratingRecipe(true);
    try {
      const recipe = await generateAiRecipe({
        dishName: query,
        ingredients: passport.profile.pantryItems.slice(0, 12),
        language,
        servings: 4,
      });
      setOpenDish(null);
      setOpenGenerated(recipe);
      recordDiscoveredDish(toSafeId(recipe.title));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not generate recipe right now.');
    } finally {
      setIsGeneratingRecipe(false);
    }
  };

  const handleGenerateFromPantry = async (ingredients: string[]) => {
    if (ingredients.length === 0) return;
    setIsGeneratingRecipe(true);
    try {
      const recipe = await generateAiRecipe({
        ingredients: ingredients.slice(0, 20),
        language: passport.profile.preferredLanguage,
        servings: 4,
      });
      setOpenDish(null);
      setOpenGenerated(recipe);
      recordDiscoveredDish(toSafeId(recipe.title));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not generate pantry recipe.');
    } finally {
      setIsGeneratingRecipe(false);
    }
  };

  const stampedIds = passport.stamps.map((s) => s.regionId);
  const savedIds = passport.savedRecipes.map((r) => r.id);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F6F2EB] dark:bg-[#110F0E] text-[#171412] dark:text-[#F4EFE6] transition-colors duration-200">
        <Header
          activeSection={activeSection}
          onNavigate={handleNavigate}
          stampCount={stampedIds.length}
        />

        {gmpQuotaBanner && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-300 dark:border-amber-800 px-5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3"
          >
            <span>
              Interactive Google Maps features reached the demo quota limit or encountered an auth restriction.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-medium"
              >
                Learn how to resolve quota limits
              </a>
              .
            </span>
            <button
              type="button"
              onClick={() => setGmpQuotaBanner(false)}
              className="px-2.5 py-1 rounded border border-amber-400 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1">
          {activeSection === 'atlas' && (
            <AtlasView
              regions={CULINARY_REGIONS}
              routes={SPICE_TRADE_ROUTES}
              featuredDishes={FEATURED_DISHES}
              selectedRegionId={selectedRegionId}
              stampedIds={stampedIds}
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
              onSelectRegion={setSelectedRegionId}
              onStampRegion={handleStampRegion}
              onOpenTravel={(id) => {
                setSelectedRegionId(id);
                handleNavigate('travel');
              }}
              onOpenDish={handleOpenDish}
              onGenerateDishByName={(name) => handleGenerateCustomDish(name)}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'explorer' && (
            <ExplorerView
              dishes={FEATURED_DISHES}
              regions={CULINARY_REGIONS}
              savedIds={savedIds}
              preferredLanguage={passport.profile.preferredLanguage}
              onLanguageChange={(lang) => handleUpdateProfile({ preferredLanguage: lang })}
              onOpenDish={handleOpenDish}
              onToggleSave={handleToggleSaveDish}
              onGenerateCustomDish={handleGenerateCustomDish}
              isGenerating={isGeneratingRecipe}
            />
          )}

          {activeSection === 'kitchen' && (
            <KitchenView
              pantryItems={passport.profile.pantryItems}
              dishes={FEATURED_DISHES}
              shoppingList={passport.shoppingList}
              mealPlan={passport.mealPlan}
              onAddPantryItem={handleAddPantryItem}
              onRemovePantryItem={handleRemovePantryItem}
              onOpenDish={handleOpenDish}
              onAddShoppingItems={handleAddMissingToShopping}
              onAddAggregatedItems={handleAddAggregatedItems}
              onAddCustomShoppingItem={handleAddCustomShoppingItem}
              onToggleShoppingItem={handleToggleShoppingItem}
              onDeleteShoppingItem={handleDeleteShoppingItem}
              onAddMealPlanEntry={handleAddMealPlanEntry}
              onRemoveMealPlanEntry={handleRemoveMealPlanEntry}
              onGenerateFromPantry={handleGenerateFromPantry}
              isGenerating={isGeneratingRecipe}
            />
          )}

          {activeSection === 'chef' && (
            <ChefView
              pantryItems={passport.profile.pantryItems}
              preferredLanguage={passport.profile.preferredLanguage}
              onLanguageChange={(lang) => handleUpdateProfile({ preferredLanguage: lang })}
              onGenerateRecipeByName={(name) => handleGenerateCustomDish(name)}
            />
          )}

          {activeSection === 'travel' && (
            <TravelView
              regions={CULINARY_REGIONS}
              selectedRegionId={selectedRegionId}
              stampedIds={stampedIds}
              onSelectRegion={setSelectedRegionId}
              onStampRegion={handleStampRegion}
              onGenerateDish={(name) => handleGenerateCustomDish(name)}
            />
          )}

          {activeSection === 'passport' && (
            <PassportView
              user={user}
              authReady={authReady}
              syncError={syncError}
              profile={passport.profile}
              regions={CULINARY_REGIONS}
              stamps={passport.stamps}
              savedRecipes={passport.savedRecipes}
              dishLogs={passport.dishLogs}
              communityDishes={communityDishes}
              dishes={FEATURED_DISHES}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onUpdateProfile={handleUpdateProfile}
              onToggleFavoriteCuisine={handleToggleFavoriteCuisine}
              onStampRegion={handleStampRegion}
              onRemoveSavedRecipe={handleRemoveSavedRecipe}
              onAddDishLog={handleAddDishLog}
              onDeleteDishLog={handleDeleteDishLog}
              onDeleteCommunityDish={handleDeleteCommunityDish}
              onOpenDish={handleOpenDish}
              onGenerateRecipeByName={(name) => handleGenerateCustomDish(name)}
            />
          )}
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="border-t border-[#DED6C8] dark:border-[#26211D] py-8 px-5 sm:px-8">
          <div className="max-w-[1380px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6A5F55] dark:text-[#A5988B]">
            <div className="flex items-center gap-3">
              <span className="font-display text-sm text-[#171412] dark:text-[#F4EFE6]">
                Spice Route
              </span>
              <span aria-hidden="true">·</span>
              <span>© 2026 Prem Shah</span>
            </div>

            <div className="flex items-center gap-5">
              <a
                href="https://github.com/PremShah-22"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#C85A26] transition-colors"
              >
                GitHub
              </a>
              <a
                href="https://linkedin.com/in/prem-shah-848054389"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#C85A26] transition-colors"
              >
                LinkedIn
              </a>
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                className="inline-flex items-center gap-1.5 hover:text-[#C85A26] transition-colors cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {isDark ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>
        </footer>

        {/* Transient status notice */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] text-xs font-medium shadow-lg border border-[#C85A26]/40 max-w-[92vw] text-center"
          >
            {toast}
          </div>
        )}

        {/* Recipe Reader & Localization Modal */}
        {(openDish || openGenerated) && (
          <RecipeModal
            dish={openDish}
            generated={openGenerated}
            isSaved={openDish ? savedIds.includes(openDish.id) : false}
            preferredLanguage={passport.profile.preferredLanguage}
            pantryItems={passport.profile.pantryItems}
            onClose={() => {
              setOpenDish(null);
              setOpenGenerated(null);
            }}
            onToggleSave={handleToggleSaveDish}
            onAddMissingToShopping={handleAddMissingToShopping}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
