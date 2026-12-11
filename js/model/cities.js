// The five study cities, in display order.
export const CITIES = [
  { id: 'honolulu', name: 'Honolulu', lat: 21.3069, lon: -157.8583, tz: 'Pacific/Honolulu' },
  { id: 'miami', name: 'Miami', lat: 25.7617, lon: -80.1918, tz: 'America/New_York' },
  { id: 'san-francisco', name: 'San Francisco', lat: 37.7749, lon: -122.4194, tz: 'America/Los_Angeles' },
  { id: 'nyc', name: 'New York City', lat: 40.7128, lon: -74.0060, tz: 'America/New_York' },
  { id: 'seattle', name: 'Seattle', lat: 47.6062, lon: -122.3321, tz: 'America/Los_Angeles' },
];

export function getCity(id) {
  return CITIES.find(c => c.id === id);
}
