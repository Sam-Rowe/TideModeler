import { ELEVATION_CACHE_KEY, ELEVATION_CACHE_MAX_ENTRIES } from '../config';

/**
 * Bounded localStorage cache for elevation samples.
 * Keys are "lat,lon" strings rounded to 4 decimals (~11 m).
 */

function storageAvailable(): boolean {
  try {
    const k = '__tidemodeler_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function loadStore(): Record<string, number> {
  if (!storageAvailable()) return {};
  try {
    const raw = localStorage.getItem(ELEVATION_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStore(store: Record<string, number>): void {
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(ELEVATION_CACHE_KEY, JSON.stringify(store));
  } catch {
    // Quota exceeded: drop the cache and continue without it.
    try {
      localStorage.removeItem(ELEVATION_CACHE_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function cacheGet(keys: string[]): (number | undefined)[] {
  const store = loadStore();
  return keys.map((k) => store[k]);
}

export function cacheSetMany(entries: Record<string, number>): void {
  const store = loadStore();
  Object.assign(store, entries);
  const size = Object.keys(store).length;
  if (size > ELEVATION_CACHE_MAX_ENTRIES) {
    // Cheap eviction: keep only the most recent half of the entries.
    const trimmed: Record<string, number> = {};
    const keys = Object.keys(store);
    for (let i = Math.floor(keys.length / 2); i < keys.length; i++) {
      trimmed[keys[i]] = store[keys[i]];
    }
    saveStore(trimmed);
  } else {
    saveStore(store);
  }
}

export function cacheStats(): { entries: number; available: boolean } {
  if (!storageAvailable()) return { entries: 0, available: false };
  return { entries: Object.keys(loadStore()).length, available: true };
}