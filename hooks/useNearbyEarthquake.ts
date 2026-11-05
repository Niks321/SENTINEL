import { useEffect, useState } from 'react';

export type NearbyEarthquake = { magnitude: number; place: string; time: number };
type EarthquakeResponse = { features?: { properties?: { mag?: number; place?: string; time?: number } }[] };

export function useNearbyEarthquake(latitude?: number, longitude?: number) {
  const [result, setResult] = useState<{ key: string; earthquake: NearbyEarthquake | null; error: boolean } | null>(null);
  const locationKey = latitude == null || longitude == null ? '' : `${latitude.toFixed(1)},${longitude.toFixed(1)}`;

  useEffect(() => {
    if (!locationKey) return;
    let cancelled = false;
    const [searchLatitude, searchLongitude] = locationKey.split(',').map(Number);
    const params = new URLSearchParams({
      format: 'geojson',
      starttime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      latitude: String(searchLatitude),
      longitude: String(searchLongitude),
      maxradiuskm: '300',
      minmagnitude: '2.5',
      orderby: 'time',
      limit: '1',
    });
    fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`)
      .then(response => { if (!response.ok) throw new Error('Earthquake feed unavailable'); return response.json() as Promise<EarthquakeResponse>; })
      .then(data => {
        if (cancelled) return;
        const feature = data.features?.[0]?.properties;
        setResult({ key: locationKey, earthquake: feature?.mag != null && feature.time != null ? { magnitude: feature.mag, place: feature.place || 'Location unavailable', time: feature.time } : null, error: false });
      })
      .catch(() => { if (!cancelled) setResult({ key: locationKey, earthquake: null, error: true }); });
    return () => { cancelled = true; };
  }, [locationKey]);

  const currentResult = result?.key === locationKey ? result : null;
  return { earthquake: currentResult?.earthquake ?? null, loading: Boolean(locationKey) && !currentResult, error: currentResult?.error ?? false };
}
