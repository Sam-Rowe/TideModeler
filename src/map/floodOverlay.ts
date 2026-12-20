import L from 'leaflet';
import type { ElevationGrid, FloodStep } from '../types';

/**
 * Canvas overlay that paints the flooded / revealed grid cells on top of
 * the base map. Redrawn on every map move and whenever new data is set.
 */
export class FloodOverlay extends L.Layer {
  private canvas: HTMLCanvasElement | null = null;
  private grid: ElevationGrid | null = null;
  private step: FloodStep | null = null;
  private rafPending = false;
  private boundMap: L.Map | null = null;
  private moveHandler?: L.LeafletEventHandlerFn;

  override onAdd(map: L.Map): this {
    this.canvas = L.DomUtil.create('canvas', 'tidemodeler-flood-canvas') as HTMLCanvasElement;
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '450';
    map.getContainer().appendChild(this.canvas);

    this.boundMap = map;
    this.moveHandler = () => this.scheduleRedraw();
    map.on('move zoomanim zoom viewreset resize moveend', this.moveHandler);
    this.scheduleRedraw();
    return this;
  }

  override onRemove(): this {
    if (this.canvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
    this.canvas = null;
    if (this.boundMap && this.moveHandler) {
      this.boundMap.off('move zoomanim zoom viewreset resize moveend', this.moveHandler);
    }
    this.boundMap = null;
    return this;
  }

  setData(grid: ElevationGrid | null, step: FloodStep | null): void {
    this.grid = grid;
    this.step = step;
    this.scheduleRedraw();
  }

  private scheduleRedraw(): void {
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.redraw();
    });
  }

  private redraw(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const map = this._map;
    if (!map) return;

    const size = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== size.x * dpr || canvas.height !== size.y * dpr) {
      canvas.width = size.x * dpr;
      canvas.height = size.y * dpr;
      canvas.style.width = `${size.x}px`;
      canvas.style.height = `${size.y}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.x, size.y);

    const grid = this.grid;
    const step = this.step;
    if (!grid || !step) return;

    const { south, west, dLat, dLon, cells } = grid;
    for (let i = 0; i < cells.length; i++) {
      const state = step.states[i];
      if (state === 'normal') continue;
      const cell = cells[i];
      const nw = map.latLngToContainerPoint([south + (cell.row + 1) * dLat, west + cell.col * dLon]);
      const se = map.latLngToContainerPoint([south + cell.row * dLat, west + (cell.col + 1) * dLon]);
      const w = se.x - nw.x + 0.75;
      const h = nw.y - se.y + 0.75;
      if (state === 'flooded') {
        ctx.fillStyle = floodColor(step.depth[i]);
      } else if (state === 'exposed') {
        ctx.fillStyle = exposedColor(step.exposure[i]);
      } else {
        // 'unsurveyed': open water with no seabed data — neutral hatching
        // so it is never mistaken for modelled ground.
        ctx.fillStyle = UNSURVEYED_COLOR;
      }
      ctx.fillRect(nw.x, se.y, w, h);
    }

    // Outline of the modelled area.
    const nwCorner = map.latLngToContainerPoint([south, west]);
    const seCorner = map.latLngToContainerPoint([south + grid.rows * dLat, west + grid.cols * dLon]);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(nwCorner.x, seCorner.y, seCorner.x - nwCorner.x, nwCorner.y - seCorner.y);
    ctx.setLineDash([]);
  }
}

/** Neutral fill for open-water cells with no seabed data. */
const UNSURVEYED_COLOR = 'rgba(100, 116, 139, 0.35)';

/** Shallow → deep blue scale for flood depth (0 → 5+ m). */
function floodColor(depthM: number): string {
  const t = Math.min(1, Math.max(0, depthM / 5));
  const from = [168, 214, 240];
  const to = [8, 48, 107];
  const r = Math.round(from[0] + (to[0] - from[0]) * t);
  const g = Math.round(from[1] + (to[1] - from[1]) * t);
  const b = Math.round(from[2] + (to[2] - from[2]) * t);
  return `rgba(${r}, ${g}, ${b}, 0.78)`;
}

/** Revealed-ground scale for exposure depth (0 → 3+ m). */
function exposedColor(exposureM: number): string {
  const t = Math.min(1, Math.max(0, exposureM / 3));
  const from = [235, 205, 150];
  const to = [140, 82, 32];
  const r = Math.round(from[0] + (to[0] - from[0]) * t);
  const g = Math.round(from[1] + (to[1] - from[1]) * t);
  const b = Math.round(from[2] + (to[2] - from[2]) * t);
  return `rgba(${r}, ${g}, ${b}, 0.7)`;
}

/** CSS gradient strings for the legend (kept in sync with the colours above). */
export const LEGEND = {
  floodGradient: 'linear-gradient(to right, rgb(168,214,240), rgb(8,48,107))',
  exposedGradient: 'linear-gradient(to right, rgb(235,205,150), rgb(140,82,32))',
  unsurveyedGradient: 'rgba(100, 116, 139, 0.35)',
};