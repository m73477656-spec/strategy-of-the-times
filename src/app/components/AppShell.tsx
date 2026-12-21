import { useUiStore, type AppView } from "../state/ui-store";
import { StatusCard } from "./StatusCard";

const navigation: ReadonlyArray<{
  id: AppView;
  label: string;
  number: string;
}> = [
  { id: "overview", label: "Обзор", number: "01" },
  { id: "development", label: "Состояние разработки", number: "02" }
];

function OverviewView() {
  return (
    <>
      <section className="page-heading">
        <div className="page-heading__copy">
          <p className="eyebrow">STRATEGIC COMMAND INTERFACE</p>
          <h1>Strategy of the Times</h1>
          <p className="page-heading__subtitle">
            Глобальная стратегия, построенная на проверяемых данных и
            детерминированной симуляции.
          </p>
        </div>
        <div className="campaign-state" role="status">
          <span className="state-indicator" aria-hidden="true" />
          Симуляция не запущена
        </div>
      </section>

      <section className="dashboard-grid" aria-label="Состояние мира и системы">
        <article className="world-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">WORLD VIEW</p>
              <h2>Глобальная карта</h2>
            </div>
            <span className="data-badge">DATA PENDING</span>
          </div>

          <div className="map-empty-state" role="status">
            <div className="map-empty-state__grid" aria-hidden="true">
              <span className="map-empty-state__latitude" />
              <span className="map-empty-state__longitude" />
              <span className="map-empty-state__ring map-empty-state__ring--outer" />
              <span className="map-empty-state__ring map-empty-state__ring--inner" />
            </div>
            <div className="map-empty-state__content">
              <span className="map-empty-state__symbol" aria-hidden="true">
                ◎
              </span>
              <h3>Географический пакет не загружен</h3>
              <p>
                Геоданные не подключены: пакет источников ещё проходит
                проверку.
              </p>
            </div>
          </div>

          <div className="world-panel__footer">
            <span>World Baseline epoch</span>
            <strong>2025-01-01 00:00 UTC</strong>
          </div>
        </article>

        <section className="system-panel" aria-labelledby="system-status-title">
          <div className="section-heading section-heading--compact">
            <div>
              <p className="eyebrow">SYSTEM STATUS</p>
              <h2 id="system-status-title">Состояние системы</h2>
            </div>
          </div>

          <div className="status-stack">
            <StatusCard
              title="Сценарий"
              value="Не выбран"
              description="Игровое состояние будет создано после выбора и проверки пакета мира."
            />
            <StatusCard
              title="Мировые данные"
              value="Ожидают проверки"
              description="Архив географии, лицензии и контрольные суммы ещё не утверждены."
            />
            <StatusCard
              title="Симуляционный движок"
              value="Не подключён"
              description="Детерминированное ядро разрабатывается отдельно от интерфейса."
            />
            <StatusCard
              title="Сохранения"
              value="Не инициализированы"
              description="Локальное хранилище кампаний будет подключено на отдельном этапе."
            />
          </div>
        </section>
      </section>
    </>
  );
}

function DevelopmentView() {
  return (
    <section className="development-view">
      <div className="page-heading page-heading--single">
        <div className="page-heading__copy">
          <p className="eyebrow">PROJECT TRACKER</p>
          <h1>Состояние разработки</h1>
          <p className="page-heading__subtitle">
            Строительство ведётся по независимым проверяемым этапам. Статусы
            отражают фактическую готовность, а не плановые обещания.
          </p>
        </div>
      </div>

      <div className="roadmap-list">
        <article className="roadmap-row">
          <span className="roadmap-row__number">00</span>
          <div className="roadmap-row__copy">
            <h2>Фундамент приложения</h2>
            <p>
              Конфигурация React, TypeScript, тестирования и базовая
              интерфейсная оболочка.
            </p>
          </div>
          <span className="roadmap-status roadmap-status--active">В работе</span>
        </article>
        <article className="roadmap-row">
          <span className="roadmap-row__number">01</span>
          <div className="roadmap-row__copy">
            <h2>Реестр стран и география</h2>
            <p>
              Проверка реестра, лицензий, исходных файлов, топологии и
              воспроизводимости геопакета.
            </p>
          </div>
          <span className="roadmap-status">Ожидает проверки данных</span>
        </article>
        <article className="roadmap-row">
          <span className="roadmap-row__number">02</span>
          <div className="roadmap-row__copy">
            <h2>Симуляционное ядро</h2>
            <p>
              Фиксированная арифметика, детерминированный RNG, команды,
              события и атомарный ход.
            </p>
          </div>
          <span className="roadmap-status">Следующий этап</span>
        </article>
        <article className="roadmap-row">
          <span className="roadmap-row__number">03</span>
          <div className="roadmap-row__copy">
            <h2>Мир, экономика и управление</h2>
            <p>
              Население, производство, финансы, логистика, институты и
              государственные решения.
            </p>
          </div>
          <span className="roadmap-status">Запланировано</span>
        </article>
      </div>
    </section>
  );
}

export function AppShell() {
  const activeView = useUiStore((state) => state.activeView);
  const setActiveView = useUiStore((state) => state.setActiveView);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand__mark" aria-hidden="true">
            ST
          </div>
          <div className="brand__name">
            <span>STRATEGY</span>
            <strong>OF THE TIMES</strong>
          </div>
        </div>

        <div className="sidebar__section-label">WORKSPACE</div>
        <nav className="sidebar__navigation" aria-label="Основная навигация">
          {navigation.map((item) => (
            <button
              className={
                activeView === item.id
                  ? "navigation-item navigation-item--active"
                  : "navigation-item"
              }
              type="button"
              key={item.id}
              aria-current={activeView === item.id ? "page" : undefined}
              onClick={() => setActiveView(item.id)}
            >
              <span className="navigation-item__number" aria-hidden="true">
                {item.number}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar__footer">
          <span className="sidebar__footer-label">FOUNDATION BUILD</span>
          <strong>v0.1.0</strong>
          <span className="sidebar__footer-caption">LOCAL · SINGLE PLAYER</span>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar__environment">
            <span className="state-indicator" aria-hidden="true" />
            LOCAL SIMULATION WORKSPACE
          </div>
          <div className="topbar__baseline">
            <span>WORLD BASELINE</span>
            <strong>01 JAN 2025</strong>
          </div>
        </header>

        <main className="main-content">
          {activeView === "overview" ? <OverviewView /> : <DevelopmentView />}
        </main>

        <footer className="workspace-footer">
          <span>STRATEGY OF THE TIMES</span>
          <span>UNVERIFIED DATA IS NEVER SHOWN AS FACT</span>
        </footer>
      </div>
    </div>
  );
}
