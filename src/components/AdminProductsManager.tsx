import {
  Check,
  Eye,
  EyeOff,
  Filter,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createRecommendedProduct,
  DEFAULT_KN95_MASK_ASSET,
  deleteRecommendedProduct,
  listAllRecommendedProductsForAdmin,
  PRODUCT_BUY_URL_REGEX,
  PRODUCT_IMAGE_URL_REGEX,
  updateRecommendedProduct,
  type ProductCategory,
  type RecommendedProduct,
  type RecommendedProductInput,
} from '../firebase';

interface AdminProductsManagerProps {
  onProductsChanged: () => void;
}

const CATEGORY_OPTIONS: { id: ProductCategory; label: string }[] = [
  { id: 'mask', label: 'Амны хаалт (KN95)' },
  { id: 'purifier', label: 'Агаар цэвэршүүлэгч' },
  { id: 'filter', label: 'Шүүлтүүр' },
  { id: 'other', label: 'Бусад хамгаалалт' },
];

const EMPTY_FORM: RecommendedProductInput = {
  title: '',
  description: '',
  priceText: '',
  category: 'mask',
  imageUrl: '',
  buyUrl: '',
  minAqi: 100,
  active: true,
};

export function getCategoryLabelMn(category: ProductCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.id === category)?.label ?? 'Хамгаалалт';
}

function CategoryFallbackIcon({ category }: { category: ProductCategory }) {
  if (category === 'mask') return <ShieldCheck className="w-6 h-6 text-slate-600" aria-hidden="true" />;
  if (category === 'purifier') return <Wind className="w-6 h-6 text-slate-600" aria-hidden="true" />;
  if (category === 'filter') return <Filter className="w-6 h-6 text-slate-600" aria-hidden="true" />;
  return <ShoppingBag className="w-6 h-6 text-slate-600" aria-hidden="true" />;
}

export function AdminProductsManager({ onProductsChanged }: AdminProductsManagerProps) {
  const [products, setProducts] = useState<RecommendedProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<RecommendedProductInput>(EMPTY_FORM);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listAllRecommendedProductsForAdmin();
      setProducts(items);
    } catch {
      setNotice({ type: 'err', text: 'Санал болгох барааны жагсаалтыг уншиж чадсангүй.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPreviewFailed(false);
  };

  const handleUseMaskPreset = () => {
    setPreviewFailed(false);
    setForm((prev) => ({
      ...prev,
      category: 'mask',
      imageUrl: DEFAULT_KN95_MASK_ASSET,
      title: prev.title.trim() ? prev.title : 'KN95 шүүлтүүртэй амны хаалт',
      description: prev.description.trim()
        ? prev.description
        : 'PM2.5 нарийн тоос, утаанаас 95%+ шүүж хамгаалах олон давхаргат амны хаалт.',
      minAqi: prev.minAqi || 100,
    }));
    setNotice(null);
  };

  const handleStartEdit = (item: RecommendedProduct) => {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setPreviewFailed(false);
    setForm({
      title: item.title,
      description: item.description,
      priceText: item.priceText,
      category: item.category,
      imageUrl: item.imageUrl,
      buyUrl: item.buyUrl,
      minAqi: item.minAqi,
      active: item.active,
    });
    setNotice(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (form.title.trim().length < 2) {
      setNotice({ type: 'err', text: 'Барааны нэрийг оруулна уу (дор хаяж 2 тэмдэгт).' });
      return;
    }
    if (!PRODUCT_IMAGE_URL_REGEX.test(form.imageUrl.trim())) {
      setNotice({
        type: 'err',
        text: 'Зургийн холбоос https:// эсвэл /assets/... форматтай байх ёстой.',
      });
      return;
    }
    if (!PRODUCT_BUY_URL_REGEX.test(form.buyUrl.trim())) {
      setNotice({
        type: 'err',
        text: 'Худалдаж авах холбоос https:// эсвэл http:// эхлэлтэй байх ёстой.',
      });
      return;
    }

    setBusy(true);
    try {
      if (editingId) {
        await updateRecommendedProduct(editingId, form);
        setNotice({ type: 'ok', text: 'Барааны мэдээлэл амжилттай шинэчлэгдлээ.' });
      } else {
        await createRecommendedProduct(form);
        setNotice({ type: 'ok', text: 'Шинэ бараа амжилттай нэмэгдлээ.' });
      }
      resetForm();
      await loadProducts();
      onProductsChanged();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Бараа хадгалахад алдаа гарлаа.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (item: RecommendedProduct) => {
    setBusy(true);
    setNotice(null);
    try {
      await updateRecommendedProduct(item.id, {
        title: item.title,
        description: item.description,
        priceText: item.priceText,
        category: item.category,
        imageUrl: item.imageUrl,
        buyUrl: item.buyUrl,
        minAqi: item.minAqi,
        active: !item.active,
      });
      await loadProducts();
      onProductsChanged();
      setNotice({
        type: 'ok',
        text: !item.active ? 'Барааг хэрэглэгчдэд харуулж эхэллээ.' : 'Барааг түр нуулаа.',
      });
    } catch {
      setNotice({ type: 'err', text: 'Төлөв өөрчилж чадсангүй.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await deleteRecommendedProduct(id);
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      await loadProducts();
      onProductsChanged();
      setNotice({ type: 'ok', text: 'Барааг устгалаа.' });
    } catch {
      setNotice({ type: 'err', text: 'Барааг устгаж чадсангүй.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="admin-products-section" className="flex flex-col gap-4 scroll-mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface block">
            Санал болгох бараа (Агаарын бохирдлоос хамгаалах)
          </span>
          <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Энд нэмсэн идэвхтэй бараанууд хэрэглэгчдийн «Утаа» хэсэгт харагдана.
          </span>
        </div>

        <button
          type="button"
          onClick={handleUseMaskPreset}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/50 px-3.5 py-1.5 font-label text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition-colors disabled:opacity-50 shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>KN95 маск шууд бөглөх</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            {editingId ? 'Бараа засах' : 'Шинэ бараа нэмэх'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              <X className="w-3.5 h-3.5" />
              <span>Цуцлах</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Барааны нэр *
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Жишээ: KN95 шүүлтүүртэй амны хаалт"
              maxLength={100}
              className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ангилал
            </label>
            <select
              value={form.category}
              onChange={(e) =>
                setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
              }
              className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Тайлбар (ямар ач тустай вэ?)
          </label>
          <textarea
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Жишээ: PM2.5 нарийн тоос, утаанаас 95%+ хамгаална."
            maxLength={320}
            rows={2}
            className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Үнэ (заавал биш)
            </label>
            <input
              type="text"
              value={form.priceText}
              onChange={(e) => setForm((f) => ({ ...f, priceText: e.target.value }))}
              placeholder="Жишээ: 4,500 ₮"
              maxLength={60}
              className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Онцлох AQI босго (0 = үргэлж энгийн)
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={form.minAqi}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  minAqi: Math.min(500, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
              className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Зургийн холбоос (https://... эсвэл /assets/...)
          </label>
          <div className="flex items-center gap-2.5">
            <div className="w-12 h-12 rounded-lg bg-white border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center overflow-hidden shrink-0">
              {form.imageUrl.trim() && !previewFailed ? (
                <img
                  src={form.imageUrl.trim()}
                  alt="Барааны урьдчилсан зураг"
                  className="w-full h-full object-contain p-0.5"
                  onError={() => setPreviewFailed(true)}
                />
              ) : (
                <CategoryFallbackIcon category={form.category} />
              )}
            </div>
            <input
              type="text"
              value={form.imageUrl}
              onChange={(e) => {
                setPreviewFailed(false);
                setForm((f) => ({ ...f, imageUrl: e.target.value }));
              }}
              placeholder={DEFAULT_KN95_MASK_ASSET}
              maxLength={500}
              className="flex-1 min-w-0 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Худалдаж авах / дэлгэрэнгүй холбоос (заавал биш)
          </label>
          <input
            type="text"
            value={form.buyUrl}
            onChange={(e) => setForm((f) => ({ ...f, buyUrl: e.target.value }))}
            placeholder="https://..."
            maxLength={500}
            className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
              className="rounded accent-sky-500"
            />
            <span className="font-label text-xs text-light-on-surface dark:text-dark-on-surface">
              Хэрэглэгчдэд шууд харуулах
            </span>
          </label>

          <button
            type="submit"
            disabled={busy || !form.title.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{busy ? 'Хадгалж байна...' : editingId ? 'Өөрчлөлт хадгалах' : 'Бараа нэмэх'}</span>
          </button>
        </div>
      </form>

      {notice && (
        <p
          className={`font-body text-xs rounded-xl px-3.5 py-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          {notice.text}
        </p>
      )}

      {/* Existing Products List */}
      <div className="flex flex-col gap-2">
        {loading ? (
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Барааны жагсаалт ачаалж байна...
          </p>
        ) : products.length === 0 ? (
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Одоогоор нэмсэн бараа алга. Дээрх «KN95 маскны загвар ашиглах» товчоор шууд эхлэх боломжтой.
          </p>
        ) : (
          products.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-center gap-3"
            >
              <div className="w-12 h-12 rounded-lg bg-white border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center overflow-hidden shrink-0">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  <CategoryFallbackIcon category={item.category} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {item.title}
                  </span>
                  {item.priceText && (
                    <span className="font-mono text-[11px] font-semibold text-light-primary dark:text-dark-primary">
                      {item.priceText}
                    </span>
                  )}
                  {!item.active && (
                    <span className="font-label text-[10px] px-1.5 py-0.5 rounded bg-slate-500/20 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Нуугдсан
                    </span>
                  )}
                </div>
                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block truncate">
                  {getCategoryLabelMn(item.category)}
                  {item.minAqi > 0 ? ` · ${item.minAqi}+ AQI үед онцолно` : ''}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleActive(item)}
                  disabled={busy}
                  aria-label={item.active ? 'Бараа нуух' : 'Бараа харуулах'}
                  title={item.active ? 'Нуух' : 'Харуулах'}
                  className="p-1.5 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors disabled:opacity-50"
                >
                  {item.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleStartEdit(item)}
                  disabled={busy}
                  aria-label="Бараа засах"
                  title="Засах"
                  className="p-1.5 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors disabled:opacity-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {confirmDeleteId === item.id ? (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    disabled={busy}
                    className="px-2 py-1 rounded-full bg-red-600 text-white font-label text-[10px] font-semibold hover:bg-red-700 transition-colors"
                  >
                    Устгах
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    disabled={busy}
                    aria-label="Бараа устгах"
                    title="Устгах"
                    className="p-1.5 rounded-full text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
