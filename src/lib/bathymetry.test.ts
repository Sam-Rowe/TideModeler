import { describe, expect, it } from 'vitest';
import { classifyStep } from './bathymetry';
import type { ElevationGrid } from '../types';

/** Build a one-row grid from elevations; each cell is 10 000 m². */
function makeGrid(elevations: number[]): ElevationGrid {
  return {
    cells: elevations.map((elevation, col) => ({ row: 0, col, elevation })),
    south: 0,
    west: 0,
    dLat: 0.001,
    dLon: 0.001,
    rows: 1,
    cols: elevations.length,
    cellAreaM2: 10_000,
  };
}

const t = new Date('2026-06-15T12:00:00');

describe('classifyStep', () => {
  it('reports no difference at zero offset (water level = normal level)', () => {
    const grid = makeGrid([1.0, 2.0, 5.0, 0.0]);
    const step = classifyStep(grid, t, 1.5, 1.5);
    expect(step.newlyFloodedAreaM2).toBe(0);
    expect(step.exposedAreaM2).toBe(0);
    // Cells at or above the water level are normal; the water-surface cell
    // is certainly submerged when the sea stands above 0 m.
    expect(step.states[1]).toBe('normal');
    expect(step.states[2]).toBe('normal');
    expect(step.states[0]).toBe('flooded');
    expect(step.states[3]).toBe('flooded');
  });

  it('marks land between the normal and abnormal levels as newly flooded', () => {
    const grid = makeGrid([0.5, 2.0, 5.0]);
    const step = classifyStep(grid, t, 3.0, 1.0);
    expect(step.states[0]).toBe('flooded'); // below normal: not "newly"
    expect(step.states[1]).toBe('flooded');
    expect(step.states[2]).toBe('normal');
    expect(step.newlyFloodedAreaM2).toBe(10_000); // only the 2.0 m cell
    expect(step.depth[1]).toBeCloseTo(1.0);
  });

  it('shows exposure only for real below-MSL ground', () => {
    const grid = makeGrid([-1.0, 2.0]);
    const step = classifyStep(grid, t, -1.5, 0.8);
    expect(step.states[0]).toBe('exposed');
    expect(step.exposure[0]).toBeCloseTo(1.8);
    expect(step.states[1]).toBe('normal');
    expect(step.exposedAreaM2).toBe(10_000);
  });

  it('does not fabricate seabed exposure from DEM water-surface zeros', () => {
    const grid = makeGrid([0.0, 2.0]);
    const step = classifyStep(grid, t, -1.5, 0.8);
    expect(step.states[0]).toBe('unsurveyed');
    expect(step.exposedAreaM2).toBe(0);
    expect(step.unsurveyedAreaM2).toBe(10_000);
  });

  it('submerges unsurveyed water at positive anomalies with a lower-bound depth', () => {
    const grid = makeGrid([0.0, 2.0]);
    const step = classifyStep(grid, t, 2.8, 0.8);
    expect(step.states[0]).toBe('flooded');
    expect(step.depth[0]).toBeCloseTo(2.8);
    // The water-surface cell is not counted as "newly flooded" land.
    expect(step.newlyFloodedAreaM2).toBe(10_000); // only the 2.0 m cell
    expect(step.unsurveyedAreaM2).toBe(0);
  });
});