// cities.ts: a fixed list of cities to pick from. The app never looks up where you are;
// the person chooses a city, and only its latitude and longitude are used (for sunset).

export interface City {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export const CITIES: City[] = [
  // India
  { id: "mumbai", name: "Mumbai", country: "India", lat: 19.076, lon: 72.8777 },
  { id: "delhi", name: "Delhi", country: "India", lat: 28.6139, lon: 77.209 },
  { id: "bengaluru", name: "Bengaluru", country: "India", lat: 12.9716, lon: 77.5946 },
  { id: "pune", name: "Pune", country: "India", lat: 18.5204, lon: 73.8567 },
  { id: "hyderabad", name: "Hyderabad", country: "India", lat: 17.385, lon: 78.4867 },
  { id: "chennai", name: "Chennai", country: "India", lat: 13.0827, lon: 80.2707 },
  { id: "kolkata", name: "Kolkata", country: "India", lat: 22.5726, lon: 88.3639 },
  { id: "ahmedabad", name: "Ahmedabad", country: "India", lat: 23.0225, lon: 72.5714 },
  { id: "jaipur", name: "Jaipur", country: "India", lat: 26.9124, lon: 75.7873 },
  { id: "chandigarh", name: "Chandigarh", country: "India", lat: 30.7333, lon: 76.7794 },
  // Japan
  { id: "tokyo", name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { id: "osaka", name: "Osaka", country: "Japan", lat: 34.6937, lon: 135.5023 },
  { id: "kyoto", name: "Kyoto", country: "Japan", lat: 35.0116, lon: 135.7681 },
  { id: "yokohama", name: "Yokohama", country: "Japan", lat: 35.4437, lon: 139.638 },
  { id: "sapporo", name: "Sapporo", country: "Japan", lat: 43.0618, lon: 141.3545 },
  { id: "fukuoka", name: "Fukuoka", country: "Japan", lat: 33.5904, lon: 130.4017 },
  // Asia and Pacific
  { id: "seoul", name: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.978 },
  { id: "singapore", name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198 },
  { id: "bangkok", name: "Bangkok", country: "Thailand", lat: 13.7563, lon: 100.5018 },
  { id: "hongkong", name: "Hong Kong", country: "China", lat: 22.3193, lon: 114.1694 },
  { id: "shanghai", name: "Shanghai", country: "China", lat: 31.2304, lon: 121.4737 },
  { id: "dubai", name: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708 },
  { id: "sydney", name: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093 },
  { id: "melbourne", name: "Melbourne", country: "Australia", lat: -37.8136, lon: 144.9631 },
  { id: "auckland", name: "Auckland", country: "New Zealand", lat: -36.8485, lon: 174.7633 },
  // Europe
  { id: "london", name: "London", country: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  { id: "dublin", name: "Dublin", country: "Ireland", lat: 53.3498, lon: -6.2603 },
  { id: "paris", name: "Paris", country: "France", lat: 48.8566, lon: 2.3522 },
  { id: "berlin", name: "Berlin", country: "Germany", lat: 52.52, lon: 13.405 },
  { id: "amsterdam", name: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041 },
  { id: "madrid", name: "Madrid", country: "Spain", lat: 40.4168, lon: -3.7038 },
  { id: "barcelona", name: "Barcelona", country: "Spain", lat: 41.3874, lon: 2.1686 },
  { id: "rome", name: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964 },
  { id: "stockholm", name: "Stockholm", country: "Sweden", lat: 59.3293, lon: 18.0686 },
  { id: "lisbon", name: "Lisbon", country: "Portugal", lat: 38.7223, lon: -9.1393 },
  // Americas
  { id: "newyork", name: "New York", country: "United States", lat: 40.7128, lon: -74.006 },
  { id: "sanfrancisco", name: "San Francisco", country: "United States", lat: 37.7749, lon: -122.4194 },
  { id: "losangeles", name: "Los Angeles", country: "United States", lat: 34.0522, lon: -118.2437 },
  { id: "chicago", name: "Chicago", country: "United States", lat: 41.8781, lon: -87.6298 },
  { id: "seattle", name: "Seattle", country: "United States", lat: 47.6062, lon: -122.3321 },
  { id: "austin", name: "Austin", country: "United States", lat: 30.2672, lon: -97.7431 },
  { id: "toronto", name: "Toronto", country: "Canada", lat: 43.6532, lon: -79.3832 },
  { id: "vancouver", name: "Vancouver", country: "Canada", lat: 49.2827, lon: -123.1207 },
  { id: "mexicocity", name: "Mexico City", country: "Mexico", lat: 19.4326, lon: -99.1332 },
  { id: "saopaulo", name: "Sao Paulo", country: "Brazil", lat: -23.5558, lon: -46.6396 },
  // Africa
  { id: "capetown", name: "Cape Town", country: "South Africa", lat: -33.9249, lon: 18.4241 },
  { id: "nairobi", name: "Nairobi", country: "Kenya", lat: -1.2921, lon: 36.8219 },
  { id: "lagos", name: "Lagos", country: "Nigeria", lat: 6.5244, lon: 3.3792 },
  { id: "cairo", name: "Cairo", country: "Egypt", lat: 30.0444, lon: 31.2357 },
];

export function cityById(id: string): City | undefined {
  return CITIES.find((c) => c.id === id);
}
