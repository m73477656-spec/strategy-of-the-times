import type { ActionResult, CountryState } from "../engine/model";
import { improveRelations, signTradeAgreement } from "../engine/model";
import { MetricCard } from "../components/MetricCard";

interface DiplomacyViewProps {
  player: CountryState;
  target: CountryState;
  game: import("../engine/model").GameState;
  onAction: (result: ActionResult) => void;
}

function relationLabel(value: number): string {
  if (value >= 60) return "Стратегическое партнёрство";
  if (value >= 25) return "Положительные отношения";
  if (value >= -24) return "Сдержанный диалог";
  if (value >= -59) return "Напряжённые отношения";
  return "Острая конфронтация";
}

export function DiplomacyView({ player, target, game, onAction }: DiplomacyViewProps) {
  const isSelf = player.id === target.id;
  const relation = player.relations[target.id] ?? 0;
  const hasTradeAgreement = player.tradePartners.includes(target.id);

  return (
    <section className="command-page">
      <div className="page-intro">
        <p className="eyebrow">FOREIGN AFFAIRS</p>
        <h1>Международные отношения</h1>
        <p>Двусторонние отношения, переговоры и торговые соглашения между игровыми акторами.</p>
      </div>

      {isSelf ? (
        <div className="empty-selection">
          <strong>Выберите другое государство</strong>
          <span>Используйте поиск в левой панели или выберите страну на карте, чтобы открыть дипломатические действия.</span>
        </div>
      ) : (
        <>
          <div className="metric-grid metric-grid--three">
            <MetricCard label="Отношения" value={relation > 0 ? `+${relation.toFixed(0)}` : relation.toFixed(0)} note={relationLabel(relation)} tone={relation >= 0 ? "positive" : "negative"} />
            <MetricCard label="Торговый статус" value={hasTradeAgreement ? "Соглашение" : "Нет соглашения"} note={hasTradeAgreement ? "двусторонняя рамка" : "можно начать переговоры"} />
            <MetricCard label="Доступный бюджет" value={player.treasury.toFixed(0)} note="бюджетные единицы" />
          </div>

          <article className="command-card diplomacy-target">
            <div className="diplomacy-target__flag">{target.isoAlpha3?.slice(0, 2) ?? "—"}</div>
            <div className="diplomacy-target__copy">
              <p className="eyebrow">DIPLOMATIC COUNTERPART</p>
              <h2>{target.displayName}</h2>
              <span>{target.politicalEntityType}</span>
            </div>
            <div className="diplomacy-target__score">
              <strong>{relation > 0 ? `+${relation.toFixed(0)}` : relation.toFixed(0)}</strong>
              <span>отношения</span>
            </div>
          </article>

          <div className="command-grid command-grid--two">
            <article className="command-card">
              <p className="eyebrow">OFFICIAL MISSION</p>
              <h2>Дипломатическая миссия</h2>
              <p>Официальная миссия увеличит двустороннее отношение и потребует 45 бюджетных единиц.</p>
              <div className="cost-line"><span>Стоимость миссии</span><strong>45 ед.</strong></div>
              <button className="primary-button" type="button" onClick={() => onAction(improveRelations(game, target.id))}>
                Улучшить отношения
              </button>
            </article>
            <article className="command-card">
              <p className="eyebrow">TRADE FRAMEWORK</p>
              <h2>Торговое соглашение</h2>
              <p>Создаёт двустороннюю торговую связь. Повторное заключение уже действующего соглашения запрещено.</p>
              <div className="cost-line"><span>Подготовка соглашения</span><strong>70 ед.</strong></div>
              <button className="secondary-button" type="button" disabled={hasTradeAgreement} onClick={() => onAction(signTradeAgreement(game, target.id))}>
                {hasTradeAgreement ? "Соглашение действует" : "Подписать соглашение"}
              </button>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
