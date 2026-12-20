export type AppTab = 'weather' | 'cities' | 'map' | 'aqi' | 'advisor' | 'stats' | 'settings';

export type TempUnit = 'C' | 'F';
export type WindUnit = 'kmh' | 'ms' | 'mph';
export type PressureUnit = 'hpa' | 'mmhg';
export type MapLayer = 'temp' | 'wind' | 'aqi' | 'snow';
export type StatsRange = '7d' | '30d' | 'winter';
export type WeatherConditionType =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'windy'
  | 'night';
export type WeatherEffectMode = 'auto' | WeatherConditionType | 'off';

export interface HourlySlot {
  time: string;
  hour: number;
  tempC: number;
  feelsLikeC: number;
  windKmh: number;
  windDirDeg: number;
  precipProb: number;
  humidity: number;
  condition: WeatherConditionType;
  conditionLabel: string;
}

export interface DailyForecast {
  dateStr: string;
  dayName: string;
  condition: WeatherConditionType;
  conditionLabel: string;
  minC: number;
  maxC: number;
  precipProb: number;
  windMaxKmh: number;
}

export type MongoliaRegionId = 'ub' | 'central' | 'khangai' | 'west' | 'east' | 'gobi';

export interface AimagDefinition {
  id: string;
  nameMn: string;
  centerNameMn: string;
  regionId: MongoliaRegionId;
  regionMn: string;
  lat: number;
  lon: number;
  elevationM: number;
  isCapital?: boolean;
}

export interface SoumLocation {
  id: string;
  nameMn: string;
  aimagId: string;
  aimagNameMn: string;
  regionId: MongoliaRegionId;
  regionMn: string;
  lat: number;
  lon: number;
  elevationM: number;
  isAimagCenter?: boolean;
  isCapital?: boolean;
}

export interface CityWeatherData {
  id: string;
  nameMn: string;
  regionMn: string;
  aimagId?: string;
  aimagNameMn?: string;
  regionId?: MongoliaRegionId;
  isAimagCenter?: boolean;
  isSoum?: boolean;
  lat: number;
  lon: number;
  elevationM: number;
  mapX: number;
  mapY: number;
  isCapital?: boolean;
  pinned?: boolean;
  currentTempC: number;
  feelsLikeC: number;
  highC: number;
  lowC: number;
  condition: WeatherConditionType;
  conditionLabel: string;
  precipProb: number;
  windKmh: number;
  windGustKmh: number;
  windDirDeg: number;
  pressureHpa: number;
  humidity: number;
  uvIndex: number;
  visibilityKm: number;
  dewPointC: number;
  sunrise: string;
  sunset: string;
  snowDepthCm: number;
  aqi: number;
  pm25: number;
  pm10: number;
  so2: number;
  no2: number;
  co: number;
  o3: number;
  hourly: HourlySlot[];
  daily: DailyForecast[];
  advisoryMn: string;
}

export interface DistrictStation {
  id: string;
  nameMn: string;
  zoneMn: string;
  heatingType: 'Төвлөрсөн' | 'Холимог' | 'Гэр хороолол';
  elevationM: number;
  nightTempOffsetC: number;
  pm25Factor: number;
  pm25: number;
  pm10: number;
  aqi: number;
  trend: 'up' | 'down' | 'stable';
}

export interface HourlyAqiPoint {
  hourLabel: string;
  hour: number;
  aqi: number;
  pm25: number;
}

export interface DailyThermalSmokePoint {
  label: string;
  pm25: number;
  nightTempC: number;
  aqi: number;
}

export interface AppSettings {
  tempUnit: TempUnit;
  windUnit: WindUnit;
  pressureUnit: PressureUnit;
  theme: 'dark' | 'light';
  weatherEffect: WeatherEffectMode;
  extremeColdAlert: boolean;
  smokeAlert: boolean;
  morningDigest: boolean;
}

export interface WaqiStation {
  uid: number;
  name: string;
  lat: number;
  lon: number;
  aqi: number;
  level: string;
  time: string;
}

export interface AirReadingPoint {
  avgAqi: number;
  level: string;
  stationCount: number;
  at: string;
}

export interface AirApiResponse {
  stations: WaqiStation[];
  avgAqi: number;
  level: string;
  cleanest3: WaqiStation[];
  dirtiest3: WaqiStation[];
  updatedAt: string;
  history: AirReadingPoint[];
  cached: boolean;
}

