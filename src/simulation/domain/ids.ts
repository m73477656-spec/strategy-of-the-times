declare const entityIdBrand: unique symbol;

export type BrandedId<Kind extends string> = string & {
  readonly [entityIdBrand]: Kind;
};

export type CampaignId = BrandedId<"CampaignId">;
export type CountryId = BrandedId<"CountryId">;
export type TerritoryId = BrandedId<"TerritoryId">;
export type ProvinceId = BrandedId<"ProvinceId">;
export type ActorId = BrandedId<"ActorId">;
export type GovernmentId = BrandedId<"GovernmentId">;
export type UnitId = BrandedId<"UnitId">;
export type WarId = BrandedId<"WarId">;
export type TreatyId = BrandedId<"TreatyId">;
export type EventId = BrandedId<"EventId">;
export type CommandId = BrandedId<"CommandId">;
export type IdempotencyKey = BrandedId<"IdempotencyKey">;

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function toBrandedId<Kind extends string>(
  value: string,
  kind: Kind
): BrandedId<Kind> {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    throw new TypeError(
      `Invalid ${kind}: expected 1–128 ASCII letters, digits, ".", "_", ":" or "-".`
    );
  }

  return value as BrandedId<Kind>;
}

export function toCampaignId(value: string): CampaignId {
  return toBrandedId(value, "CampaignId");
}

export function toCountryId(value: string): CountryId {
  return toBrandedId(value, "CountryId");
}

export function toTerritoryId(value: string): TerritoryId {
  return toBrandedId(value, "TerritoryId");
}

export function toProvinceId(value: string): ProvinceId {
  return toBrandedId(value, "ProvinceId");
}

export function toActorId(value: string): ActorId {
  return toBrandedId(value, "ActorId");
}

export function toGovernmentId(value: string): GovernmentId {
  return toBrandedId(value, "GovernmentId");
}

export function toUnitId(value: string): UnitId {
  return toBrandedId(value, "UnitId");
}

export function toWarId(value: string): WarId {
  return toBrandedId(value, "WarId");
}

export function toTreatyId(value: string): TreatyId {
  return toBrandedId(value, "TreatyId");
}

export function toEventId(value: string): EventId {
  return toBrandedId(value, "EventId");
}

export function toCommandId(value: string): CommandId {
  return toBrandedId(value, "CommandId");
}

export function toIdempotencyKey(value: string): IdempotencyKey {
  return toBrandedId(value, "IdempotencyKey");
}
