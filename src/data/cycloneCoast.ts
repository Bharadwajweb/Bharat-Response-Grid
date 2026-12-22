import { INDIA_COASTAL_HUBS } from './indiaCoastalHubs';
import type { CycloneCoastHub, CycloneHubMeta } from '../types/cyclone';

export const CYCLONE_DISCLAIMER =
  'Built on GDACS track, wind-swath and forecast-cone geometry with Census 2011 coastal district populations. Not an IMD cyclone warning, storm-surge forecast or evacuation order. Follow IMD, INCOIS and State Disaster Management Authority instructions.';

/**
 * District mapping and Census 2011 district populations for each curated coastal hub.
 * Populations are planning references for the surrounding district, not city populations.
 */
const HUB_META: Record<string, CycloneHubMeta> = {
  'gj-mundra': { district: 'Kachchh', districtPopulation: 2_092_371, lowLying: true },
  'gj-kandla': { district: 'Kachchh', districtPopulation: 2_092_371, lowLying: true },
  'gj-dwarka': { district: 'Devbhumi Dwarka', districtPopulation: 752_484, lowLying: false },
  'gj-okha': { district: 'Devbhumi Dwarka', districtPopulation: 752_484, lowLying: false },
  'gj-jamnagar': { district: 'Jamnagar', districtPopulation: 2_160_119, lowLying: true },
  'gj-porbandar': { district: 'Porbandar', districtPopulation: 586_062, lowLying: false },
  'gj-veraval': { district: 'Gir Somnath', districtPopulation: 1_217_052, lowLying: false },
  'gj-surat': { district: 'Surat', districtPopulation: 6_081_322, lowLying: true },
  'mh-dahanu': { district: 'Palghar', districtPopulation: 2_990_116, lowLying: false },
  'mh-mumbai': { district: 'Mumbai City', districtPopulation: 3_085_411, lowLying: true },
  'mh-alibag': { district: 'Raigad', districtPopulation: 2_634_200, lowLying: false },
  'mh-ratnagiri': { district: 'Ratnagiri', districtPopulation: 1_615_677, lowLying: false },
  'mh-malvan': { district: 'Sindhudurg', districtPopulation: 849_651, lowLying: false },
  'ga-panaji': { district: 'North Goa', districtPopulation: 818_008, lowLying: true },
  'ga-vasco': { district: 'South Goa', districtPopulation: 640_537, lowLying: true },
  'ga-canacona': { district: 'South Goa', districtPopulation: 640_537, lowLying: true },
  'ka-karwar': { district: 'Uttara Kannada', districtPopulation: 1_437_169, lowLying: false },
  'ka-gokarna': { district: 'Uttara Kannada', districtPopulation: 1_437_169, lowLying: false },
  'ka-udupi': { district: 'Udupi', districtPopulation: 1_177_361, lowLying: true },
  'ka-mangaluru': { district: 'Dakshina Kannada', districtPopulation: 2_089_649, lowLying: true },
  'kl-kasaragod': { district: 'Kasaragod', districtPopulation: 1_307_375, lowLying: true },
  'kl-kannur': { district: 'Kannur', districtPopulation: 2_523_003, lowLying: true },
  'kl-kozhikode': { district: 'Kozhikode', districtPopulation: 3_086_293, lowLying: true },
  'kl-kochi': { district: 'Ernakulam', districtPopulation: 3_282_388, lowLying: true },
  'kl-alappuzha': { district: 'Alappuzha', districtPopulation: 2_127_789, lowLying: true },
  'kl-thiruvananthapuram': { district: 'Thiruvananthapuram', districtPopulation: 3_301_427, lowLying: true },
  'tn-chennai': { district: 'Chennai', districtPopulation: 4_646_732, lowLying: true },
  'tn-mahabalipuram': { district: 'Chengalpattu', districtPopulation: 2_556_423, lowLying: true },
  'tn-cuddalore': { district: 'Cuddalore', districtPopulation: 2_605_914, lowLying: true },
  'tn-nagapattinam': { district: 'Nagapattinam', districtPopulation: 1_614_069, lowLying: true },
  'tn-rameswaram': { district: 'Ramanathapuram', districtPopulation: 1_353_445, lowLying: false },
  'tn-thoothukudi': { district: 'Thoothukudi', districtPopulation: 1_750_176, lowLying: false },
  'tn-kanyakumari': { district: 'Kanyakumari', districtPopulation: 1_870_374, lowLying: false },
  'py-puducherry': { district: 'Puducherry', districtPopulation: 950_289, lowLying: true },
  'py-karaikal': { district: 'Karaikal', districtPopulation: 200_222, lowLying: true },
  'py-mahe': { district: 'Mahe', districtPopulation: 41_816, lowLying: true },
  'py-yanam': { district: 'Yanam', districtPopulation: 55_626, lowLying: true },
  'ap-kalingapatnam': { district: 'Srikakulam', districtPopulation: 2_699_471, lowLying: false },
  'ap-visakhapatnam': { district: 'Visakhapatnam', districtPopulation: 4_288_113, lowLying: true },
  'ap-kakinada': { district: 'East Godavari', districtPopulation: 5_151_549, lowLying: true },
  'ap-machilipatnam': { district: 'Krishna', districtPopulation: 4_529_009, lowLying: true },
  'ap-nizampatnam': { district: 'Guntur', districtPopulation: 4_889_230, lowLying: true },
  'ap-krishnapatnam': { district: 'Nellore', districtPopulation: 2_966_082, lowLying: true },
  'od-chandipur': { district: 'Balasore', districtPopulation: 2_317_419, lowLying: true },
  'od-dhamra': { district: 'Bhadrak', districtPopulation: 1_506_337, lowLying: true },
  'od-paradip': { district: 'Jagatsinghpur', districtPopulation: 1_136_604, lowLying: true },
  'od-puri': { district: 'Puri', districtPopulation: 1_698_730, lowLying: true },
  'od-gopalpur': { district: 'Ganjam', districtPopulation: 3_529_031, lowLying: true },
  'wb-digha': { district: 'Purba Medinipur', districtPopulation: 5_095_875, lowLying: true },
  'wb-haldia': { district: 'Purba Medinipur', districtPopulation: 5_095_875, lowLying: true },
  'wb-bakkhali': { district: 'South 24 Parganas', districtPopulation: 8_161_961, lowLying: true },
  'dd-daman': { district: 'Daman', districtPopulation: 191_173, lowLying: true },
  'dd-diu': { district: 'Diu', districtPopulation: 52_074, lowLying: false },
  'an-port-blair': { district: 'South Andaman', districtPopulation: 238_142, lowLying: true },
  'an-diglipur': { district: 'North and Middle Andaman', districtPopulation: 105_597, lowLying: true },
  'an-rangat': { district: 'North and Middle Andaman', districtPopulation: 105_597, lowLying: true },
  'an-car-nicobar': { district: 'Nicobar', districtPopulation: 36_842, lowLying: true },
  'ld-kavaratti': { district: 'Lakshadweep', districtPopulation: 64_473, lowLying: true },
  'ld-agatti': { district: 'Lakshadweep', districtPopulation: 64_473, lowLying: true },
  'ld-minicoy': { district: 'Lakshadweep', districtPopulation: 64_473, lowLying: true },
};

/** Indian coastal states and union territories where cyclone landfall is most frequent (IMD climatology). */
export const CYCLONE_PRONE_STATES = new Set([
  'Odisha',
  'West Bengal',
  'Andhra Pradesh',
  'Tamil Nadu',
  'Puducherry',
  'Gujarat',
]);

export function coastalVulnerability(hub: { kind: string; stateOrUT: string; lowLying: boolean }): {
  value: number;
  note: string;
} {
  let value = 0.35;
  const reasons: string[] = ['coastal baseline'];
  if (hub.lowLying) {
    value += 0.25;
    reasons.push('low-lying / deltaic shore');
  }
  if (hub.kind === 'Island hub') {
    value += 0.25;
    reasons.push('island isolation');
  }
  if (hub.kind === 'Port') {
    value += 0.05;
    reasons.push('port infrastructure');
  }
  if (CYCLONE_PRONE_STATES.has(hub.stateOrUT)) {
    value += 0.1;
    reasons.push('cyclone-prone coast');
  }
  value = Math.round(Math.min(1, value) * 100) / 100;
  return { value, note: `Planning heuristic ${value.toFixed(2)}: ${reasons.join(', ')}.` };
}

export const CYCLONE_COAST_HUBS: CycloneCoastHub[] = INDIA_COASTAL_HUBS.map((hub) => {
  const meta = HUB_META[hub.id] ?? { district: hub.stateOrUT, districtPopulation: 1_000_000, lowLying: false };
  const vulnerability = coastalVulnerability({ kind: hub.kind, stateOrUT: hub.stateOrUT, lowLying: meta.lowLying });
  return {
    id: hub.id,
    name: hub.name,
    stateOrUT: hub.stateOrUT,
    kind: hub.kind,
    lat: hub.coordinates[0],
    lng: hub.coordinates[1],
    district: meta.district,
    districtPopulation: meta.districtPopulation,
    lowLying: meta.lowLying,
    coastalVulnerability: vulnerability.value,
    vulnerabilityNote: vulnerability.note,
  };
});

export function getCycloneCoastHub(id: string): CycloneCoastHub | undefined {
  return CYCLONE_COAST_HUBS.find((hub) => hub.id === id);
}
