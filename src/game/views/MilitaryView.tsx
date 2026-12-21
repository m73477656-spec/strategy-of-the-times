import type { ActionResult, CountryState, GameState } from "../engine/model";
import { mobilizeForces } from "../engine/model";
import { MetricCard } from "../components/MetricCard";

interface MilitaryViewProps {
  player: CountryState;
  game: GameState;
  onAction: (result: ActionResult) => void;
}

export function MilitaryView({ player, game, onAction }: MilitaryViewProps) {
  return (
    <section className="command-page">
      <div className="page-intro">
        <p className="eyebrow">DEFENCE & SECURITY</p>
        <h1>Вооружённые силы</h1>
        <p>Пока реализованы государственные индексы армии и готовности. Фронты, логистика, техника и боевые операции — отдельные следующие подсистемы.</p>
      </div>

      <div className="metric-grid metric-grid--three">
        <MetricCard label="Военный потенциал" value={player.armyIndex.toFixed(1)} note="синтетический индекс" />
        <MetricCard label="Готовность" value={`${player.militaryReadiness.toFixed(1)}%`} note="мобилизационная готовность" tone={player.militaryReadiness >= 70 ? "positive" : "neutral"} />
        <MetricCard label="Финансовый резерв" value={player.treasury.toFixed(0)} note="бюджетные единицы" />
      </div>

      <article className="command-card military-programme">
        <div>
          <p className="eyebrow">READINESS PROGRAMME</p>
          <h2>Мобилизационная готовность</h2>
        </div>
        <p>Программа расширяет армейский индекс и готовность. Она не создаёт мгновенно развёрнутые соединения и не моделирует конкретные реальные численности.</p>
        <div className="cost-line"><span>Бюджет программы</span><strong>180 ед.</strong></div>
        <button className="primary-button" type="button" onClick={() => onAction(mobilizeForces(game))}>
          Финансировать готовность
        </button>
      </article>
    </section>
  );
}
