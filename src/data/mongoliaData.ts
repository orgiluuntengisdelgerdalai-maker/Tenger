import type {
  AimagDefinition,
  CityWeatherData,
  DailyForecast,
  DailyThermalSmokePoint,
  DistrictStation,
  HourlyAqiPoint,
  HourlySlot,
  SoumLocation,
} from '../types/weather';
import { MONGOLIA_AIMAGS, toMapPercent } from './mongoliaAimagsSoums';

export function buildFallbackHourly(baseTempC: number): HourlySlot[] {
  const nowHour = new Date(
    new Date().toLocaleString('en-US', { timeZone: 'Asia/Ulaanbaatar' })
  ).getHours();
  const startHour = Number.isFinite(nowHour) ? nowHour : 12;

  return Array.from({ length: 24 }, (_, offset) => {
    const hr = (startHour + offset) % 24;
    const isDay = hr >= 8 && hr <= 17;
    // Diurnal temperature curve peaking around 15:00 and coldest around 06:00
    const phase = ((hr - 15) / 24) * Math.PI * 2;
    const tempOffset = Math.round(Math.cos(phase) * 5);
    const wind = isDay ? 12 + (hr % 4) : 7 + (hr % 3);
    const cond = isDay ? ('clear' as const) : ('night' as const);
    const label = isDay ? 'Цэлмэг' : 'Цэлмэг шөнө';

    return {
      time: `${String(hr).padStart(2, '0')}:00`,
      hour: hr,
      tempC: baseTempC + tempOffset,
      feelsLikeC: baseTempC + tempOffset - 5,
      windKmh: wind,
      windDirDeg: 315,
      precipProb: 5,
      humidity: 58,
      condition: cond,
      conditionLabel: label,
    };
  });
}

export function buildFallbackDaily(baseMin: number, baseMax: number): DailyForecast[] {
  const days = [
    { dateStr: '12/05', dayName: 'Өнөөдөр', cond: 'clear' as const, label: 'Нартай', dMin: 0, dMax: 0 },
    { dateStr: '12/06', dayName: 'Бямба', cond: 'clear' as const, label: 'Цэлмэг', dMin: -1, dMax: -1 },
    { dateStr: '12/07', dayName: 'Ням', cond: 'partly-cloudy' as const, label: 'Үүлэрхэг', dMin: 2, dMax: 2 },
    { dateStr: '12/08', dayName: 'Даваа', cond: 'cloudy' as const, label: 'Бүрхэг', dMin: 3, dMax: 3 },
    { dateStr: '12/09', dayName: 'Мягмар', cond: 'snow' as const, label: 'Цас орно', dMin: 1, dMax: -2 },
    { dateStr: '12/10', dayName: 'Лхагва', cond: 'windy' as const, label: 'Салхитай', dMin: -2, dMax: -4 },
    { dateStr: '12/11', dayName: 'Пүрэв', cond: 'clear' as const, label: 'Нартай', dMin: -3, dMax: -5 },
  ];
  return days.map((d) => ({
    dateStr: d.dateStr,
    dayName: d.dayName,
    condition: d.cond,
    conditionLabel: d.label,
    minC: baseMin + d.dMin,
    maxC: baseMax + d.dMax,
    precipProb: d.cond === 'snow' ? 65 : 5,
    windMaxKmh: d.cond === 'windy' ? 28 : 14,
  }));
}

const AIMAG_ID_TO_CITY_ID: Record<string, string> = {
  ulaanbaatar: 'ulaanbaatar',
  arkhangai: 'tsetserleg',
  'bayan-ulgii': 'ulgii',
  bayankhongor: 'bayankhongor',
  bulgan: 'bulgan',
  'govi-altai': 'altai',
  govisumber: 'choir',
  'darkhan-uul': 'darkhan',
  dornogovi: 'sainshand',
  dornod: 'choibalsan',
  dundgovi: 'mandalgovi',
  zavkhan: 'uliastai',
  orkhon: 'erdenet',
  uvurkhangai: 'arvaikheer',
  umnugovi: 'dalanzadgad',
  sukhbaatar: 'baruun-urt',
  selenge: 'sukhbaatar-selenge',
  tuv: 'zuunmod',
  uvs: 'ulaangom',
  khovd: 'khovd',
  khuvsgul: 'murun',
  khentii: 'chingis',
};

const AIMAG_BASELINES: Record<
  string,
  { temp: number; wind: number; aqi: number; pm25: number; snow: number }
> = {
  ulaanbaatar: { temp: -19, wind: 14, aqi: 68, pm25: 20.4, snow: 6 },
  arkhangai: { temp: -18, wind: 10, aqi: 32, pm25: 7.7, snow: 8 },
  'bayan-ulgii': { temp: -16, wind: 11, aqi: 26, pm25: 6.2, snow: 11 },
  bayankhongor: { temp: -17, wind: 12, aqi: 30, pm25: 7.2, snow: 4 },
  bulgan: { temp: -20, wind: 9, aqi: 31, pm25: 7.4, snow: 9 },
  'govi-altai': { temp: -16, wind: 16, aqi: 24, pm25: 5.8, snow: 5 },
  govisumber: { temp: -14, wind: 18, aqi: 36, pm25: 8.6, snow: 2 },
  'darkhan-uul': { temp: -21, wind: 10, aqi: 42, pm25: 10.1, snow: 9 },
  dornogovi: { temp: -11, wind: 19, aqi: 25, pm25: 6.0, snow: 1 },
  dornod: { temp: -18, wind: 16, aqi: 29, pm25: 7.0, snow: 7 },
  dundgovi: { temp: -13, wind: 17, aqi: 27, pm25: 6.5, snow: 2 },
  zavkhan: { temp: -23, wind: 8, aqi: 33, pm25: 7.9, snow: 12 },
  orkhon: { temp: -17, wind: 12, aqi: 35, pm25: 8.4, snow: 5 },
  uvurkhangai: { temp: -15, wind: 13, aqi: 34, pm25: 8.1, snow: 4 },
  umnugovi: { temp: -9, wind: 19, aqi: 24, pm25: 5.8, snow: 0 },
  sukhbaatar: { temp: -16, wind: 17, aqi: 26, pm25: 6.2, snow: 5 },
  selenge: { temp: -22, wind: 9, aqi: 39, pm25: 9.4, snow: 11 },
  tuv: { temp: -19, wind: 13, aqi: 38, pm25: 9.1, snow: 7 },
  uvs: { temp: -24, wind: 8, aqi: 34, pm25: 8.1, snow: 10 },
  khovd: { temp: -15, wind: 22, aqi: 28, pm25: 6.7, snow: 4 },
  khuvsgul: { temp: -24, wind: 6, aqi: 31, pm25: 7.4, snow: 14 },
  khentii: { temp: -18, wind: 14, aqi: 30, pm25: 7.2, snow: 6 },
};

function aimagToCityWeather(aimag: AimagDefinition): CityWeatherData {
  const base = AIMAG_BASELINES[aimag.id] ?? { temp: -17, wind: 12, aqi: 30, pm25: 7.2, snow: 5 };
  const { mapX, mapY } = toMapPercent(aimag.lat, aimag.lon);
  const cityId = AIMAG_ID_TO_CITY_ID[aimag.id] ?? aimag.id;

  return {
    id: cityId,
    nameMn: aimag.centerNameMn,
    regionMn: aimag.regionMn,
    aimagId: aimag.id,
    aimagNameMn: aimag.nameMn,
    regionId: aimag.regionId,
    isAimagCenter: true,
    isSoum: false,
    lat: aimag.lat,
    lon: aimag.lon,
    elevationM: aimag.elevationM,
    mapX,
    mapY,
    isCapital: aimag.isCapital,
    pinned: ['ulaanbaatar', 'darkhan', 'erdenet'].includes(cityId),
    currentTempC: base.temp,
    feelsLikeC: base.temp - 5,
    highC: base.temp + 5,
    lowC: base.temp - 5,
    condition: base.wind >= 20 ? 'windy' : 'clear',
    conditionLabel: base.wind >= 20 ? 'Салхитай' : 'Цэлмэг тэнгэр',
    precipProb: 5,
    windKmh: base.wind,
    windGustKmh: Math.round(base.wind * 1.45),
    windDirDeg: 310,
    pressureHpa: 1033,
    humidity: aimag.regionId === 'gobi' ? 40 : 56,
    uvIndex: 2,
    visibilityKm: 18,
    dewPointC: base.temp - 6,
    sunrise: '08:25',
    sunset: '17:05',
    snowDepthCm: base.snow,
    aqi: base.aqi,
    pm25: base.pm25,
    pm10: Number((base.pm25 * 2.2).toFixed(1)),
    so2: 6,
    no2: 10,
    co: 0.3,
    o3: 32,
    hourly: buildFallbackHourly(base.temp),
    daily: buildFallbackDaily(base.temp - 5, base.temp + 5),
    advisoryMn: `${aimag.nameMn} аймгийн нутгаар өвлийн тогтуун цаг агаар үргэлжилж байна.`,
  };
}

export function buildFallbackCityFromSoum(soum: SoumLocation): CityWeatherData {
  const base = AIMAG_BASELINES[soum.aimagId] ?? { temp: -17, wind: 12, aqi: 28, pm25: 6.7, snow: 5 };
  const { mapX, mapY } = toMapPercent(soum.lat, soum.lon);

  return {
    id: soum.id,
    nameMn: soum.nameMn,
    regionMn: `${soum.aimagNameMn}${soum.aimagId === 'ulaanbaatar' ? '' : ' аймаг'}`,
    aimagId: soum.aimagId,
    aimagNameMn: soum.aimagNameMn,
    regionId: soum.regionId,
    isAimagCenter: soum.isAimagCenter,
    isSoum: true,
    lat: soum.lat,
    lon: soum.lon,
    elevationM: soum.elevationM,
    mapX,
    mapY,
    isCapital: soum.isCapital,
    pinned: false,
    currentTempC: base.temp,
    feelsLikeC: base.temp - 5,
    highC: base.temp + 5,
    lowC: base.temp - 5,
    condition: 'clear',
    conditionLabel: 'Цэлмэг тэнгэр',
    precipProb: 5,
    windKmh: base.wind,
    windGustKmh: Math.round(base.wind * 1.4),
    windDirDeg: 310,
    pressureHpa: 1032,
    humidity: 55,
    uvIndex: 2,
    visibilityKm: 18,
    dewPointC: base.temp - 6,
    sunrise: '08:25',
    sunset: '17:05',
    snowDepthCm: base.snow,
    aqi: base.aqi,
    pm25: base.pm25,
    pm10: Number((base.pm25 * 2.2).toFixed(1)),
    so2: 5,
    no2: 9,
    co: 0.3,
    o3: 32,
    hourly: buildFallbackHourly(base.temp),
    daily: buildFallbackDaily(base.temp - 5, base.temp + 5),
    advisoryMn: `${soum.aimagNameMn}, ${soum.nameMn} сумын цаг агаар болон агаарын чанарын мэдээлэл.`,
  };
}

export const INITIAL_MONGOLIA_CITIES: CityWeatherData[] = MONGOLIA_AIMAGS.map(aimagToCityWeather);

export const BASE_UB_DISTRICTS: DistrictStation[] = [
  {
    id: 'zaisan',
    nameMn: 'Зайсан · Богд хан',
    zoneMn: 'Өмнөд уулын энгэр',
    heatingType: 'Төвлөрсөн',
    elevationM: 1410,
    nightTempOffsetC: -2,
    pm25Factor: 0.45,
    pm25: 9.1,
    pm10: 21.4,
    aqi: 38,
    trend: 'down',
  },
  {
    id: 'sukhbaatar',
    nameMn: 'Сүхбаатарын талбай',
    zoneMn: 'Хотын төв',
    heatingType: 'Төвлөрсөн',
    elevationM: 1300,
    nightTempOffsetC: -3,
    pm25Factor: 1.0,
    pm25: 20.4,
    pm10: 48.2,
    aqi: 68,
    trend: 'stable',
  },
  {
    id: '100ail',
    nameMn: '100 Айл · Чингэлтэй',
    zoneMn: 'Төв хойд хэсэг',
    heatingType: 'Холимог',
    elevationM: 1320,
    nightTempOffsetC: -4,
    pm25Factor: 1.48,
    pm25: 30.2,
    pm10: 66.0,
    aqi: 89,
    trend: 'down',
  },
  {
    id: 'bayangol',
    nameMn: 'Баянгол · 10-р хороолол',
    zoneMn: 'Баруун төв',
    heatingType: 'Холимог',
    elevationM: 1295,
    nightTempOffsetC: -4,
    pm25Factor: 1.6,
    pm25: 32.6,
    pm10: 71.5,
    aqi: 94,
    trend: 'stable',
  },
  {
    id: 'amgalan',
    nameMn: 'Амгалан · Баянзүрх',
    zoneMn: 'Зүүн бүс',
    heatingType: 'Холимог',
    elevationM: 1315,
    nightTempOffsetC: -4,
    pm25Factor: 1.41,
    pm25: 28.8,
    pm10: 63.4,
    aqi: 86,
    trend: 'down',
  },
  {
    id: 'tolgoit',
    nameMn: 'Толгойт · Сонгинохайрхан',
    zoneMn: 'Баруун хойд хөндий',
    heatingType: 'Гэр хороолол',
    elevationM: 1335,
    nightTempOffsetC: -6,
    pm25Factor: 2.28,
    pm25: 46.5,
    pm10: 94.0,
    aqi: 128,
    trend: 'up',
  },
  {
    id: 'bayankhoshuu',
    nameMn: 'Баянхошуу · Хайлааст',
    zoneMn: 'Хойд ам',
    heatingType: 'Гэр хороолол',
    elevationM: 1380,
    nightTempOffsetC: -7,
    pm25Factor: 2.55,
    pm25: 52.0,
    pm10: 108.5,
    aqi: 142,
    trend: 'up',
  },
  {
    id: 'nisekh',
    nameMn: 'Нисэх · Буянт-Ухаа',
    zoneMn: 'Баруун өмнөд',
    heatingType: 'Төвлөрсөн',
    elevationM: 1330,
    nightTempOffsetC: -5,
    pm25Factor: 0.72,
    pm25: 14.7,
    pm10: 32.0,
    aqi: 56,
    trend: 'down',
  },
];

export const FALLBACK_HOURLY_AQI: HourlyAqiPoint[] = [
  { hourLabel: '00:00', hour: 0, aqi: 118, pm25: 42.4 },
  { hourLabel: '04:00', hour: 4, aqi: 104, pm25: 36.8 },
  { hourLabel: '08:00', hour: 8, aqi: 136, pm25: 49.6 },
  { hourLabel: '12:00', hour: 12, aqi: 68, pm25: 20.4 },
  { hourLabel: '16:00', hour: 16, aqi: 54, pm25: 13.5 },
  { hourLabel: '20:00', hour: 20, aqi: 152, pm25: 57.2 },
];

export const STATS_SERIES: Record<'7d' | '30d' | 'winter', DailyThermalSmokePoint[]> = {
  '7d': [
    { label: 'Баасан', pm25: 38, nightTempC: -22, aqi: 107 },
    { label: 'Бямба', pm25: 44, nightTempC: -25, aqi: 122 },
    { label: 'Ням', pm25: 32, nightTempC: -20, aqi: 93 },
    { label: 'Даваа', pm25: 27, nightTempC: -18, aqi: 82 },
    { label: 'Мягмар', pm25: 35, nightTempC: -23, aqi: 100 },
    { label: 'Лхагва', pm25: 51, nightTempC: -26, aqi: 139 },
    { label: 'Пүрэв', pm25: 54, nightTempC: -27, aqi: 147 },
  ],
  '30d': [
    { label: '1-р 7х', pm25: 34, nightTempC: -17, aqi: 97 },
    { label: '2-р 7х', pm25: 41, nightTempC: -20, aqi: 115 },
    { label: '3-р 7х', pm25: 48, nightTempC: -24, aqi: 132 },
    { label: '4-р 7х', pm25: 42, nightTempC: -22, aqi: 117 },
  ],
  winter: [
    { label: '10 сар', pm25: 18, nightTempC: -4, aqi: 63 },
    { label: '11 сар', pm25: 33, nightTempC: -14, aqi: 95 },
    { label: '12 сар', pm25: 49, nightTempC: -23, aqi: 134 },
    { label: '1 сар', pm25: 58, nightTempC: -27, aqi: 152 },
    { label: '2 сар', pm25: 41, nightTempC: -18, aqi: 115 },
    { label: '3 сар', pm25: 22, nightTempC: -7, aqi: 72 },
  ],
};

export const SEASONAL_CURVE = [
  { month: '10 сар', avgC: -4, smokePct: 24, barClass: 'bg-success' },
  { month: '11 сар', avgC: -12, smokePct: 48, barClass: 'bg-warning' },
  { month: '12 сар', avgC: -21, smokePct: 78, barClass: 'bg-dark-secondary', highlight: true },
  { month: '1 сар', avgC: -25, smokePct: 92, barClass: 'bg-dark-error' },
  { month: '2 сар', avgC: -17, smokePct: 60, barClass: 'bg-warning' },
  { month: '3 сар', avgC: -6, smokePct: 32, barClass: 'bg-success' },
];
