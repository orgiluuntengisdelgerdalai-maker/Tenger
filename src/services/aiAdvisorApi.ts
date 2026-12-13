import type { LocationSmokeController } from '../hooks/useLocationSmoke';
import type { AirApiResponse, CityWeatherData } from '../types/weather';
import { windDegToCompassMn } from '../utils/formatters';

export interface AdvisorBrief {
  headline: string;
  outdoorWindow: string;
  clothing: string;
  airProtection: string;
  travelSafety: string;
  tips: string[];
}

export interface AdvisorChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export interface AdvisorWeatherContext {
  cityName: string;
  regionName: string;
  tempC: number;
  feelsLikeC: number;
  highC: number;
  lowC: number;
  conditionLabel: string;
  precipProb: number;
  windKmh: number;
  windGustKmh: number;
  windDirMn: string;
  humidity: number;
  pressureHpa: number;
  snowDepthCm: number;
  uvIndex: number;
  aqi: number;
  pm25: number;
  pm10: number;
  so2: number;
  no2: number;
  co: number;
  hourlySummary: { time: string; tempC: number; conditionLabel: string }[];
  dailySummary: { dayName: string; dateStr: string; lowC: number; maxC: number; conditionLabel: string }[];
  ubSpot?: { name: string; aqi: number; pm25: number } | null;
  ubAvgAqi?: number | null;
  cleanestStation?: string | null;
  dirtiestStation?: string | null;
}

export function buildAdvisorContext(
  city: CityWeatherData,
  airData: AirApiResponse | null,
  locationSmoke: LocationSmokeController
): AdvisorWeatherContext {
  const cleanest = airData?.cleanest3?.[0];
  const dirtiest = airData?.dirtiest3?.[0];

  return {
    cityName: city.nameMn,
    regionName: city.regionMn,
    tempC: city.currentTempC,
    feelsLikeC: city.feelsLikeC,
    highC: city.highC,
    lowC: city.lowC,
    conditionLabel: city.conditionLabel,
    precipProb: city.precipProb,
    windKmh: city.windKmh,
    windGustKmh: city.windGustKmh,
    windDirMn: windDegToCompassMn(city.windDirDeg),
    humidity: city.humidity,
    pressureHpa: city.pressureHpa,
    snowDepthCm: city.snowDepthCm,
    uvIndex: city.uvIndex,
    aqi: city.aqi,
    pm25: city.pm25,
    pm10: city.pm10,
    so2: city.so2,
    no2: city.no2,
    co: city.co,
    hourlySummary: city.hourly.slice(0, 12).map((h) => ({
      time: h.time,
      tempC: h.tempC,
      conditionLabel: h.conditionLabel,
    })),
    dailySummary: city.daily.slice(0, 5).map((d) => ({
      dayName: d.dayName,
      dateStr: d.dateStr,
      lowC: d.minC,
      maxC: d.maxC,
      conditionLabel: d.conditionLabel,
    })),
    ubSpot: locationSmoke
      ? {
          name: locationSmoke.resolvedLocationName,
          aqi: locationSmoke.localEstimate.estimatedAqi,
          pm25: locationSmoke.localEstimate.approxPm25,
        }
      : null,
    ubAvgAqi: airData?.avgAqi ?? null,
    cleanestStation: cleanest ? `${cleanest.name} (${cleanest.aqi} AQI)` : null,
    dirtiestStation: dirtiest ? `${dirtiest.name} (${dirtiest.aqi} AQI)` : null,
  };
}

export async function fetchAdvisorBrief(
  context: AdvisorWeatherContext
): Promise<AdvisorBrief> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch('/api/ai-advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ mode: 'brief', context }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.brief) {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : 'AI зөвлөгчийн өдрийн тойм авахад алдаа гарлаа.'
      );
    }

    return json.brief as AdvisorBrief;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function sendAdvisorChat(
  messages: Pick<AdvisorChatMessage, 'role' | 'text'>[],
  context: AdvisorWeatherContext
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 22000);

  try {
    const res = await fetch('/api/ai-advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ mode: 'chat', messages, context }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || typeof json?.reply !== 'string') {
      throw new Error(
        typeof json?.error === 'string'
          ? json.error
          : 'AI зөвлөгчөөс хариу авахад алдаа гарлаа.'
      );
    }

    return json.reply;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
