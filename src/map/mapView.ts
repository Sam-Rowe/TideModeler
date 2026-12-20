import L from 'leaflet';
import { FloodOverlay } from './floodOverlay';
import type { Bbox } from '../types';

export interface MapHandles {
  map: L.Map;
  overlay: FloodOverlay;
  /** Show or hide the persistent bounding-box rectangle. */
  setBbox(bbox: Bbox | null, fitView?: boolean): void;
  /** Toggle interactive rectangle drawing; calls back with the drawn bbox. */
  setDrawMode(enabled: boolean): void;
  onBboxDrawn(cb: (bbox: Bbox) => void): void;
}

export function createMapView(container: HTMLElement): MapHandles {
  const map = L.map(container, {
    center: [51.4968, 0.0373],
    zoom: 12,
    attributionControl: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const overlay = new FloodOverlay().addTo(map);

  let bboxRect: L.Rectangle | null = null;
  let drawMode = false;
  let drawStart: L.LatLng | null = null;
  let drawRect: L.Rectangle | null = null;
  let drawnCb: ((bbox: Bbox) => void) | null = null;

  function setBbox(bbox: Bbox | null, fitView = false): void {
    if (bboxRect) {
      map.removeLayer(bboxRect);
      bboxRect = null;
    }
    if (!bbox) return;
    const bounds = L.latLngBounds([bbox[0], bbox[1]], [bbox[2], bbox[3]]);
    bboxRect = L.rectangle(bounds, {
      color: '#334155',
      weight: 2,
      dashArray: '6 4',
      fill: false,
      interactive: false,
    }).addTo(map);
    if (fitView) map.fitBounds(bounds, { padding: [30, 30] });
  }

  function endDraw(): void {
    if (drawRect) {
      map.removeLayer(drawRect);
      drawRect = null;
    }
    drawStart = null;
  }

  function setDrawMode(enabled: boolean): void {
    if (enabled === drawMode) return;
    drawMode = enabled;
    if (enabled) {
      map.dragging.disable();
      map.getContainer().style.cursor = 'crosshair';
      map.on('mousedown', onDrawDown);
      map.on('mousemove', onDrawMove);
      map.on('mouseup', onDrawUp);
    } else {
      map.dragging.enable();
      map.getContainer().style.cursor = '';
      map.off('mousedown', onDrawDown);
      map.off('mousemove', onDrawMove);
      map.off('mouseup', onDrawUp);
      endDraw();
    }
  }

  function onDrawDown(e: L.LeafletMouseEvent): void {
    drawStart = e.latlng;
    if (!drawRect) {
      drawRect = L.rectangle(L.latLngBounds(e.latlng, e.latlng), {
        color: '#0f172a',
        weight: 2,
        fillColor: '#38bdf8',
        fillOpacity: 0.15,
        interactive: false,
      }).addTo(map);
    }
  }

  function onDrawMove(e: L.LeafletMouseEvent): void {
    if (!drawStart || !drawRect) return;
    drawRect.setBounds(L.latLngBounds(drawStart, e.latlng));
  }

  function onDrawUp(e: L.LeafletMouseEvent): void {
    if (!drawStart) return;
    const south = Math.min(drawStart.lat, e.latlng.lat);
    const north = Math.max(drawStart.lat, e.latlng.lat);
    const west = Math.min(drawStart.lng, e.latlng.lng);
    const east = Math.max(drawStart.lng, e.latlng.lng);
    setDrawMode(false);
    endDraw();
    if (north - south > 1e-4 && east - west > 1e-4 && drawnCb) {
      drawnCb([south, west, north, east]);
    }
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawMode) setDrawMode(false);
  });

  return {
    map,
    overlay,
    setBbox,
    setDrawMode,
    onBboxDrawn(cb) {
      drawnCb = cb;
    },
  };
}