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

  for (let i = 0; i < grid.cells.length; i++) {
    const e = grid.cells[i].elevation;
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
  };
}

/** Format an area in square metres as km² or ha for readability. */
export function formatArea(m2: number): string {
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toFixed(2)} km²`;
  if (m2 >= 10_000) return `${(m2 / 10_000).toFixed(1)} ha`;
  return `${Math.round(m2).toLocaleString()} m²`;
}