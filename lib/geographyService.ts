const PSGC_API = 'https://psgc.cloud/api/v2';
const PSGC_MIRROR_API = 'https://psgc.gitlab.io/api';
const REQUEST_TIMEOUT_MS = 6000;

export type GeographicOption = { code: string; name: string };

type PsgcItem = { code?: unknown; name?: unknown; province?: unknown };

async function fetchListFrom(baseUrl: string, path: string): Promise<PsgcItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${baseUrl}${path}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Location list returned ${response.status}.`);
    const payload: unknown = await response.json();
    const rows = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && 'data' in payload && Array.isArray(payload.data)
        ? payload.data
        : [];
    return rows.filter((item): item is PsgcItem => !!item && typeof item === 'object');
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The location list took too long to load.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchList(primaryPath: string, mirrorPath: string): Promise<PsgcItem[]> {
  try {
    return await fetchListFrom(PSGC_API, primaryPath);
  } catch {
    return fetchListFrom(PSGC_MIRROR_API, mirrorPath);
  }
}

export async function getMisamisOccidentalCitiesMunicipalities(): Promise<GeographicOption[]> {
  const rows = await fetchList(
    '/provinces/Misamis%20Occidental/cities-municipalities',
    '/provinces/104200000/cities-municipalities/',
  );
  return rows
    .filter(item => (typeof item.code === 'string' || typeof item.code === 'number') && typeof item.name === 'string')
    .map(item => ({ code: String(item.code), name: String(item.name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getBarangays(cityMunicipalityCode: string): Promise<GeographicOption[]> {
  const code = encodeURIComponent(cityMunicipalityCode);
  const rows = await fetchList(
    `/cities-municipalities/${code}/barangays`,
    `/cities-municipalities/${code}/barangays/`,
  );
  return rows
    .filter(item => (typeof item.code === 'string' || typeof item.code === 'number') && typeof item.name === 'string')
    .map(item => ({ code: String(item.code), name: String(item.name).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
