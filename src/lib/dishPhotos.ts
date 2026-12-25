const photoCache = new Map<string, string | null>();
const inFlight = new Map<string, Promise<string | null>>();

const CANONICAL_PHOTO_MAP: Record<string, { mealDb?: string; wiki?: string }> = {
  'hyderabadi dum biryani': { mealDb: 'biryani', wiki: 'Hyderabadi biryani' },
  'chicken biryani': { mealDb: 'biryani', wiki: 'Biryani' },
  'tonkotsu ramen': { wiki: 'Tonkotsu ramen' },
  ramen: { wiki: 'Ramen' },
  'pizza margherita': { mealDb: 'margherita', wiki: 'Pizza Margherita' },
  'chicken tagine with preserved lemon': { mealDb: 'tagine', wiki: 'Tagine' },
  'chicken tagine': { mealDb: 'tagine', wiki: 'Tagine' },
  'tacos al pastor': { wiki: 'Al pastor' },
  tacos: { wiki: 'Taco' },
  'mumbai pav bhaji': { wiki: 'Pav bhaji' },
  'pav bhaji': { wiki: 'Pav bhaji' },
  'northern thai khao soi': { wiki: 'Khao soi' },
  'khao soi': { wiki: 'Khao soi' },
  'hanoi phở bò': { wiki: 'Pho' },
  pho: { wiki: 'Pho' },
  'shorshe ilish': { wiki: 'Shorshe ilish' },
  'surti undhiyu': { wiki: 'Undhiyu' },
  undhiyu: { wiki: 'Undhiyu' },
  'appam with coconut stew': { wiki: 'Appam' },
  'appam with stew': { wiki: 'Appam' },
  'valencia seafood paella': { wiki: 'Paella' },
  paella: { wiki: 'Paella' },
  'whipped levantine hummus': { wiki: 'Hummus' },
  hummus: { wiki: 'Hummus' },
  'pistachio baklava': { wiki: 'Baklava' },
  baklava: { wiki: 'Baklava' },
  'smoky dal makhani': { wiki: 'Dal makhani' },
  'dal makhani': { wiki: 'Dal makhani' },
  'classic shoyu ahi poke': { wiki: 'Poke (dish)' },
  'poke bowl': { wiki: 'Poke (dish)' },
  'butter chicken': { mealDb: 'butter chicken', wiki: 'Butter chicken' },
  dhokla: { wiki: 'Dhokla' },
  'masala dosa': { wiki: 'Masala dosa' },
  rasgulla: { wiki: 'Rasgulla' },
  'pad thai': { mealDb: 'pad thai', wiki: 'Pad thai' },
  'peking duck': { wiki: 'Peking duck' },
  'coq au vin': { mealDb: 'coq au vin', wiki: 'Coq au vin' },
  'new york cheesecake': { wiki: 'Cheesecake' },
  moussaka: { mealDb: 'moussaka', wiki: 'Moussaka' },
};

function simplifyDishName(name: string): string {
  return name.split(/[&,(]/)[0].trim();
}

async function fetchMealDbPhoto(query: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { meals?: { strMealThumb?: string }[] | null };
    return data.meals?.[0]?.strMealThumb ?? null;
  } catch {
    return null;
  }
}

/**
 * Queries MediaWiki pageimages API which always returns HTTP 200 (no 404 console spam on missing titles).
 */
async function fetchWikipediaThumbnail(title: string): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      titles: title,
      prop: 'pageimages',
      format: 'json',
      pithumbsize: '900',
      redirects: '1',
      origin: '*',
    });
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
    };
    const pages = data.query?.pages;
    if (!pages) return null;
    for (const page of Object.values(pages)) {
      if (page.thumbnail?.source) return page.thumbnail.source;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves real dish photography from TheMealDB and Wikipedia for dishes without local generated imagery.
 */
export async function resolveDishPhoto(dishName: string): Promise<string | null> {
  const key = dishName.trim().toLowerCase();
  if (photoCache.has(key)) return photoCache.get(key) ?? null;
  if (inFlight.has(key)) return inFlight.get(key)!;

  const task = (async (): Promise<string | null> => {
    const mapped = CANONICAL_PHOTO_MAP[key];
    const simplified = simplifyDishName(dishName);

    const mealDbQueries = Array.from(
      new Set(
        [mapped?.mealDb, mapped ? undefined : simplified].filter(
          (q): q is string => Boolean(q && q.length > 0)
        )
      )
    );

    for (const q of mealDbQueries) {
      const mealHit = await fetchMealDbPhoto(q);
      if (mealHit) {
        photoCache.set(key, mealHit);
        return mealHit;
      }
    }

    const wikiQueries = Array.from(
      new Set([mapped?.wiki, simplified, dishName.trim()].filter((q): q is string => Boolean(q)))
    );

    for (const title of wikiQueries) {
      const wikiHit = await fetchWikipediaThumbnail(title);
      if (wikiHit) {
        photoCache.set(key, wikiHit);
        return wikiHit;
      }
    }

    photoCache.set(key, null);
    return null;
  })();

  inFlight.set(key, task);
  try {
    return await task;
  } finally {
    inFlight.delete(key);
  }
}
