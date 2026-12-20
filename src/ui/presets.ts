import type { Preset, SurgePreset } from '../types';

/** Curated demo areas with sensible default bounding boxes (~5–15 km). */
export const PRESETS: Preset[] = [
  {
    id: 'thames-barrier',
    name: 'London — Thames Barrier',
    blurb:
      'The reach of the Thames through central London around the Thames Barrier. Models what happens WITHOUT the barrier closed.',
    center: [51.4968, 0.0373],
    zoom: 12,
    bbox: [51.468, -0.012, 51.522, 0.095],
  },
  {
    id: 'venice',
    name: 'Venice — Italy',
    blurb: 'Venice and the Veneto lagoon, home of the MOSE flood barriers.',
    center: [45.438, 12.334],
    zoom: 12,
    bbox: [45.412, 12.295, 45.468, 12.375],
  },
  {
    id: 'new-orleans',
    name: 'New Orleans — USA',
    blurb: 'New Orleans, Louisiana — much of the city sits below sea level.',
    center: [29.952, -90.072],
    zoom: 12,
    bbox: [29.915, -90.125, 29.99, -90.02],
  },
  {
    id: 'tokyo-bay',
    name: 'Tokyo Bay — Japan',
    blurb: 'Southern Tokyo Bay and the low-lying edges of central Tokyo.',
    center: [35.62, 139.78],
    zoom: 12,
    bbox: [35.575, 139.72, 35.665, 139.85],
  },
  {
    id: 'amsterdam',
    name: 'Amsterdam — Netherlands',
    blurb: 'Amsterdam city centre and the IJ bay.',
    center: [52.372, 4.905],
    zoom: 12,
    bbox: [52.348, 4.855, 52.398, 4.965],
  },
];

/** Named phenomena whose typical magnitude fills the storm surge slider. */
export const SURGE_PRESETS: SurgePreset[] = [
  {
    id: 'none',
    name: 'None',
    metres: 0,
    note: 'No storm surge — only the abnormal tide anomaly applies.',
  },
  {
    id: 'north-sea-typical',
    name: 'North Sea surge (severe event)',
    metres: 1.5,
    note: 'Strong onshore winds over the southern North Sea typically add 1–2 m; the 1953 Essex surge reached ~3 m.',
  },
  {
    id: 'north-sea-1953',
    name: '1953 North Sea flood (historical)',
    metres: 3.0,
    note: 'The January 1953 surge flooded parts of Essex and eastern England.',
  },
  {
    id: 'hurricane-cat3',
    name: 'Hurricane storm surge (Cat 3)',
    metres: 3.7,
    note: 'A Category 3 hurricane can push a storm surge of roughly 3–5 m onshore.',
  },
  {
    id: 'typhoon-severe',
    name: 'Severe tropical cyclone surge',
    metres: 5.0,
    note: 'The most severe tropical cyclone surges can exceed 5 m (e.g. Cyclone Nargis, 2008).',
  },
];