import { createLogger } from '../logger';

const log = createLogger('weather');

export interface WeatherResult {
  city: string;
  country: string;
  temperature: number;
  feelsLike: number;
  condition: string;
  humidity: number;
  windSpeed: number;
  windDirection: string;
  isDay: boolean;
}

interface GeoResult {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

const WMO_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Foggy', 48: 'Icy fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers',
  85: 'Snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
};

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function degreesToDirection(deg: number): string {
  return WIND_DIRECTIONS[Math.round(deg / 45) % 8] ?? 'N';
}

async function geocode(city: string): Promise<GeoResult> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geocoding API error: ${res.status}`);
  const data = await res.json() as { results?: Array<{ name: string; country: string; latitude: number; longitude: number }> };
  if (!data.results?.length) throw new Error(`City not found: "${city}"`);
  const r = data.results[0]!;
  return { name: r.name, country: r.country, latitude: r.latitude, longitude: r.longitude };
}

export async function getWeather(city: string): Promise<WeatherResult> {
  log.info({ city }, 'Fetching weather');

  const geo = await geocode(city);

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${geo.latitude}&longitude=${geo.longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,` +
    `weather_code,wind_speed_10m,wind_direction_10m,is_day` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather API error: ${res.status}`);

  const data = await res.json() as {
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
      wind_direction_10m: number;
      is_day: number;
    };
  };

  const c = data.current;

  return {
    city: geo.name,
    country: geo.country,
    temperature: Math.round(c.temperature_2m),
    feelsLike: Math.round(c.apparent_temperature),
    condition: WMO_CODES[c.weather_code] ?? 'Unknown',
    humidity: c.relative_humidity_2m,
    windSpeed: Math.round(c.wind_speed_10m),
    windDirection: degreesToDirection(c.wind_direction_10m),
    isDay: c.is_day === 1,
  };
}
