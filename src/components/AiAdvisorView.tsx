import {
  Bot,
  Car,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Shirt,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LocationSmokeController } from '../hooks/useLocationSmoke';
import {
  type AdvisorBrief,
  type AdvisorChatMessage,
  buildAdvisorContext,
  fetchAdvisorBrief,
  sendAdvisorChat,
} from '../services/aiAdvisorApi';
import type { AirApiResponse, AppSettings, CityWeatherData } from '../types/weather';
import { formatTemp, formatWind, getAqiTier } from '../utils/formatters';
import { AqiExplainer } from './AqiExplainer';

interface AiAdvisorViewProps {
  cities: CityWeatherData[];
  selectedCity: CityWeatherData;
  onSelectCity: (cityId: string) => void;
  airData: AirApiResponse | null;
  locationSmoke: LocationSmokeController;
  settings: AppSettings;
  updatedAtMn: string;
}

export function AiAdvisorView({
  cities,
  selectedCity,
  onSelectCity,
  airData,
  locationSmoke,
  settings,
  updatedAtMn,
}: AiAdvisorViewProps) {
  const [brief, setBrief] = useState<AdvisorBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [messages, setMessages] = useState<AdvisorChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastBriefCityIdRef = useRef<string | null>(null);

  const advisorContext = useMemo(
    () => buildAdvisorContext(selectedCity, airData, locationSmoke),
    [selectedCity, airData, locationSmoke]
  );

  const quickPrompts = useMemo(
    () => [
      `${selectedCity.nameMn} хотод өнөөдөр яаж хувцаславал тохиромжтой вэ?`,
      `Одоо цонхоо нээж агаар оруулах эсвэл гадаа алхахад аюулгүй юу?`,
      `Утаа ${selectedCity.aqi} AQI үед хүүхэд болон ахмадууд юу анхаарах вэ?`,
      `Хөдөө орон нутаг руу замд гарахад салхи, цасны эрсдэл бий юу?`,
    ],
    [selectedCity.nameMn, selectedCity.aqi]
  );

  const loadBrief = useCallback(async () => {
    setBriefLoading(true);
    setBriefError(null);
    try {
      const nextBrief = await fetchAdvisorBrief(advisorContext);
      setBrief(nextBrief);
      lastBriefCityIdRef.current = selectedCity.id;
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'AI өдрийн тойм ачааллаж чадсангүй.'
      );
    } finally {
      setBriefLoading(false);
    }
  }, [advisorContext, selectedCity.id]);

  useEffect(() => {
    if (lastBriefCityIdRef.current !== selectedCity.id) {
      void loadBrief();
    }
  }, [selectedCity.id, loadBrief]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const handleSendMessage = async (customText?: string) => {
    const text = (customText ?? inputText).trim();
    if (!text || chatLoading) return;

    setChatError(null);
    const userMsg: AdvisorChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toLocaleTimeString('mn-MN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!customText) {
      setInputText('');
    }
    setChatLoading(true);

    try {
      const replyText = await sendAdvisorChat(
        nextHistory.map((m) => ({ role: m.role, text: m.text })),
        advisorContext
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: replyText,
          createdAt: new Date().toLocaleTimeString('mn-MN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'AI зөвлөгч хариулж чадсангүй.'
      );
    } finally {
      setChatLoading(false);
    }
  };

  const aqiTier = getAqiTier(selectedCity.aqi);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-start">
      {/* Main Column: Interactive AI Advisor Chat */}
      <main className="lg:col-span-7 flex flex-col gap-5">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface dark:text-dark-on-surface">
              AI Цаг агаар ба Утааны Зөвлөгч
            </h1>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span>{selectedCity.nameMn}</span>
              <span aria-hidden="true">·</span>
              <span>{formatTemp(selectedCity.currentTempC, settings.tempUnit)}</span>
              <span aria-hidden="true">·</span>
              <span className={aqiTier.textClass}>{selectedCity.aqi} AQI</span>
              <span aria-hidden="true">·</span>
              <span>{updatedAtMn}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="advisor-city-select" className="sr-only">
              Байршил сонгох
            </label>
            <select
              id="advisor-city-select"
              value={cities.some((c) => c.id === selectedCity.id) ? selectedCity.id : ''}
              onChange={(e) => {
                if (e.target.value) onSelectCity(e.target.value);
              }}
              className="rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 font-label text-xs font-medium text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            >
              {!cities.some((c) => c.id === selectedCity.id) && (
                <option value="">{selectedCity.nameMn}</option>
              )}
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameMn} ({formatTemp(c.currentTempC, settings.tempUnit)})
                </option>
              ))}
            </select>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setChatError(null);
                }}
                aria-label="Яриа цэвэрлэх"
                className="min-h-[36px] px-3 rounded-[10px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant inline-flex items-center gap-1.5 font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Шинэ яриа</span>
              </button>
            )}
          </div>
        </header>

        <AqiExplainer compact />

        {/* Quick Suggested Prompts */}
        <section
          aria-label="Шуурхай асуултууд"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-3"
        >
          <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Шууд асуух сэдвүүд
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={chatLoading}
                onClick={() => void handleSendMessage(prompt)}
                className="text-left rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary px-3.5 py-2.5 font-body text-xs sm:text-sm text-light-on-surface dark:text-dark-on-surface transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>

        {/* Conversation Thread */}
        <section
          aria-label="AI зөвлөгчтэй харилцах хэсэг"
          className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 sm:p-5 flex flex-col gap-4 min-h-[380px] justify-between"
        >
          <div className="flex flex-col gap-4 max-h-[460px] overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <div className="py-10 px-4 flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-primary dark:text-dark-primary">
                  <Bot className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="max-w-md flex flex-col gap-1">
                  <h2 className="font-headline text-base font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {selectedCity.nameMn} хотын нөхцөлд тохирсон зөвлөгөө аваарай
                  </h2>
                  <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Одоогийн хэм, салхи, PM2.5 утаа болон 5 хоногийн төлөв дээр тулгуурлан хувцаслалт, эрүүл мэнд, аяллын асуултад хариулна.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-2 text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>{isUser ? 'Та' : 'Weterar Цаг агаар AI Зөвлөгч'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.createdAt}</span>
                    </div>
                    <div
                      className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 font-body text-sm leading-relaxed whitespace-pre-line ${
                        isUser
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })
            )}

            {chatLoading && (
              <div className="flex items-start gap-2.5 text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <div className="rounded-2xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-4 py-3 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-light-primary dark:text-dark-primary" />
                  <span className="font-body text-xs sm:text-sm">
                    Цаг агаар болон утааны мэдээлэлд дүн шинжилгээ хийж байна...
                  </span>
                </div>
              </div>
            )}

            {chatError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-light-on-surface dark:text-dark-on-surface">
                <span>{chatError}</span>
                <button
                  type="button"
                  onClick={() => {
                    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                    if (lastUser) {
                      setMessages((prev) => prev.filter((m) => m.id !== lastUser.id));
                      void handleSendMessage(lastUser.text);
                    }
                  }}
                  className="font-label text-xs font-semibold text-rose-500 hover:underline whitespace-nowrap shrink-0"
                >
                  Дахин оролдох
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-center gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Жишээ нь: Өнөөдөр орой гүйж болох уу, эсвэл ямар маск зүүх вэ?"
              aria-label="AI зөвлөгчөөс асуух асуулт"
              disabled={chatLoading}
              className="flex-1 min-w-0 rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2.5 font-body text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
            <button
              type="submit"
              disabled={chatLoading || !inputText.trim()}
              className="min-h-[42px] px-4 py-2 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Илгээх</span>
            </button>
          </form>
        </section>
      </main>

      {/* Right Column: Structured AI Daily Brief + Telemetry Grounding */}
      <aside
        aria-label="Өнөөдрийн AI тойм"
        className="lg:col-span-4 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 lg:p-6 flex flex-col gap-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <span className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Өнөөдрийн AI тойм
            </span>
            <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {selectedCity.nameMn} · {selectedCity.regionMn}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadBrief()}
            disabled={briefLoading}
            aria-label="Өдрийн AI тойм шинэчлэх"
            className="min-h-[36px] px-3 rounded-[10px] bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${briefLoading ? 'animate-spin' : ''}`} />
            <span>Шинэчлэх</span>
          </button>
        </div>

        {/* Live Grounding Snapshot */}
        <div className="grid grid-cols-3 gap-2 py-3 border-y border-light-outline-variant dark:border-dark-outline-variant text-center font-mono tabular-nums">
          <div>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
              Температур
            </span>
            <span className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
              {formatTemp(selectedCity.currentTempC, settings.tempUnit)}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
              Салхи
            </span>
            <span className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
              {formatWind(selectedCity.windKmh, settings.windUnit)}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
              Утаа
            </span>
            <span className={`text-sm font-semibold ${aqiTier.textClass}`}>
              {selectedCity.aqi} AQI
            </span>
          </div>
        </div>

        {briefLoading ? (
          <div className="flex flex-col gap-3 py-2" aria-label="Тойм ачаалж байна">
            <div className="h-12 rounded-xl bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
            <div className="h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
            <div className="h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
            <div className="h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
          </div>
        ) : briefError ? (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 flex flex-col gap-3 text-xs sm:text-sm text-light-on-surface dark:text-dark-on-surface">
            <p>{briefError}</p>
            <button
              type="button"
              onClick={() => void loadBrief()}
              className="self-start rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-4 py-1.5 font-label text-xs font-semibold"
            >
              Дахин оролдох
            </button>
          </div>
        ) : brief ? (
          <div className="flex flex-col gap-4">
            <p className="font-headline text-base font-semibold leading-snug text-light-on-surface dark:text-dark-on-surface">
              {brief.headline}
            </p>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <div className="py-3 flex items-start gap-3">
                <Clock className="w-4 h-4 text-light-primary dark:text-dark-primary mt-0.5 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Цонх нээх ба гадаа гарах цаг
                  </span>
                  <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {brief.outdoorWindow}
                  </p>
                </div>
              </div>

              <div className="py-3 flex items-start gap-3">
                <Shirt className="w-4 h-4 text-light-primary dark:text-dark-primary mt-0.5 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Хувцаслалт
                  </span>
                  <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {brief.clothing}
                  </p>
                </div>
              </div>

              <div className="py-3 flex items-start gap-3">
                <Wind className="w-4 h-4 text-light-secondary dark:text-dark-secondary mt-0.5 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Утаа ба амьсгалын хамгаалалт
                  </span>
                  <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {brief.airProtection}
                  </p>
                </div>
              </div>

              <div className="py-3 flex items-start gap-3">
                <Car className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Зам ба аялал
                  </span>
                  <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {brief.travelSafety}
                  </p>
                </div>
              </div>
            </div>

            {Array.isArray(brief.tips) && brief.tips.length > 0 && (
              <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-primary dark:text-dark-primary">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Өдрийн гол санамж
                </span>
                <ul className="flex flex-col gap-1.5 text-xs sm:text-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {brief.tips.map((tip, i) => (
                    <li key={i} className="leading-relaxed">
                      • {tip}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
