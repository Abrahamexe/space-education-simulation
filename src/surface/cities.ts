import { tx } from '../i18n/core.ts';
/**
 * Observing sites to pick from: Turkish cities first, then well-known places worldwide, observatories
 * and the polar / equatorial extremes that show the sky's geometry best. Latitude north +, longitude
 * east +, height in metres (city centre; observatories at the dome).
 */
export interface City {
  name: string;
  country: string;
  lat: number;
  lon: number;
  h: number;
  /** Typical Bortle class of the site (city centres bright, observatories dark). */
  bortle: number;
}

export const CITIES: readonly City[] = [
  { name: 'Ankara', country: 'TR', lat: 39.925, lon: 32.837, h: 938, bortle: 8 },
  { name: tx('İstanbul'), country: 'TR', lat: 41.008, lon: 28.978, h: 40, bortle: 9 },
  { name: tx('İzmir'), country: 'TR', lat: 38.423, lon: 27.143, h: 25, bortle: 8 },
  { name: 'Bursa', country: 'TR', lat: 40.183, lon: 29.067, h: 155, bortle: 8 },
  { name: 'Antalya', country: 'TR', lat: 36.897, lon: 30.713, h: 30, bortle: 8 },
  { name: 'Adana', country: 'TR', lat: 37.0, lon: 35.321, h: 23, bortle: 8 },
  { name: 'Konya', country: 'TR', lat: 37.871, lon: 32.485, h: 1016, bortle: 7 },
  { name: 'Gaziantep', country: 'TR', lat: 37.066, lon: 37.383, h: 850, bortle: 7 },
  { name: tx('Şanlıurfa'), country: 'TR', lat: 37.159, lon: 38.796, h: 518, bortle: 7 },
  { name: tx('Diyarbakır'), country: 'TR', lat: 37.914, lon: 40.23, h: 675, bortle: 7 },
  { name: 'Kayseri', country: 'TR', lat: 38.734, lon: 35.467, h: 1054, bortle: 7 },
  { name: tx('Eskişehir'), country: 'TR', lat: 39.776, lon: 30.52, h: 790, bortle: 7 },
  { name: 'Samsun', country: 'TR', lat: 41.286, lon: 36.33, h: 4, bortle: 7 },
  { name: 'Trabzon', country: 'TR', lat: 41.003, lon: 39.717, h: 37, bortle: 7 },
  { name: 'Erzurum', country: 'TR', lat: 39.904, lon: 41.268, h: 1893, bortle: 6 },
  { name: 'Van', country: 'TR', lat: 38.501, lon: 43.373, h: 1727, bortle: 6 },
  { name: 'Malatya', country: 'TR', lat: 38.355, lon: 38.309, h: 964, bortle: 7 },
  { name: 'Mersin', country: 'TR', lat: 36.812, lon: 34.641, h: 10, bortle: 8 },
  { name: 'Denizli', country: 'TR', lat: 37.774, lon: 29.087, h: 354, bortle: 7 },
  { name: 'Sivas', country: 'TR', lat: 39.748, lon: 37.017, h: 1285, bortle: 6 },
  { name: 'Edirne', country: 'TR', lat: 41.677, lon: 26.556, h: 42, bortle: 6 },
  { name: 'Kars', country: 'TR', lat: 40.602, lon: 43.097, h: 1768, bortle: 5 },
  { name: 'Hakkari', country: 'TR', lat: 37.574, lon: 43.74, h: 1700, bortle: 4 },
  { name: 'Sinop', country: 'TR', lat: 42.026, lon: 35.151, h: 30, bortle: 5 },
  { name: tx('Kaş'), country: 'TR', lat: 36.2, lon: 29.64, h: 20, bortle: 4 },
  { name: tx('TÜBİTAK Ulusal Gözlemevi (Saklıkent)'), country: 'TR', lat: 36.825, lon: 30.336, h: 2500, bortle: 2 },
  { name: tx('Doğu Anadolu Gözlemevi (Karakaya)'), country: 'TR', lat: 39.78, lon: 41.233, h: 3170, bortle: 2 },
  { name: 'Londra', country: 'GB', lat: 51.507, lon: -0.128, h: 11, bortle: 9 },
  { name: 'Greenwich', country: 'GB', lat: 51.4769, lon: -0.0005, h: 46, bortle: 9 },
  { name: 'Paris', country: 'FR', lat: 48.857, lon: 2.352, h: 35, bortle: 9 },
  { name: 'Berlin', country: 'DE', lat: 52.52, lon: 13.405, h: 34, bortle: 9 },
  { name: 'Roma', country: 'IT', lat: 41.903, lon: 12.496, h: 21, bortle: 9 },
  { name: 'Madrid', country: 'ES', lat: 40.417, lon: -3.704, h: 657, bortle: 9 },
  { name: 'Burgos', country: 'ES', lat: 42.344, lon: -3.697, h: 860, bortle: 6 },
  { name: 'Reykjavik', country: 'IS', lat: 64.147, lon: -21.943, h: 15, bortle: 6 },
  { name: 'Tromsø', country: 'NO', lat: 69.649, lon: 18.956, h: 10, bortle: 5 },
  { name: 'Moskova', country: 'RU', lat: 55.756, lon: 37.617, h: 156, bortle: 9 },
  { name: 'Kahire', country: 'EG', lat: 30.044, lon: 31.236, h: 23, bortle: 9 },
  { name: 'Nairobi', country: 'KE', lat: -1.286, lon: 36.817, h: 1795, bortle: 8 },
  { name: 'Cape Town', country: 'ZA', lat: -33.925, lon: 18.424, h: 15, bortle: 8 },
  { name: 'SALT (Sutherland)', country: 'ZA', lat: -32.376, lon: 20.811, h: 1798, bortle: 1 },
  { name: 'Dubai', country: 'AE', lat: 25.205, lon: 55.271, h: 5, bortle: 9 },
  { name: 'Tahran', country: 'IR', lat: 35.689, lon: 51.389, h: 1190, bortle: 9 },
  { name: 'Delhi', country: 'IN', lat: 28.614, lon: 77.209, h: 216, bortle: 9 },
  { name: 'Pekin', country: 'CN', lat: 39.904, lon: 116.407, h: 44, bortle: 9 },
  { name: 'Tokyo', country: 'JP', lat: 35.676, lon: 139.65, h: 40, bortle: 9 },
  { name: 'Singapur', country: 'SG', lat: 1.352, lon: 103.82, h: 15, bortle: 9 },
  { name: 'Sidney', country: 'AU', lat: -33.869, lon: 151.209, h: 58, bortle: 8 },
  { name: 'Siding Spring', country: 'AU', lat: -31.273, lon: 149.061, h: 1165, bortle: 2 },
  { name: 'Auckland', country: 'NZ', lat: -36.848, lon: 174.763, h: 26, bortle: 8 },
  { name: 'New York', country: 'US', lat: 40.713, lon: -74.006, h: 10, bortle: 9 },
  { name: 'Los Angeles', country: 'US', lat: 34.052, lon: -118.244, h: 89, bortle: 9 },
  { name: 'Mauna Kea', country: 'US', lat: 19.8207, lon: -155.4681, h: 4205, bortle: 1 },
  { name: 'Mexico City', country: 'MX', lat: 19.433, lon: -99.133, h: 2240, bortle: 9 },
  { name: 'Quito', country: 'EC', lat: -0.18, lon: -78.468, h: 2850, bortle: 8 },
  { name: 'Rio de Janeiro', country: 'BR', lat: -22.907, lon: -43.173, h: 5, bortle: 9 },
  { name: 'Buenos Aires', country: 'AR', lat: -34.604, lon: -58.382, h: 25, bortle: 9 },
  { name: 'Paranal (VLT)', country: 'CL', lat: -24.6275, lon: -70.4044, h: 2635, bortle: 1 },
  { name: 'Atacama (ALMA)', country: 'CL', lat: -23.0293, lon: -67.7549, h: 5058, bortle: 1 },
  { name: 'Kuzey Kutbu', country: '—', lat: 90, lon: 0, h: 0, bortle: 1 },
  { name: 'Ekvator (0°, 0°)', country: '—', lat: 0, lon: 0, h: 0, bortle: 1 },
  { name: tx('Güney Kutbu (Amundsen–Scott)'), country: 'AQ', lat: -90, lon: 0, h: 2835, bortle: 1 },
];

export const DEFAULT_CITY = CITIES[0];
