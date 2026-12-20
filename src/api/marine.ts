import { MARINE_API, MARINE_DATA_MIN_DATE, TIDE_SOURCE_CACHE_KEY } from '../config';
import type { TideFit } from '../types';

export interface MarineTideSeries {
  /** Hourly timestamps, parsed as naive local times in the location's timezone. */
  times: Date[];
  /** Sea level height relative to mean sea level, metres. */
  levels: number[];
  timezone: string;
  latitude: number;
  longitude: number;
  /**
   * Set when the requested point had no tide model cell (e.g. it sits on
   * land or in a narrow estuary) and the nearest sea cell was used instead.
   */
  sourceLatitude?: number;
  sourceLongitude?: number;
  /** Great-circle distance between requested and source point, km. */
  sourceDistanceKm?: number;
}

interface MarineResponse {
  error?: boolean;
  reason?: string;
  timezone?: string;
  latitude?: number;
  longitude?: number;
  hourly?: { time?: string[]; sea_level_height_msl?: (number | null)[] };
}

interface ParsedSeries {
  times: Date[];
  levels: number[];
  timezone: string;
  latitude: number;
  longitude: number;
}

/** One Marine API request; returns null on network/API errors. */
async function requestSeaLevels(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<MarineResponse | null> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: 'sea_level_height_msl',
    timezone: 'auto',
    start_date: startDate,
    end_date: endDate,
  });
  const res = await fetch(`${MARINE_API}?${params.toString()}`);
  if (!res.ok) return null;
  const json = (await res.json()) as MarineResponse;
  if (json.error) return null;
  return json;
}

function parseSeries(json: MarineResponse, lat: number, lon: number): ParsedSeries | null {
  const times = json.hourly?.time ?? [];
  const levels = json.hourly?.sea_level_height_msl ?? [];
  const parsedTimes: Date[] = [];
  const parsedLevels: number[] = [];
  for (let i = 0; i < times.length; i++) {
    const lvl = levels[i];
    if (lvl == null || Number.isNaN(lvl)) continue;
    // "2026-12-20T13:00" parses as local time, matching the location's
    // timezone returned by the API.
    const d = new Date(times[i]);
    if (Number.isNaN(d.getTime())) continue;
    parsedTimes.push(d);
    parsedLevels.push(lvl);
  }
  if (parsedLevels.length < 48) return null;
  return {
    times: parsedTimes,
    levels: parsedLevels,
    timezone: json.timezone ?? 'UTC',
    latitude: json.latitude ?? lat,
    longitude: json.longitude ?? lon,
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * The tide model only covers sea cells; requests over land or narrow
 * estuaries return all-null series. Search outward in rings for the nearest
 * point that has data. Results are cached in localStorage.
 */
async function findNearestSeaCell(
  lat: number,
  lon: number,
  probeDate: string,
): Promise<{ latitude: number; longitude: number } | null> {
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  try {
    const cached = localStorage.getItem(TIDE_SOURCE_CACHE_KEY);
    if (cached) {
      const map = JSON.parse(cached) as Record<string, { latitude: number; longitude: number }>;
      const hit = map[cacheKey];
      if (hit) return hit;
    }
  } catch {
    // ignore cache problems
  }

  const rings = [0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9, 1.2, 1.5];
  const directions = 12;
  for (const radiusDeg of rings) {
    // Latitude degrees are ~111 km; longitude degrees shrink with cos(lat).
    const dLat = radiusDeg;
    const dLon = radiusDeg / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    for (let k = 0; k < directions; k++) {
      const angle = (2 * Math.PI * k) / directions;
      const probeLat = lat + dLat * Math.sin(angle);
      const probeLon = lon + dLon * Math.cos(angle);
      if (probeLat < -89 || probeLat > 89) continue;
      const json = await requestSeaLevels(
        probeLat,
        probeLon,
        probeDate,
        // A 3-day window so the probe has enough samples to parse.
        isoAddDays(probeDate, 2),
      );
      if (json && parseSeries(json, probeLat, probeLon)) {
        const found = { latitude: json.latitude ?? probeLat, longitude: json.longitude ?? probeLon };
        try {
          const cached = localStorage.getItem(TIDE_SOURCE_CACHE_KEY);
          const map = cached ? (JSON.parse(cached) as Record<string, unknown>) : {};
          map[cacheKey] = found;
          localStorage.setItem(TIDE_SOURCE_CACHE_KEY, JSON.stringify(map));
        } catch {
          // ignore cache problems
        }
        return found;
      }
    }
  }
  return null;
}

/** Clamp a date into the range the API actually serves for sea level. */
function clampProbeDate(dateStr: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (dateStr < MARINE_DATA_MIN_DATE) return MARINE_DATA_MIN_DATE;
  if (dateStr > today) return today;
  return dateStr;
}

function isoAddDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Fetch hourly sea levels from the Open-Meteo Marine Weather API
 * (CC BY 4.0). `startDate`/`endDate` are ISO dates (yyyy-mm-dd) in the
 * location's local time. The sea level archive starts 2025-11-08 and the
 * forecast extends ~15 days ahead of today.
 *
 * If the requested point has no tide model cell (land or narrow estuary),
 * the nearest sea cell is used and reported via `sourceLatitude` etc.
 */
export async function fetchMarineTides(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
): Promise<MarineTideSeries> {
  const json = await requestSeaLevels(lat, lon, startDate, endDate);
  if (!json) {
    throw new Error('Marine API request failed. Check your connection and try again.');
  }
  const parsed = parseSeries(json, lat, lon);
  if (parsed) {
    return parsed;
  }

  // No (or too little) data at the requested point: find the nearest sea cell.
  const probeDate = clampProbeDate(startDate >= MARINE_DATA_MIN_DATE ? startDate : MARINE_DATA_MIN_DATE);
  const sea = await findNearestSeaCell(lat, lon, probeDate);
  if (!sea) {
    throw new Error(
      'No tide model data near this point. The tide model covers sea areas only; try a point closer to the coast.',
    );
  }
  const seaJson = await requestSeaLevels(sea.latitude, sea.longitude, startDate, endDate);
  if (!seaJson) {
    throw new Error('Marine API request failed. Check your connection and try again.');
  }
  const seaParsed = parseSeries(seaJson, sea.latitude, sea.longitude);
  if (!seaParsed) {
    throw new Error('Not enough sea level data in the selected window.');
  }
  return {
    ...seaParsed,
    sourceLatitude: sea.latitude,
    sourceLongitude: sea.longitude,
    sourceDistanceKm: haversineKm(lat, lon, sea.latitude, sea.longitude),
  };
}

/**
 * Derive the normal tide curve by least-squares fitting of the main tidal
 * constituents to the hourly series. This makes the "normal" tide a smooth
 * continuous curve over the whole window, so an abnormal level can be
 * expressed relative to it without worrying about datum mismatches.
 */
export function fitNormalTide(series: MarineTideSeries): TideFit {
  const fit = fitHarmonics(series.times, series.levels);
  if (!fit) {
    throw new Error(
      'Could not derive a normal tide curve from the data (the sea level series may be incomplete). Try a different date or area.',
    );
  }
  // Approximate normal high/low by sampling the fitted curve.
  let normalHigh = -Infinity;
  let normalLow = Infinity;
  const t0 = series.times[0].getTime();
  const t1 = series.times[series.times.length - 1].getTime();
  const stepMs = 15 * 60 * 1000;
  for (let t = t0; t <= t1; t += stepMs) {
    const v = fit.evaluate(new Date(t));
    if (v > normalHigh) normalHigh = v;
    if (v < normalLow) normalLow = v;
  }
  return { ...fit, normalHigh, normalLow, samples: series.levels.length };
}

// --- harmonic fitting -----------------------------------------------------

interface Constituent {
  name: string;
  /** Angular speed in degrees per hour. */
  speed: number;
}

const CONSTITUENTS: Constituent[] = [
  { name: 'Mf', speed: 1.0971121 }, // lunar fortnightly (spring/neap envelope)
  { name: 'Mm', speed: 0.5443747 }, // lunar monthly
  { name: 'S2', speed: 30.0 },
  { name: 'M2', speed: 28.9841042 }, // principal lunar semidiurnal
  { name: 'N2', speed: 28.4397295 }, // larger lunar elliptic semidiurnal
  { name: 'K1', speed: 15.0410686 },
  { name: 'O1', speed: 13.9430356 },
  { name: 'Q1', speed: 13.3986609 },
  { name: 'M4', speed: 57.9682084 }, // shallow-water overtide
];

const REF_EPOCH = Date.UTC(2000, 0, 1, 0, 0, 0);
const DEG2RAD = Math.PI / 180;

function basisRow(hours: number): number[] {
  const row: number[] = [1];
  for (const c of CONSTITUENTS) {
    const w = c.speed * DEG2RAD * hours;
    row.push(Math.cos(w), Math.sin(w));
  }
  return row;
}

/** Least-squares fit; returns null when the system cannot be solved. */
function fitHarmonics(times: Date[], levels: number[]): Omit<TideFit, 'normalHigh' | 'normalLow' | 'samples'> | null {
  const n = CONSTITUENTS.length * 2 + 1;
  const m = times.length;
  if (m < n * 2) return null;

  // Normal equations: (A^T A) x = A^T y, with a tiny ridge for stability.
  const ata: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const aty: number[] = new Array(n).fill(0);
  const rows: number[][] = new Array(m);
  for (let i = 0; i < m; i++) {
    const hours = (times[i].getTime() - REF_EPOCH) / 3_600_000;
    const row = basisRow(hours);
    rows[i] = row;
    for (let a = 0; a < n; a++) {
      aty[a] += row[a] * levels[i];
      for (let b = a; b < n; b++) {
        ata[a][b] += row[a] * row[b];
      }
    }
  }
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < a; b++) ata[a][b] = ata[b][a];
    ata[a][a] += 1e-9;
  }

  const coeffs = solveLinearSystem(ata, aty);
  if (!coeffs) return null;

  const evaluate = (t: Date): number => {
    const hours = (t.getTime() - REF_EPOCH) / 3_600_000;
    const row = basisRow(hours);
    let v = 0;
    for (let a = 0; a < n; a++) v += coeffs[a] * row[a];
    return v;
  };

  // RMS residual.
  let sse = 0;
  for (let i = 0; i < m; i++) {
    const row = rows[i];
    let pred = 0;
    for (let a = 0; a < n; a++) pred += coeffs[a] * row[a];
    sse += (pred - levels[i]) ** 2;
  }
  const rms = Math.sqrt(sse / m);
  if (!Number.isFinite(rms)) return null;

  return { evaluate, rms };
}

/** Gaussian elimination with partial pivoting. */
function solveLinearSystem(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const aug = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) return null;
    if (pivot !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivot];
      aug[pivot] = tmp;
    }
    const pv = aug[col][col];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col] / pv;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        aug[r][c] -= factor * aug[col][c];
      }
    }
  }
  const x = new Array(n);
  for (let i = 0; i < n; i++) x[i] = aug[i][n] / aug[i][i];
  return x.every(Number.isFinite) ? x : null;
}