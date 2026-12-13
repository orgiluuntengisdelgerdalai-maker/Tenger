import {
  BASE_UB_DISTRICTS,
  buildFallbackCityFromSoum,
  FALLBACK_HOURLY_AQI,
  INITIAL_MONGOLIA_CITIES,
} from '../data/mongoliaData';
import type {
  CityWeatherData,
  DailyForecast,
  DistrictStation,
  HourlyAqiPoint,
  HourlySlot,
  SoumLocation,
} from '../types/weather';
import {
  formatMongolianDay,
  getUlaanbaatarNow,
  pm25ToUsAqi,
  wmoToMongolian,
} from '../utils/formatters';

interface LiveWeatherBundle {
  cities: CityWeatherData[];
  districts: DistrictStation[];
  hourlyAqi: HourlyAqiPoint[];
  isLive: boolean;
  updatedAtMn: string;
}

const CACHE_KEY = 'tenger_live_bundle_v3';
const CACHE_TTL_MS = 5 * 60 * 1000;

const soumLiveCache = new Map<string, { ts: number; data: CityWeatherData }>();

function extractTimeHHMM(isoDateTime?: string): string {
  if (!isoDateTime || !isoDateTime.includes('T')) return '08:00';
  return isoDateTime.split('T')[1].slice(0, 5);
}

function buildAdvisoryMn(city: CityWeatherData): string {
  if (city.currentTempC <= -25) {
    return `Хэт хүйтэрч ${city.currentTempC}°C хүрсэн тул гадаа удаан ажиллахдаа дулаан хувцаслаж, хөдөлгүүрийн халаалтыг хянана уу.`;
  }
  if (city.aqi >= 100) {
    return `Орой болон шөнийн цагаар агаарын урсгал суларч утаа тогтох төлөвтэй тул KN95 амны хаалт хэрэглэхийг зөвлөж байна.`;
  }
  if (city.windKmh >= 20) {
    return `Баруун хойноос ${city.windKmh} км/ц хурдтай жиндүү салхи үлээж, хөдөө орон нутгийн замд цасан шуурга шуурч болзошгүй.`;
  }
  return `Тогтуун цэлмэг өдөр үргэлжилж, өдрийн цагаар салхи утааг сийрэгжүүлэх таатай нөхцөл бүрдэж байна.`;
}

function mergeOpenMeteoIntoCity(base: CityWeatherData, w: any, aq: any): CityWeatherData {
  if (!w || !w.current) {
    return base;
  }

  const curr = w.current;
  const isDay = curr.is_day === 1;
  const windKmh = Math.round(curr.wind_speed_10m ?? base.windKmh);
  const wmo = wmoToMongolian(curr.weather_code ?? 0, isDay, windKmh);

  const hourlyTimes: string[] = Array.isArray(w.hourly?.time) ? w.hourly.time : [];
  const currHourPrefix = typeof curr.time === 'string' ? curr.time.slice(0, 13) : '';
  const foundHourIdx = currHourPrefix
    ? hourlyTimes.findIndex((t) => typeof t === 'string' && t.startsWith(currHourPrefix))
    : -1;
  const startHourIdx = foundHourIdx >= 0 ? foundHourIdx : getUlaanbaatarNow().hour;

  const hourly: HourlySlot[] = Array.from({ length: 24 }, (_, offset) => {
    const hIdx = startHourIdx + offset;
    const rawTime = hourlyTimes[hIdx];
    const timeStr = rawTime
      ? extractTimeHHMM(rawTime)
      : `${String((startHourIdx + offset) % 24).padStart(2, '0')}:00`;
    const hr = Number.parseInt(timeStr.slice(0, 2), 10);
    const safeHr = Number.isFinite(hr) ? hr : (startHourIdx + offset) % 24;

    const hTemp = w.hourly?.temperature_2m?.[hIdx];
    const hFeels = w.hourly?.apparent_temperature?.[hIdx];
    const hWind = w.hourly?.wind_speed_10m?.[hIdx];
    const hDir = w.hourly?.wind_direction_10m?.[hIdx];
    const hPrecip = w.hourly?.precipitation_probability?.[hIdx];
    const hHum = w.hourly?.relative_humidity_2m?.[hIdx];
    const hCode = w.hourly?.weather_code?.[hIdx] ?? 0;
    const hIsDay = safeHr >= 8 && safeHr <= 17;
    const hWmo = wmoToMongolian(hCode, hIsDay, hWind ?? 0);

    return {
      time: timeStr,
      hour: safeHr,
      tempC: typeof hTemp === 'number' ? Math.round(hTemp) : base.currentTempC,
      feelsLikeC: typeof hFeels === 'number' ? Math.round(hFeels) : base.feelsLikeC,
      windKmh: typeof hWind === 'number' ? Math.round(hWind) : windKmh,
      windDirDeg: typeof hDir === 'number' ? Math.round(hDir) : base.windDirDeg,
      precipProb: typeof hPrecip === 'number' ? Math.round(hPrecip) : 5,
      humidity: typeof hHum === 'number' ? Math.round(hHum) : base.humidity,
      condition: hWmo.condition,
      conditionLabel: hWmo.label,
    };
  });

  const dailyTimes: string[] = w.daily?.time ?? [];
  const daily: DailyForecast[] = dailyTimes.slice(0, 7).map((isoDate: string, dIdx: number) => {
    const { dayName, shortDate } = formatMongolianDay(isoDate, dIdx);
    const dCode = w.daily?.weather_code?.[dIdx] ?? 0;
    const dWindMax = Math.round(w.daily?.wind_speed_10m_max?.[dIdx] ?? 14);
    const dWmo = wmoToMongolian(dCode, true, dWindMax);
    return {
      dateStr: shortDate,
      dayName,
      condition: dWmo.condition,
      conditionLabel: dWmo.label,
      minC: Math.round(w.daily?.temperature_2m_min?.[dIdx] ?? base.lowC),
      maxC: Math.round(w.daily?.temperature_2m_max?.[dIdx] ?? base.highC),
      precipProb: Math.round(w.daily?.precipitation_probability_max?.[dIdx] ?? 5),
      windMaxKmh: dWindMax,
    };
  });

  const currentPm25 =
    typeof aq?.current?.pm2_5 === 'number' ? Number(aq.current.pm2_5.toFixed(1)) : base.pm25;
  const currentAqi =
    typeof aq?.current?.us_aqi === 'number' && aq.current.us_aqi > 0
      ? Math.round(aq.current.us_aqi)
      : pm25ToUsAqi(currentPm25);

  const currentVisibilityM = w.hourly?.visibility?.[12];
  const currentDew = w.hourly?.dew_point_2m?.[12];
  const currentSnowDepthM = w.hourly?.snow_depth?.[12];

  const merged: CityWeatherData = {
    ...base,
    currentTempC: Math.round(curr.temperature_2m ?? base.currentTempC),
    feelsLikeC: Math.round(curr.apparent_temperature ?? base.feelsLikeC),
    highC: daily[0]?.maxC ?? base.highC,
    lowC: daily[0]?.minC ?? base.lowC,
    condition: wmo.condition,
    conditionLabel: wmo.label,
    precipProb: daily[0]?.precipProb ?? base.precipProb,
    windKmh,
    windGustKmh: Math.round(curr.wind_gusts_10m ?? windKmh * 1.4),
    windDirDeg: Math.round(curr.wind_direction_10m ?? base.windDirDeg),
    pressureHpa: Math.round(curr.surface_pressure ?? base.pressureHpa),
    humidity: Math.round(curr.relative_humidity_2m ?? base.humidity),
    uvIndex: Math.round(w.daily?.uv_index_max?.[0] ?? base.uvIndex),
    visibilityKm:
      typeof currentVisibilityM === 'number'
        ? Number((currentVisibilityM / 1000).toFixed(1))
        : base.visibilityKm,
    dewPointC: typeof currentDew === 'number' ? Math.round(currentDew) : base.dewPointC,
    sunrise: extractTimeHHMM(w.daily?.sunrise?.[0]) || base.sunrise,
    sunset: extractTimeHHMM(w.daily?.sunset?.[0]) || base.sunset,
    snowDepthCm:
      typeof currentSnowDepthM === 'number'
        ? Math.max(0, Math.round(currentSnowDepthM * 100))
        : base.snowDepthCm,
    aqi: currentAqi,
    pm25: currentPm25,
    pm10: typeof aq?.current?.pm10 === 'number' ? Number(aq.current.pm10.toFixed(1)) : base.pm10,
    so2:
      typeof aq?.current?.sulphur_dioxide === 'number'
        ? Math.round(aq.current.sulphur_dioxide)
        : base.so2,
    no2:
      typeof aq?.current?.nitrogen_dioxide === 'number'
        ? Math.round(aq.current.nitrogen_dioxide)
        : base.no2,
    co:
      typeof aq?.current?.carbon_monoxide === 'number'
        ? Number((aq.current.carbon_monoxide / 1000).toFixed(2))
        : base.co,
    o3: typeof aq?.current?.ozone === 'number' ? Math.round(aq.current.ozone) : base.o3,
    hourly: hourly.length >= 12 ? hourly : base.hourly,
    daily: daily.length > 0 ? daily : base.daily,
    advisoryMn: base.advisoryMn,
  };
  merged.advisoryMn = buildAdvisoryMn(merged);
  return merged;
}

async function fetchBatchFromOpenMeteo(
  bases: CityWeatherData[],
  includeAqHourly = false
): Promise<{ cities: CityWeatherData[]; aqArray: any[] }> {
  if (bases.length === 0) return { cities: [], aqArray: [] };

  const lats = bases.map((c) => c.lat.toFixed(4)).join(',');
  const lons = bases.map((c) => c.lon.toFixed(4)).join(',');

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,visibility,dew_point_2m,snow_depth` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=Asia%2FUlaanbaatar&forecast_days=7`;

  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}` +
    `&current=us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone` +
    (includeAqHourly ? `&hourly=us_aqi,pm2_5&forecast_days=2` : `&forecast_days=1`) +
    `&timezone=Asia%2FUlaanbaatar`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    const [weatherRes, aqRes] = await Promise.all([
      fetch(forecastUrl, { signal: controller.signal }),
      fetch(aqUrl, { signal: controller.signal }),
    ]);

    if (!weatherRes.ok) {
      throw new Error(`Weather API status ${weatherRes.status}`);
    }

    const weatherJson = await weatherRes.json();
    const weatherArray = Array.isArray(weatherJson) ? weatherJson : [weatherJson];

    let aqArray: any[] = [];
    if (aqRes.ok) {
      const aqJson = await aqRes.json();
      aqArray = Array.isArray(aqJson) ? aqJson : [aqJson];
    }

    const cities = bases.map((base, idx) =>
      mergeOpenMeteoIntoCity(base, weatherArray[idx], aqArray[idx])
    );

    return { cities, aqArray };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchMongoliaLiveWeather(forceRefresh = false): Promise<LiveWeatherBundle> {
  if (!forceRefresh) {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { ts: number; data: LiveWeatherBundle };
        if (Date.now() - parsed.ts < CACHE_TTL_MS && parsed.data?.cities?.length >= 20) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore storage failures
    }
  }

  try {
    const { cities: updatedCities, aqArray } = await fetchBatchFromOpenMeteo(
      INITIAL_MONGOLIA_CITIES,
      true
    );

    // Calibrate UB districts based on live UB PM2.5 + wind dispersion
    const ubCity = updatedCities[0];
    const ubAq = aqArray[0];
    const calmBonus = ubCity.windKmh < 8 ? 1.25 : ubCity.windKmh > 16 ? 0.8 : 1.0;

    const districts: DistrictStation[] = BASE_UB_DISTRICTS.map((d) => {
      const pm25 = Number(Math.max(4.5, ubCity.pm25 * d.pm25Factor * calmBonus).toFixed(1));
      const pm10 = Number((pm25 * 2.15).toFixed(1));
      const aqi = pm25ToUsAqi(pm25);
      return {
        ...d,
        pm25,
        pm10,
        aqi,
      };
    });

    const targetAqHours = [0, 4, 8, 12, 16, 20];
    const hourlyAqi: HourlyAqiPoint[] = targetAqHours.map((hr, idx) => {
      const apiPm25 = ubAq?.hourly?.pm2_5?.[hr];
      const apiAqi = ubAq?.hourly?.us_aqi?.[hr];
      const fallback = FALLBACK_HOURLY_AQI[idx];
      const pm25 = typeof apiPm25 === 'number' ? Number(apiPm25.toFixed(1)) : fallback.pm25;
      const aqi =
        typeof apiAqi === 'number' && apiAqi > 0 ? Math.round(apiAqi) : pm25ToUsAqi(pm25);
      return {
        hourLabel: `${String(hr).padStart(2, '0')}:00`,
        hour: hr,
        aqi,
        pm25,
      };
    });

    const nowTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ulaanbaatar',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    const bundle: LiveWeatherBundle = {
      cities: updatedCities,
      districts,
      hourlyAqi,
      isLive: true,
      updatedAtMn: `${nowTime} УБ`,
    };

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: bundle }));
    } catch {
      // Ignore storage errors
    }

    return bundle;
  } catch {
    return {
      cities: INITIAL_MONGOLIA_CITIES,
      districts: BASE_UB_DISTRICTS,
      hourlyAqi: FALLBACK_HOURLY_AQI,
      isLive: false,
      updatedAtMn: '11:51 УБ',
    };
  }
}

/**
 * Batch-fetch live weather & air quality (AQI, PM2.5, PM10, etc.) for any list of soums.
 * Uses a 5-minute in-memory cache per soum ID so repeated selections are instant.
 */
export async function fetchLocationsWeatherAndAir(
  locations: SoumLocation[],
  forceRefresh = false
): Promise<CityWeatherData[]> {
  if (locations.length === 0) return [];

  const now = Date.now();
  const resultById = new Map<string, CityWeatherData>();
  const toFetch: SoumLocation[] = [];

  for (const loc of locations) {
    const cached = soumLiveCache.get(loc.id);
    if (!forceRefresh && cached && now - cached.ts < CACHE_TTL_MS) {
      resultById.set(loc.id, cached.data);
    } else {
      toFetch.push(loc);
    }
  }

  // Batch up to 28 locations per Open-Meteo request
  const chunkSize = 28;
  for (let i = 0; i < toFetch.length; i += chunkSize) {
    const chunk = toFetch.slice(i, i + chunkSize);
    const bases = chunk.map(buildFallbackCityFromSoum);
    try {
      const { cities } = await fetchBatchFromOpenMeteo(bases, false);
      const fetchedAt = Date.now();
      for (const city of cities) {
        soumLiveCache.set(city.id, { ts: fetchedAt, data: city });
        resultById.set(city.id, city);
      }
    } catch {
      for (const base of bases) {
        resultById.set(base.id, base);
      }
    }
  }

  return locations.map((loc) => resultById.get(loc.id) ?? buildFallbackCityFromSoum(loc));
}
