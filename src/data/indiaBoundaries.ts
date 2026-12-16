export interface IndiaGazetteerEntry {
  name: string;
  state: string;
  type: 'state' | 'city' | 'district';
  lat: number;
  lng: number;
  zoom: number;
}

export const INDIA_GAZETTEER: IndiaGazetteerEntry[] = [
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', type: 'city', lat: 17.6868, lng: 83.2185, zoom: 11 },
  { name: 'Vijayawada', state: 'Andhra Pradesh', type: 'city', lat: 16.5062, lng: 80.648, zoom: 11 },
  { name: 'Bapatla', state: 'Andhra Pradesh', type: 'district', lat: 15.9044, lng: 80.4675, zoom: 10 },
  { name: 'Machilipatnam', state: 'Andhra Pradesh', type: 'city', lat: 16.1875, lng: 81.1389, zoom: 11 },
  { name: 'Chennai', state: 'Tamil Nadu', type: 'city', lat: 13.0827, lng: 80.2707, zoom: 11 },
  { name: 'Adyar / Saidapet', state: 'Tamil Nadu', type: 'district', lat: 13.0067, lng: 80.2206, zoom: 12 },
  { name: 'Bhubaneswar', state: 'Odisha', type: 'city', lat: 20.2961, lng: 85.8245, zoom: 11 },
  { name: 'Puri', state: 'Odisha', type: 'district', lat: 19.8135, lng: 85.8312, zoom: 11 },
  { name: 'Kolkata', state: 'West Bengal', type: 'city', lat: 22.5726, lng: 88.3639, zoom: 11 },
  { name: 'Mumbai', state: 'Maharashtra', type: 'city', lat: 19.076, lng: 72.8777, zoom: 11 },
  { name: 'Surat', state: 'Gujarat', type: 'city', lat: 21.1702, lng: 72.8311, zoom: 11 },
  { name: 'Guwahati', state: 'Assam', type: 'city', lat: 26.1445, lng: 91.7362, zoom: 11 },
  { name: 'Patna', state: 'Bihar', type: 'city', lat: 25.5941, lng: 85.1376, zoom: 11 },
  { name: 'Kullu', state: 'Himachal Pradesh', type: 'district', lat: 31.9579, lng: 77.1095, zoom: 10 },
  { name: 'Wayanad', state: 'Kerala', type: 'district', lat: 11.6854, lng: 76.132, zoom: 10 },
  { name: 'Thiruvananthapuram', state: 'Kerala', type: 'city', lat: 8.5241, lng: 76.9366, zoom: 11 },
  { name: 'Hyderabad', state: 'Telangana', type: 'city', lat: 17.385, lng: 78.4867, zoom: 11 },
  { name: 'Bengaluru', state: 'Karnataka', type: 'city', lat: 12.9716, lng: 77.5946, zoom: 11 },
  { name: 'Delhi NCT', state: 'Delhi', type: 'state', lat: 28.6139, lng: 77.209, zoom: 10 },
  { name: 'Barmer', state: 'Rajasthan', type: 'district', lat: 25.7463, lng: 71.3924, zoom: 10 },
  { name: 'Andhra Pradesh', state: 'Andhra Pradesh', type: 'state', lat: 15.9129, lng: 79.74, zoom: 7 },
  { name: 'Tamil Nadu', state: 'Tamil Nadu', type: 'state', lat: 11.1271, lng: 78.6569, zoom: 7 },
  { name: 'Odisha', state: 'Odisha', type: 'state', lat: 20.9517, lng: 85.0985, zoom: 7 },
  { name: 'Assam', state: 'Assam', type: 'state', lat: 26.2006, lng: 92.9376, zoom: 7 },
];

export interface StateBoundaryFeature {
  name: string;
  code: string;
  zone: string;
  coordinates: [number, number][]; // [lat, lng] simplified administrative envelopes
}

export const INDIA_STATE_BOUNDARIES: StateBoundaryFeature[] = [
  {
    name: 'Andhra Pradesh',
    code: 'AP',
    zone: 'East Coast Cyclone & Godavari Basin',
    coordinates: [
      [19.1, 84.7], [18.2, 83.9], [17.6, 83.3], [16.5, 82.3], [15.8, 80.7],
      [14.4, 80.2], [13.5, 80.1], [13.1, 78.5], [14.5, 77.0], [16.0, 77.3],
      [17.2, 79.5], [17.9, 81.2], [19.1, 84.7],
    ],
  },
  {
    name: 'Tamil Nadu',
    code: 'TN',
    zone: 'Coromandel Coast & Cauvery Delta',
    coordinates: [
      [13.5, 80.3], [12.5, 80.2], [11.2, 79.8], [9.2, 79.3], [8.1, 77.5],
      [9.5, 77.2], [11.4, 76.5], [12.8, 77.8], [13.5, 80.3],
    ],
  },
  {
    name: 'Odisha',
    code: 'OD',
    zone: 'Mahanadi Delta & Cyclone Corridor',
    coordinates: [
      [22.5, 87.4], [21.5, 87.1], [20.3, 86.7], [19.2, 84.9], [18.1, 82.1],
      [20.2, 82.6], [22.2, 84.0], [22.5, 87.4],
    ],
  },
  {
    name: 'Kerala',
    code: 'KL',
    zone: 'Western Ghats Landslide & Monsoon Belt',
    coordinates: [
      [12.7, 74.9], [11.2, 75.7], [9.9, 76.2], [8.3, 77.1], [9.6, 77.3],
      [11.6, 76.5], [12.7, 75.3], [12.7, 74.9],
    ],
  },
  {
    name: 'Gujarat',
    code: 'GJ',
    zone: 'Kutch Seismic & Arabian Sea Coast',
    coordinates: [
      [24.6, 68.7], [23.2, 68.6], [21.6, 69.5], [20.7, 72.8], [21.8, 74.2],
      [24.4, 72.5], [24.6, 68.7],
    ],
  },
  {
    name: 'Assam',
    code: 'AS',
    zone: 'Brahmaputra & Barak Flood Plains',
    coordinates: [
      [27.8, 95.9], [26.8, 94.6], [24.7, 93.1], [24.5, 92.3], [26.0, 89.9],
      [26.9, 90.5], [27.8, 95.9],
    ],
  },
  {
    name: 'Himachal Pradesh',
    code: 'HP',
    zone: 'Himalayan Landslide & Flash Flood Zone',
    coordinates: [
      [33.1, 76.2], [32.3, 78.7], [31.0, 78.9], [30.4, 77.2], [31.9, 75.7],
      [33.1, 76.2],
    ],
  },
  {
    name: 'Maharashtra',
    code: 'MH',
    zone: 'Konkan Coast & Sahyadri Flood Belt',
    coordinates: [
      [21.6, 74.2], [21.2, 80.4], [19.0, 80.3], [17.8, 77.4], [15.8, 73.7],
      [19.1, 72.8], [20.7, 72.8], [21.6, 74.2],
    ],
  },
];

