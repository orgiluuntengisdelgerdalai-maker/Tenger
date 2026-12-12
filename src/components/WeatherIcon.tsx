import { Cloud, CloudSnow, CloudSun, Moon, Sun, Wind } from 'lucide-react';
import type { WeatherConditionType } from '../types/weather';

interface WeatherIconProps {
  condition: WeatherConditionType;
  className?: string;
}

export function WeatherIcon({ condition, className = 'w-5 h-5' }: WeatherIconProps) {
  switch (condition) {
    case 'clear':
      return <Sun className={`${className} text-light-secondary dark:text-dark-secondary`} aria-hidden="true" />;
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-light-primary dark:text-dark-primary`} aria-hidden="true" />;
    case 'cloudy':
      return <Cloud className={`${className} text-light-on-surface-variant dark:text-dark-on-surface-variant`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-light-primary dark:text-dark-primary`} aria-hidden="true" />;
    case 'windy':
      return <Wind className={`${className} text-light-primary dark:text-dark-primary`} aria-hidden="true" />;
    case 'night':
      return <Moon className={`${className} text-light-primary dark:text-dark-primary`} aria-hidden="true" />;
    default:
      return <Sun className={`${className} text-light-secondary dark:text-dark-secondary`} aria-hidden="true" />;
  }
}

export function WinterSunEmblem({
  condition,
  className = 'w-28 h-28',
}: {
  condition: WeatherConditionType;
  className?: string;
}) {
  if (condition === 'snow') {
    return (
      <svg viewBox="0 0 120 120" className={className} fill="none" aria-label="Цас орж буй тэмдэг">
        <defs>
          <radialGradient id="snowGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8ED5FF" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="54" fill="url(#snowGlow)" />
        <path
          d="M36 68H82C89 68 94 62 94 55C94 49 89 44 83 43C80 33 71 26 60 26C48 26 38 35 37 47C30 48 25 54 25 60C25 65 30 68 36 68Z"
          fill="#8ED5FF"
          fillOpacity="0.22"
          stroke="#8ED5FF"
          strokeWidth="2.2"
        />
        <g fill="#8ED5FF">
          <circle cx="44" cy="82" r="2.8" />
          <circle cx="60" cy="88" r="2.8" />
          <circle cx="76" cy="82" r="2.8" />
          <circle cx="52" cy="96" r="2.2" opacity="0.7" />
          <circle cx="69" cy="96" r="2.2" opacity="0.7" />
        </g>
      </svg>
    );
  }

  if (condition === 'night') {
    return (
      <svg viewBox="0 0 120 120" className={className} fill="none" aria-label="Цэлмэг шөнийн сар">
        <defs>
          <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8ED5FF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="60" r="54" fill="url(#moonGlow)" />
        <circle cx="60" cy="60" r="38" stroke="#8ED5FF" strokeWidth="1" strokeDasharray="3 5" opacity="0.45" />
        <path
          d="M72 34C61 36 53 46 53 58C53 71 63 82 76 83C64 89 48 84 41 72C34 60 38 44 50 37C57 33 65 32 72 34Z"
          fill="#8ED5FF"
        />
        <circle cx="80" cy="42" r="2" fill="#FFB95F" />
        <circle cx="88" cy="56" r="1.5" fill="#8ED5FF" />
      </svg>
    );
  }

  if (condition === 'partly-cloudy' || condition === 'cloudy') {
    return (
      <svg viewBox="0 0 120 120" className={className} fill="none" aria-label="Үүлэрхэг нар">
        <defs>
          <linearGradient id="sunCloudCore" x1="25%" y1="15%" x2="75%" y2="85%">
            <stop offset="0%" stopColor="#FFE0A3" />
            <stop offset="100%" stopColor="#EE9800" />
          </linearGradient>
        </defs>
        <circle cx="72" cy="44" r="18" fill="url(#sunCloudCore)" opacity={condition === 'cloudy' ? 0.45 : 0.95} />
        <path
          d="M34 80H82C89 80 95 74 95 67C95 61 90 55 84 54C81 44 72 37 61 37C49 37 39 46 38 58C31 59 26 65 26 71C26 76 29 80 34 80Z"
          fill="#8ED5FF"
          fillOpacity="0.24"
          stroke="#8ED5FF"
          strokeWidth="2.2"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" aria-label="Өвлийн цэлмэг нар">
      <defs>
        <radialGradient id="sunGlowM" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFB95F" stopOpacity="0.35" />
          <stop offset="70%" stopColor="#38BDF8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sunCoreM" x1="25%" y1="15%" x2="75%" y2="85%">
          <stop offset="0%" stopColor="#FFE0A3" />
          <stop offset="55%" stopColor="#FFB95F" />
          <stop offset="100%" stopColor="#EE9800" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="54" fill="url(#sunGlowM)" />
      <circle cx="60" cy="60" r="38" stroke="#8ED5FF" strokeWidth="1" strokeDasharray="3 5" opacity="0.55" />
      <g stroke="#FFB95F" strokeWidth="2.5" strokeLinecap="round">
        <line x1="60" y1="12" x2="60" y2="20" />
        <line x1="60" y1="100" x2="60" y2="108" />
        <line x1="12" y1="60" x2="20" y2="60" />
        <line x1="100" y1="60" x2="108" y2="60" />
        <line x1="26" y1="26" x2="32" y2="32" />
        <line x1="88" y1="88" x2="94" y2="94" />
        <line x1="94" y1="26" x2="88" y2="32" />
        <line x1="32" y1="88" x2="26" y2="94" />
      </g>
      <circle cx="60" cy="60" r="24" fill="url(#sunCoreM)" />
    </svg>
  );
}
