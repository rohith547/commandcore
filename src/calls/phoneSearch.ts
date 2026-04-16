import { createLogger } from '../logger';
import { getAIProvider } from '../ai/provider';

const log = createLogger('phone-search');
const PLACES_API = 'https://maps.googleapis.com/maps/api/place';
const DEFAULT_LOCATION = 'Little Elm, TX';

export interface FoundBusiness {
  name: string;
  phone: string;
  address: string;
  placeId: string;
}

// Use AI to extract what/who to search for from a task title
async function extractSearchQuery(taskTitle: string): Promise<string> {
  try {
    const ai = getAIProvider();
    if (!ai.isAvailable()) return taskTitle;

    const result = await ai.complete(
      `Extract the business or service to search for from this task title. Return ONLY a short search query (3-6 words max), nothing else.
Task: "${taskTitle}"
Examples:
  "Call the dentist" → "dentist near me"
  "Schedule eye exam at LensCrafters" → "LensCrafters"
  "Call Dr. Smith about prescription" → "Dr. Smith doctor"
  "Book haircut at Great Clips" → "Great Clips hair salon"
Return only the search query:`,
      { maxTokens: 30, temperature: 0.1 }
    );
    return result.text.trim().replace(/^["']|["']$/g, '');
  } catch {
    return taskTitle;
  }
}

export async function findPhoneNumber(taskTitle: string): Promise<FoundBusiness | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    log.warn('GOOGLE_PLACES_API_KEY not set');
    return null;
  }

  const query = await extractSearchQuery(taskTitle);
  const searchQuery = `${query} ${DEFAULT_LOCATION}`;
  log.info({ query: searchQuery }, 'Searching Google Places');

  try {
    // Text search to find the business
    const searchRes = await fetch(
      `${PLACES_API}/textsearch/json?query=${encodeURIComponent(searchQuery)}&key=${apiKey}`
    );
    const searchData = (await searchRes.json()) as {
      results: Array<{ place_id: string; name: string; formatted_address: string }>;
      status: string;
    };

    if (searchData.status !== 'OK' || !searchData.results.length) {
      log.warn({ status: searchData.status }, 'No Places results found');
      return null;
    }

    const place = searchData.results[0];

    // Get phone number via Place Details
    const detailRes = await fetch(
      `${PLACES_API}/details/json?place_id=${place.place_id}&fields=name,formatted_phone_number,formatted_address&key=${apiKey}`
    );
    const detailData = (await detailRes.json()) as {
      result: { name?: string; formatted_phone_number?: string; formatted_address?: string };
      status: string;
    };

    if (detailData.status !== 'OK') return null;

    const detail = detailData.result;
    if (!detail.formatted_phone_number) return null;

    return {
      name: detail.name ?? place.name,
      phone: detail.formatted_phone_number,
      address: detail.formatted_address ?? place.formatted_address,
      placeId: place.place_id,
    };
  } catch (err) {
    log.error({ err }, 'Phone search failed');
    return null;
  }
}

export function isPhoneSearchAvailable(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}
