import type { GameState, ActionResult } from "../engine/model";
import {
  fundResearch,
  investInInfrastructure,
  setPlayerTaxRate
} from "../engine/model";
import { MetricCard } from "../components/MetricCard";

interface EconomyViewProps {
  game: GameState;
  taxDraft: number;
  setTaxDraft: (value: number) => void;
  onAction: (result: ActionResult) => void;
}

const numberFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

export function EconomyView({ game, taxDraft, setTaxDraft, onAction }: EconomyViewProps) {
  const player = game.countries[game.playerCountryId];
  if (!player) return null;

  return (
    <section className="command-page">
      <div className="page-intro">
        <p className="eyebrow">NATIONAL ECONOMY</p>
        <h1>Экономика и финансы</h1>
        <p>Бюджетные единицы и индексы являются игровыми параметрами прототипа, а не официальной статистикой.</p>
      </div>

      <div className="metric-grid metric-grid--four">
        <MetricCard label="Казначейство" value={numberFormat.format(player.treasury)} note="бюджетные единицы" tone={player.treasury < 0 ? "negative" : "positive"} />
        <MetricCard label="Индекс выпуска" value={numberFormat.format(player.outputIndex)} note="синтетический индекс" />
        <MetricCard label="Промышленность" value={numberFormat.format(player.industrialCapacity)} note="ёмкость производства" />
        <MetricCard label="Исследования" value={numberFormat.format(player.researchCapacity)} note="научная ёмкость" />
      </div>

      <div className="command-grid">
        <article className="command-card">
          <div className="command-card__heading">
            <div>
              <p className="eyebrow">FISCAL POLICY</p>
              <h2>Налоговая ставка</h2>
            </div>
            <strong className="range-value">{(taxDraft * 100).toFixed(1)}%</strong>
          </div>
          <p>Изменение налоговой нагрузки влияет на доходы казначейства и внутриполитическую стабильность.</p>
          <input
            className="range-input"
            type="range"
            min="0.05"
            max="0.55"
            step="0.005"
            value={taxDraft}
            onChange={(event) => setTaxDraft(Number(event.currentTarget.value))}
            aria-label="Основная налоговая ставка"
          />
          <div className="range-scale"><span>5%</span><span>55%</span></div>
          <button className="primary-button" type="button" onClick={() => onAction(setPlayerTaxRate(game, taxDraft))}>
            Применить налоговую политику
          </button>
        </article>

        <article className="command-card">
          <div>
            <p className="eyebrow">CAPITAL PROGRAMME</p>
            <h2>Инфраструктура</h2>
          </div>
          <p>Инвестиции расширяют промышленную ёмкость и немного увеличивают производственный индекс.</p>
          <div className="cost-line"><span>Стоимость проекта</span><strong>160 ед.</strong></div>
          <button className="secondary-button" type="button" onClick={() => onAction(investInInfrastructure(game))}>
            <span>＋</span> Запустить программу
          </button>
        </article>

        <article className="command-card">
          <div>
            <p className="eyebrow">RESEARCH & DEVELOPMENT</p>
            <h2>Научные исследования</h2>
          </div>
          <p>Финансирование повышает исследовательскую ёмкость и влияет на долгосрочный темп экономического роста.</p>
          <div className="cost-line"><span>Стоимость программы</span><strong>110 ед.</strong></div>
          <button className="secondary-button" type="button" onClick={() => onAction(fundResearch(game))}>
            <span>＋</span> Увеличить финансирование
          </button>
        </article>
      </div>

      <div className="explanation-strip">
        <span className="explanation-strip__icon">i</span>
        <p>На текущем этапе нет доказательных макроэкономических рядов для всех 196 стран. Значения генерируются детерминированно из seed сценария и используются только для игровой симуляции.</p>
      </div>
    </section>
  );
}
