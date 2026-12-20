import { BarChart3, BotMessageSquare, Building2, CloudSun, Map as MapIcon, Moon, SlidersHorizontal, Sun, Wind } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppTab, TempUnit } from '../types/weather';
import { PWAInstallButton } from './PWAInstallButton';

interface NavigationShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  tempUnit: TempUnit;
  onChangeTempUnit: (unit: TempUnit) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  ubTimeStr: string;
  ubDateStr: string;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof CloudSun }[] = [
  { id: 'weather', label: 'Цаг агаар', icon: CloudSun },
  { id: 'cities', label: 'Аймаг, сум', icon: Building2 },
  { id: 'map', label: 'Зураг', icon: MapIcon },
  { id: 'aqi', label: 'Утаа', icon: Wind },
  { id: 'advisor', label: 'Зөвлөгч', icon: BotMessageSquare },
  { id: 'stats', label: 'Статистик', icon: BarChart3 },
  { id: 'settings', label: 'Тохиргоо', icon: SlidersHorizontal },
];

export function NavigationShell({
  activeTab,
  onSelectTab,
  tempUnit,
  onChangeTempUnit,
  theme,
  onToggleTheme,
  ubTimeStr,
  ubDateStr,
  children,
}: NavigationShellProps) {
  return (
    <div className="min-h-screen w-full bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background transition-colors duration-200">
      {/* Mobile Compact Header */}
      <div className="lg:hidden sticky top-0 z-30 bg-light-surface-container-low/90 dark:bg-dark-surface-container-low/90 backdrop-blur-md border-b border-light-outline-variant dark:border-dark-outline-variant px-4 py-2.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('weather')}
            className="flex items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-dark-primary rounded-lg min-w-0"
          >
            <div className="w-9 h-9 rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 14.5C7.5 14.5 9.5 11.5 13 11.5C16.5 11.5 18 14 20 14"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M4 18.5C8 18.5 10.5 16.5 14 16.5C17 16.5 18.5 18 20 18"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  opacity="0.6"
                />
                <circle cx="15.5" cy="7.5" r="3" fill="#FFB95F" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface whitespace-nowrap truncate">
                Weterar Цаг агаар
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap truncate">
                {ubTimeStr} УБ<span className="hidden sm:inline"> · {ubDateStr}</span>
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Өдрийн горим руу шилжих' : 'Шөнийн горим руу шилжих'}
              className="min-h-[40px] min-w-[40px] rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div
              className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1"
              role="group"
              aria-label="Температурын нэгж"
            >
              <button
                type="button"
                onClick={() => onChangeTempUnit('C')}
                aria-pressed={tempUnit === 'C'}
                className={`w-8 h-8 rounded-full font-mono text-[11px] font-medium flex items-center justify-center transition-colors ${
                  tempUnit === 'C'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                °C
              </button>
              <button
                type="button"
                onClick={() => onChangeTempUnit('F')}
                aria-pressed={tempUnit === 'F'}
                className={`w-8 h-8 rounded-full font-mono text-[11px] font-medium flex items-center justify-center transition-colors ${
                  tempUnit === 'F'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                °F
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Responsive Shell: Desktop 12-Col Grid */}
      <div className="w-full max-w-7xl mx-auto px-4 pt-4 pb-24 lg:p-6 lg:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Left Navigation Rail */}
        <aside className="hidden lg:flex lg:col-span-1 sticky top-6 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-3 flex-col items-center justify-between min-h-[calc(100vh-3rem)] gap-6">
          <div className="flex flex-col items-center gap-6 w-full">
            <button
              type="button"
              onClick={() => onSelectTab('weather')}
              className="flex flex-col items-center gap-1.5 group focus-visible:outline-2 focus-visible:outline-dark-primary rounded-xl p-1"
              aria-label="Weterar Цаг агаар — Нүүр"
              title="Weterar Цаг агаар"
            >
              <div className="w-11 h-11 rounded-[10px] bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-primary dark:text-dark-primary transition-colors group-hover:border-light-primary dark:group-hover:border-dark-primary">
                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 14.5C7.5 14.5 9.5 11.5 13 11.5C16.5 11.5 18 14 20 14"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M4 18.5C8 18.5 10.5 16.5 14 16.5C17 16.5 18.5 18 20 18"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    opacity="0.6"
                  />
                  <circle cx="15.5" cy="7.5" r="3" fill="#FFB95F" />
                </svg>
              </div>
              <span className="font-label text-[10px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap truncate max-w-full">
                Weterar
              </span>
            </button>

            <nav aria-label="Үндсэн цэс" className="flex flex-col items-center gap-2 w-full">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full py-2.5 px-1 rounded-[10px] flex flex-col items-center justify-center gap-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-dark-primary ${
                      isActive
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                        : 'border border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    <span className="font-label text-[11px] font-semibold whitespace-nowrap shrink-0">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Өдрийн горим руу шилжих' : 'Шөнийн горим руу шилжих'}
              title={theme === 'dark' ? 'Өдрийн горим' : 'Шөнийн горим'}
              className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div
              className="flex flex-col items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1"
              role="group"
              aria-label="Температурын нэгж"
            >
              <button
                type="button"
                onClick={() => onChangeTempUnit('C')}
                aria-pressed={tempUnit === 'C'}
                className={`w-8 h-8 rounded-full font-mono text-[11px] font-medium flex items-center justify-center transition-colors ${
                  tempUnit === 'C'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                °C
              </button>
              <button
                type="button"
                onClick={() => onChangeTempUnit('F')}
                aria-pressed={tempUnit === 'F'}
                className={`w-8 h-8 rounded-full font-mono text-[11px] font-medium flex items-center justify-center transition-colors ${
                  tempUnit === 'F'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                °F
              </button>
            </div>
          </div>
        </aside>

        {/* Active View Content (11 columns on Desktop) */}
        <div className="lg:col-span-11 w-full">{children}</div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Гар утасны үндсэн цэс"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-light-surface-container-low/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant px-1.5 py-1.5"
      >
        <div className="max-w-lg mx-auto grid grid-cols-7 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 transition-colors ${
                  isActive
                    ? 'text-light-primary dark:text-dark-primary bg-light-surface-container dark:bg-dark-surface-container-high/60'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="font-label text-[10px] font-semibold whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
