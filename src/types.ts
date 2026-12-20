/** One fitted normal tide curve for a location and date window. */
export interface TideFit {
  /** Evaluate the fitted normal sea level (m, MSL) at a Date. */
  evaluate: (t: Date) => number;
  /** RMS residual of the fit against the source hourly data (m). */
  rms: number;
  /** Approximate normal high-tide level over the window (m). */
  normalHigh: number;
  /** Approximate normal low-tide level over the window (m). */
  normalLow: number;
  /** Number of hourly samples the fit was derived from. */
  samples: number;
}

/** A rectangular geographic area in [south, west, north, east] degrees. */
export type Bbox = [number, number, number, number];

/** One sample of the elevation grid over the selected bounding box. */
export interface GridCell {
  /** 0-based row (south to north). */
  row: number;
  /** 0-based column (west to east). */
  col: number;
  /** Ground elevation in metres above MSL (can be negative). */
  elevation: number;
}

export interface ElevationGrid {
  cells: GridCell[];
  /** South-west corner of the grid. */
  south: number;
  west: number;
  /** Cell size in degrees. */
  dLat: number;
  dLon: number;
  rows: number;
  cols: number;
  /** Approximate area of one cell in square metres. */
  cellAreaM2: number;
}

export type CellState = 'normal' | 'flooded' | 'exposed' | 'unsurveyed';

/** Per-cell classification for one moment in time. */
export interface FloodStep {
  /** Time of this step. */
  time: Date;
  /** Sea level used (normal + anomaly + surge), m MSL. */
  waterLevel: number;
  /** Normal (unaffected) sea level at this time, m MSL. */
  normalLevel: number;
  states: CellState[];
  /** Depth below the water surface per cell (m); 0 for non-flooded. */
  depth: number[];
  /** How far above the current water level exposed ground sits (m). */
  exposure: number[];
  floodedAreaM2: number;
  newlyFloodedAreaM2: number;
  exposedAreaM2: number;
  /**
   * Area of open-water cells whose seabed is unsurveyed: at negative
   * anomalies we cannot tell whether ground would be revealed, so these
   * cells are excluded from the exposed-land figure instead of being
   * guessed from the DEM water-surface value.
   */
  unsurveyedAreaM2: number;
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  center: [number, number];
  zoom: number;
  /** [south, west, north, east] bounding box in degrees. */
  bbox: Bbox;
}

export interface SurgePreset {
  id: string;
  name: string;
  /** Typical surge magnitude in metres, fills the surge slider. */
  metres: number;
  note: string;
}