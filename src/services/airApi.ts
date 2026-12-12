import { BASE_UB_DISTRICTS, FALLBACK_HOURLY_AQI } from '../data/mongoliaData';
import type { AirApiResponse, AirReadingPoint, WaqiStation } from '../types/weather';
import { getAqiTier } from '../utils/formatters';

export interface AirFetchResult {
  data: AirApiResponse;
  source: 'api' | 'fallback';
  noticeMn?: string;
}

function buildFallbackAirData(): AirApiResponse {
  const stations: WaqiStation[] = BASE_UB_DISTRICTS.map((d, idx) => ({
    uid: 9000 + idx,
    name: d.nameMn,
    lat: 47.91,
    lon: 106.91,
    aqi: d.aqi,
    level: getAqiTier(d.aqi).labelMn,
    time: new Date().toISOString(),
  }));

  const avgAqi = Math.round(
    stations.reduce((sum, s) => sum + s.aqi, 0) / Math.max(1, stations.length)
  );
  const cleanest3 = [...stations].sort((a, b) => a.aqi - b.aqi).slice(0, 3);
  const dirtiest3 = [...stations].sort((a, b) => b.aqi - a.aqi).slice(0, 3);

  const now = Date.now();
  const history: AirReadingPoint[] = FALLBACK_HOURLY_AQI.map((pt, idx) => {
    const offsetHours = (FALLBACK_HOURLY_AQI.length - 1 - idx) * 4;
    return {
      avgAqi: pt.aqi,
      level: getAqiTier(pt.aqi).labelMn,
      stationCount: stations.length,
      at: new Date(now - offsetHours * 60 * 60 * 1000).toISOString(),
    };
  });

  return {
    stations,
    avgAqi,
    level: getAqiTier(avgAqi).labelMn,
    cleanest3,
    dirtiest3,
    updatedAt: new Date().toISOString(),
    history,
    cached: false,
  };
}

export async function fetchAirFromBackend(): Promise<AirFetchResult> {
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8500);

    const res = await fetch('/api/air', { signal: controller.signal });
    window.clearTimeout(timeoutId);

    const json = await res.json().catch(() => null);

    if (!res.ok || !json || !Array.isArray(json.stations)) {
      return {
        data: buildFallbackAirData(),
        source: 'fallback',
        noticeMn:
          typeof json?.error === 'string'
            ? json.error
            : '/api/air үйлчилгээтэй холбогдож чадсангүй — түр загвар өгөгдөл харуулж байна.',
      };
    }

    return {
      data: {
        stations: json.stations,
        avgAqi: Number(json.avgAqi) || 0,
        level: typeof json.level === 'string' ? json.level : getAqiTier(Number(json.avgAqi) || 0).labelMn,
        cleanest3: Array.isArray(json.cleanest3) ? json.cleanest3 : [],
        dirtiest3: Array.isArray(json.dirtiest3) ? json.dirtiest3 : [],
        updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : new Date().toISOString(),
        history: Array.isArray(json.history) ? json.history : [],
        cached: Boolean(json.cached),
      },
      source: 'api',
    };
  } catch {
    return {
      data: buildFallbackAirData(),
      source: 'fallback',
      noticeMn: '/api/air сүлжээний холболт амжилтгүй — түр загвар өгөгдөл харуулж байна.',
    };
  }
}
