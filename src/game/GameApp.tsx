import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  advanceMonths,
  createInitialGame,
  selectPlayerCountry,
  type ActionResult,
  type CountryState,
  type GameState
} from "./engine/model";
import {
  deleteCampaignSave,
  listCampaignSaves,
  loadCampaign,
  saveCampaign
} from "./persistence/indexed-db";
import type { WorldFeatureCollection } from "./map/world-data";
import { loadWorldFeatures } from "./map/world-data";
import { WorldMap } from "./map/WorldMap";
import { WorldGlobe } from "./map/WorldGlobe";
import { EconomyView } from "./views/EconomyView";
import { DiplomacyView } from "./views/DiplomacyView";
import { MilitaryView } from "./views/MilitaryView";
import { PoliticsView } from "./views/PoliticsView";
import { OverviewView } from "./views/OverviewView";
import type { SimulationWorkerResponse } from "./worker/protocol";
import "./game.css";

type ViewId = "map" | "overview" | "economy" | "diplomacy" | "military" | "politics";
type MapMode = "flat" | "globe";

interface SaveListItem {
  id: string;
  savedAt: string;
  state: GameState;
}

const navigation: ReadonlyArray<{ id: ViewId; number: string; label: string; icon: string }> = [
  { id: "map", number: "01", label: "Карта мира", icon: "◉" },
  { id: "overview", number: "02", label: "Обстановка", icon: "▦" },
  { id: "economy", number: "03", label: "Экономика", icon: "◫" },
  { id: "diplomacy", number: "04", label: "Дипломатия", icon: "⇄" },
  { id: "military", number: "05", label: "Вооружённые силы", icon: "⌖" },
  { id: "politics", number: "06", label: "Внутренняя политика", icon: "◈" }
];

const DATE_FORMAT = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC"
});
const NUMBER_FORMAT = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

function formatNumber(value: number): string {
  return NUMBER_FORMAT.format(value);
}

function formatDate(isoDate: string): string {
  return DATE_FORMAT.format(new Date(isoDate));
}

function viewTitle(view: ViewId): string {
  return navigation.find((item) => item.id === view)?.label ?? "Strategy of the Times";
}

function categoryLabel(category: string): string {
  const labels: Record<string, string> = {
    system: "СИСТЕМА",
    economy: "ЭКОНОМИКА",
    diplomacy: "ДИПЛОМАТИЯ",
    military: "ОБОРОНА",
    politics: "ПОЛИТИКА"
  };
  return labels[category] ?? "СОБЫТИЕ";
}

export default function GameApp() {
  const [game, setGame] = useState<GameState>(() => createInitialGame());
  const gameRef = useRef(game);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const pendingRequestRef = useRef<number | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [activeView, setActiveView] = useState<ViewId>("map");
  const [selectedCountryId, setSelectedCountryId] = useState(game.playerCountryId);
  const [mapMode, setMapMode] = useState<MapMode>("flat");
  const [worldFeatures, setWorldFeatures] = useState<WorldFeatureCollection | null>(null);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [mapError, setMapError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [taxDraft, setTaxDraft] = useState(game.countries[game.playerCountryId]?.taxRate ?? 0.22);
  const [autoPlay, setAutoPlay] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [globeRotation, setGlobeRotation] = useState(0.35);
  const [globeZoom, setGlobeZoom] = useState(3.2);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saves, setSaves] = useState<SaveListItem[]>([]);
  const [savePanelOpen, setSavePanelOpen] = useState(false);

  const countries = useMemo(
    () => Object.values(game.countries).sort((left, right) => left.displayName.localeCompare(right.displayName, "ru")),
    [game.countries]
  );
  const player = game.countries[game.playerCountryId];
  const selectedCountry = game.countries[selectedCountryId] ?? player;
  const filteredCountries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ru");
    if (!query) return [];
    return countries
      .filter((country) =>
        country.displayName.toLocaleLowerCase("ru").includes(query)
        || (country.isoAlpha3 ?? "").toLowerCase().includes(query)
      )
      .slice(0, 9);
  }, [countries, search]);

  gameRef.current = game;

  useEffect(() => {
    if (typeof Worker === "undefined") return;
    const worker = new Worker(
      new URL("./worker/simulation.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
      if (event.data.requestId !== pendingRequestRef.current) return;
      pendingRequestRef.current = null;
      setIsAdvancing(false);
      if (event.data.type === "ADVANCED") {
        setGame(event.data.state);
      } else {
        setNotice(event.data.message);
      }
    };

    worker.onerror = (event) => {
      pendingRequestRef.current = null;
      setIsAdvancing(false);
      workerRef.current = null;
      worker.terminate();
      setAutoPlay(false);
      setNotice(`Фоновый расчёт остановлен: ${event.message}. Дальнейшие ходы будут рассчитаны в основном потоке.`);
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setMapStatus("loading");
    loadWorldFeatures(controller.signal)
      .then((collection) => {
        setWorldFeatures(collection);
        setMapStatus("ready");
        setMapError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Неизвестная ошибка загрузки географии.";
        setMapError(message);
        setMapStatus("error");
      });
    return () => controller.abort();
  }, []);

  const requestAdvance = useCallback((months = 1) => {
    if (pendingRequestRef.current !== null) return;
    const current = gameRef.current;
    const worker = workerRef.current;
    if (!worker) {
      setGame(advanceMonths(current, months));
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    pendingRequestRef.current = requestId;
    setIsAdvancing(true);
    worker.postMessage({
      type: "ADVANCE_MONTHS",
      requestId,
      state: current,
      months
    });
  }, []);

  useEffect(() => {
    if (!autoPlay) return;
    const intervalId = window.setInterval(
      () => requestAdvance(1),
      Math.max(500, 2200 / speed)
    );
    return () => window.clearInterval(intervalId);
  }, [autoPlay, speed, requestAdvance]);

  useEffect(() => {
    if (!notice) return;
    const timeoutId = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timeoutId);
  }, [notice]);

  function handleMapSelect(iso3: string) {
    const country = countries.find((candidate) => candidate.isoAlpha3 === iso3);
    if (!country) {
      setNotice(`Объект ${iso3} присутствует на географической карте, но отсутствует в кандидатном игровом реестре.`);
      return;
    }
    setSelectedCountryId(country.id);
    setSearch("");
  }

  function runAction(result: ActionResult) {
    if (pendingRequestRef.current !== null) {
      setNotice("Дождитесь завершения расчёта текущего месяца перед новым решением.");
      return;
    }
    if (result.accepted) setGame(result.state);
    setNotice(result.message);
  }

  function handleSelectPlayerCountry(countryId: string) {
    if (pendingRequestRef.current !== null) {
      setNotice("Дождитесь завершения расчёта текущего месяца перед сменой государства.");
      return;
    }
    const result = selectPlayerCountry(game, countryId);
    if (!result.accepted) {
      setNotice(result.message);
      return;
    }
    setGame(result.state);
    setSelectedCountryId(countryId);
    setTaxDraft(result.state.countries[countryId]?.taxRate ?? 0.22);
    setActiveView("overview");
    setNotice(result.message);
  }

  function advanceOneMonth() {
    requestAdvance(1);
  }

  async function handleSave() {
    setSaving(true);
    try {
      if (pendingRequestRef.current !== null) {
        setNotice("Дождитесь завершения расчёта текущего месяца перед сохранением.");
        return;
      }
      await saveCampaign(game);
      const refreshed = await listCampaignSaves();
      setSaves(refreshed);
      setNotice("Кампания сохранена в IndexedDB.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не удалось сохранить кампанию.");
    } finally {
      setSaving(false);
    }
  }

  async function openSavePanel() {
    try {
      const refreshed = await listCampaignSaves();
      setSaves(refreshed);
      setSavePanelOpen(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не удалось прочитать сохранения.");
    }
  }

  async function handleLoad(saveId: string) {
    if (pendingRequestRef.current !== null) {
      setNotice("Дождитесь завершения расчёта текущего месяца перед загрузкой сохранения.");
      return;
    }
    try {
      const loaded = await loadCampaign(saveId);
      if (!loaded) {
        setNotice("Сохранение не найдено.");
        return;
      }
      setGame(loaded);
      setSelectedCountryId(loaded.playerCountryId);
      setTaxDraft(loaded.countries[loaded.playerCountryId]?.taxRate ?? 0.22);
      setAutoPlay(false);
      setSavePanelOpen(false);
      setNotice("Кампания загружена.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не удалось загрузить кампанию.");
    }
  }

  async function handleDeleteSave(saveId: string) {
    try {
      await deleteCampaignSave(saveId);
      setSaves((current) => current.filter((save) => save.id !== saveId));
      setNotice("Сохранение удалено.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Не удалось удалить сохранение.");
    }
  }

  if (!player || !selectedCountry) {
    return <main className="game-fatal"><h1>Не удалось создать игровую кампанию</h1><p>Проверьте кандидатный реестр стран.</p></main>;
  }

  const isForeignSelection = selectedCountry.id !== player.id;
  const selectedRelation = player.relations[selectedCountry.id] ?? 0;

  return (
    <div className="game-shell">
      <header className="command-topbar">
        <div className="game-brand">
          <div className="game-brand__mark">ST</div>
          <div className="game-brand__name">
            <strong>STRATEGY</strong>
            <span>OF THE TIMES</span>
          </div>
          <span className="build-tag">PLAYABLE BUILD</span>
        </div>

        <div className="campaign-clock">
          <span className="campaign-clock__label">ДАТА КАМПАНИИ</span>
          <strong>{formatDate(game.date)}</strong>
          <span className="campaign-clock__revision">REV. {String(game.revision).padStart(5, "0")}</span>
        </div>

        <div className="time-controls">
          <button
            className={autoPlay ? "icon-button icon-button--active" : "icon-button"}
            type="button"
            onClick={() => setAutoPlay((current) => !current)}
            aria-label={autoPlay ? "Приостановить время" : "Запустить время"}
            title={autoPlay ? "Пауза" : "Запустить"}
          >
            {autoPlay ? "Ⅱ" : "▶"}
          </button>
          <select className="speed-select" value={speed} onChange={(event) => setSpeed(Number(event.currentTarget.value))} aria-label="Скорость симуляции">
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
          <button className="advance-button" type="button" onClick={advanceOneMonth} disabled={isAdvancing}>
            {isAdvancing ? "Расчёт мира…" : "Следующий месяц"} <span>→</span>
          </button>
        </div>

        <div className="save-controls">
          <button className="topbar-text-button" type="button" onClick={handleSave} disabled={saving}>
            {saving ? "Сохранение…" : "Сохранить"}
          </button>
          <button className="topbar-text-button topbar-text-button--muted" type="button" onClick={openSavePanel}>
            Загрузить
          </button>
        </div>
      </header>

      <aside className="game-sidebar">
        <div className="sidebar-caption">ЦЕНТР УПРАВЛЕНИЯ</div>
        <nav className="game-navigation" aria-label="Игровые разделы">
          {navigation.map((item) => (
            <button
              type="button"
              key={item.id}
              className={activeView === item.id ? "game-nav-item game-nav-item--active" : "game-nav-item"}
              onClick={() => setActiveView(item.id)}
            >
              <span className="game-nav-item__icon">{item.icon}</span>
              <span className="game-nav-item__label">{item.label}</span>
              <span className="game-nav-item__number">{item.number}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-divider" />

        <div className="sidebar-caption">ВЫБОР ГОСУДАРСТВА</div>
        <label className="country-search">
          <span className="sr-only">Поиск государства</span>
          <span className="country-search__icon">⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Название или ISO-код"
          />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Очистить поиск">×</button>}
        </label>
        {filteredCountries.length > 0 && (
          <div className="country-search-results">
            {filteredCountries.map((country) => (
              <button
                type="button"
                key={country.id}
                onClick={() => {
                  setSelectedCountryId(country.id);
                  setSearch("");
                  setActiveView("map");
                }}
              >
                <span>{country.displayName}</span>
                <small>{country.isoAlpha3 ?? "—"}</small>
              </button>
            ))}
          </div>
        )}

        <div className="player-country-card">
          <span className="player-country-card__label">ВАШЕ ГОСУДАРСТВО</span>
          <strong>{player.displayName}</strong>
          <span>{player.isoAlpha3 ?? "SPECIAL ACTOR"} · {player.government}</span>
          <div className="player-country-card__stats">
            <div><small>Казна</small><b>{formatNumber(player.treasury)}</b></div>
            <div><small>Стабильность</small><b>{player.stability.toFixed(0)}%</b></div>
          </div>
        </div>

        <div className="sidebar-bottom">
          <span className="status-led" />
          <div><strong>Локальная кампания</strong><small>ОДИНОЧНЫЙ РЕЖИМ</small></div>
          <span className="sidebar-bottom__version">0.2</span>
        </div>
      </aside>

      <main className="game-main">
        <div className="main-heading">
          <div>
            <p className="eyebrow">STRATEGIC OPERATIONS / {viewTitle(activeView).toUpperCase()}</p>
            <h1>{viewTitle(activeView)}</h1>
          </div>
          <div className="main-heading__world-state">
            <span className="status-led" />
            <strong>{mapStatus === "ready" ? "ГЕОГРАФИЯ ЗАГРУЖЕНА" : mapStatus === "error" ? "ГЕОГРАФИЯ НЕДОСТУПНА" : "ЗАГРУЗКА ГЕОГРАФИИ"}</strong>
          </div>
        </div>

        {activeView === "map" && (
          <section className="map-command-layout">
            <div className="map-panel">
              <div className="map-panel__toolbar">
                <div className="map-mode-switch" role="group" aria-label="Режим карты">
                  <button type="button" className={mapMode === "flat" ? "map-mode-button map-mode-button--active" : "map-mode-button"} onClick={() => setMapMode("flat")}>
                    ◫ Политическая карта
                  </button>
                  <button type="button" className={mapMode === "globe" ? "map-mode-button map-mode-button--active" : "map-mode-button"} onClick={() => setMapMode("globe")}>
                    ◉ 3D-глобус
                  </button>
                </div>
                {mapMode === "globe" && (
                  <div className="globe-controls">
                    <button type="button" onClick={() => setGlobeRotation((value) => value - 0.18)} aria-label="Повернуть глобус влево">←</button>
                    <button type="button" onClick={() => setGlobeRotation((value) => value + 0.18)} aria-label="Повернуть глобус вправо">→</button>
                    <button type="button" onClick={() => setGlobeZoom((value) => Math.min(4.5, value + 0.25))} aria-label="Приблизить глобус">＋</button>
                    <button type="button" onClick={() => setGlobeZoom((value) => Math.max(2.4, value - 0.25))} aria-label="Отдалить глобус">－</button>
                  </div>
                )}
              </div>

              <div className={mapMode === "globe" ? "map-viewport map-viewport--globe" : "map-viewport"}>
                {mapError ? (
                  <div className="map-error" role="alert">
                    <strong>Не удалось загрузить географию</strong>
                    <span>{mapError}</span>
                    <button className="secondary-button" type="button" onClick={() => window.location.reload()}>Повторить загрузку</button>
                  </div>
                ) : mapMode === "flat" ? (
                  <WorldMap
                    features={worldFeatures}
                    selectedIso3={selectedCountry.isoAlpha3}
                    onSelectCountry={handleMapSelect}
                  />
                ) : (
                  <WorldGlobe
                    features={worldFeatures}
                    selectedIso3={selectedCountry.isoAlpha3}
                    onSelectCountry={handleMapSelect}
                    rotation={globeRotation}
                    zoom={globeZoom}
                  />
                )}
              </div>

              <div className="map-legend">
                <span><i className="legend-dot legend-dot--selected" /> Выбранная страна</span>
                <span><i className="legend-dot legend-dot--land" /> Государственные территории</span>
                <span className="map-legend__source">Natural Earth · Admin 0 · 1:50m · Public Domain · 242 объекта</span>
              </div>
            </div>

            <CountryInspector
              country={selectedCountry}
              player={player}
              relation={selectedRelation}
              isForeign={isForeignSelection}
              onReturn={() => setSelectedCountryId(player.id)}
              onTakeControl={() => handleSelectPlayerCountry(selectedCountry.id)}
            />
          </section>
        )}

        {activeView === "overview" && <OverviewView game={game} player={player} />}
        {activeView === "economy" && (
          <EconomyView
            game={game}
            taxDraft={taxDraft}
            setTaxDraft={setTaxDraft}
            onAction={runAction}
          />
        )}
        {activeView === "diplomacy" && (
          <DiplomacyView
            player={player}
            target={selectedCountry}
            game={game}
            onAction={runAction}
          />
        )}
        {activeView === "military" && <MilitaryView player={player} game={game} onAction={runAction} />}
        {activeView === "politics" && <PoliticsView player={player} game={game} onAction={runAction} />}

        <section className="event-feed">
          <div className="event-feed__heading">
            <div>
              <p className="eyebrow">WORLD TELEGRAM</p>
              <h2>Последние события</h2>
            </div>
            <span>{game.events.length} ЗАПИСЕЙ В ЖУРНАЛЕ</span>
          </div>
          <div className="event-feed__list">
            {[...game.events].slice(-4).reverse().map((item) => (
              <article className="event-row" key={item.id}>
                <span className={`event-category event-category--${item.category}`}>{categoryLabel(item.category)}</span>
                <div className="event-row__copy">
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
                <time dateTime={item.date}>{new Date(item.date).toLocaleDateString("ru-RU", { month: "short", year: "numeric", timeZone: "UTC" })}</time>
              </article>
            ))}
          </div>
        </section>

        <footer className="game-footer">
          <span>STRATEGY OF THE TIMES · PROTOTYPE 0.2</span>
          <span>СИНТЕТИЧЕСКИЕ ИГРОВЫЕ ПАРАМЕТРЫ · НЕ ОФИЦИАЛЬНАЯ СТАТИСТИКА</span>
        </footer>
      </main>

      {notice && (
        <div className="notice-toast" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Закрыть уведомление">×</button>
        </div>
      )}

      {savePanelOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSavePanelOpen(false);
        }}>
          <section className="save-modal" role="dialog" aria-modal="true" aria-labelledby="save-modal-title">
            <div className="save-modal__heading">
              <div><p className="eyebrow">LOCAL CAMPAIGN STORAGE</p><h2 id="save-modal-title">Сохранения</h2></div>
              <button type="button" onClick={() => setSavePanelOpen(false)} aria-label="Закрыть">×</button>
            </div>
            {saves.length === 0 ? (
              <div className="empty-selection"><strong>Сохранений пока нет</strong><span>Создайте сохранение из верхней панели.</span></div>
            ) : (
              <div className="save-list">
                {saves.map((save) => (
                  <div className="save-list__row" key={save.id}>
                    <button type="button" className="save-list__load" onClick={() => handleLoad(save.id)}>
                      <strong>{save.state.countries[save.state.playerCountryId]?.displayName ?? "Кампания"}</strong>
                      <span>{formatDate(save.state.date)} · {new Date(save.savedAt).toLocaleString("ru-RU")}</span>
                    </button>
                    <button type="button" className="save-list__delete" onClick={() => handleDeleteSave(save.id)} aria-label="Удалить сохранение">×</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

interface CountryInspectorProps {
  country: CountryState;
  player: CountryState;
  relation: number;
  isForeign: boolean;
  onReturn: () => void;
  onTakeControl: () => void;
}

function CountryInspector({ country, player, relation, isForeign, onReturn, onTakeControl }: CountryInspectorProps) {
  return (
    <aside className="country-inspector">
      <div className="inspector-heading">
        <div><p className="eyebrow">COUNTRY INTELLIGENCE</p><h2>Государство</h2></div>
        <span className="inspector-code">{country.isoAlpha3 ?? "—"}</span>
      </div>
      <div className="inspector-country">
        <div className="inspector-monogram">{country.isoAlpha3?.slice(0, 2) ?? "ST"}</div>
        <h3>{country.displayName}</h3>
        <p>{country.politicalEntityType}</p>
        <span className={isForeign ? "inspector-status inspector-status--foreign" : "inspector-status"}>
          {isForeign ? "ОБЪЕКТ НАБЛЮДЕНИЯ" : "ВАШЕ ГОСУДАРСТВО"}
        </span>
      </div>

      <div className="inspector-section">
        <div className="inspector-section__title"><span>ГОСУДАРСТВЕННЫЕ ПОКАЗАТЕЛИ</span><span>SIM</span></div>
        <InspectorBar label="Индекс выпуска" value={country.outputIndex} max={130} suffix="" />
        <InspectorBar label="Стабильность" value={country.stability} max={100} suffix="%" />
        <InspectorBar label="Промышленность" value={country.industrialCapacity} max={100} suffix="" />
        <InspectorBar label="Военная готовность" value={country.militaryReadiness} max={100} suffix="%" />
      </div>

      <div className="inspector-section inspector-section--financial">
        <span className="inspector-section__caption">КАЗНАЧЕЙСТВО</span>
        <strong>{formatNumber(country.treasury)}</strong>
        <small>бюджетные единицы</small>
      </div>

      {isForeign && (
        <div className="inspector-section inspector-relation">
          <span className="inspector-section__caption">ДВУСТОРОННИЕ ОТНОШЕНИЯ С {player.isoAlpha3}</span>
          <strong className={relation >= 0 ? "relation-positive" : "relation-negative"}>{relation > 0 ? "+" : ""}{relation.toFixed(0)}</strong>
          <small>{relation >= 25 ? "Положительные отношения" : relation <= -25 ? "Напряжённые отношения" : "Сдержанный диалог"}</small>
        </div>
      )}

      {isForeign && (
        <div className="inspector-actions">
          <button className="take-control-button" type="button" onClick={onTakeControl}>
            Начать кампанию за это государство
          </button>
          <button className="return-country-button" type="button" onClick={onReturn}>
            ← Вернуться к своему государству
          </button>
        </div>
      )}
      <div className="inspector-disclaimer">Индикаторы SIM — синтетические игровые параметры, не разведывательные данные.</div>
    </aside>
  );
}

interface InspectorBarProps {
  label: string;
  value: number;
  max: number;
  suffix: string;
}

function InspectorBar({ label, value, max, suffix }: InspectorBarProps) {
  const percentage = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="inspector-bar">
      <div className="inspector-bar__label"><span>{label}</span><strong>{value.toFixed(1)}{suffix}</strong></div>
      <div className="inspector-bar__track"><i style={{ width: `${percentage}%` }} /></div>
    </div>
  );
}
