import type { WaqiStation } from '../types/weather';
import { getAqiTier } from './formatters';

export interface UbPresetLocation {
  id: string;
  nameMn: string;
  zoneMn: string;
  lat: number;
  lng: number;
}

export const UB_CENTER = { lat: 47.9188, lng: 106.9177 };

export const UB_PRESET_LOCATIONS: UbPresetLocation[] = [
  { id: 'sukhbaatar', nameMn: 'Сүхбаатарын талбай', zoneMn: 'Төв · Сүхбаатар', lat: 47.9188, lng: 106.9177 },
  { id: 'bayankhoshuu', nameMn: 'Баянхошуу', zoneMn: 'Сонгинохайрхан · Гэр хороолол', lat: 47.9636, lng: 106.8264 },
  { id: 'zuun_ail', nameMn: '100 айл', zoneMn: 'Сүхбаатар · Хойд', lat: 47.9329, lng: 106.9214 },
  { id: 'baruun4', nameMn: 'Баруун 4 зам', zoneMn: 'Баянгол · Төв зам', lat: 47.9159, lng: 106.8950 },
  { id: 'yarmag', nameMn: 'Яармаг', zoneMn: 'Хан-Уул · Баруун урд', lat: 47.8781, lng: 106.8211 },
  { id: 'zaisan', nameMn: 'Зайсан', zoneMn: 'Хан-Уул · Урд ам', lat: 47.8825, lng: 106.9122 },
  { id: 'amgalan', nameMn: 'Амгалан', zoneMn: 'Баянзүрх · Зүүн', lat: 47.9122, lng: 107.0189 },
];

export interface StationWithDistance extends WaqiStation {
  distanceKm: number;
}

export interface LocalSmokeEstimate {
  estimatedAqi: number;
  levelMn: string;
  approxPm25: number;
  insideUb: boolean;
  distanceFromUbKm: number;
  nearestStation: StationWithDistance | null;
  nearbyStations: StationWithDistance[];
  methodLabelMn: string;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceMn(km: number): string {
  if (!Number.isFinite(km)) return '--';
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))} м`;
  }
  return `${km.toFixed(1)} км`;
}

export function isWithinUlaanbaatar(lat: number, lng: number): boolean {
  return lat >= 47.70 && lat <= 48.08 && lng >= 106.50 && lng <= 107.30;
}

/**
 * Rough US EPA AQI -> PM2.5 (µg/m³) piecewise linear conversion for display context
 */
export function aqiToApproxPm25(aqi: number): number {
  const val = Math.max(0, aqi);
  if (val <= 50) return Number(((val / 50) * 12).toFixed(1));
  if (val <= 100) return Number((12.1 + ((val - 51) / 49) * 23.3).toFixed(1));
  if (val <= 150) return Number((35.5 + ((val - 101) / 49) * 19.9).toFixed(1));
  if (val <= 200) return Number((55.5 + ((val - 151) / 49) * 94.9).toFixed(1));
  if (val <= 300) return Number((150.5 + ((val - 201) / 99) * 99.9).toFixed(1));
  return Number((250.5 + ((val - 301) / 199) * 249.5).toFixed(1));
}

export function estimateLocalSmoke(
  lat: number,
  lng: number,
  stations: WaqiStation[],
  googleAqi?: number | null,
  googlePm25?: number | null
): LocalSmokeEstimate {
  const distanceFromUbKm = haversineKm(lat, lng, UB_CENTER.lat, UB_CENTER.lng);
  const insideUb = isWithinUlaanbaatar(lat, lng);

  const sorted: StationWithDistance[] = stations
    .map((st) => ({
      ...st,
      distanceKm: haversineKm(lat, lng, st.lat, st.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const nearestStation = sorted[0] ?? null;
  const nearbyStations = sorted.slice(0, 3);

  let idwAqi = 0;
  if (sorted.length > 0) {
    let weightSum = 0;
    let weightedValue = 0;
    for (const st of sorted.slice(0, 5)) {
      const clampedDist = Math.max(0.15, st.distanceKm);
      const w = 1 / (clampedDist * clampedDist);
      weightSum += w;
      weightedValue += st.aqi * w;
    }
    idwAqi = weightSum > 0 ? Math.round(weightedValue / weightSum) : sorted[0].aqi;
  }

  let estimatedAqi = idwAqi;
  let methodLabelMn = `Ойрын ${Math.min(5, sorted.length)} станцын зайн жигнэлт (IDW)`;

  if (typeof googleAqi === 'number' && Number.isFinite(googleAqi) && googleAqi > 0) {
    if (sorted.length > 0 && insideUb) {
      estimatedAqi = Math.round(idwAqi * 0.7 + googleAqi * 0.3);
      methodLabelMn = 'WAQI станцууд + Google Air Quality хосолсон тооцоо';
    } else {
      estimatedAqi = Math.round(googleAqi);
      methodLabelMn = 'Google Air Quality шууд хэмжилт';
    }
  }

  const tier = getAqiTier(estimatedAqi);
  const approxPm25 =
    typeof googlePm25 === 'number' && Number.isFinite(googlePm25) && !insideUb
      ? googlePm25
      : aqiToApproxPm25(estimatedAqi);

  return {
    estimatedAqi,
    levelMn: tier.labelMn,
    approxPm25,
    insideUb,
    distanceFromUbKm,
    nearestStation,
    nearbyStations,
    methodLabelMn,
  };
}
