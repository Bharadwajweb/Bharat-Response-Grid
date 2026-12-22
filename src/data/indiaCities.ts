// ─── India City Reference Layer (Bharat Response Grid) ───
// Combines curated major-city / capital reference points with district headquarters
// derived from the LGD district registry so the Live GIS map can render a zoom-aware cities layer.
// Reference points only — not live population centres or municipal boundaries.

import { getAllStatesAndUTs, getDistrictsForState } from './indiaGeographyMaster';

export type CityTier = 'metro' | 'major' | 'capital' | 'district';

export interface IndiaCity {
  id: string;
  name: string;
  state: string;
  stateCode: string;
  districtId?: string;
  districtName?: string;
  headquarters?: string;
  coordinates: [number, number];
  tier: CityTier;
}

interface CuratedCity {
  name: string;
  stateCode: string;
  tier: 'metro' | 'major' | 'capital';
  coordinates: [number, number];
}

const CURATED_CITIES: CuratedCity[] = [
  // ─── Metro cities (labelled from national view) ───
  { name: 'New Delhi', stateCode: 'IN-DL', tier: 'metro', coordinates: [28.6139, 77.2090] },
  { name: 'Mumbai', stateCode: 'IN-MH', tier: 'metro', coordinates: [19.0760, 72.8777] },
  { name: 'Kolkata', stateCode: 'IN-WB', tier: 'metro', coordinates: [22.5726, 88.3639] },
  { name: 'Chennai', stateCode: 'IN-TN', tier: 'metro', coordinates: [13.0827, 80.2707] },
  { name: 'Bengaluru', stateCode: 'IN-KA', tier: 'metro', coordinates: [12.9716, 77.5946] },
  { name: 'Hyderabad', stateCode: 'IN-TG', tier: 'metro', coordinates: [17.3850, 78.4867] },
  { name: 'Ahmedabad', stateCode: 'IN-GJ', tier: 'metro', coordinates: [23.0225, 72.5714] },
  { name: 'Pune', stateCode: 'IN-MH', tier: 'metro', coordinates: [18.5204, 73.8567] },
  { name: 'Surat', stateCode: 'IN-GJ', tier: 'metro', coordinates: [21.1702, 72.8311] },
  { name: 'Jaipur', stateCode: 'IN-RJ', tier: 'metro', coordinates: [26.9124, 75.7873] },
  { name: 'Lucknow', stateCode: 'IN-UP', tier: 'metro', coordinates: [26.8467, 80.9462] },
  { name: 'Kanpur', stateCode: 'IN-UP', tier: 'metro', coordinates: [26.4499, 80.3319] },
  { name: 'Nagpur', stateCode: 'IN-MH', tier: 'metro', coordinates: [21.1458, 79.0882] },
  { name: 'Indore', stateCode: 'IN-MP', tier: 'metro', coordinates: [22.7196, 75.8577] },
  { name: 'Bhopal', stateCode: 'IN-MP', tier: 'metro', coordinates: [23.2599, 77.4126] },
  { name: 'Patna', stateCode: 'IN-BR', tier: 'metro', coordinates: [25.5941, 85.1376] },
  { name: 'Kochi', stateCode: 'IN-KL', tier: 'metro', coordinates: [9.9312, 76.2673] },
  { name: 'Visakhapatnam', stateCode: 'IN-AP', tier: 'metro', coordinates: [17.6868, 83.2185] },
  { name: 'Vijayawada', stateCode: 'IN-AP', tier: 'metro', coordinates: [16.5062, 80.6480] },
  { name: 'Bhubaneswar', stateCode: 'IN-OD', tier: 'metro', coordinates: [20.2961, 85.8245] },
  { name: 'Thiruvananthapuram', stateCode: 'IN-KL', tier: 'metro', coordinates: [8.5241, 76.9366] },
  { name: 'Coimbatore', stateCode: 'IN-TN', tier: 'metro', coordinates: [11.0168, 76.9558] },
  { name: 'Madurai', stateCode: 'IN-TN', tier: 'metro', coordinates: [9.9252, 78.1198] },
  { name: 'Tiruchirappalli', stateCode: 'IN-TN', tier: 'metro', coordinates: [10.7905, 78.7047] },
  { name: 'Guwahati', stateCode: 'IN-AS', tier: 'metro', coordinates: [26.1445, 91.7362] },
  // ─── Major cities (labelled once zoomed to State scale) ───
  { name: 'Ludhiana', stateCode: 'IN-PB', tier: 'major', coordinates: [30.9010, 75.8573] },
  { name: 'Amritsar', stateCode: 'IN-PB', tier: 'major', coordinates: [31.6340, 74.8723] },
  { name: 'Varanasi', stateCode: 'IN-UP', tier: 'major', coordinates: [25.3176, 82.9739] },
  { name: 'Agra', stateCode: 'IN-UP', tier: 'major', coordinates: [27.1767, 78.0081] },
  { name: 'Meerut', stateCode: 'IN-UP', tier: 'major', coordinates: [28.9845, 77.7064] },
  { name: 'Gurugram', stateCode: 'IN-HR', tier: 'major', coordinates: [28.4595, 77.0266] },
  { name: 'Faridabad', stateCode: 'IN-HR', tier: 'major', coordinates: [28.4089, 77.3178] },
  { name: 'Nashik', stateCode: 'IN-MH', tier: 'major', coordinates: [19.9975, 73.7898] },
  { name: 'Aurangabad', stateCode: 'IN-MH', tier: 'major', coordinates: [19.8762, 75.3433] },
  { name: 'Rajkot', stateCode: 'IN-GJ', tier: 'major', coordinates: [22.3039, 70.8022] },
  { name: 'Jodhpur', stateCode: 'IN-RJ', tier: 'major', coordinates: [26.2389, 73.0243] },
  { name: 'Kota', stateCode: 'IN-RJ', tier: 'major', coordinates: [25.2138, 75.8648] },
  { name: 'Udaipur', stateCode: 'IN-RJ', tier: 'major', coordinates: [24.5854, 73.7125] },
  { name: 'Jabalpur', stateCode: 'IN-MP', tier: 'major', coordinates: [23.1815, 79.9864] },
  { name: 'Gwalior', stateCode: 'IN-MP', tier: 'major', coordinates: [26.2183, 78.1828] },
  { name: 'Jamshedpur', stateCode: 'IN-JH', tier: 'major', coordinates: [22.8046, 86.2029] },
  { name: 'Asansol', stateCode: 'IN-WB', tier: 'major', coordinates: [23.6833, 86.9750] },
  { name: 'Siliguri', stateCode: 'IN-WB', tier: 'major', coordinates: [26.7271, 88.3953] },
  { name: 'Cuttack', stateCode: 'IN-OD', tier: 'major', coordinates: [20.4625, 85.8828] },
  { name: 'Rourkela', stateCode: 'IN-OD', tier: 'major', coordinates: [22.2604, 84.8536] },
  { name: 'Mysuru', stateCode: 'IN-KA', tier: 'major', coordinates: [12.2958, 76.6394] },
  { name: 'Hubballi', stateCode: 'IN-KA', tier: 'major', coordinates: [15.3647, 75.1240] },
  { name: 'Mangaluru', stateCode: 'IN-KA', tier: 'major', coordinates: [12.9141, 74.8560] },
  { name: 'Belagavi', stateCode: 'IN-KA', tier: 'major', coordinates: [15.8497, 74.4977] },
  { name: 'Kozhikode', stateCode: 'IN-KL', tier: 'major', coordinates: [11.2588, 75.7804] },
  { name: 'Warangal', stateCode: 'IN-TG', tier: 'major', coordinates: [17.9689, 79.5941] },
  { name: 'Gaya', stateCode: 'IN-BR', tier: 'major', coordinates: [24.7914, 85.0002] },
  { name: 'Muzaffarpur', stateCode: 'IN-BR', tier: 'major', coordinates: [26.1225, 85.3906] },
  { name: 'Gorakhpur', stateCode: 'IN-UP', tier: 'major', coordinates: [26.7606, 83.3732] },
  { name: 'Bareilly', stateCode: 'IN-UP', tier: 'major', coordinates: [28.3670, 79.4304] },
  { name: 'Kolhapur', stateCode: 'IN-MH', tier: 'major', coordinates: [16.7050, 74.2433] },
  { name: 'Solapur', stateCode: 'IN-MH', tier: 'major', coordinates: [17.6599, 75.9064] },

  // ─── State / UT capitals ───
  { name: 'Amaravati', stateCode: 'IN-AP', tier: 'capital', coordinates: [16.5131, 80.5165] },
  { name: 'Itanagar', stateCode: 'IN-AR', tier: 'capital', coordinates: [27.0844, 93.6053] },
  { name: 'Dispur', stateCode: 'IN-AS', tier: 'capital', coordinates: [26.1433, 91.7898] },
  { name: 'Raipur', stateCode: 'IN-CT', tier: 'capital', coordinates: [21.2514, 81.6296] },
  { name: 'Panaji', stateCode: 'IN-GA', tier: 'capital', coordinates: [15.4909, 73.8278] },
  { name: 'Gandhinagar', stateCode: 'IN-GJ', tier: 'capital', coordinates: [23.2156, 72.6369] },
  { name: 'Shimla', stateCode: 'IN-HP', tier: 'capital', coordinates: [31.1048, 77.1734] },
  { name: 'Ranchi', stateCode: 'IN-JH', tier: 'capital', coordinates: [23.3441, 85.3096] },
  { name: 'Imphal', stateCode: 'IN-MN', tier: 'capital', coordinates: [24.8170, 93.9368] },
  { name: 'Shillong', stateCode: 'IN-ML', tier: 'capital', coordinates: [25.5788, 91.8933] },
  { name: 'Aizawl', stateCode: 'IN-MZ', tier: 'capital', coordinates: [23.7271, 92.7176] },
  { name: 'Kohima', stateCode: 'IN-NL', tier: 'capital', coordinates: [25.6751, 94.1086] },
  { name: 'Gangtok', stateCode: 'IN-SK', tier: 'capital', coordinates: [27.3389, 88.6065] },
  { name: 'Agartala', stateCode: 'IN-TR', tier: 'capital', coordinates: [23.8315, 91.2868] },
  { name: 'Dehradun', stateCode: 'IN-UT', tier: 'capital', coordinates: [30.3165, 78.0322] },
  { name: 'Chandigarh', stateCode: 'IN-CH', tier: 'capital', coordinates: [30.7333, 76.7794] },
  { name: 'Port Blair', stateCode: 'IN-AN', tier: 'capital', coordinates: [11.6234, 92.7265] },
  { name: 'Daman', stateCode: 'IN-DH', tier: 'capital', coordinates: [20.3974, 72.8328] },
  { name: 'Srinagar', stateCode: 'IN-JK', tier: 'capital', coordinates: [34.0837, 74.7973] },
  { name: 'Jammu', stateCode: 'IN-JK', tier: 'capital', coordinates: [32.7266, 74.8570] },
  { name: 'Leh', stateCode: 'IN-LA', tier: 'capital', coordinates: [34.1526, 77.5771] },
  { name: 'Kavaratti', stateCode: 'IN-LD', tier: 'capital', coordinates: [10.5669, 72.6369] },
  { name: 'Puducherry', stateCode: 'IN-PY', tier: 'capital', coordinates: [11.9416, 79.8083] },
];

const coordKey = (coordinates: [number, number]) =>
  `${Math.round(coordinates[0] * 100)},${Math.round(coordinates[1] * 100)}`;

const normalizeCityName = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

function buildIndiaCities(): IndiaCity[] {
  const stateByCode = new Map(getAllStatesAndUTs().map((state) => [state.code, state]));
  const seenCoordinates = new Set<string>();
  const seenStateNames = new Set<string>();
  const cities: IndiaCity[] = [];

  for (const curated of CURATED_CITIES) {
    const state = stateByCode.get(curated.stateCode);
    if (!state) continue;
    const key = coordKey(curated.coordinates);
    const nameKey = `${curated.stateCode}:${normalizeCityName(curated.name)}`;
    if (seenCoordinates.has(key) || seenStateNames.has(nameKey)) continue;
    seenCoordinates.add(key);
    seenStateNames.add(nameKey);
    cities.push({
      id: `city-curated-${curated.stateCode.toLowerCase()}-${normalizeCityName(curated.name)}`,
      name: curated.name,
      state: state.name,
      stateCode: state.code,
      coordinates: curated.coordinates,
      tier: curated.tier,
    });
  }

  for (const state of stateByCode.values()) {
    for (const district of getDistrictsForState(state.code)) {
      // Districts created after the boundary snapshot fall back to the State/UT centre; skip those fallbacks.
      if (district.center[0] === state.center[0] && district.center[1] === state.center[1]) continue;
      const key = coordKey(district.center);
      const nameKey = `${state.code}:${normalizeCityName(district.name)}`;
      if (seenCoordinates.has(key) || seenStateNames.has(nameKey)) continue;
      seenCoordinates.add(key);
      seenStateNames.add(nameKey);
      cities.push({
        id: `city-${district.id.toLowerCase()}`,
        name: district.name,
        state: state.name,
        stateCode: state.code,
        districtId: district.id,
        districtName: district.name,
        headquarters: district.headquarters,
        coordinates: district.center,
        tier: 'district',
      });
    }
  }

  return cities;
}

const INDIA_CITIES = buildIndiaCities();

export function getAllIndiaCities(): IndiaCity[] {
  return INDIA_CITIES;
}

export function getIndiaCitiesForState(stateCode: string): IndiaCity[] {
  if (!stateCode) return INDIA_CITIES;
  return INDIA_CITIES.filter((city) => city.stateCode === stateCode);
}

export const CITY_TIER_LABELS: Record<CityTier, string> = {
  metro: 'Major metro reference',
  major: 'Major city reference',
  capital: 'State / UT capital',
  district: 'District headquarters',
};
