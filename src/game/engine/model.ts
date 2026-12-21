import campaignManifest from "../../data/manifests/campaign-2025.json";

export type EventCategory = "system" | "economy" | "diplomacy" | "military" | "politics";

export interface CountryDefinition {
  readonly id: string;
  readonly isoAlpha3: string | null;
  readonly displayName: string;
  readonly politicalEntityType: string;
}

export interface CountryState extends CountryDefinition {
  /** Synthetic game index. It is not a published real-world statistic. */
  populationIndex: number;
  /** Synthetic production index. */
  outputIndex: number;
  /** Abstract treasury units used by the prototype ruleset. */
  treasury: number;
  taxRate: number;
  stability: number;
  inflation: number;
  unemployment: number;
  industrialCapacity: number;
  researchCapacity: number;
  armyIndex: number;
  militaryReadiness: number;
  government: string;
  relations: Record<string, number>;
  tradePartners: string[];
}

export interface GameEvent {
  id: string;
  date: string;
  category: EventCategory;
  title: string;
  description: string;
}

export interface GameState {
  schemaVersion: 1;
  id: string;
  seed: number;
  date: string;
  revision: number;
  monthsSimulated: number;
  playerCountryId: string;
  countries: Record<string, CountryState>;
  events: GameEvent[];
}

export interface ActionResult {
  accepted: boolean;
  state: GameState;
  message: string;
}

interface RosterManifest {
  campaignEpoch: string;
  approvalStatus: "proposed" | "approved";
  expectedPlayableCount: number;
  playableCountries: Array<{
    id: string;
    isoAlpha3: string | null;
    displayName: string;
    politicalEntityType: string;
  }>;
}

const roster = campaignManifest as RosterManifest;

export const CAMPAIGN_EPOCH = roster.campaignEpoch;
export const ROSTER_APPROVAL_STATUS = roster.approvalStatus;
export const EXPECTED_PLAYABLE_COUNT = roster.expectedPlayableCount;
export const COUNTRY_DEFINITIONS: readonly CountryDefinition[] =
  Object.freeze(roster.playableCountries.map((country) => Object.freeze({
    id: country.id,
    isoAlpha3: country.isoAlpha3,
    displayName: country.displayName,
    politicalEntityType: country.politicalEntityType
  })));

const GOVERNMENTS = [
  "Парламентская республика",
  "Президентская республика",
  "Конституционная монархия",
  "Однопартийная система",
  "Переходное правительство",
  "Федеративная республика"
] as const;

function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 0x01000193);
  }
  return hash >>> 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function makeRelations(countryId: string, rosterIds: readonly string[]): Record<string, number> {
  const relations: Record<string, number> = {};
  for (const otherId of rosterIds) {
    if (otherId === countryId) continue;
    const pair = [countryId, otherId].sort().join("|");
    relations[otherId] = (hashString(pair) % 101) - 50;
  }
  return relations;
}

function createCountryState(definition: CountryDefinition, rosterIds: readonly string[]): CountryState {
  const hash = hashString(definition.id);
  const fraction = (offset: number, range: number) => ((hash >>> (offset % 24)) % range);
  const government = GOVERNMENTS[hash % GOVERNMENTS.length] ?? GOVERNMENTS[0];

  return {
    ...definition,
    populationIndex: 24 + fraction(3, 780) / 10,
    outputIndex: 38 + fraction(7, 900) / 10,
    treasury: 420 + fraction(11, 2800),
    taxRate: 0.16 + fraction(15, 1250) / 10_000,
    stability: 48 + fraction(19, 390) / 10,
    inflation: 1.2 + fraction(5, 65) / 10,
    unemployment: 3.5 + fraction(13, 125) / 10,
    industrialCapacity: 25 + fraction(17, 740) / 10,
    researchCapacity: 12 + fraction(9, 830) / 10,
    armyIndex: 8 + fraction(21, 850) / 10,
    militaryReadiness: 54 + fraction(2, 410) / 10,
    government,
    relations: makeRelations(definition.id, rosterIds),
    tradePartners: []
  };
}

function event(
  state: Pick<GameState, "revision" | "date">,
  category: EventCategory,
  title: string,
  description: string
): GameEvent {
  return {
    id: `event-${state.revision}-${category}-${hashString(title + description).toString(16)}`,
    date: state.date,
    category,
    title,
    description
  };
}

export function createInitialGame(playerCountryId?: string): GameState {
  if (COUNTRY_DEFINITIONS.length !== EXPECTED_PLAYABLE_COUNT) {
    throw new Error(
      `Candidate roster mismatch: expected ${EXPECTED_PLAYABLE_COUNT}, got ${COUNTRY_DEFINITIONS.length}.`
    );
  }

  const rosterIds = COUNTRY_DEFINITIONS.map((country) => country.id);
  const countries = Object.fromEntries(
    COUNTRY_DEFINITIONS.map((country) => [
      country.id,
      createCountryState(country, rosterIds)
    ])
  ) as Record<string, CountryState>;

  const defaultPlayer = COUNTRY_DEFINITIONS.find((country) => country.isoAlpha3 === "DEU")?.id
    ?? COUNTRY_DEFINITIONS[0]?.id;
  const selectedPlayer = playerCountryId && countries[playerCountryId]
    ? playerCountryId
    : defaultPlayer;

  if (!selectedPlayer) {
    throw new Error("The campaign cannot start without a playable country.");
  }

  const initial: GameState = {
    schemaVersion: 1,
    id: "campaign-sot-2025-main",
    seed: 20250101,
    date: CAMPAIGN_EPOCH,
    revision: 0,
    monthsSimulated: 0,
    playerCountryId: selectedPlayer,
    countries,
    events: []
  };

  return {
    ...initial,
    events: [
      event(
        initial,
        "system",
        "Кампания началась",
        `Загружен кандидатный реестр из ${COUNTRY_DEFINITIONS.length} игровых акторов. Экономические и военные индексы являются синтетическими параметрами прототипа.`
      )
    ]
  };
}

function shiftMonth(dateIso: string): string {
  const current = new Date(dateIso);
  if (!Number.isFinite(current.getTime())) {
    throw new TypeError("Campaign date is invalid.");
  }

  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  const day = current.getUTCDate();
  const nextMonthStart = new Date(Date.UTC(year, month + 1, 1));
  const lastDay = new Date(Date.UTC(
    nextMonthStart.getUTCFullYear(),
    nextMonthStart.getUTCMonth() + 1,
    0
  )).getUTCDate();
  nextMonthStart.setUTCDate(Math.min(day, lastDay));
  return nextMonthStart.toISOString();
}

function addEvent(
  state: GameState,
  category: EventCategory,
  title: string,
  description: string
): GameState {
  return {
    ...state,
    events: [...state.events, event(state, category, title, description)].slice(-80)
  };
}

export function advanceMonths(source: GameState, months = 1): GameState {
  if (!Number.isSafeInteger(months) || months < 1 || months > 120) {
    throw new RangeError("Advance interval must be an integer from 1 to 120 months.");
  }

  let state = source;
  for (let monthIndex = 0; monthIndex < months; monthIndex += 1) {
    const nextDate = shiftMonth(state.date);
    const nextCountries: Record<string, CountryState> = {};

    for (const country of Object.values(state.countries)) {
      const isPlayer = country.id === state.playerCountryId;
      let taxRate = country.taxRate;

      // AI fiscal response: deterministic policy adjustments, not random rolls.
      if (!isPlayer && country.treasury < 0 && taxRate < 0.42) {
        taxRate = clamp(taxRate + 0.003, 0.05, 0.55);
      } else if (!isPlayer && country.stability < 37 && taxRate > 0.12) {
        taxRate = clamp(taxRate - 0.004, 0.05, 0.55);
      }

      const growth = clamp(
        0.002
          + (country.researchCapacity - 50) * 0.000035
          + (country.stability - 60) * 0.000025
          - (taxRate - 0.22) * 0.022
          - Math.max(country.inflation - 5, 0) * 0.00025,
        -0.018,
        0.02
      );
      const revenue = country.outputIndex * taxRate * 0.12;
      const publicCost = country.populationIndex * 0.055;
      const defenseCost = country.armyIndex * 0.032;
      const researchCost = country.researchCapacity * 0.014;
      const netBudget = revenue - publicCost - defenseCost - researchCost;
      const treasury = clamp(country.treasury + netBudget, -2500, 100_000);
      const outputIndex = clamp(country.outputIndex * (1 + growth), 1, 20_000);
      const inflation = clamp(
        country.inflation
          + (growth > 0.009 ? 0.03 : growth < -0.004 ? 0.12 : 0)
          + (treasury < 0 ? 0.09 : -0.015),
        0,
        35
      );
      const stabilityDelta =
        (treasury > 0 ? 0.12 : -0.28)
        + (growth > 0 ? 0.08 : -0.1)
        - Math.max(taxRate - 0.32, 0) * 4
        - Math.max(inflation - 8, 0) * 0.035;
      const stability = clamp(country.stability + stabilityDelta, 5, 99);
      const unemployment = clamp(
        country.unemployment + (growth > 0.004 ? -0.08 : growth < -0.005 ? 0.14 : 0),
        1,
        35
      );

      const relations: Record<string, number> = {};
      for (const [otherId, relation] of Object.entries(country.relations)) {
        const decay = Math.sign(relation) * Math.min(Math.abs(relation), 0.025);
        relations[otherId] = relation - decay;
      }

      nextCountries[country.id] = {
        ...country,
        taxRate,
        treasury,
        outputIndex,
        inflation,
        stability,
        unemployment,
        relations
      };
    }

    state = {
      ...state,
      date: nextDate,
      revision: state.revision + 1,
      monthsSimulated: state.monthsSimulated + 1,
      countries: nextCountries
    };

    const player = state.countries[state.playerCountryId];
    if (player && player.treasury < 0) {
      state = addEvent(
        state,
        "economy",
        "Дефицит государственного бюджета",
        "Казначейство ушло в отрицательный баланс. Следующий ход продолжит обслуживание обязательств, но запас финансовой устойчивости сокращён."
      );
    } else if (player && player.stability < 35) {
      state = addEvent(
        state,
        "politics",
        "Внутриполитическая напряжённость",
        "Стабильность правительства опустилась ниже критического порога. Экономические и политические решения теперь требуют особого внимания."
      );
    }

    state = addEvent(
      state,
      "system",
      "Ежемесячный отчёт",
      `Мир обновлён: ${Object.keys(state.countries).length} государств обработано, дата кампании — ${new Date(state.date).toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" })}.`
    );
  }

  return state;
}

function reject(state: GameState, message: string): ActionResult {
  return { accepted: false, state, message };
}

function accept(state: GameState, message: string): ActionResult {
  return { accepted: true, state, message };
}

export function selectPlayerCountry(
  source: GameState,
  targetCountryId: string
): ActionResult {
  const target = source.countries[targetCountryId];
  if (!target) return reject(source, "Выбранное государство отсутствует в кандидатном игровом реестре.");
  if (target.id === source.playerCountryId) return reject(source, "Это государство уже находится под управлением игрока.");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    playerCountryId: target.id
  };
  return accept(
    addEvent(
      next,
      "system",
      "Выбрано государство игрока",
      `Игрок начал кампанию за государство «${target.displayName}».`
    ),
    `Теперь вы управляете государством «${target.displayName}».`
  );
}

export function setPlayerTaxRate(source: GameState, rate: number): ActionResult {
  if (!Number.isFinite(rate) || rate < 0.05 || rate > 0.55) {
    return reject(source, "Налоговая ставка должна находиться в диапазоне от 5% до 55%.");
  }

  const player = source.countries[source.playerCountryId];
  if (!player) return reject(source, "Игровое государство не найдено.");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: { ...player, taxRate: rate }
    }
  };

  return accept(
    addEvent(next, "politics", "Изменена налоговая политика", `Ставка основных налогов установлена на уровне ${(rate * 100).toFixed(1)}%.`),
    "Налоговая ставка изменена."
  );
}

export function investInInfrastructure(source: GameState): ActionResult {
  const player = source.countries[source.playerCountryId];
  const cost = 160;
  if (!player) return reject(source, "Игровое государство не найдено.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для инфраструктурной программы (160 бюджетных единиц).");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        industrialCapacity: clamp(player.industrialCapacity + 4, 1, 1000),
        outputIndex: clamp(player.outputIndex + 1.1, 1, 20_000)
      }
    }
  };

  return accept(
    addEvent(next, "economy", "Запущена инфраструктурная программа", "Казначейство выделило 160 бюджетных единиц. Промышленная и производственная ёмкость выросли."),
    "Инвестиции в инфраструктуру профинансированы."
  );
}

export function fundResearch(source: GameState): ActionResult {
  const player = source.countries[source.playerCountryId];
  const cost = 110;
  if (!player) return reject(source, "Игровое государство не найдено.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для научной программы (110 бюджетных единиц).");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        researchCapacity: clamp(player.researchCapacity + 5, 1, 1000)
      }
    }
  };

  return accept(
    addEvent(next, "economy", "Увеличено финансирование исследований", "Дополнительное финансирование повышает исследовательскую ёмкость страны и будущий потенциал роста."),
    "Научная программа профинансирована."
  );
}

export function improveRelations(source: GameState, targetCountryId: string): ActionResult {
  const player = source.countries[source.playerCountryId];
  const target = source.countries[targetCountryId];
  const cost = 45;
  if (!player || !target) return reject(source, "Страна для дипломатического взаимодействия не найдена.");
  if (target.id === player.id) return reject(source, "Нельзя улучшить отношения государства с самим собой.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для дипломатической миссии (45 бюджетных единиц).");

  const nextRelations = clamp((player.relations[target.id] ?? 0) + 8, -100, 100);
  const targetRelations = clamp((target.relations[player.id] ?? 0) + 5, -100, 100);
  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        relations: { ...player.relations, [target.id]: nextRelations }
      },
      [target.id]: {
        ...target,
        relations: { ...target.relations, [player.id]: targetRelations }
      }
    }
  };

  return accept(
    addEvent(next, "diplomacy", "Дипломатические отношения улучшены", `Отношения с государством «${target.displayName}» укреплены после официальной миссии.`),
    `Отношения с государством «${target.displayName}» улучшены.`
  );
}

export function signTradeAgreement(source: GameState, targetCountryId: string): ActionResult {
  const player = source.countries[source.playerCountryId];
  const target = source.countries[targetCountryId];
  const cost = 70;
  if (!player || !target) return reject(source, "Государство-партнёр не найдено.");
  if (target.id === player.id) return reject(source, "Нельзя заключить соглашение с самим собой.");
  if (player.tradePartners.includes(target.id)) return reject(source, "Торговое соглашение с этим государством уже действует.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для подготовки торгового соглашения (70 бюджетных единиц).");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        tradePartners: [...player.tradePartners, target.id],
        relations: { ...player.relations, [target.id]: clamp((player.relations[target.id] ?? 0) + 4, -100, 100) }
      },
      [target.id]: {
        ...target,
        tradePartners: target.tradePartners.includes(player.id) ? target.tradePartners : [...target.tradePartners, player.id],
        relations: { ...target.relations, [player.id]: clamp((target.relations[player.id] ?? 0) + 4, -100, 100) }
      }
    }
  };

  return accept(
    addEvent(next, "diplomacy", "Подписано торговое соглашение", `Создана торговая рамка между «${player.displayName}» и «${target.displayName}».`),
    "Торговое соглашение подписано."
  );
}

export function mobilizeForces(source: GameState): ActionResult {
  const player = source.countries[source.playerCountryId];
  const cost = 180;
  if (!player) return reject(source, "Игровое государство не найдено.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для программы мобилизационной готовности (180 бюджетных единиц).");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        armyIndex: clamp(player.armyIndex + 4, 1, 1000),
        militaryReadiness: clamp(player.militaryReadiness + 6, 1, 100)
      }
    }
  };

  return accept(
    addEvent(next, "military", "Повышена мобилизационная готовность", "Выделены средства на подготовку резервов, снабжение и боевую подготовку. Это индекс готовности, а не фактическая численность войск."),
    "Мобилизационная программа завершена."
  );
}

export function launchSocialProgram(source: GameState): ActionResult {
  const player = source.countries[source.playerCountryId];
  const cost = 120;
  if (!player) return reject(source, "Игровое государство не найдено.");
  if (player.treasury < cost) return reject(source, "Недостаточно средств для социальной программы (120 бюджетных единиц).");

  const next: GameState = {
    ...source,
    revision: source.revision + 1,
    countries: {
      ...source.countries,
      [player.id]: {
        ...player,
        treasury: player.treasury - cost,
        stability: clamp(player.stability + 3.5, 1, 100),
        unemployment: clamp(player.unemployment - 0.35, 1, 35)
      }
    }
  };

  return accept(
    addEvent(next, "politics", "Запущена социальная программа", "Расходы на занятость и общественные услуги временно повышают стабильность и снижают безработицу."),
    "Социальная программа запущена."
  );
}
