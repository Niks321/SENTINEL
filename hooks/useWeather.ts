import { useCallback, useEffect, useState } from 'react';

export type WeatherSummary = {
  current: string;
  currentWindKmh: number;
  currentPrecipitationMm: number;
  todayAdvice: string;
  rainTiming: string;
  rainStrength: string;
  thunderTiming: string;
  hazards: { icon: string; title: string; message: string }[];
  hourly: { time: string; temperature: number; precipitationMm: number; rainChance: number }[];
  forecast: { day: string; weather: string; temp: string; rainChance: number | null; advice: string }[];
};

type OpenMeteoResponse = {
  current: { temperature_2m: number; weather_code: number; wind_speed_10m?: number; precipitation?: number };
  hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[]; weather_code: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[]; precipitation_sum?: (number | null)[]; wind_speed_10m_max?: (number | null)[]; uv_index_max?: (number | null)[]; apparent_temperature_max?: (number | null)[] };
};

const weatherCacheTtlMs = 5 * 60 * 1000;
const weatherCache = new Map<string, { value: WeatherSummary; fetchedAt: number }>();
const weatherRequests = new Map<string, Promise<WeatherSummary>>();

function describeWeather(code: number) {
  if (code === 0) return 'Sunny';
  if (code === 1) return 'Mostly sunny';
  if (code === 2) return 'Some clouds';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Foggy';
  if (code <= 57) return 'Light rain';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Cold weather';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow';
  return 'Thunder and lightning';
}

function rainAdvice(code: number, rainChance: number | null) {
  if (code >= 95) return 'Thunder and lightning may happen. Go indoors if you hear thunder.';
  if (rainChance != null && rainChance >= 60) return `Rain is likely (${rainChance}%). Bring an umbrella and stay dry.`;
  if (rainChance != null && rainChance > 0) return `There is a ${rainChance}% chance of rain. Bring an umbrella just in case.`;
  if (code >= 51 && code <= 82) return 'Rain may fall. Bring an umbrella and stay dry.';
  return 'No rain is expected. Check again later for updates.';
}

function formatDay(date: string) {
  return new Intl.DateTimeFormat('en-PH', { weekday: 'short', timeZone: 'Asia/Manila' }).format(new Date(`${date}T12:00:00+08:00`));
}

function formatHour(dateTime: string) {
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', hour12: true, timeZone: 'Asia/Manila' }).format(new Date(`${dateTime}:00+08:00`));
}

async function fetchWeather(latitude: number, longitude: number): Promise<WeatherSummary> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,weather_code,wind_speed_10m,precipitation',
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,apparent_temperature_max',
    timezone: 'Asia/Manila',
    forecast_days: '7',
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
  const result = await response.json() as OpenMeteoResponse;
  if (!result.current || !result.daily?.time?.length || !result.hourly?.time?.length) throw new Error('Weather response was incomplete');

  const nowInManila = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(' ', 'T');
  const nextHours = result.hourly.time.map((time, index) => ({ time, chance: result.hourly.precipitation_probability[index] ?? 0, amount: result.hourly.precipitation[index] ?? 0, temperature: result.hourly.temperature_2m[index] ?? result.current.temperature_2m, weatherCode: result.hourly.weather_code[index] ?? 0 }))
    .filter(hour => hour.time >= nowInManila).slice(0, 24);
  const peakRain = nextHours.reduce<(typeof nextHours)[number] | null>((peak, hour) => !peak || hour.amount > peak.amount ? hour : peak, null);
  const todayCode = result.daily.weather_code[0];
  const todayRainChance = result.daily.precipitation_probability_max?.[0] ?? null;
  let rainTiming = 'No rain is expected in the next 24 hours.';
  let todayAdvice = 'No rain is expected. Check again later for updates.';
  const maxRainRate = Math.max(0, ...nextHours.map(hour => hour.amount));
  const rainStrength = maxRainRate >= 10 ? `Heavy rain may fall (${maxRainRate.toFixed(1)} mm in an hour).` : maxRainRate >= 2.5 ? `Moderate rain may fall (${maxRainRate.toFixed(1)} mm in an hour).` : maxRainRate > 0 ? `Light rain may fall (${maxRainRate.toFixed(1)} mm in an hour).` : 'No measurable rain is expected in the next 24 hours.';
  const thunderHour = nextHours.find(hour => hour.weatherCode >= 95);
  const thunderTiming = thunderHour ? `Thunderstorms are forecast around ${formatHour(thunderHour.time)}. Go indoors if you hear thunder.` : 'No thunderstorms are forecast in the next 24 hours.';
  if (peakRain && (peakRain.chance > 0 || peakRain.amount > 0)) {
    const time = formatHour(peakRain.time);
    rainTiming = peakRain.chance >= 50 ? `Rain is most likely around ${time} (${peakRain.chance}%).` : `There is a small chance of rain around ${time} (${peakRain.chance}%).`;
    todayAdvice = peakRain.chance >= 50 ? 'Bring an umbrella and stay dry.' : 'Bring an umbrella just in case.';
  } else if (todayCode >= 51 && todayCode <= 82) {
    rainTiming = 'Rain may fall today, but no hour has a clear peak yet.';
    todayAdvice = 'Bring an umbrella and stay dry.';
  } else if (todayRainChance != null && todayRainChance > 0) {
    rainTiming = `There is a ${todayRainChance}% chance of rain today.`;
    todayAdvice = 'Bring an umbrella just in case.';
  }

  const forecast = result.daily.time.slice(0, 7).map((date, dayIndex) => {
      const rainChance = result.daily.precipitation_probability_max?.[dayIndex] ?? null;
      const code = result.daily.weather_code[dayIndex];
      return {
        day: formatDay(date),
        weather: describeWeather(code),
        temp: `${Math.round(result.daily.temperature_2m_max[dayIndex])} / ${Math.round(result.daily.temperature_2m_min[dayIndex])} C`,
        rainChance,
        advice: rainAdvice(code, rainChance),
      };
    });
  const hazards: WeatherSummary['hazards'] = [];
  const todayRainMm = result.daily.precipitation_sum?.[0] ?? 0;
  const todayWind = result.daily.wind_speed_10m_max?.[0] ?? 0;
  const todayUv = result.daily.uv_index_max?.[0] ?? 0;
  const feelsLike = result.daily.apparent_temperature_max?.[0] ?? 0;
  if (todayCode >= 95) hazards.push({ icon: 'weather-lightning-rainy', title: 'Thunder and lightning', message: 'Go indoors if you hear thunder. Follow local safety instructions.' });
  if (todayRainMm >= 30) hazards.push({ icon: 'weather-pouring', title: 'Heavy rain possible', message: 'Watch for water collecting on roads. Check local flood advisories.' });
  if (todayWind >= 40) hazards.push({ icon: 'weather-windy', title: 'Strong winds possible', message: `Winds may reach ${Math.round(todayWind)} km/h. Secure loose items outdoors.` });
  if (todayUv >= 8) hazards.push({ icon: 'weather-sunny-alert', title: 'Strong sunlight', message: 'Seek shade and protect your skin during midday.' });
  if (feelsLike >= 38) hazards.push({ icon: 'heat-wave', title: 'Very hot conditions', message: 'Drink water often and rest in a cool place.' });
  return {
    current: `${describeWeather(result.current.weather_code)} | ${Math.round(result.current.temperature_2m)} C`,
    currentWindKmh: result.current.wind_speed_10m ?? 0,
    currentPrecipitationMm: result.current.precipitation ?? 0,
    todayAdvice,
    rainTiming,
    rainStrength,
    thunderTiming,
    hazards,
    hourly: nextHours.map(hour => ({ time: hour.time, temperature: hour.temperature, precipitationMm: hour.amount, rainChance: hour.chance })),
    forecast,
  };
}

async function getWeather(locationKey: string, latitude: number, longitude: number) {
  const cached = weatherCache.get(locationKey);
  if (cached && Date.now() - cached.fetchedAt < weatherCacheTtlMs) return cached.value;

  let request = weatherRequests.get(locationKey);
  if (!request) {
    request = fetchWeather(latitude, longitude);
    weatherRequests.set(locationKey, request);
  }
  try {
    const value = await request;
    weatherCache.set(locationKey, { value, fetchedAt: Date.now() });
    return value;
  } finally {
    if (weatherRequests.get(locationKey) === request) weatherRequests.delete(locationKey);
  }
}

export function useWeather(latitude?: number, longitude?: number) {
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Round to roughly kilometer-wide cells to avoid a network request for every small GPS update.
  const locationKey = typeof latitude === 'number' && typeof longitude === 'number'
    ? `${latitude.toFixed(2)},${longitude.toFixed(2)}`
    : '';
  const [requestLatitude, requestLongitude] = locationKey ? locationKey.split(',').map(Number) : [undefined, undefined];

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setHasError(false);
    if (requestLatitude === undefined || requestLongitude === undefined) {
      setWeather(null);
      setIsLive(false);
      setIsLoading(false);
      return;
    }
    try {
      setWeather(await getWeather(locationKey, requestLatitude, requestLongitude));
      setIsLive(true);
    } catch {
      setWeather(null);
      setIsLive(false);
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  }, [locationKey, requestLatitude, requestLongitude]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { weather, isLive, isLoading, hasError, refresh };
}
