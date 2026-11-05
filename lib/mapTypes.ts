export type MapOverlay = {
  id: string;
  type: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  description?: string;
  warningLevel?: 'green' | 'yellow' | 'orange' | 'red';
  destinationName?: string;
  destinationLatitude?: number;
  destinationLongitude?: number;
  coordinates?: { latitude: number; longitude: number }[];
  pointNumber?: number;
};

export type MapBaseLayer = 'street' | 'satellite';
export type ForecastModel = 'icon' | 'gfs';
export type MapWeatherLayer = 'satelliteLive' | 'satelliteRain' | 'rain' | 'rainForecast' | 'wind' | 'clouds' | 'temperature' | 'humidity' | 'pressure' | 'typhoons';

const LIVE_LAYER_IDS: MapWeatherLayer[] = ['satelliteLive', 'satelliteRain', 'rain'];
const FORECAST_LAYER_IDS: MapWeatherLayer[] = ['rainForecast', 'wind', 'clouds', 'temperature', 'humidity', 'pressure'];

export function toggleMapWeatherLayer(current: MapWeatherLayer[], selected: MapWeatherLayer): MapWeatherLayer[] {
  if (current.includes(selected)) return current.filter(layer => layer !== selected);
  const exclusiveGroup = LIVE_LAYER_IDS.includes(selected) ? LIVE_LAYER_IDS : FORECAST_LAYER_IDS.includes(selected) ? FORECAST_LAYER_IDS : [];
  return [...current.filter(layer => !exclusiveGroup.includes(layer)), selected];
}

export function getMapWeatherErrorMessage(layer?: string) {
  const labels: Record<MapWeatherLayer, string> = {
    rain: 'Rain radar',
    satelliteLive: 'Live satellite imagery',
    satelliteRain: 'NASA IMERG satellite rainfall',
    rainForecast: 'Rain forecast',
    wind: 'Wind',
    clouds: 'Cloud cover',
    temperature: 'Temperature forecast',
    humidity: 'Humidity forecast',
    pressure: 'Pressure forecast',
    typhoons: 'Cyclone feed',
  };
  const label = layer && layer in labels ? labels[layer as MapWeatherLayer] : 'Monitoring';
  return `${label} could not load. Check your connection and retry that layer.`;
}
