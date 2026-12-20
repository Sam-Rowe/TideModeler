export const MARINE_API = 'https://marine-api.open-meteo.com/v1/marine';
export const ELEVATION_API = 'https://api.open-meteo.com/v1/elevation';
export const NOMINATIM_API = 'https://nominatim.openstreetmap.org/search';

/**
 * Earliest date with sea level (tide) data from the marine API.
 * Verified against the live API on 2026-12-20: the sea_level_height_msl
 * archive starts 2025-11-08 (other marine variables go back to 1940, but
 * sea level does not).
 */
export const MARINE_DATA_MIN_DATE = '2025-11-08';
/** Forecast horizon offered by the marine API (days ahead of today). */
export const MARINE_FORECAST_DAYS = 15;

/** Half-width (days) of the window used to derive the normal tide curve. */
export const NORMAL_TIDE_WINDOW_DAYS = 15;

/** Elevation grid: target spacing in metres, clamped to this range. */
export const GRID_SPACING_MIN_M = 150;
export const GRID_SPACING_MAX_M = 250;
/** Hard cap on grid dimension (cells per side). */
export const GRID_MAX_DIM = 110;
/** Max coordinates per Elevation API request (free tier limit). */
export const ELEVATION_BATCH_SIZE = 100;

/** localStorage cache for elevation samples. */
export const ELEVATION_CACHE_KEY = 'tidemodeler.elevation.v1';
export const ELEVATION_CACHE_MAX_ENTRIES = 20000;

/** localStorage cache mapping a requested point to its nearest tide-model sea cell. */
export const TIDE_SOURCE_CACHE_KEY = 'tidemodeler.tidesource.v1';

/** Timeline playback speed: simulated minutes per real second. */
export const PLAYBACK_MINUTES_PER_SECOND = 30;

/** Metres per degree of latitude (approximate, good enough for gridding). */
export const M_PER_DEG_LAT = 111320;