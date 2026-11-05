const PSGC_API = 'https://psgc.cloud/api/v2';

export type GeographicOption = { code: string; name: string };

type PsgcItem = { code?: unknown; name?: unknown; province?: unknown };

async function fetchList(path: string): Promise<PsgcItem[]> {
  const response = await fetch(`${PSGC_API}${path}`);
  if (!response.ok) throw new Error(`Location service returned ${response.status}.`);
  const payload: unknown = await response.json();
  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && 'data' in payload && Array.isArray(payload.data)
      ? payload.data
      : [];
  return rows.filter((item): item is PsgcItem => !!item && typeof item === 'object');
}

export async function getMisamisOccidentalCitiesMunicipalities(): Promise<GeographicOption[]> {
  const rows = await fetchList('/provinces/Misamis%20Occidental/cities-municipalities');
  return rows
    .filter(item => (typeof item.code === 'string' || typeof item.code === 'number') && typeof item.name === 'string')
    .map(item => ({ code: String(item.code), name: String(item.name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getBarangays(cityMunicipalityCode: string): Promise<GeographicOption[]> {
  const rows = await fetchList(`/cities-municipalities/${encodeURIComponent(cityMunicipalityCode)}/barangays`);
  return rows
    .filter(item => (typeof item.code === 'string' || typeof item.code === 'number') && typeof item.name === 'string')
    .map(item => ({ code: String(item.code), name: String(item.name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
