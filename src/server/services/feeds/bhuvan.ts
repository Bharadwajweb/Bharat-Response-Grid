import { unavailable } from './cache';

export async function fetchBhuvan() {
  return unavailable(
    'ISRO Bhuvan',
    'Flood inundation layers',
    'https://bhuvan-app1.nrsc.gov.in/',
    'No authorised machine-readable Bhuvan flood-layer API access has been configured.'
  );
}
