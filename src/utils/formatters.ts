import type { PressureUnit, TempUnit, WeatherConditionType, WindUnit } from '../types/weather';

export function formatTemp(tempC: number, unit: TempUnit, includeUnit = false): string {
  const val = unit === 'F' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
  return includeUnit ? `${val}°${unit}` : `${val}°`;
}

export function formatWind(windKmh: number, unit: WindUnit): string {
  if (unit === 'ms') {
    return `${(windKmh / 3.6).toFixed(1)} м/с`;
  }
  if (unit === 'mph') {
    return `${Math.round(windKmh * 0.621371)} миль/ц`;
  }
  return `${Math.round(windKmh)} км/ц`;
}

export function formatPressure(hpa: number, unit: PressureUnit): string {
  if (unit === 'mmhg') {
    return `${Math.round(hpa * 0.750062)} мм.муб`;
  }
  return `${Math.round(hpa).toLocaleString('en-US')} гПа`;
}

export function windDegToCompassMn(deg: number): string {
  const dirs = ['Х', 'ЗХ', 'З', 'ЗӨ', 'Ө', 'БӨ', 'Б', 'БХ'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export interface AqiTier {
  labelMn: string;
  shortMn: string;
  textClass: string;
  bgClass: string;
  barClass: string;
  badgeClass: string;
  adviceShortMn: string;
}

export function getAqiTier(aqi: number): AqiTier {
  if (aqi <= 50) {
    return {
      labelMn: 'Сайн',
      shortMn: 'Цэвэр',
      textClass: 'text-emerald-600 dark:text-success',
      bgClass: 'bg-emerald-500/12 border-emerald-500/30',
      barClass: 'bg-success',
      badgeClass: 'bg-success text-on-success',
      adviceShortMn: 'Цэвэр агаартай. Гадаа чөлөөтэй зорчиж, гэрээ агааржуулж болно.',
    };
  }
  if (aqi <= 100) {
    return {
      labelMn: 'Дунд зэрэг',
      shortMn: 'Дунд',
      textClass: 'text-amber-600 dark:text-warning',
      bgClass: 'bg-amber-500/12 border-amber-500/30',
      barClass: 'bg-warning',
      badgeClass: 'bg-warning text-on-warning',
      adviceShortMn: 'Ердийн үед хэвийн, хэт мэдрэмтгий хүмүүс гадаа удаан ачаалал авахгүй байх.',
    };
  }
  if (aqi <= 150) {
    return {
      labelMn: 'Мэдрэмтгий бүлэгт',
      shortMn: 'Эмзэг',
      textClass: 'text-orange-600 dark:text-dark-secondary',
      bgClass: 'bg-orange-500/12 border-orange-500/30',
      barClass: 'bg-dark-secondary',
      badgeClass: 'bg-dark-secondary text-dark-on-secondary',
      adviceShortMn: 'Хүүхэд, ахмад настан болон амьсгалын замын өвчтэй хүмүүс KN95 амны хаалт зүүнэ үү.',
    };
  }
  if (aqi <= 200) {
    return {
      labelMn: 'Эрүүл мэндэд муу',
      shortMn: 'Бохирдолтой',
      textClass: 'text-rose-600 dark:text-dark-error',
      bgClass: 'bg-rose-500/12 border-rose-500/30',
      barClass: 'bg-dark-error',
      badgeClass: 'bg-dark-error text-dark-on-error',
      adviceShortMn: 'Гадаа гарахдаа заавал KN95/FFP2 маск зүүж, цонхоо хаалттай байлгана уу.',
    };
  }
  return {
    labelMn: 'Маш аюултай',
    shortMn: 'Хүнд',
    textClass: 'text-rose-700 dark:text-dark-error',
    bgClass: 'bg-rose-600/20 border-rose-500/40',
    barClass: 'bg-rose-500',
    badgeClass: 'bg-dark-error-container text-dark-on-error-container',
    adviceShortMn: 'Гадаах дасгал хөдөлгөөнийг бүрэн зогсоож, агаар цэвэршүүлэгч асаана уу.',
  };
}

export function pm25ToUsAqi(pm25: number): number {
  const c = Math.max(0, pm25);
  const breakpoints = [
    [0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

export function wmoToMongolian(
  code: number,
  isDay = true,
  windKmh = 0
): { condition: WeatherConditionType; label: string } {
  if (code === 0) {
    if (!isDay) return { condition: 'night', label: 'Цэлмэг шөнө' };
    return { condition: 'clear', label: 'Цэлмэг тэнгэр' };
  }
  if (code === 1 || code === 2) {
    return { condition: 'partly-cloudy', label: 'Багавтар үүлтэй' };
  }
  if (code === 3) {
    return { condition: 'cloudy', label: 'Үүлэрхэг' };
  }
  if (code === 45 || code === 48) {
    return { condition: 'fog', label: 'Жиндүү манан' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: 'Цас орно' };
  }
  if (code >= 51 && code <= 57) {
    return { condition: 'rain', label: 'Шиврээ бороо' };
  }
  if ((code >= 61 && code <= 65) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Бороо орно' };
  }
  if (code === 66 || code === 67) {
    return { condition: 'rain', label: 'Мөстэй бороо' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'storm', label: 'Аадар бороо, аянга' };
  }
  if (windKmh >= 24) {
    return { condition: 'windy', label: 'Ширүүн салхитай' };
  }
  return isDay
    ? { condition: 'partly-cloudy', label: 'Тогтуун тэнгэр' }
    : { condition: 'night', label: 'Тогтуун шөнө' };
}

export function getUlaanbaatarNow(): { timeStr: string; dateStr: string; hour: number } {
  try {
    const now = new Date();
    const timeStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ulaanbaatar',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ulaanbaatar',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const month = parts.find((p) => p.type === 'month')?.value ?? '12';
    const day = parts.find((p) => p.type === 'day')?.value ?? '05';
    const hourNum = parseInt(timeStr.split(':')[0] ?? '12', 10);
    return { timeStr, dateStr: `${month}/${day}`, hour: isNaN(hourNum) ? 12 : hourNum };
  } catch {
    return { timeStr: '12:00', dateStr: '12/05', hour: 12 };
  }
}

const MONGOLIAN_DAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

export function formatMongolianDay(isoDate: string, index: number): { dayName: string; shortDate: string } {
  if (index === 0) {
    const [, m, d] = isoDate.split('-');
    return { dayName: 'Өнөөдөр', shortDate: `${m}/${d}` };
  }
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  const dayName = isNaN(parsed.getTime()) ? 'Өдөр' : MONGOLIAN_DAYS[parsed.getUTCDay()];
  const [, m, d] = isoDate.split('-');
  return { dayName, shortDate: `${m ?? '12'}/${d ?? '01'}` };
}
