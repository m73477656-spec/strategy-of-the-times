import type {
  ActorId,
  CampaignId,
  CommandId,
  CountryId,
  EventId
} from "../domain/ids";

export type EventVisibility = "public" | "actor" | "internal";
export type EventSeverity = "info" | "warning" | "critical";

export interface EventMeasurement {
  readonly value: number;
  readonly unit: "basis_points";
}

export interface CountryTaxRateChangedPayload {
  readonly before: EventMeasurement;
  readonly after: EventMeasurement;
}

export interface GameEventRecord<
  TEventType extends string,
  TPayload extends object
> {
  readonly eventId: EventId;
  readonly eventType: TEventType;
  readonly campaignId: CampaignId;
  /** Campaign day measured from 2025-01-01 00:00 UTC. */
  readonly tick: number;
  /** Strictly increasing, one-based sequence within this campaign event log. */
  readonly sequence: number;
  readonly sourceSystem: string;
  readonly rulesetVersion: string;
  readonly actorId: ActorId;
  readonly targetIds: readonly CountryId[];
  readonly commandId: CommandId;
  readonly causeEventIds: readonly EventId[];
  readonly payload: Readonly<TPayload>;
  readonly visibility: EventVisibility;
  readonly visibleToActorIds?: readonly ActorId[];
  readonly severity: EventSeverity;
  readonly effectiveDay?: number;
  readonly expiresAtTick?: number;
}

export type GameEvent = GameEventRecord<
  "COUNTRY_TAX_RATE_CHANGED",
  CountryTaxRateChangedPayload
>;

export interface EventLedger {
  readonly campaignId: CampaignId;
  readonly nextSequence: number;
  readonly events: readonly GameEvent[];
}

export class EventLedgerIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventLedgerIntegrityError";
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null) {
    return value;
  }

  for (const child of Object.values(value as Record<string, unknown>)) {
    deepFreeze(child);
  }

  return Object.isFrozen(value) ? value : Object.freeze(value);
}

export function createEventLedger(
  campaignId: CampaignId,
  nextSequence = 1
): EventLedger {
  if (!Number.isSafeInteger(nextSequence) || nextSequence < 1) {
    throw new RangeError("Event ledger nextSequence must be a positive safe integer.");
  }

  return Object.freeze({
    campaignId,
    nextSequence,
    events: Object.freeze([]) as readonly GameEvent[]
  });
}

/** Appends an immutable event; history is never edited or reordered. */
export function appendEvent(
  ledger: EventLedger,
  event: GameEvent
): EventLedger {
  if (event.campaignId !== ledger.campaignId) {
    throw new EventLedgerIntegrityError(
      "Cannot append an event from another campaign."
    );
  }

  if (event.sequence !== ledger.nextSequence) {
    throw new EventLedgerIntegrityError(
      `Expected event sequence ${ledger.nextSequence}, received ${event.sequence}.`
    );
  }

  if (ledger.events.some((existing) => existing.eventId === event.eventId)) {
    throw new EventLedgerIntegrityError(
      `Duplicate event ID: ${event.eventId}.`
    );
  }

  if (!Number.isSafeInteger(ledger.nextSequence + 1)) {
    throw new EventLedgerIntegrityError("Event sequence cannot be incremented safely.");
  }

  const immutableEvent = deepFreeze({ ...event });

  return Object.freeze({
    campaignId: ledger.campaignId,
    nextSequence: ledger.nextSequence + 1,
    events: Object.freeze([...ledger.events, immutableEvent])
  });
}
