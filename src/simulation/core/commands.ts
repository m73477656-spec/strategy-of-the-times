import {
  toActorId,
  toCampaignId,
  toCommandId,
  toCountryId,
  toIdempotencyKey,
  toEventId,
  type ActorId,
  type CampaignId,
  type CommandId,
  type CountryId,
  type EventId,
  type IdempotencyKey
} from "../domain/ids";
import type { WorldState } from "../domain/world-state";
import {
  appendEvent,
  EventLedgerIntegrityError,
  type EventLedger,
  type GameEvent
} from "./events";

export interface CommandEnvelope {
  readonly commandId: CommandId;
  readonly idempotencyKey: IdempotencyKey;
  readonly campaignId: CampaignId;
  readonly expectedRevision: number;
  readonly actorId: ActorId;
}

export interface SetTaxRateCommand extends CommandEnvelope {
  readonly type: "SetTaxRate";
  readonly countryId: CountryId;
  /** Integer basis points; 10,000 basis points represents 100%. */
  readonly taxRateBasisPoints: number;
}

export type GameCommand = SetTaxRateCommand;

export type CommandRejectionCode =
  | "INVALID_COMMAND_ENVELOPE"
  | "INVALID_EXPECTED_REVISION"
  | "CAMPAIGN_MISMATCH"
  | "STALE_REVISION"
  | "REVISION_OVERFLOW"
  | "INVALID_TAX_RATE"
  | "COUNTRY_NOT_FOUND"
  | "COUNTRY_TAX_MODEL_UNAVAILABLE"
  | "COMMAND_ID_REUSED"
  | "IDEMPOTENCY_KEY_REUSED";

export interface AcceptedCommandResult {
  readonly status: "accepted";
  readonly commandId: CommandId;
  readonly idempotencyKey: IdempotencyKey;
  readonly acceptedRevision: number;
  readonly effectiveDay: number;
  readonly eventIds: readonly EventId[];
  readonly replayed?: boolean;
}

export interface RejectedCommandResult {
  readonly status: "rejected";
  readonly commandId?: CommandId;
  readonly idempotencyKey?: IdempotencyKey;
  readonly code: CommandRejectionCode;
  readonly message: string;
  readonly currentRevision: number;
  readonly replayed?: boolean;
}

export type CommandResult = AcceptedCommandResult | RejectedCommandResult;

interface StoredCommandReceipt {
  readonly fingerprint: string;
  readonly result: CommandResult;
}

export interface CommandLedger {
  readonly campaignId: CampaignId;
  readonly receiptsByIdempotencyKey: ReadonlyMap<
    IdempotencyKey,
    StoredCommandReceipt
  >;
  readonly idempotencyKeyByCommandId: ReadonlyMap<CommandId, IdempotencyKey>;
}

export interface CommandApplication<
  TCountryState = unknown,
  TProvinceState = unknown,
  TUnitState = unknown,
  TWarState = unknown,
  TTreatyState = unknown
> {
  readonly state: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >;
  readonly commandLedger: CommandLedger;
  readonly eventLedger: EventLedger;
  readonly result: CommandResult;
}

export class CommandLedgerIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommandLedgerIntegrityError";
  }
}

interface NormalizedCommandEnvelope {
  readonly commandId: CommandId;
  readonly idempotencyKey: IdempotencyKey;
  readonly campaignId: CampaignId;
  readonly actorId: ActorId;
  readonly countryId: CountryId;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeCommandEnvelope(
  command: unknown
): NormalizedCommandEnvelope | null {
  if (!isRecord(command)) {
    return null;
  }

  const fields = [
    command.commandId,
    command.idempotencyKey,
    command.campaignId,
    command.actorId,
    command.countryId
  ];

  if (!fields.every((field) => typeof field === "string")) {
    return null;
  }

  try {
    return {
      commandId: toCommandId(command.commandId as string),
      idempotencyKey: toIdempotencyKey(command.idempotencyKey as string),
      campaignId: toCampaignId(command.campaignId as string),
      actorId: toActorId(command.actorId as string),
      countryId: toCountryId(command.countryId as string)
    };
  } catch {
    return null;
  }
}

function fingerprintCommand(
  command: SetTaxRateCommand,
  envelope: NormalizedCommandEnvelope
): string {
  return [
    command.type,
    envelope.commandId,
    envelope.idempotencyKey,
    envelope.campaignId,
    String(command.expectedRevision),
    envelope.actorId,
    envelope.countryId,
    typeof command.taxRateBasisPoints,
    String(command.taxRateBasisPoints)
  ].join("\u001f");
}

function makeRejected(
  code: CommandRejectionCode,
  message: string,
  currentRevision: number,
  envelope?: NormalizedCommandEnvelope
): RejectedCommandResult {
  return Object.freeze({
    status: "rejected",
    ...(envelope
      ? {
          commandId: envelope.commandId,
          idempotencyKey: envelope.idempotencyKey
        }
      : {}),
    code,
    message,
    currentRevision
  });
}

export function createCommandLedger(campaignId: CampaignId): CommandLedger {
  return Object.freeze({
    campaignId,
    receiptsByIdempotencyKey: new Map<IdempotencyKey, StoredCommandReceipt>(),
    idempotencyKeyByCommandId: new Map<CommandId, IdempotencyKey>()
  });
}

function recordReceipt(
  ledger: CommandLedger,
  envelope: NormalizedCommandEnvelope,
  fingerprint: string,
  result: CommandResult
): CommandLedger {
  const receipts = new Map(ledger.receiptsByIdempotencyKey);
  const commandKeys = new Map(ledger.idempotencyKeyByCommandId);

  receipts.set(
    envelope.idempotencyKey,
    Object.freeze({ fingerprint, result: Object.freeze(result) })
  );

  if (!commandKeys.has(envelope.commandId)) {
    commandKeys.set(envelope.commandId, envelope.idempotencyKey);
  }

  return Object.freeze({
    campaignId: ledger.campaignId,
    receiptsByIdempotencyKey: receipts,
    idempotencyKeyByCommandId: commandKeys
  });
}

function replayResult(result: CommandResult): CommandResult {
  return Object.freeze({ ...result, replayed: true });
}

function isTaxableCountry(
  value: unknown
): value is { readonly taxRateBasisPoints: number } {
  if (!isRecord(value)) {
    return false;
  }

  return (
    Number.isSafeInteger(value.taxRateBasisPoints) &&
    (value.taxRateBasisPoints as number) >= 0 &&
    (value.taxRateBasisPoints as number) <= 10_000
  );
}

function isValidRevision(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/**
 * Applies the currently implemented command set without mutating the input.
 * The command and event ledgers are returned as new append-only values.
 */
export function applyCommand<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
>(
  state: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  >,
  command: GameCommand,
  commandLedger: CommandLedger,
  eventLedger: EventLedger
): CommandApplication<
  TCountryState,
  TProvinceState,
  TUnitState,
  TWarState,
  TTreatyState
> {
  if (
    commandLedger.campaignId !== state.campaign.campaignId ||
    eventLedger.campaignId !== state.campaign.campaignId
  ) {
    throw new CommandLedgerIntegrityError(
      "Command, event and world state ledgers must belong to the same campaign."
    );
  }

  if (
    !isValidRevision(state.campaign.revision) ||
    !isValidRevision(state.eventCursor) ||
    eventLedger.nextSequence !== state.eventCursor + 1
  ) {
    throw new EventLedgerIntegrityError(
      "World state event cursor and event ledger sequence are out of sync."
    );
  }

  const envelope = normalizeCommandEnvelope(command);

  if (!envelope || command.type !== "SetTaxRate") {
    return {
      state,
      commandLedger,
      eventLedger,
      result: makeRejected(
        "INVALID_COMMAND_ENVELOPE",
        "Command envelope contains an invalid identifier or command type.",
        state.campaign.revision
      )
    };
  }

  const fingerprint = fingerprintCommand(command, envelope);
  const previousReceipt = commandLedger.receiptsByIdempotencyKey.get(
    envelope.idempotencyKey
  );

  if (previousReceipt) {
    if (previousReceipt.fingerprint !== fingerprint) {
      return {
        state,
        commandLedger,
        eventLedger,
        result: makeRejected(
          "IDEMPOTENCY_KEY_REUSED",
          "This idempotency key has already been used for a different command.",
          state.campaign.revision,
          envelope
        )
      };
    }

    return {
      state,
      commandLedger,
      eventLedger,
      result: replayResult(previousReceipt.result)
    };
  }

  const previousKey = commandLedger.idempotencyKeyByCommandId.get(
    envelope.commandId
  );

  if (previousKey && previousKey !== envelope.idempotencyKey) {
    const result = makeRejected(
      "COMMAND_ID_REUSED",
      "This command ID has already been used with another idempotency key.",
      state.campaign.revision,
      envelope
    );

    return {
      state,
      commandLedger: recordReceipt(
        commandLedger,
        envelope,
        fingerprint,
        result
      ),
      eventLedger,
      result
    };
  }

  const rejectAndRecord = (
    code: CommandRejectionCode,
    message: string
  ): CommandApplication<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  > => {
    const result = makeRejected(
      code,
      message,
      state.campaign.revision,
      envelope
    );

    return {
      state,
      commandLedger: recordReceipt(
        commandLedger,
        envelope,
        fingerprint,
        result
      ),
      eventLedger,
      result
    };
  };

  if (envelope.campaignId !== state.campaign.campaignId) {
    return rejectAndRecord(
      "CAMPAIGN_MISMATCH",
      "The command belongs to a different campaign."
    );
  }

  if (!isValidRevision(command.expectedRevision)) {
    return rejectAndRecord(
      "INVALID_EXPECTED_REVISION",
      "Expected revision must be a non-negative safe integer."
    );
  }

  if (command.expectedRevision !== state.campaign.revision) {
    return rejectAndRecord(
      "STALE_REVISION",
      "The world changed after this command was prepared."
    );
  }

  if (!Number.isSafeInteger(command.taxRateBasisPoints) ||
      command.taxRateBasisPoints < 0 ||
      command.taxRateBasisPoints > 10_000) {
    return rejectAndRecord(
      "INVALID_TAX_RATE",
      "Tax rate must be an integer from 0 to 10,000 basis points."
    );
  }

  if (!state.countries.has(envelope.countryId)) {
    return rejectAndRecord(
      "COUNTRY_NOT_FOUND",
      "The target country does not exist in this campaign."
    );
  }

  const countryState = state.countries.get(envelope.countryId);

  if (!isTaxableCountry(countryState)) {
    return rejectAndRecord(
      "COUNTRY_TAX_MODEL_UNAVAILABLE",
      "The target country has no validated fiscal state."
    );
  }

  if (state.campaign.revision === Number.MAX_SAFE_INTEGER) {
    return rejectAndRecord(
      "REVISION_OVERFLOW",
      "The campaign revision cannot be incremented safely."
    );
  }

  if (countryState.taxRateBasisPoints === command.taxRateBasisPoints) {
    const result: AcceptedCommandResult = Object.freeze({
      status: "accepted",
      commandId: envelope.commandId,
      idempotencyKey: envelope.idempotencyKey,
      acceptedRevision: state.campaign.revision,
      effectiveDay: state.campaign.day,
      eventIds: Object.freeze([])
    });

    return {
      state,
      commandLedger: recordReceipt(
        commandLedger,
        envelope,
        fingerprint,
        result
      ),
      eventLedger,
      result
    };
  }

  const sequence = eventLedger.nextSequence;
  const event: GameEvent = Object.freeze({
    eventId: toEventId(`evt-${sequence}`),
    eventType: "COUNTRY_TAX_RATE_CHANGED",
    campaignId: state.campaign.campaignId,
    tick: state.campaign.day,
    sequence,
    sourceSystem: "command",
    rulesetVersion: state.campaign.rulesetVersion,
    actorId: envelope.actorId,
    targetIds: Object.freeze([envelope.countryId]),
    commandId: envelope.commandId,
    causeEventIds: Object.freeze([]),
    payload: Object.freeze({
      before: Object.freeze({
        value: countryState.taxRateBasisPoints,
        unit: "basis_points"
      }),
      after: Object.freeze({
        value: command.taxRateBasisPoints,
        unit: "basis_points"
      })
    }),
    visibility: "actor",
    visibleToActorIds: Object.freeze([envelope.actorId]),
    severity: "info",
    effectiveDay: state.campaign.day
  });

  const nextEventLedger = appendEvent(eventLedger, event);
  const nextCountries = new Map(state.countries);
  const nextCountryState = Object.freeze({
    ...countryState,
    taxRateBasisPoints: command.taxRateBasisPoints
  }) as TCountryState;

  nextCountries.set(envelope.countryId, nextCountryState);

  const nextState: WorldState<
    TCountryState,
    TProvinceState,
    TUnitState,
    TWarState,
    TTreatyState
  > = Object.freeze({
    ...state,
    campaign: Object.freeze({
      ...state.campaign,
      revision: state.campaign.revision + 1
    }),
    countries: nextCountries,
    eventCursor: sequence
  });

  const result: AcceptedCommandResult = Object.freeze({
    status: "accepted",
    commandId: envelope.commandId,
    idempotencyKey: envelope.idempotencyKey,
    acceptedRevision: nextState.campaign.revision,
    effectiveDay: state.campaign.day,
    eventIds: Object.freeze([event.eventId])
  });

  return {
    state: nextState,
    commandLedger: recordReceipt(
      commandLedger,
      envelope,
      fingerprint,
      result
    ),
    eventLedger: nextEventLedger,
    result
  };
}
