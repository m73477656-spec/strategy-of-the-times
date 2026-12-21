import type { ActionResult, CountryState, GameState } from "../engine/model";
import { launchSocialProgram } from "../engine/model";
import { MetricCard } from "../components/MetricCard";

interface PoliticsViewProps {
  player: CountryState;
  game: GameState;
  onAction: (result: ActionResult) => void;
}

export function PoliticsView({ player, game, onAction }: PoliticsViewProps) {
  return (
    <section className="command-page">
      <div className="page-intro">
        <p className="eyebrow">DOMESTIC AFFAIRS</p>
        <h1>Внутренняя политика</h1>
        <p>Государственная устойчивость, занятость и базовые социальные меры.</p>
      </div>

      <div className="metric-grid metric-grid--three">
        <MetricCard label="Стабильность" value={`${player.stability.toFixed(1)}%`} note="индекс устойчивости" tone={player.stability >= 60 ? "positive" : player.stability < 35 ? "negative" : "neutral"} />
        <MetricCard label="Безработица" value={`${player.unemployment.toFixed(1)}%`} note="синтетическая оценка" tone={player.unemployment > 12 ? "negative" : "neutral"} />
        <MetricCard label="Инфляция" value={`${player.inflation.toFixed(1)}%`} note="игровая модель цен" tone={player.inflation > 9 ? "negative" : "neutral"} />
      </div>

      <div className="command-card politics-profile">
        <div className="profile-emblem">ST</div>
        <div>
          <p className="eyebrow">CURRENT GOVERNMENT</p>
          <h2>{player.government}</h2>
          <p>Тип правительства назначен в стартовом синтетическом сценарии и может быть заменён полноценной политической системой на следующем этапе.</p>
        </div>
      </div>

      <article className="command-card">
        <p className="eyebrow">SOCIAL CONTRACT</p>
        <h2>Социальная программа</h2>
        <p>Целевые расходы на занятость и общественные услуги повышают стабильность и немного снижают безработицу.</p>
        <div className="cost-line"><span>Стоимость программы</span><strong>120 ед.</strong></div>
        <button className="primary-button" type="button" onClick={() => onAction(launchSocialProgram(game))}>
          Запустить социальную программу
        </button>
      </article>
    </section>
  );
}
