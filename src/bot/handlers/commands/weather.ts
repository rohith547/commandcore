import { type Context } from 'grammy';
import { getWeather } from '../../../weather/service';
import { createLogger } from '../../../logger';

const log = createLogger('bot:weather');

const DEFAULT_CITY = 'Little Elm';

function weatherEmoji(condition: string, isDay: boolean): string {
  const c = condition.toLowerCase();
  if (c.includes('thunderstorm')) return '⛈️';
  if (c.includes('snow')) return '❄️';
  if (c.includes('heavy rain') || c.includes('heavy shower')) return '🌧️';
  if (c.includes('rain') || c.includes('drizzle') || c.includes('shower')) return '🌦️';
  if (c.includes('fog')) return '🌫️';
  if (c.includes('overcast')) return '☁️';
  if (c.includes('partly cloudy')) return isDay ? '⛅' : '🌙';
  if (c.includes('mainly clear') || c.includes('clear')) return isDay ? '☀️' : '🌙';
  return isDay ? '🌤️' : '🌙';
}

export async function handleWeather(ctx: Context): Promise<void> {
  const args = ctx.match?.toString().trim();
  const city = args && args.length > 0 ? args : DEFAULT_CITY;

  await ctx.reply(`🔍 Fetching weather for <b>${city}</b>...`, { parse_mode: 'HTML' });

  try {
    const w = await getWeather(city);
    const emoji = weatherEmoji(w.condition, w.isDay);

    const message =
      `${emoji} <b>Weather in ${w.city}, ${w.country}</b>\n\n` +
      `<b>Condition:</b> ${w.condition}\n` +
      `<b>Temperature:</b> ${w.temperature}°F (feels like ${w.feelsLike}°F)\n` +
      `<b>Humidity:</b> ${w.humidity}%\n` +
      `<b>Wind:</b> ${w.windSpeed} mph ${w.windDirection}\n\n` +
      `<i>Data from Open-Meteo · Free & no API key</i>`;

    await ctx.reply(message, { parse_mode: 'HTML' });
    log.info({ city: w.city, temp: w.temperature }, 'Weather fetched successfully');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    log.error({ err, city }, 'Weather fetch failed');
    await ctx.reply(
      `❌ <b>Could not get weather for "${city}"</b>\n\n${message}\n\n<i>Try: /weather London</i>`,
      { parse_mode: 'HTML' }
    );
  }
}
