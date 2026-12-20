import type { User } from 'firebase/auth';
import { LogIn, LogOut, RefreshCw, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  clearAirCacheSnapshot,
  grantAdminAccess,
  isValidFirestoreId,
  listAdminGrants,
  revokeAdminAccess,
  ROOT_ADMIN_UID,
  signInWithGoogle,
  signOutUser,
  type AdminGrantItem,
} from '../firebase';
import type {
  AppSettings,
  PressureUnit,
  TempUnit,
  WeatherEffectMode,
  WindUnit,
} from '../types/weather';
import { AdminProductsManager } from './AdminProductsManager';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  isLive: boolean;
  isLoading: boolean;
  updatedAtMn: string;
  onRefresh: () => void;
  authReady: boolean;
  authUser: User | null;
  isAdmin: boolean;
  onProductsChanged: () => void;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  isLive,
  isLoading,
  updatedAtMn,
  onRefresh,
  authReady,
  authUser,
  isAdmin,
  onProductsChanged,
}: SettingsViewProps) {
  const [authBusy, setAuthBusy] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminGrants, setAdminGrants] = useState<AdminGrantItem[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminNote, setNewAdminNote] = useState('');
  const [accountNotice, setAccountNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const loadGrants = useCallback(async () => {
    if (!authReady || !authUser || !isAdmin) {
      setAdminGrants([]);
      return;
    }
    try {
      const items = await listAdminGrants();
      setAdminGrants(items);
    } catch {
      setAdminGrants([]);
    }
  }, [authReady, authUser, isAdmin]);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAccountNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAccountNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Нэвтрэх үед алдаа гарлаа.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAccountNotice(null);
    try {
      await signOutUser();
    } catch (err) {
      setAccountNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Гарах үед алдаа гарлаа.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleClearCacheAndRefresh = async () => {
    setAdminBusy(true);
    setAccountNotice(null);
    try {
      await clearAirCacheSnapshot();
      onRefresh();
      setAccountNotice({
        type: 'ok',
        text: 'Кэш амжилттай цэвэрлэгдэж шууд шинэчлэлт эхэллээ.',
      });
    } catch (err) {
      setAccountNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Кэш цэвэрлэхэд алдаа гарлаа.',
      });
    } finally {
      setAdminBusy(false);
    }
  };

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUid = newAdminUid.trim();
    if (!isValidFirestoreId(cleanUid)) {
      setAccountNotice({
        type: 'err',
        text: 'UID буруу байна. Зөвхөн латин үсэг, тоо, _ болон - тэмдэгт оруулна уу.',
      });
      return;
    }
    setAdminBusy(true);
    setAccountNotice(null);
    try {
      await grantAdminAccess(cleanUid, newAdminNote);
      setNewAdminUid('');
      setNewAdminNote('');
      await loadGrants();
      setAccountNotice({
        type: 'ok',
        text: `${cleanUid} хэрэглэгчид админ эрх нэмэгдлээ.`,
      });
    } catch (err) {
      setAccountNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Админ эрх нэмэхэд алдаа гарлаа.',
      });
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRevokeAdmin = async (uid: string) => {
    setAdminBusy(true);
    setAccountNotice(null);
    try {
      await revokeAdminAccess(uid);
      await loadGrants();
      setAccountNotice({
        type: 'ok',
        text: `${uid} хэрэглэгчийн админ эрхийг хаслаа.`,
      });
    } catch (err) {
      setAccountNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Эрх хасахад алдаа гарлаа.',
      });
    } finally {
      setAdminBusy(false);
    }
  };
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

            {/* Weather Screen Effects */}
            <div className="py-4 flex flex-col gap-3">
              <div>
                <span className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface block">
                  Цаг агаарын дэлгэцийн эффект
                </span>
                <span className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Бүх төрлийн цаг агаарын нөхцөлд тохирсон хөдөлгөөнт орчин харуулна
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-1.5">
                {(
                  [
                    { id: 'auto', label: 'Авто' },
                    { id: 'clear', label: 'Нартай' },
                    { id: 'partly-cloudy', label: 'Бага үүл' },
                    { id: 'cloudy', label: 'Үүлэрхэг' },
                    { id: 'fog', label: 'Манан' },
                    { id: 'rain', label: 'Бороо' },
                    { id: 'storm', label: 'Аянга' },
                    { id: 'snow', label: 'Цас' },
                    { id: 'windy', label: 'Салхи' },
                    { id: 'night', label: 'Шөнө' },
                    { id: 'off', label: 'Хаах' },
                  ] as { id: WeatherEffectMode; label: string }[]
                ).map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => onUpdateSettings({ weatherEffect: ef.id })}
                    className={`rounded-full px-3 py-1 font-label text-xs font-semibold whitespace-nowrap transition-colors ${
                      settings.weatherEffect === ef.id
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {ef.label}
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
                desc: 'Агаарын чанарын индекс (AQI) 100-аас давахад (эмзэг түвшинд) зөвлөмж идэвхэжнэ',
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

        {/* Account & Firebase Admin Access */}
        <section
          aria-label="Бүртгэл ба Админ эрх"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Бүртгэл ба Админ эрх
            </h2>
            {authUser && isAdmin && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 font-label text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Админ эрхтэй</span>
              </span>
            )}
          </div>

          {!authReady ? (
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Бүртгэлийн төлөвийг шалгаж байна...
            </p>
          ) : !authUser ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4">
              <div>
                <p className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Firebase бүртгэлээр нэвтрэх
                </p>
                <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Админ эрхээр санал болгох бараа (KN95 маск гэх мэт), кэш болон эрхийн жагсаалтыг удирдах боломжтой.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Нэвтэрч байна...' : 'Google-ээр нэвтрэх'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4">
                <div className="min-w-0">
                  <p className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {authUser.displayName || authUser.email || 'Хэрэглэгч'}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {authUser.email}
                  </p>
                  <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 break-all">
                    UID: {authUser.uid}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={authBusy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-1.5 font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest transition-colors disabled:opacity-50 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Гарах</span>
                </button>
              </div>

              {isAdmin && (
                <div className="flex flex-col gap-4 rounded-[12px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-4">
                  <AdminProductsManager onProductsChanged={onProductsChanged} />

                  <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-label text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Өгөгдлийн сангийн кэш удирдлага
                      </p>
                      <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        10 минутын хүлээлтгүйгээр WAQI кэшийг цэвэрлэж шууд шинэчилнэ.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleClearCacheAndRefresh()}
                      disabled={adminBusy}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${adminBusy ? 'animate-spin' : ''}`} />
                      <span>Кэш цэвэрлээд шинэчлэх</span>
                    </button>
                  </div>

                  <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-3">
                    <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Бүртгэлтэй админууд
                    </span>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface break-all block">
                            {ROOT_ADMIN_UID}
                          </span>
                          <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Үндсэн админ (хамгаалагдсан)
                          </span>
                        </div>
                      </div>

                      {adminGrants
                        .filter((item) => item.uid !== ROOT_ADMIN_UID)
                        .map((item) => (
                          <div
                            key={item.uid}
                            className="flex items-center justify-between gap-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface break-all block">
                                {item.uid}
                              </span>
                              {item.note && (
                                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {item.note}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleRevokeAdmin(item.uid)}
                              disabled={adminBusy}
                              aria-label={`${item.uid} админ эрх хасах`}
                              className="p-1.5 rounded-full text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                    </div>

                    <form onSubmit={(e) => void handleGrantAdmin(e)} className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={newAdminUid}
                        onChange={(e) => setNewAdminUid(e.target.value)}
                        placeholder="Нэмэх Firebase UID"
                        maxLength={128}
                        className="flex-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-mono text-xs text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/60 dark:placeholder:text-dark-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                      />
                      <input
                        type="text"
                        value={newAdminNote}
                        onChange={(e) => setNewAdminNote(e.target.value)}
                        placeholder="Тайлбар (заавал биш)"
                        maxLength={200}
                        className="sm:w-44 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-body text-xs text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/60 dark:placeholder:text-dark-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                      />
                      <button
                        type="submit"
                        disabled={adminBusy || !newAdminUid.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-2 font-label text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Админ нэмэх</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {accountNotice && (
            <p
              className={`font-body text-xs rounded-xl px-3.5 py-2.5 border ${
                accountNotice.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              }`}
            >
              {accountNotice.text}
            </p>
          )}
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
            Weterar Цаг агаар аппын тухай
          </span>
          <p className="font-body text-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Улаанбаатар хот болон Монгол орны хот, аймгуудын цаг агаар, PM2.5 утааны төлөвийг хянах зориулалттай.
          </p>
        </div>
      </aside>
    </div>
  );
}
