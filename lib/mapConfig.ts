export const MAPTILER_API_KEY = process.env.EXPO_PUBLIC_MAPTILER_API_KEY ?? '';
export const MAP_TILE_URL = MAPTILER_API_KEY
  ? `https://api.maptiler.com/maps/streets-v4/256/{z}/{x}/{y}.png?key=${MAPTILER_API_KEY}`
  : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const MAP_TILE_ATTRIBUTION = MAPTILER_API_KEY
  ? '© MapTiler · © OpenStreetMap contributors'
  : '© OpenStreetMap contributors';
export const MAP_TILE_ATTRIBUTION_HTML = MAPTILER_API_KEY
  ? '&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
