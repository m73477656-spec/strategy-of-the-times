import type { CountryState, GameState } from "../engine/model";
import { MetricCard } from "../components/MetricCard";

interface OverviewViewProps {
  game: GameState;
  player: CountryState;
}

export function OverviewView({ game, player }: OverviewViewProps) {
  const countries = Object.values(game.countries);
  const averageStability = countries.reduce((sum, country) => sum + country.stability, 0) / Math.max(countries.length, 1);
  const tradeLinks = countries.reduce((sum, country) => sum + country.tradePartners.length, 0) / 2;
  const topEconomies = [...countries].sort((a, b) => b.outputIndex - a.outputIndex).slice(0, 5);

  return (
    <section className="command-page">
      <div className="page-intro">
        <p className="eyebrow">WORLD SITUATION ROOM</p>
        <h1>Глобальная обстановка</h1>
        <p>Сводный обзор симуляции и позиции государства «{player.displayName}».</p>
      </div>

      <div className="metric-grid metric-grid--four">
        <MetricCard label="Игровые акторы" value={String(countries.length)} note="кандидатный roster" />
        <MetricCard label="Средняя стабильность" value={`${averageStability.toFixed(1)}%`} note="синтетический индекс" />
        <MetricCard label="Торговые связи" value={tradeLinks.toFixed(0)} note="заключённые соглашения" />
        <MetricCard label="Месяцы симуляции" value={String(game.monthsSimulated)} note="с начала кампании" />
      </div>

      <article className="command-card rankings-card">
        <div className="command-card__heading">
          <div>
            <p className="eyebrow">OUTPUT INDEX</p>
            <h2>Крупнейшие экономики сценария</h2>
          </div>
          <span className="data-badge">SYNTHETIC</span>
        </div>
        <div className="ranking-list">
          {topEconomies.map((country, index) => (
            <div className="ranking-row" key={country.id}>
              <span className="ranking-row__number">{String(index + 1).padStart(2, "0")}</span>
              <strong>{country.displayName}</strong>
              <span className="ranking-row__bar"><i style={{ width: `${(country.outputIndex / (topEconomies[0]?.outputIndex ?? 1)) * 100}%` }} /></span>
              <b>{country.outputIndex.toFixed(1)}</b>
            </div>
          ))}
        </div>
        <p className="method-note">Рейтинг построен по стартовым игровым индексам. Он не отражает реальный мировой ВВП.</p>
      </article>
    </section>
  );
}
