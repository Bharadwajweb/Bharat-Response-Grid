import { createFeed, fetchSource, unavailable } from './cache';

const sourceUrl = 'https://api.imd.gov.in/api/v1/districtwarning';
const fetchConfiguredImd = createFeed<unknown>({
  provider: 'IMD', product: 'District warning', sourceUrl, ttlMs: 10 * 60_000, maxDataAgeMs: 60 * 60_000,
  async load() {
    const { IMD_API_KEY: key, IMD_ACCESS_TOKEN: token, IMD_DISTRICT_ID: district } = process.env;
    if (!key || !token || !district || !/^\d{1,8}$/.test(district)) throw new Error('IMD configuration unavailable');
    const data: unknown = JSON.parse(await fetchSource(`${sourceUrl}?id=${district}`, { headers: { 'X-API-KEY': key, Authorization: `Bearer ${token}` } }));
    if (!data || typeof data !== 'object') throw new Error('Invalid IMD response');
    return { data, dataTime: null };
  },
});
export async function fetchImd() {
  if (!process.env.IMD_API_KEY || !process.env.IMD_ACCESS_TOKEN || !process.env.IMD_DISTRICT_ID) return unavailable('IMD', 'District warning', sourceUrl, 'IMD credentials, authorized server IP and a district ID are required.');
  return fetchConfiguredImd();
}
