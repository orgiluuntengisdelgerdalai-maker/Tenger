import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { AiAdvisorView } from './components/AiAdvisorView';
import { AirQualityView } from './components/AirQualityView';
import { CitiesView } from './components/CitiesView';
import { MapView } from './components/MapView';
import { NavigationShell } from './components/NavigationShell';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { WeatherPrecipitationOverlay } from './components/WeatherPrecipitationOverlay';
import { WeatherView } from './components/WeatherView';
import {
  BASE_UB_DISTRICTS,
  buildFallbackCityFromSoum,
  INITIAL_MONGOLIA_CITIES,
} from './data/mongoliaData';
import {
  auth,
  listActiveRecommendedProducts,
  resolveUserAdminAndSyncProfile,
  type RecommendedProduct,
} from './firebase';
import { useLocationSmoke } from './hooks/useLocationSmoke';
import { fetchAirFromBackend, type AirFetchResult } from './services/airApi';
import { fetchLocationsWeatherAndAir, fetchMongoliaLiveWeather } from './services/weatherApi';
import type {
  AirApiResponse,
  AppSettings,
  AppTab,
  CityWeatherData,
  DistrictStation,
  SoumLocation,
} from './types/weather';
import { getUlaanbaatarNow } from './utils/formatters';

const SETTINGS_STORAGE_KEY = 'tenger_settings_v1';
const PINNED_STORAGE_KEY = 'tenger_pinned_cities_v1';

const DEFAULT_SETTINGS: AppSettings = {
  tempUnit: 'C',
  windUnit: 'kmh',
  pressureUnit: 'hpa',
  theme: 'dark',
  weatherEffect: 'auto',
  extremeColdAlert: true,
  smokeAlert: true,
  morningDigest: false,
};

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_SETTINGS;
}

function loadInitialPinned(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage error
  }
  return ['ulaanbaatar', 'darkhan', 'erdenet'];
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('weather');
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);
  const [pinnedCityIds, setPinnedCityIds] = useState<string[]>(loadInitialPinned);

  const [cities, setCities] = useState<CityWeatherData[]>(INITIAL_MONGOLIA_CITIES);
  const [customLocations, setCustomLocations] = useState<Record<string, CityWeatherData>>({});
  const [districts, setDistricts] = useState<DistrictStation[]>(BASE_UB_DISTRICTS);
  const [airResult, setAirResult] = useState<AirFetchResult | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string>('ulaanbaatar');

  const [isLive, setIsLive] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatedAtMn, setUpdatedAtMn] = useState<string>('11:51 УБ');
  const [clock, setClock] = useState(() => getUlaanbaatarNow());
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [recommendedProducts, setRecommendedProducts] = useState<RecommendedProduct[]>([]);

  const locationSmoke = useLocationSmoke(airResult?.data.stations ?? []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAdmin(false);
        return;
      }
      void resolveUserAdminAndSyncProfile(user)
        .then((adminFlag) => {
          if (active) setIsAdmin(adminFlag);
        })
        .catch(() => {
          if (active) {
            setIsAdmin(user.uid === 'HNiqeGbtO2XvjAR7mHhq7XZMbDi1');
          }
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Listen for Google Maps Platform Demo Key quota exhaustion
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage error
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedCityIds));
    } catch {
      // Ignore storage error
    }
  }, [pinnedCityIds]);

  // Live UB clock tick every 30s
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(getUlaanbaatarNow());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const loadWeather = useCallback(async (force = false) => {
    setIsLoading(true);
    const [bundle, airRes] = await Promise.all([
      fetchMongoliaLiveWeather(force),
      fetchAirFromBackend(),
    ]);

    setAirResult(airRes);
    const nextCities = bundle.cities.map((c) => {
      if (c.id === 'ulaanbaatar' && airRes.source === 'api' && airRes.data.avgAqi > 0) {
        return { ...c, aqi: airRes.data.avgAqi };
      }
      return c;
    });

    setCities(nextCities);
    setDistricts(bundle.districts);
    setIsLive(bundle.isLive || airRes.source === 'api');
    setUpdatedAtMn(bundle.updatedAtMn);
    setIsLoading(false);
  }, []);

  const loadRecommendedProducts = useCallback(async () => {
    const items = await listActiveRecommendedProducts();
    setRecommendedProducts(items);
  }, []);

  useEffect(() => {
    void loadWeather(false);
    void loadRecommendedProducts();
  }, [loadWeather, loadRecommendedProducts]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleTogglePin = useCallback((cityId: string) => {
    setPinnedCityIds((prev) =>
      prev.includes(cityId) ? prev.filter((id) => id !== cityId) : [...prev, cityId]
    );
  }, []);

  const selectedCity =
    cities.find((c) => c.id === selectedCityId) ?? customLocations[selectedCityId] ?? cities[0];
  const ubCity = cities.find((c) => c.id === 'ulaanbaatar') ?? cities[0];
  const airData: AirApiResponse | null = airResult?.data ?? null;

  const handleSelectLocationData = useCallback((city: CityWeatherData) => {
    setCustomLocations((prev) => ({ ...prev, [city.id]: city }));
    setSelectedCityId(city.id);
  }, []);

  const handleOpenDashboardForLocation = useCallback((city: CityWeatherData) => {
    setCustomLocations((prev) => ({ ...prev, [city.id]: city }));
    setSelectedCityId(city.id);
    setActiveTab('weather');
  }, []);

  const handleSelectSoum = useCallback(async (soum: SoumLocation) => {
    const immediate = buildFallbackCityFromSoum(soum);
    setCustomLocations((prev) => ({ ...prev, [immediate.id]: immediate }));
    setSelectedCityId(immediate.id);

    const [liveSoum] = await fetchLocationsWeatherAndAir([soum]);
    if (liveSoum) {
      setCustomLocations((prev) => ({ ...prev, [liveSoum.id]: liveSoum }));
    }
  }, []);

  const handleCheckMyLocationSmoke = useCallback(() => {
    setActiveTab('aqi');
  }, []);

  const activeWeatherEffect =
    settings.weatherEffect === 'off'
      ? null
      : settings.weatherEffect === 'auto'
        ? selectedCity.condition
        : settings.weatherEffect;

  return (
    <>
      <WeatherPrecipitationOverlay
        mode={activeWeatherEffect}
        theme={settings.theme}
        windKmh={selectedCity.windKmh}
      />

      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <NavigationShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        tempUnit={settings.tempUnit}
        onChangeTempUnit={(unit) => handleUpdateSettings({ tempUnit: unit })}
        theme={settings.theme}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
        }
        ubTimeStr={clock.timeStr}
        ubDateStr={clock.dateStr}
      >
        {activeTab === 'weather' && (
          <WeatherView
            cities={cities}
            selectedCity={selectedCity}
            onSelectCity={setSelectedCityId}
            onSelectSoum={(soum) => void handleSelectSoum(soum)}
            onNavigateTab={setActiveTab}
            onCheckMyLocationSmoke={handleCheckMyLocationSmoke}
            settings={settings}
            isLive={isLive}
            isLoading={isLoading}
            updatedAtMn={updatedAtMn}
            ubDateStr={clock.dateStr}
            airHistory={airData?.history ?? []}
            onRefresh={() => void loadWeather(true)}
          />
        )}

        {activeTab === 'cities' && (
          <CitiesView
            cities={cities}
            selectedCity={selectedCity}
            pinnedCityIds={pinnedCityIds}
            onTogglePin={handleTogglePin}
            onSelectLocationData={handleSelectLocationData}
            onOpenDashboardForLocation={handleOpenDashboardForLocation}
            settings={settings}
            updatedAtMn={updatedAtMn}
          />
        )}

        {activeTab === 'map' && (
          <MapView
            cities={cities}
            selectedCity={selectedCity}
            airResult={airResult}
            locationSmoke={locationSmoke}
            onSelectLocationData={handleSelectLocationData}
            onOpenDashboardForLocation={handleOpenDashboardForLocation}
            settings={settings}
            isLive={isLive}
          />
        )}

        {activeTab === 'aqi' && (
          <AirQualityView
            ubCity={ubCity}
            airResult={airResult}
            locationSmoke={locationSmoke}
            recommendedProducts={recommendedProducts}
            isAdmin={isAdmin}
            onManageProducts={() => {
              setActiveTab('settings');
              window.setTimeout(() => {
                document
                  .getElementById('admin-products-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 120);
            }}
            settings={settings}
            isLoading={isLoading}
            updatedAtMn={updatedAtMn}
            onRefresh={() => void loadWeather(true)}
          />
        )}

        {activeTab === 'advisor' && (
          <AiAdvisorView
            cities={cities}
            selectedCity={selectedCity}
            onSelectCity={setSelectedCityId}
            airData={airData}
            locationSmoke={locationSmoke}
            settings={settings}
            updatedAtMn={updatedAtMn}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            districts={districts}
            settings={settings}
            onOpenAqiTab={() => setActiveTab('aqi')}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            isLive={isLive}
            isLoading={isLoading}
            updatedAtMn={updatedAtMn}
            onRefresh={() => void loadWeather(true)}
            authReady={authReady}
            authUser={authUser}
            isAdmin={isAdmin}
            onProductsChanged={() => void loadRecommendedProducts()}
          />
        )}
      </NavigationShell>
    </>
  );
}

export default App;
