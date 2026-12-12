import { unavailable } from './cache';
export async function fetchIncois() {
  return unavailable('INCOIS', 'Tsunami advisories', 'https://tsunami.incois.gov.in/', 'No verified authorized machine-readable INCOIS tsunami advisory feed has been configured.');
}
