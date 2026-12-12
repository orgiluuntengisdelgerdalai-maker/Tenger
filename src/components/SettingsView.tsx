import { RefreshCw } from 'lucide-react';
import type { AppSettings, PressureUnit, TempUnit, WindUnit } from '../types/weather';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  isLive: boolean;
  isLoading: boolean;
  updatedAtMn: string;
  onRefresh: () => void;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  isLive,
  isLoading,
  updatedAtMn,
  onRefresh,
}: SettingsViewProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column */}
      <main className="lg:col-span-7 flex flex-col gap-6">
        <header className="flex items-center justify-between gap-4">
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
            Станц ба дэлгэцийн тохиргоо
          </h1>
          <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {updatedAtMn}
          </span>
        </header>

        {/* Measurement Units */}
        <section
          aria-label="Хэмжих нэгж"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-3"
        >
          <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Хэмжих нэгж ба харагдац
          </h2>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {/* Temperature */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Температур
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Цельс (°C) эсвэл Фаренгейт (°F)
                </span>
              </div>
              <div className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 shrink-0">
                {(['C', 'F'] as TempUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onUpdateSettings({ tempUnit: u })}
                    className={`rounded-full px-3.5 py-1 font-mono text-xs whitespace-nowrap transition-colors ${
                      settings.tempUnit === u
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    °{u}
                  </button>
                ))}
              </div>
            </div>

            {/* Wind Speed */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Салхины хурд
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Салхины ширүүсэлт болон жихүүцэл тооцоход
                </span>
              </div>
              <div className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 shrink-0">
                {(
                  [
                    { id: 'kmh', label: 'км/ц' },
                    { id: 'ms', label: 'м/с' },
                    { id: 'mph', label: 'миль/ц' },
                  ] as { id: WindUnit; label: string }[]
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateSettings({ windUnit: w.id })}
                    className={`rounded-full px-3 py-1 font-mono text-xs whitespace-nowrap transition-colors ${
                      settings.windUnit === w.id
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pressure */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Агаарын даралт
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Өндөрлөгийн станцын барометрийн заалт
                </span>
              </div>
              <div className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 shrink-0">
                {(
                  [
                    { id: 'hpa', label: 'гПа' },
                    { id: 'mmhg', label: 'мм.муб' },
                  ] as { id: PressureUnit; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdateSettings({ pressureUnit: p.id })}
                    className={`rounded-full px-3 py-1 font-mono text-xs whitespace-nowrap transition-colors ${
                      settings.pressureUnit === p.id
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-medium'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Mode */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Дэлгэцийн өнгө
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Шөнийн эсвэл өдрийн цэлмэг горим
                </span>
              </div>
              <div className="flex items-center gap-1 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-1 shrink-0">
                {(
                  [
                    { id: 'dark', label: 'Шөнийн' },
                    { id: 'light', label: 'Өдрийн' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t.id })}
                    className={`rounded-full px-3 py-1 font-label text-xs font-semibold whitespace-nowrap transition-colors ${
                      settings.theme === t.id
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Advisories & Alerts */}
        <section
          aria-label="Сэрэмжлүүлэг ба мэдэгдэл"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-3"
        >
          <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Сэрэмжлүүлэг ба мэдэгдэл
          </h2>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {[
              {
                key: 'extremeColdAlert' as const,
                title: 'Хэт хүйтрэлийн сэрэмжлүүлэг',
                desc: 'Агаарын температур -25°C-аас хүйтрэхэд анхааруулга харуулна',
              },
              {
                key: 'smokeAlert' as const,
                title: 'Утаа (PM2.5) ихсэх мэдэгдэл',
                desc: 'Хөндийн AQI 100-аас давахад зөвлөмж идэвхэжнэ',
              },
              {
                key: 'morningDigest' as const,
                title: 'Өглөөний цаг агаарын тойм',
                desc: 'Өдөр бүр 07:30 цагт өдрийн урьдчилсан тоймыг бэлдэнэ',
              },
            ].map((item) => {
              const checked = settings[item.key];
              return (
                <div key={item.key} className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                      {item.title}
                    </span>
                    <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.desc}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.title}
                    onClick={() => onUpdateSettings({ [item.key]: !checked })}
                    className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors shrink-0 ${
                      checked
                        ? 'bg-light-primary dark:bg-dark-primary justify-end'
                        : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest justify-start'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full transition-transform ${
                        checked
                          ? 'bg-light-on-primary dark:bg-dark-on-primary'
                          : 'bg-light-on-surface-variant dark:bg-dark-on-surface-variant'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Right Column: Station Diagnostics */}
      <aside
        aria-label="Станцын мэдээлэл"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-5"
      >
        <div className="flex items-center justify-between">
          <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Үндсэн станц
          </span>
          <span className={`font-mono text-xs font-medium ${isLive ? 'text-emerald-600 dark:text-success' : 'text-amber-600 dark:text-warning'}`}>
            {isLive ? 'ШУУД ХОЛБОГДСОН' : 'ҮНДСЭН МЭДЭЭЛЭЛ'}
          </span>
        </div>

        <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-2">
          <span className="font-headline text-lg font-semibold text-light-on-surface dark:text-dark-on-surface">
            Буянт-Ухаа (ZMUB)
          </span>
          <span className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            47.8431°N · 106.7666°E · 1,330 м
          </span>
          <span className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Улаанбаатар болон аймгуудын цаг уур, агаарын чанарын мэдээллийг 5 минут тутамд шинэчилнэ.
          </span>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Шинэчилж байна...' : 'Одоо шинэчлэх'}</span>
          </button>
        </div>

        <div className="rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-1.5">
          <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            Тэнгэр аппын тухай
          </span>
          <p className="font-body text-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Улаанбаатар хот болон Монгол орны хот, аймгуудын цаг агаар, PM2.5 утааны төлөвийг хянах зориулалттай.
          </p>
        </div>
      </aside>
    </div>
  );
}
