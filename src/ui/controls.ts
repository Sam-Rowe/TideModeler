import {
  MARINE_DATA_MIN_DATE,
  MARINE_FORECAST_DAYS,
  NORMAL_TIDE_WINDOW_DAYS,
  PLAYBACK_MINUTES_PER_SECOND,
} from '../config';
import { fetchMarineTides, fitNormalTide } from '../api/marine';
import { fetchElevationGrid, gridLimitReason } from '../api/elevation';
import { searchPlaces } from '../api/geocode';
import { classifyStep, formatArea } from '../lib/bathymetry';
import { LEGEND } from '../map/floodOverlay';
import type { MapHandles } from '../map/mapView';
import { PRESETS, SURGE_PRESETS } from './presets';
import type { Bbox, ElevationGrid, FloodStep, Preset, SurgePreset, TideFit } from '../types';

interface AppState {
  bbox: Bbox | null;
  dateStr: string;
  anomalyM: number;
  surgeM: number;
  fit: TideFit | null;
  grid: ElevationGrid | null;
  /** Note shown when tide data came from a nearest sea cell, not the area centre. */
  tideSourceNote: string | null;
  minuteOfDay: number;
  playing: boolean;
  busy: boolean;
}

const state: AppState = {
  bbox: null,
  dateStr: todayISO(),
  anomalyM: 0,
  surgeM: 0,
  fit: null,
  grid: null,
  tideSourceNote: null,
  minuteOfDay: 12 * 60,
  playing: false,
  busy: false,
};

let handles: MapHandles;
let playRaf = 0;
let lastPlayTs = 0;
let recomputeSeq = 0;

// Sidebar elements (assigned in buildSidebar).
let presetSelect: HTMLSelectElement;
let presetBlurb: HTMLElement;
let searchInput: HTMLInputElement;
let searchBtn: HTMLButtonElement;
let searchResults: HTMLElement;
let drawBtn: HTMLButtonElement;
let dateInput: HTMLInputElement;
let anomalySlider: HTMLInputElement;
let anomalyReadout: HTMLElement;
let surgeSelect: HTMLSelectElement;
let surgeSlider: HTMLInputElement;
let surgeReadout: HTMLElement;
let surgeNote: HTMLElement;
let playBtn: HTMLButtonElement;
let timeReadout: HTMLElement;
let timelineSlider: HTMLInputElement;
let statsEl: HTMLElement;
let legendEl: HTMLElement;
let statusEl: HTMLElement;

export function initControls(mapHandles: MapHandles): void {
  handles = mapHandles;
  buildSidebar();
  wireEvents();
  // Default scenario: Thames Barrier preset.
  applyPreset(PRESETS[0]);
}

// --- sidebar construction --------------------------------------------------

function buildSidebar(): void {
  const sidebar = document.getElementById('sidebar')!;
  sidebar.innerHTML = `
    <section class="panel">
      <h2>1 · Area</h2>
      <label class="field">
        <span>Demo area</span>
        <select id="preset-select">
          ${PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}
          <option value="custom" disabled hidden>Custom area</option>
        </select>
      </label>
      <p class="hint" id="preset-blurb"></p>
      <div class="row">
        <input type="text" id="search-input" placeholder="Search a place…" />
        <button id="search-btn" type="button">Search</button>
      </div>
      <div id="search-results" class="results"></div>
      <button id="draw-btn" type="button" class="secondary">✏️ Draw an area on the map</button>
      <p class="hint">Or drag on the map with “Draw an area” to pick any bounding box (max ~16 × 16 km).</p>
    </section>

    <section class="panel">
      <h2>2 · Date</h2>
      <label class="field">
        <span>Scenario date</span>
        <input type="date" id="date-input" />
      </label>
      <p class="hint" id="date-range-hint"></p>
    </section>

    <section class="panel">
      <h2>3 · Abnormal tide</h2>
      <label class="field">
        <span>Offset from the normal tide: <strong id="anomaly-readout">+0.0 m</strong></span>
        <input type="range" id="anomaly-slider" min="-6" max="6" step="0.1" value="0" />
      </label>
      <div class="row quick">
        <button type="button" data-anomaly="-2">−2 m</button>
        <button type="button" data-anomaly="2">+2 m</button>
        <button type="button" data-anomaly="6">+6 m</button>
        <button type="button" data-anomaly="0">Reset</button>
      </div>
      <p class="hint">Adds (or removes) this height from every tide level on the chosen date.
      The tool is aimed at abnormal <em>high</em> tides; negative offsets are indicative only.</p>
    </section>

    <section class="panel">
      <h2>4 · Storm surge / phenomenon</h2>
      <label class="field">
        <span>Known phenomenon</span>
        <select id="surge-select">
          ${SURGE_PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}
          <option value="custom-surge" hidden>Custom</option>
        </select>
      </label>
      <label class="field">
        <span>Surge height: <strong id="surge-readout">0.0 m</strong></span>
        <input type="range" id="surge-slider" min="0" max="8" step="0.1" value="0" />
      </label>
      <p class="hint" id="surge-note"></p>
    </section>

    <section class="panel">
      <h2>5 · Timeline</h2>
      <div class="row">
        <button id="play-btn" type="button">▶ Play</button>
        <span id="time-readout" class="time-readout">12:00</span>
      </div>
      <input type="range" id="timeline-slider" min="0" max="1439" step="1" value="720" />
      <p class="hint">Scrub through the day; the water surface animates with the tide.</p>
    </section>

    <section class="panel">
      <h2>6 · Results</h2>
      <div id="stats" class="stats">
        <p class="hint">Choose an area to model.</p>
      </div>
      <div id="legend" class="legend hidden">
        <div class="legend-row"><span class="swatch" style="background:${LEGEND.floodGradient}"></span> Flooded (colour = depth)</div>
        <div class="legend-row"><span class="swatch" style="background:${LEGEND.exposedGradient}"></span> Revealed land (negative anomaly)</div>
        <div class="legend-row"><span class="swatch" style="background:${LEGEND.unsurveyedGradient}"></span> Unsurveyed water (no seabed data)</div>
      </div>
    </section>

    <div id="status" class="status hidden"></div>
  `;

  presetSelect = byId('preset-select');
  presetBlurb = byId('preset-blurb');
  searchInput = byId('search-input');
  searchBtn = byId('search-btn');
  searchResults = byId('search-results');
  drawBtn = byId('draw-btn');
  dateInput = byId('date-input');
  anomalySlider = byId('anomaly-slider');
  anomalyReadout = byId('anomaly-readout');
  surgeSelect = byId('surge-select');
  surgeSlider = byId('surge-slider');
  surgeReadout = byId('surge-readout');
  surgeNote = byId('surge-note');
  playBtn = byId('play-btn');
  timeReadout = byId('time-readout');
  timelineSlider = byId('timeline-slider');
  statsEl = byId('stats');
  legendEl = byId('legend');
  statusEl = byId('status');

  const maxDate = isoAddDays(new Date(), MARINE_FORECAST_DAYS);
  dateInput.min = MARINE_DATA_MIN_DATE;
  dateInput.max = maxDate;
  if (state.dateStr > maxDate) state.dateStr = maxDate;
  dateInput.value = state.dateStr;
  byId('date-range-hint').textContent = `Sea level data is available from ${MARINE_DATA_MIN_DATE} up to ${maxDate} (forecast horizon). The normal tide is derived from a ±${NORMAL_TIDE_WINDOW_DAYS}-day window around the chosen date.`;
  updateSurgeNote(SURGE_PRESETS[0]);
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function wireEvents(): void {
  presetSelect.addEventListener('change', () => {
    const preset = PRESETS.find((p) => p.id === presetSelect.value);
    if (preset) applyPreset(preset);
  });

  searchBtn.addEventListener('click', () => void runSearch());
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void runSearch();
  });

  drawBtn.addEventListener('click', () => {
    const on = drawBtn.classList.toggle('active');
    drawBtn.textContent = on
      ? '✏️ Drawing… drag on the map (Esc cancels)'
      : '✏️ Draw an area on the map';
    handles.setDrawMode(on);
  });
  handles.onBboxDrawn((bbox) => {
    drawBtn.classList.remove('active');
    drawBtn.textContent = '✏️ Draw an area on the map';
    presetSelect.value = 'custom';
    setBbox(bbox, false);
  });

  dateInput.addEventListener('change', () => {
    if (!dateInput.value) return;
    state.dateStr = dateInput.value;
    void recompute();
  });

  anomalySlider.addEventListener('input', () => {
    state.anomalyM = parseFloat(anomalySlider.value);
    updateAnomalyReadout();
    updateScene();
  });
  document.querySelectorAll('[data-anomaly]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = parseFloat((btn as HTMLElement).dataset.anomaly!);
      state.anomalyM = v;
      anomalySlider.value = String(v);
      updateAnomalyReadout();
      updateScene();
    });
  });

  surgeSelect.addEventListener('change', () => {
    const preset = SURGE_PRESETS.find((p) => p.id === surgeSelect.value) ?? SURGE_PRESETS[0];
    state.surgeM = preset.metres;
    surgeSlider.value = String(preset.metres);
    updateSurgeReadout();
    updateSurgeNote(preset);
    updateScene();
  });
  surgeSlider.addEventListener('input', () => {
    state.surgeM = parseFloat(surgeSlider.value);
    surgeSelect.value = 'custom-surge';
    updateSurgeReadout();
    updateScene();
  });

  playBtn.addEventListener('click', togglePlay);
  timelineSlider.addEventListener('input', () => {
    state.minuteOfDay = parseInt(timelineSlider.value, 10);
    updateScene();
  });
}

// --- scenario actions ------------------------------------------------------

function applyPreset(preset: Preset): void {
  presetBlurb.textContent = preset.blurb;
  setBbox(preset.bbox, true);
}

function setBbox(bbox: Bbox, fitView: boolean): void {
  state.bbox = bbox;
  handles.setBbox(bbox, fitView);
  void recompute();
}

async function runSearch(): Promise<void> {
  const q = searchInput.value.trim();
  if (!q) return;
  setStatus('Searching…');
  try {
    const results = await searchPlaces(q);
    searchResults.innerHTML = '';
    if (results.length === 0) {
      setStatus(`No results for “${q}”.`);
      return;
    }
    clearStatus();
    for (const r of results) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-item';
      btn.textContent = r.name;
      btn.title = r.name;
      btn.addEventListener('click', () => {
        searchResults.innerHTML = '';
        // Use the place's own bounding box when provided, else a ~10 km box.
        const bbox: Bbox = r.boundingbox ?? [r.lat - 0.045, r.lon - 0.06, r.lat + 0.045, r.lon + 0.06];
        presetSelect.value = 'custom';
        setBbox(bbox, true);
      });
      searchResults.appendChild(btn);
    }
  } catch (err) {
    errMessage(err);
  }
}

async function recompute(): Promise<void> {
  if (!state.bbox) return;
  const seq = ++recomputeSeq;
  const limitReason = gridLimitReason(state.bbox);
  if (limitReason) {
    setStatusError(limitReason);
    state.fit = null;
    state.grid = null;
    handles.overlay.setData(null, null);
    renderStats();
    return;
  }

  state.busy = true;
  stopPlayback();
  try {
    const [south, west, north, east] = state.bbox;
    const centerLat = (south + north) / 2;
    const centerLon = (west + east) / 2;

    setStatus('Fetching normal tide data…');
    const start = isoAddDays(parseISODate(state.dateStr), -NORMAL_TIDE_WINDOW_DAYS);
    const end = isoAddDays(parseISODate(state.dateStr), NORMAL_TIDE_WINDOW_DAYS);
    const series = await fetchMarineTides(centerLat, centerLon, start, end);
    if (seq !== recomputeSeq) return;
    state.fit = fitNormalTide(series);
    state.tideSourceNote =
      series.sourceLatitude != null && series.sourceDistanceKm != null
        ? `Tide data from the nearest sea-model cell, ${series.sourceDistanceKm.toFixed(0)} km away (${series.sourceLatitude.toFixed(3)}, ${series.sourceLongitude!.toFixed(3)}).`
        : null;

    setStatus('Fetching terrain elevations…');
    const grid = await fetchElevationGrid(state.bbox, (done, total) => {
      if (seq === recomputeSeq) {
        setStatus(`Fetching terrain elevations… ${Math.round((done / total) * 100)}%`);
      }
    });
    if (seq !== recomputeSeq) return;
    state.grid = grid;
    clearStatus();
    updateScene();
  } catch (err) {
    if (seq !== recomputeSeq) return;
    state.fit = null;
    state.grid = null;
    state.tideSourceNote = null;
    handles.overlay.setData(null, null);
    errMessage(err);
    renderStats();
  } finally {
    if (seq === recomputeSeq) state.busy = false;
  }
}

/** Classify the grid at the current timeline position and refresh the UI. */
function updateScene(): void {
  const { fit, grid } = state;
  if (!fit || !grid) {
    handles.overlay.setData(null, null);
    renderStats();
    return;
  }
  const dayStart = parseISODate(state.dateStr);
  const time = new Date(dayStart.getTime() + state.minuteOfDay * 60_000);
  const normal = fit.evaluate(time);
  const water = normal + state.anomalyM + state.surgeM;
  const step = classifyStep(grid, time, water, normal);

  handles.overlay.setData(grid, step);
  timeReadout.textContent = formatTime(time);
  timelineSlider.value = String(state.minuteOfDay);
  renderStats(step);
}

function renderStats(step?: FloodStep): void {
  if (!state.fit || !state.grid) {
    statsEl.innerHTML = `<p class="hint">${state.busy ? 'Working…' : 'Choose an area to model.'}</p>`;
    legendEl.classList.add('hidden');
    return;
  }
  legendEl.classList.remove('hidden');
  const fit = state.fit;
  const lines: string[] = [];
  lines.push(`<div class="stat-row"><span>Normal tide range here</span><strong>${fit.normalLow.toFixed(2)} – ${fit.normalHigh.toFixed(2)} m</strong></div>`);
  lines.push(`<div class="stat-row"><span>Normal sea level now</span><strong>${currentNormal().toFixed(2)} m MSL</strong></div>`);
  lines.push(`<div class="stat-row"><span>Scenario sea level</span><strong>${currentWater().toFixed(2)} m MSL</strong></div>`);
  if (step) {
    lines.push(`<div class="stat-row flooded"><span>Flooded (total)</span><strong>${formatArea(step.floodedAreaM2)}</strong></div>`);
    lines.push(`<div class="stat-row flooded"><span>…newly flooded vs normal tide</span><strong>${formatArea(step.newlyFloodedAreaM2)}</strong></div>`);
    lines.push(`<div class="stat-row exposed"><span>Revealed land (vs normal tide)</span><strong>${formatArea(step.exposedAreaM2)}</strong></div>`);
    if (step.unsurveyedAreaM2 > 0) {
      lines.push(`<div class="stat-row unsurveyed"><span>Unsurveyed water (seabed unknown)</span><strong>${formatArea(step.unsurveyedAreaM2)}</strong></div>`);
    }
  }
  lines.push(`<p class="hint fit-note">Tide fit quality: ±${fit.rms.toFixed(2)} m RMS over ${fit.samples} hourly samples.</p>`);
  if (state.tideSourceNote) {
    lines.push(`<p class="hint fit-note">${state.tideSourceNote}</p>`);
  }
  if (state.anomalyM < 0) {
    lines.push(
      `<p class="hint fit-note">Negative-anomaly results are approximate: the elevation source ` +
      `provides no seabed, so revealed land is only shown where real below-sea-level ground ` +
      `exists; open water is marked “unsurveyed” rather than guessed.</p>`,
    );
  }
  statsEl.innerHTML = lines.join('');
}

function currentNormal(): number {
  const dayStart = parseISODate(state.dateStr);
  return state.fit!.evaluate(new Date(dayStart.getTime() + state.minuteOfDay * 60_000));
}

function currentWater(): number {
  return currentNormal() + state.anomalyM + state.surgeM;
}

// --- timeline playback -----------------------------------------------------

function togglePlay(): void {
  if (state.playing) {
    stopPlayback();
  } else {
    if (!state.fit || !state.grid) return;
    state.playing = true;
    playBtn.textContent = '⏸ Pause';
    lastPlayTs = 0;
    playRaf = requestAnimationFrame(playTick);
  }
}

function stopPlayback(): void {
  if (playRaf) cancelAnimationFrame(playRaf);
  playRaf = 0;
  state.playing = false;
  playBtn.textContent = '▶ Play';
}

function playTick(ts: number): void {
  if (!state.playing) return;
  if (lastPlayTs) {
    const dtSec = (ts - lastPlayTs) / 1000;
    state.minuteOfDay = (state.minuteOfDay + dtSec * PLAYBACK_MINUTES_PER_SECOND) % 1440;
    updateScene();
  }
  lastPlayTs = ts;
  playRaf = requestAnimationFrame(playTick);
}

// --- small UI helpers ------------------------------------------------------

function updateAnomalyReadout(): void {
  const v = state.anomalyM;
  anomalyReadout.textContent = `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} m`;
}

function updateSurgeReadout(): void {
  surgeReadout.textContent = `${state.surgeM.toFixed(1)} m`;
}

function updateSurgeNote(preset: SurgePreset): void {
  surgeNote.textContent = preset.note;
}

function setStatus(msg: string): void {
  statusEl.textContent = msg;
  statusEl.classList.remove('hidden', 'error');
}

function setStatusError(msg: string): void {
  statusEl.textContent = msg;
  statusEl.classList.remove('hidden');
  statusEl.classList.add('error');
}

function clearStatus(): void {
  statusEl.classList.add('hidden');
}

function errMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  setStatusError(msg);
  return msg;
}

// --- date helpers ----------------------------------------------------------

function todayISO(): string {
  return isoDate(new Date());
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function isoAddDays(d: Date, days: number): string {
  const c = new Date(d);
  c.setDate(c.getDate() + days);
  return isoDate(c);
}

function formatTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}