import type { EarthquakeSettlement } from '../types/earthquake';

export const EARTHQUAKE_DISCLAIMER =
  'Earthquake Intelligence is planning-grade screening built on observed USGS earthquake solutions only. Earthquakes cannot be predicted by any agency or model; nothing here is a forecast or an official warning. Shaking intensity, exposed population and impact scores are simplified heuristic estimates. Follow NDMA, IMD and State Disaster Management Authority guidance.';

/**
 * Reference cities for straight-line exposure screening.
 * Coordinates are city centres; populations are approximate Census 2011 urban agglomeration / city figures.
 * Seismic zones are approximate city-level references to BIS IS 1893 (Part 1):2016 Annex E — cities near a
 * zone boundary must adopt the higher zone, and site-specific design must use the official BIS hazard map.
 */
export const EARTHQUAKE_SETTLEMENTS: EarthquakeSettlement[] = [
  { id: 'delhi', name: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209, population: 16_787_941, seismicZone: 4 },
  { id: 'mumbai', name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777, population: 18_414_288, seismicZone: 3 },
  { id: 'kolkata', name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639, population: 14_112_536, seismicZone: 3 },
  { id: 'chennai', name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, population: 8_696_010, seismicZone: 3 },
  { id: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946, population: 8_499_399, seismicZone: 2 },
  { id: 'hyderabad', name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867, population: 7_749_334, seismicZone: 2 },
  { id: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714, population: 6_352_254, seismicZone: 3 },
  { id: 'pune', name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, population: 5_049_968, seismicZone: 3 },
  { id: 'surat', name: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311, population: 4_585_367, seismicZone: 3 },
  { id: 'jaipur', name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, population: 3_046_163, seismicZone: 2 },
  { id: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462, population: 2_901_474, seismicZone: 3 },
  { id: 'kanpur', name: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lng: 80.3319, population: 2_920_067, seismicZone: 3 },
  { id: 'nagpur', name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882, population: 2_497_777, seismicZone: 2 },
  { id: 'patna', name: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376, population: 2_046_652, seismicZone: 4 },
  { id: 'indore', name: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577, population: 1_994_397, seismicZone: 3 },
  { id: 'bhopal', name: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126, population: 1_886_100, seismicZone: 2 },
  { id: 'vadodara', name: 'Vadodara', state: 'Gujarat', lat: 22.3072, lng: 73.1812, population: 1_822_221, seismicZone: 3 },
  { id: 'agra', name: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081, population: 1_760_285, seismicZone: 3 },
  { id: 'visakhapatnam', name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, population: 1_728_128, seismicZone: 2 },
  { id: 'ludhiana', name: 'Ludhiana', state: 'Punjab', lat: 30.901, lng: 75.8573, population: 1_613_878, seismicZone: 4 },
  { id: 'varanasi', name: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lng: 82.9739, population: 1_597_051, seismicZone: 3 },
  { id: 'nashik', name: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898, population: 1_561_809, seismicZone: 3 },
  { id: 'madurai', name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198, population: 1_462_420, seismicZone: 2 },
  { id: 'jabalpur', name: 'Jabalpur', state: 'Madhya Pradesh', lat: 23.1815, lng: 79.9864, population: 1_267_564, seismicZone: 3 },
  { id: 'srinagar', name: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.0837, lng: 74.7973, population: 1_236_829, seismicZone: 5 },
  { id: 'amritsar', name: 'Amritsar', state: 'Punjab', lat: 31.634, lng: 74.8723, population: 1_183_705, seismicZone: 4 },
  { id: 'aurangabad', name: 'Aurangabad', state: 'Maharashtra', lat: 19.8762, lng: 75.3433, population: 1_171_330, seismicZone: 2 },
  { id: 'jodhpur', name: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243, population: 1_137_815, seismicZone: 2 },
  { id: 'ranchi', name: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lng: 85.3096, population: 1_126_741, seismicZone: 2 },
  { id: 'gwalior', name: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lng: 78.1828, population: 1_101_718, seismicZone: 2 },
  { id: 'vijayawada', name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648, population: 1_048_240, seismicZone: 3 },
  { id: 'chandigarh', name: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794, population: 1_026_656, seismicZone: 4 },
  { id: 'raipur', name: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296, population: 1_010_087, seismicZone: 2 },
  { id: 'mysuru', name: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394, population: 983_893, seismicZone: 2 },
  { id: 'guwahati', name: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362, population: 968_549, seismicZone: 5 },
  { id: 'hubballi', name: 'Hubballi-Dharwad', state: 'Karnataka', lat: 15.3647, lng: 75.124, population: 943_857, seismicZone: 2 },
  { id: 'bhubaneswar', name: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245, population: 885_363, seismicZone: 3 },
  { id: 'dehradun', name: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322, population: 714_223, seismicZone: 4 },
  { id: 'jammu', name: 'Jammu', state: 'Jammu and Kashmir', lat: 32.7266, lng: 74.857, population: 657_302, seismicZone: 4 },
  { id: 'udaipur', name: 'Udaipur', state: 'Rajasthan', lat: 24.5854, lng: 73.7125, population: 474_531, seismicZone: 2 },
  { id: 'imphal', name: 'Imphal', state: 'Manipur', lat: 24.817, lng: 93.9368, population: 417_511, seismicZone: 5 },
  { id: 'agartala', name: 'Agartala', state: 'Tripura', lat: 23.8315, lng: 91.2868, population: 400_004, seismicZone: 5 },
  { id: 'shillong', name: 'Shillong', state: 'Meghalaya', lat: 25.5788, lng: 91.8933, population: 354_325, seismicZone: 5 },
  { id: 'aizawl', name: 'Aizawl', state: 'Mizoram', lat: 23.7271, lng: 92.7176, population: 293_416, seismicZone: 5 },
  { id: 'shimla', name: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734, population: 171_640, seismicZone: 4 },
  { id: 'kohima', name: 'Kohima', state: 'Nagaland', lat: 25.6751, lng: 94.1086, population: 99_039, seismicZone: 5 },
  { id: 'panaji', name: 'Panaji', state: 'Goa', lat: 15.4909, lng: 73.8278, population: 114_405, seismicZone: 3 },
];
