import { Info } from 'lucide-react';

interface AqiExplainerProps {
  compact?: boolean;
  className?: string;
}

const AQI_LEVELS = [
  {
    range: '0–50 · Сайн',
    desc: 'Цэвэр, аюулгүй',
    dotClass: 'bg-success',
  },
  {
    range: '51–100 · Дунд',
    desc: 'Зөөлөн бохирдолтой',
    dotClass: 'bg-warning',
  },
  {
    range: '101–150 · Эмзэг',
    desc: 'Маск зүүхийг зөвлөнө',
    dotClass: 'bg-dark-secondary',
  },
  {
    range: '151+ · Муу',
    desc: 'Утаа ихтэй, хортой',
    dotClass: 'bg-dark-error',
  },
] as const;

export function AqiExplainer({ compact = false, className = '' }: AqiExplainerProps) {
  if (compact) {
    return (
      <div
        role="note"
        aria-label="AQI гэж юу вэ?"
        className={`rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 flex flex-col gap-2 ${className}`}
      >
        <div className="flex items-start gap-2">
          <Info
            className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="font-body text-[11px] sm:text-xs leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              AQI (Агаарын чанарын индекс):
            </strong>{' '}
            агаар дахь утаа ба нарийн тоос (PM2.5)-ны хэмжээ.{' '}
            <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              Тоо бага бол цэвэр, их бол бохирдол их.
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pl-5 font-mono text-[10px] sm:text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {AQI_LEVELS.map((lvl) => (
            <span key={lvl.range} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className={`w-2 h-2 rounded-full ${lvl.dotClass} shrink-0`} aria-hidden="true" />
              <span>{lvl.range}</span>
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="AQI гэж юу вэ?"
      className={`rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3 ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <Info
          className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-0.5">
          <h2 className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            AQI гэж юу вэ? (Агаарын чанарын индекс)
          </h2>
          <p className="font-body text-xs sm:text-[13px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Агаар дахь утаа, нарийн тоос (PM2.5) болон бохирдол эрүүл мэндэд хэр нөлөөтэйг харуулдаг оноо.{' '}
            <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              Тоо бага бол агаар цэвэр, их бол утаа ба бохирдол их
            </strong>{' '}
            гэсэн үг.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
        {AQI_LEVELS.map((lvl) => (
          <div
            key={lvl.range}
            className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-1.5 flex items-center gap-2 border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <span className={`w-2.5 h-2.5 rounded-full ${lvl.dotClass} shrink-0`} aria-hidden="true" />
            <div className="min-w-0 leading-tight">
              <span className="font-mono text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface block tabular-nums">
                {lvl.range}
              </span>
              <span className="font-body text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                {lvl.desc}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
