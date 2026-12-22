// Hypixel public API v2 — https://api.hypixel.net/ (OpenAPI docs there).
// Key: developer.hypixel.net → "Create App" → Personal API Key. Sent in the API-Key header.
// Limit: 300 req / 5 min per key. Resources + bazaar + auctions need no key.
import { $t } from '../../public/i18n.js';
import { getJson, HttpError } from './http.js';
import { cached } from '../cache.js';

const BASE = 'https://api.hypixel.net/v2';

async function hp(path, key) {
  const headers = key ? { 'API-Key': key } : {};
  try {
    const body = await getJson(BASE + path, { headers });
    if (body.success === false) throw new HttpError(body.cause || $t`Hypixel API error`, 400, path);
    return body;
  } catch (e) {
    if (e.status === 403) e.message = $t`Hypixel rejected the API key (403). Development keys expire after 3 days: make a new key on developer.hypixel.net/dashboard and paste it in Settings.`;
    if (e.status === 429) e.message = $t`Hypixel rate limit hit (300 req / 5 min). Wait a minute.`;
    throw e;
  }
}

const MIN = 60_000;
export const getProfiles = (uuid, key) => {
  if (!key) throw new HttpError($t`No Hypixel API key set. Add one in Settings.`, 401, 'profiles');
  return cached(`profiles_${uuid}`, 2 * MIN, () => hp(`/skyblock/profiles?uuid=${uuid}`, key));
};
export const getMuseum = (profileId, key) =>
  cached(`museum_${profileId}`, 10 * MIN, () => hp(`/skyblock/museum?profile=${profileId}`, key));
export const getGarden = (profileId, key) =>
  cached(`garden_${profileId}`, 10 * MIN, () => hp(`/skyblock/garden?profile=${profileId}`, key));

export const getBazaar = () => cached('bazaar', 1 * MIN, () => hp('/skyblock/bazaar'));
export const getItemsResource = () => cached('res_items', 360 * MIN, () => hp('/resources/skyblock/items'));
export const getCollectionsResource = () => cached('res_collections', 360 * MIN, () => hp('/resources/skyblock/collections'));
export const getSkillsResource = () => cached('res_skills', 360 * MIN, () => hp('/resources/skyblock/skills'));
export const getElection = () => cached('res_election', 30 * MIN, () => hp('/resources/skyblock/election'));
