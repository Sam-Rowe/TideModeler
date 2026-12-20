import {
  ELEVATION_API,
  ELEVATION_BATCH_SIZE,
  GRID_MAX_DIM,
  GRID_SPACING_MAX_M,
  GRID_SPACING_MIN_M,
  M_PER_DEG_LAT,
} from '../config';
import { cacheGet, cacheSetMany } from '../lib/cache';
import type { Bbox, ElevationGrid, GridCell } from '../types';

export interface GridPlan {
  rows: number;
  cols: number;
  spacingM: number;
  dLat: number;
  dLon: number;
  pointCount: number;
}

/**
 * Plan an elevation grid over a bounding box. Spacing is chosen so the grid
 * stays between GRID_SPACING_MIN_M and GRID_SPACING_MAX_M while fitting
 * within GRID_MAX_DIM cells per side. Returns null when the area is too
 * large for the free-tier Elevation API.
 */
export function planGrid(bbox: Bbox): GridPlan | null {
  const [south, west, north, east] = bbox;
  const midLat = (south + north) / 2;
  const heightM = (north - south) * M_PER_DEG_LAT;
  const widthM = (east - west) * M_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180);
  if (heightM <= 0 || widthM <= 0) return null;

  const spacingM = Math.min(
    GRID_SPACING_MAX_M,
    Math.max(GRID_SPACING_MIN_M, Math.max(heightM, widthM) / GRID_MAX_DIM),
  );
  const cols = Math.max(2, Math.round(widthM / spacingM) + 1);
  const rows = Math.max(2, Math.round(heightM / spacingM) + 1);
  if (rows > GRID_MAX_DIM || cols > GRID_MAX_DIM) return null;

  const dLat = spacingM / M_PER_DEG_LAT;
  const dLon = spacingM / (M_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180));
  return { rows, cols, spacingM, dLat, dLon, pointCount: rows * cols };
}

/** Human-readable reason an area cannot be gridded (null when it can). */
export function gridLimitReason(bbox: Bbox): string | null {
  if (planGrid(bbox)) return null;
  const [south, west, north, east] = bbox;
  const midLat = (south + north) / 2;
  const heightKm = ((north - south) * M_PER_DEG_LAT) / 1000;
  const widthKm = ((east - west) * M_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180)) / 1000;
  const maxKm = (GRID_SPACING_MIN_M * GRID_MAX_DIM) / 1000;
  return (
    `The selected area (~${heightKm.toFixed(1)} × ${widthKm.toFixed(1)} km) is too large. ` +
    `Please choose an area up to about ${maxKm.toFixed(0)} × ${maxKm.toFixed(0)} km so the ` +
    `free elevation API stays within its limits.`
  );
}

/** Fetch with retry + exponential backoff (the free API rate-limits bursts). */
async function fetchWithRetry(url: string, maxAttempts = 8): Promise<Response> {
  let delayMs = 2000;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok || (res.status < 429 && res.status >= 400) || attempt === maxAttempts) {
      return res;
    }
    await new Promise((r) => setTimeout(r, delayMs));
    delayMs = Math.min(delayMs * 2, 45000);
  }
}

/**
 * Fetch terrain elevations for the grid, batched (100 points per request)
 * and cached in localStorage. Elevation is metres above mean sea level;
 * negative values are ground below sea level.
 */
export async function fetchElevationGrid(bbox: Bbox, onProgress?: (done: number, total: number) => void): Promise<ElevationGrid> {
  const plan = planGrid(bbox);
  if (!plan) {
    throw new Error(gridLimitReason(bbox) ?? 'Area is too large to grid.');
  }
  const [south, west] = bbox;
  const { rows, cols, dLat, dLon } = plan;

  // Coordinate keys for cache lookups (4 decimals ≈ 11 m precision).
  const lats: number[] = new Array(rows);
  const lons: number[] = new Array(cols);
  for (let r = 0; r < rows; r++) lats[r] = south + r * dLat;
  for (let c = 0; c < cols; c++) lons[c] = west + c * dLon;

  const keys: string[] = new Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      keys[r * cols + c] = `${lats[r].toFixed(4)},${lons[c].toFixed(4)}`;
    }
  }

  const cached = cacheGet(keys);
  const elevations: (number | null)[] = keys.map((_, i) => cached[i] ?? null);

  // Batch the misses.
  const misses: number[] = [];
  for (let i = 0; i < elevations.length; i++) {
    if (elevations[i] == null) misses.push(i);
  }
  let done = elevations.length - misses.length;
  onProgress?.(done, elevations.length);

  for (let start = 0; start < misses.length; start += ELEVATION_BATCH_SIZE) {
    const batch = misses.slice(start, start + ELEVATION_BATCH_SIZE);
    const latParam = batch.map((i) => keys[i].split(',')[0]).join(',');
    const lonParam = batch.map((i) => keys[i].split(',')[1]).join(',');
    const params = new URLSearchParams({ latitude: latParam, longitude: lonParam });
    const res = await fetchWithRetry(`${ELEVATION_API}?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`Elevation API request failed (HTTP ${res.status}). Please try again.`);
    }
    const json = (await res.json()) as { elevation?: (number | null)[]; error?: boolean; reason?: string };
    if (json.error || !json.elevation) {
      throw new Error(json.reason ?? 'Elevation API error. Please try again.');
    }
    const fetched: Record<string, number> = {};
    batch.forEach((idx, j) => {
      const v = json.elevation?.[j];
      if (v != null && Number.isFinite(v)) {
        elevations[idx] = v;
        fetched[keys[idx]] = v;
      }
    });
    if (Object.keys(fetched).length > 0) cacheSetMany(fetched);
    done += batch.length;
    onProgress?.(Math.min(done, elevations.length), elevations.length);
  }

  const cells: GridCell[] = [];
  for (let i = 0; i < elevations.length; i++) {
    const v = elevations[i];
    if (v == null) continue;
    cells.push({ row: Math.floor(i / cols), col: i % cols, elevation: v });
  }
  if (cells.length < elevations.length * 0.5) {
    throw new Error('The elevation API returned too few values for this area. Please try again.');
  }

  const midLat = south + ((rows - 1) * dLat) / 2;
  const cellAreaM2 = dLat * M_PER_DEG_LAT * (dLon * M_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180));

  return {
    cells,
    south,
    west,
    dLat,
    dLon,
    rows,
    cols,
    cellAreaM2,
  };
}