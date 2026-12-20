import type { ElevationGrid, FloodStep } from '../types';

/**
 * Bathtub ("flat water surface") flood classification.
 *
 * For a given moment, the sea sits at a flat level `waterLevel`
 * (= normal tide + abnormal anomaly + storm surge). Every grid cell whose
 * ground elevation is below that level is underwater. Cells that would be
 * dry under the normal tide but are underwater now are "newly flooded";
 * cells that are normally underwater but exposed by a negative anomaly are
 * "revealed land".
 *
 * Elevation source caveat (see the About page): the Open-Meteo Elevation
 * API resamples the Copernicus GLO-90 digital surface model, and over open
 * water it returns the water surface (0.0 m MSL), not the seabed. That
 * value is NOT a terrain elevation, so it must never be read as
 * "revealed land" at negative anomalies. Cells at exactly 0.0 m are
 * therefore classified as:
 *
 *  - 'flooded' when the scenario sea level is above the water surface
 *    (certainly submerged; the depth shown is a lower bound because the
 *    seabed is unsurveyed), or
 *  - 'unsurveyed' otherwise — we honestly cannot say whether ground would
 *    be revealed without seabed data.
 *
 * Genuinely negative elevations (real below-MSL ground, e.g. reclaimed
 * land) are kept as real terrain and classified like any other land cell.
 *
 * This is deliberately simple: no hydrodynamic flow, no defences, no
 * rivers or rainfall. See the About page for the full list of assumptions.
 */
export function classifyStep(
  grid: ElevationGrid,
  time: Date,
  waterLevel: number,
  normalLevel: number,
): FloodStep {
  const states: FloodStep['states'] = new Array(grid.cells.length);
  const depth: number[] = new Array(grid.cells.length).fill(0);
  const exposure: number[] = new Array(grid.cells.length).fill(0);
  let floodedArea = 0;
  let newlyFloodedArea = 0;
  let exposedArea = 0;
  let unsurveyedArea = 0;

  for (let i = 0; i < grid.cells.length; i++) {
    const e = grid.cells[i].elevation;
    if (e === 0) {
      // Open-water surface cell from the DEM: seabed unknown.
      if (waterLevel > e) {
        states[i] = 'flooded';
        // Lower-bound depth: the true seabed lies at or below 0 m.
        depth[i] = waterLevel - e;
        floodedArea += grid.cellAreaM2;
      } else {
        states[i] = 'unsurveyed';
        unsurveyedArea += grid.cellAreaM2;
      }
      continue;
    }
    if (e < waterLevel) {
      states[i] = 'flooded';
      const d = waterLevel - e;
      depth[i] = d;
      floodedArea += grid.cellAreaM2;
      if (e >= normalLevel) newlyFloodedArea += grid.cellAreaM2;
    } else if (e < normalLevel) {
      states[i] = 'exposed';
      exposure[i] = normalLevel - e;
      exposedArea += grid.cellAreaM2;
    } else {
      states[i] = 'normal';
    }
  }

  return {
    time,
    waterLevel,
    normalLevel,
    states,
    depth,
    exposure,
    floodedAreaM2: floodedArea,
    newlyFloodedAreaM2: newlyFloodedArea,
    exposedAreaM2: exposedArea,
    unsurveyedAreaM2: unsurveyedArea,
  };
}

/** Format an area in square metres as km² or ha for readability. */
export function formatArea(m2: number): string {
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`;
  if (m2 >= 10_000) return `${(m2 / 10_000).toFixed(1)} ha`;
  return `${Math.round(m2).toLocaleString()} m²`;
}