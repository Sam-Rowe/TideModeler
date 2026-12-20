import { NOMINATIM_API } from '../config';

export interface GeocodeResult {
  name: string;
  lat: number;
  lon: number;
  boundingbox?: [number, number, number, number];
}

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
  boundingbox?: string[];
}

/** Search places via Nominatim (ODbL). Low-volume, browser use only. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit: '5',
    addressdetails: '0',
  });
  const res = await fetch(`${NOMINATIM_API}?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Location search failed (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as NominatimItem[];
  return json
    .filter((item) => item.lat != null && item.lon != null)
    .map((item) => {
      const bb = item.boundingbox?.map(Number);
      return {
        name: item.display_name?.split(',')[0] ?? 'Unnamed place',
        lat: Number(item.lat),
        lon: Number(item.lon),
        boundingbox:
          bb && bb.length === 4 && bb.every(Number.isFinite)
            ? ([bb[0], bb[2], bb[1], bb[3]] as [number, number, number, number])
            : undefined,
      };
    });
}