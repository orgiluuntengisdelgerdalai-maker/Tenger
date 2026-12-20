import { ExternalLink, Filter, ShieldCheck, ShoppingBag, Wind } from 'lucide-react';
import { useState } from 'react';
import type { ProductCategory, RecommendedProduct } from '../firebase';
import { getCategoryLabelMn } from './AdminProductsManager';

interface RecommendedProductsSectionProps {
  products: RecommendedProduct[];
  currentAqi: number;
  isAdmin?: boolean;
  onManageProducts?: () => void;
}

function ProductIcon({ category }: { category: ProductCategory }) {
  if (category === 'mask') return <ShieldCheck className="w-7 h-7 text-emerald-700" aria-hidden="true" />;
  if (category === 'purifier') return <Wind className="w-7 h-7 text-sky-700" aria-hidden="true" />;
  if (category === 'filter') return <Filter className="w-7 h-7 text-amber-700" aria-hidden="true" />;
  return <ShoppingBag className="w-7 h-7 text-slate-700" aria-hidden="true" />;
}

function ProductThumbnail({ product }: { product: RecommendedProduct }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center overflow-hidden shrink-0">
      {product.imageUrl && !failed ? (
        <img
          src={product.imageUrl}
          alt={product.title}
          className="w-full h-full object-contain p-1"
          onError={() => setFailed(true)}
        />
      ) : (
        <ProductIcon category={product.category} />
      )}
    </div>
  );
}

export function RecommendedProductsSection({
  products,
  currentAqi,
  isAdmin = false,
  onManageProducts,
}: RecommendedProductsSectionProps) {
  if (products.length === 0 && !isAdmin) {
    return null;
  }

  return (
    <section
      aria-label="Санал болгох хамгаалалтын бараа"
      className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Агаарын бохирдлоос хамгаалах санал болгох бараа
          </h2>
          <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Одоогийн утааны түвшин: <strong className="font-mono text-light-on-surface dark:text-dark-on-surface">{currentAqi} AQI</strong>
          </span>
        </div>

        {isAdmin && onManageProducts && (
          <button
            type="button"
            onClick={onManageProducts}
            className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/50 px-3 py-1.5 font-label text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{products.length === 0 ? 'Бараа нэмэх →' : 'Бараа удирдах →'}</span>
          </button>
        )}
      </div>

      {products.length === 0 ? (
        <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Одоогоор нэмсэн идэвхтэй бараа алга. «Бараа нэмэх →» дээр дарж KN95 маск болон бусад хамгаалалтын барааг хурдан нэмээрэй.
        </p>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {products.map((product) => {
          const isUrgent = product.minAqi > 0 && currentAqi >= product.minAqi;
          const safeBuyUrl = /^https?:\/\/.+/.test(product.buyUrl) ? product.buyUrl : '';

          return (
            <div
              key={product.id}
              className={`rounded-xl bg-light-surface-container dark:bg-dark-surface-container border p-3.5 flex items-start gap-3.5 transition-colors ${
                isUrgent
                  ? 'border-amber-500/60 dark:border-warning/60'
                  : 'border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <ProductThumbnail product={product} />

              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                    {product.title}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                  <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {getCategoryLabelMn(product.category)}
                  </span>
                  {isUrgent && (
                    <span className="font-label font-semibold text-amber-700 dark:text-warning">
                      · Одоо хэрэглэхийг зөвлөнө
                    </span>
                  )}
                </div>

                {product.description && (
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed line-clamp-2">
                    {product.description}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1 mt-auto">
                  {product.priceText ? (
                    <span className="font-mono text-sm font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                      {product.priceText}
                    </span>
                  ) : (
                    <span />
                  )}

                  {safeBuyUrl && (
                    <a
                      href={safeBuyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Үзэх</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </section>
  );
}
