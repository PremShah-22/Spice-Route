import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  PassportProfile,
  PassportStampRecord,
  SavedRecipeRecord,
  ShoppingItemRecord,
  SupportedLanguage,
} from '../types/culinary';
import { toSafeId } from '../utils/culinaryMath';

const LOCAL_KEY = 'spice_route_passport_v2';

export interface PassportStateData {
  profile: PassportProfile;
  savedRecipes: SavedRecipeRecord[];
  stamps: PassportStampRecord[];
  shoppingList: ShoppingItemRecord[];
}

export const DEFAULT_PASSPORT_STATE: PassportStateData = {
  profile: {
    displayName: 'Culinary Explorer',
    homeCity: '',
    preferredLanguage: 'English',
    favoriteCuisines: ['hyderabad', 'tokyo', 'naples'],
    pantryItems: ['garlic', 'onion', 'tomato', 'olive oil', 'cumin', 'rice'],
    discoveredDishes: ['hyderabadi-dum-biryani', 'tokyo-tonkotsu-ramen'],
  },
  savedRecipes: [],
  stamps: [
    {
      regionId: 'hyderabad',
      regionName: 'Hyderabad, India',
      country: 'India',
      note: 'Starting point of the Spice Route Atlas.',
      stampedAt: new Date().toISOString(),
    },
  ],
  shoppingList: [],
};

export function loadLocalPassport(): PassportStateData {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return DEFAULT_PASSPORT_STATE;
    const parsed = JSON.parse(raw) as Partial<PassportStateData>;
    return {
      profile: {
        ...DEFAULT_PASSPORT_STATE.profile,
        ...(parsed.profile ?? {}),
      },
      savedRecipes: Array.isArray(parsed.savedRecipes) ? parsed.savedRecipes : [],
      stamps: Array.isArray(parsed.stamps) ? parsed.stamps : DEFAULT_PASSPORT_STATE.stamps,
      shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
    };
  } catch {
    return DEFAULT_PASSPORT_STATE;
  }
}

export function saveLocalPassport(state: PassportStateData): void {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues on restricted browsers
  }
}

function formatTs(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function loadRemotePassport(
  uid: string,
  fallbackDisplayName: string
): Promise<PassportStateData> {
  const userPath = `users/${uid}`;
  let profile: PassportProfile = {
    ...DEFAULT_PASSPORT_STATE.profile,
    displayName: (fallbackDisplayName || 'Culinary Explorer').slice(0, 80),
  };

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const d = snap.data();
      profile = {
        displayName: String(d.displayName ?? profile.displayName).slice(0, 80),
        homeCity: typeof d.homeCity === 'string' ? d.homeCity.slice(0, 80) : '',
        preferredLanguage: (d.preferredLanguage as SupportedLanguage) ?? 'English',
        favoriteCuisines: Array.isArray(d.favoriteCuisines) ? d.favoriteCuisines.slice(0, 20) : [],
        pantryItems: Array.isArray(d.pantryItems) ? d.pantryItems.slice(0, 40) : [],
        discoveredDishes: Array.isArray(d.discoveredDishes) ? d.discoveredDishes.slice(0, 100) : [],
      };
    } else {
      await setDoc(doc(db, 'users', uid), {
        ownerId: uid,
        displayName: profile.displayName,
        homeCity: profile.homeCity,
        preferredLanguage: profile.preferredLanguage,
        favoriteCuisines: profile.favoriteCuisines.slice(0, 20),
        pantryItems: profile.pantryItems.slice(0, 40),
        discoveredDishes: profile.discoveredDishes.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let savedRecipes: SavedRecipeRecord[] = [];
  let stamps: PassportStampRecord[] = [];
  let shoppingList: ShoppingItemRecord[] = [];

  try {
    const q = query(
      collection(db, 'users', uid, 'savedRecipes'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snaps = await getDocs(q);
    savedRecipes = snaps.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        title: String(d.title ?? ''),
        regionId: String(d.regionId ?? 'hyderabad'),
        origin: String(d.origin ?? ''),
        category: d.category ?? 'Signature',
        prepTime: typeof d.prepTime === 'string' ? d.prepTime : undefined,
        cookTime: typeof d.cookTime === 'string' ? d.cookTime : undefined,
        language: typeof d.language === 'string' ? d.language : undefined,
        caloriesPerServing:
          typeof d.caloriesPerServing === 'number' ? d.caloriesPerServing : undefined,
        summary: typeof d.summary === 'string' ? d.summary : undefined,
        createdAt: formatTs(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/savedRecipes`);
  }

  try {
    const q = query(
      collection(db, 'users', uid, 'stamps'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snaps = await getDocs(q);
    stamps = snaps.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        regionId: String(d.regionId ?? docSnap.id),
        regionName: String(d.regionName ?? ''),
        country: String(d.country ?? ''),
        note: typeof d.note === 'string' ? d.note : undefined,
        stampedAt: formatTs(d.stampedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/stamps`);
  }

  try {
    const q = query(
      collection(db, 'users', uid, 'shoppingList'),
      where('ownerId', '==', uid),
      limit(80)
    );
    const snaps = await getDocs(q);
    shoppingList = snaps.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        name: String(d.name ?? ''),
        quantity: typeof d.quantity === 'string' ? d.quantity : '',
        aisle: typeof d.aisle === 'string' ? d.aisle : 'Pantry',
        checked: Boolean(d.checked),
        sourceDish: typeof d.sourceDish === 'string' ? d.sourceDish : undefined,
        createdAt: formatTs(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/shoppingList`);
  }

  return { profile, savedRecipes, stamps, shoppingList };
}

export async function remoteUpdateProfile(
  uid: string,
  partial: Partial<PassportProfile>
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (partial.displayName !== undefined) {
    payload.displayName = partial.displayName.trim().slice(0, 80) || 'Culinary Explorer';
  }
  if (partial.homeCity !== undefined) {
    payload.homeCity = partial.homeCity.trim().slice(0, 80);
  }
  if (partial.preferredLanguage !== undefined) {
    payload.preferredLanguage = partial.preferredLanguage;
  }
  if (partial.favoriteCuisines !== undefined) {
    payload.favoriteCuisines = partial.favoriteCuisines.slice(0, 20);
  }
  if (partial.pantryItems !== undefined) {
    payload.pantryItems = partial.pantryItems.slice(0, 40);
  }
  if (partial.discoveredDishes !== undefined) {
    payload.discoveredDishes = partial.discoveredDishes.slice(0, 100);
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function remoteSaveRecipe(uid: string, recipe: SavedRecipeRecord): Promise<void> {
  const safeId = toSafeId(recipe.id || recipe.title);
  const path = `users/${uid}/savedRecipes/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedRecipes', safeId), {
      ownerId: uid,
      title: recipe.title.slice(0, 120),
      regionId: toSafeId(recipe.regionId || 'hyderabad'),
      origin: recipe.origin.slice(0, 80),
      category: recipe.category,
      prepTime: (recipe.prepTime ?? '').slice(0, 40),
      cookTime: (recipe.cookTime ?? '').slice(0, 40),
      language: (recipe.language ?? 'English').slice(0, 32),
      caloriesPerServing: Number.isFinite(recipe.caloriesPerServing)
        ? Math.min(10000, Math.max(0, Math.round(recipe.caloriesPerServing ?? 0)))
        : 0,
      summary: (recipe.summary ?? '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function remoteDeleteRecipe(uid: string, recipeId: string): Promise<void> {
  const safeId = toSafeId(recipeId);
  const path = `users/${uid}/savedRecipes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedRecipes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function remoteAddStamp(uid: string, stamp: PassportStampRecord): Promise<void> {
  const safeId = toSafeId(stamp.regionId);
  const path = `users/${uid}/stamps/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'stamps', safeId), {
      ownerId: uid,
      regionId: safeId,
      regionName: stamp.regionName.slice(0, 80),
      country: stamp.country.slice(0, 64),
      note: (stamp.note ?? '').slice(0, 300),
      stampedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function remoteUpsertShoppingItem(
  uid: string,
  item: ShoppingItemRecord,
  isNew: boolean
): Promise<void> {
  const safeId = toSafeId(item.id || item.name);
  const path = `users/${uid}/shoppingList/${safeId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'shoppingList', safeId), {
        ownerId: uid,
        name: item.name.slice(0, 100),
        quantity: item.quantity.slice(0, 40),
        aisle: item.aisle.slice(0, 40),
        checked: Boolean(item.checked),
        sourceDish: (item.sourceDish ?? '').slice(0, 100),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'shoppingList', safeId), {
        name: item.name.slice(0, 100),
        quantity: item.quantity.slice(0, 40),
        aisle: item.aisle.slice(0, 40),
        checked: Boolean(item.checked),
        sourceDish: (item.sourceDish ?? '').slice(0, 100),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function remoteDeleteShoppingItem(uid: string, itemId: string): Promise<void> {
  const safeId = toSafeId(itemId);
  const path = `users/${uid}/shoppingList/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'shoppingList', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
