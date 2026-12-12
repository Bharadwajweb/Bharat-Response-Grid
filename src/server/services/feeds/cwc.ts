import { unavailable } from './cache';
export async function fetchCwc() {
  return unavailable('CWC', 'Flood forecasts', 'https://cwc.gov.in/', 'No verified authorized machine-readable CWC feed has been configured.');
}
