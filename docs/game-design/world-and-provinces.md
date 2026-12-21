# World, Countries, Regions and Provinces

**Status:** Version 1.0 design baseline for owner approval

## 1. Geographic hierarchy

- **Sovereign state:** playable actor with government, laws, treasury, armed forces and diplomatic identity.
- **Region:** administrative/statistical grouping within a state; may be autonomous, occupied or externally administered.
- **Province:** atomic gameplay territory for ownership, control, population, production, movement and local infrastructure.
- **Map feature:** geometry for rendering/picking; may be multipolygon and is not itself a legal entity.
- **Strategic area:** derived grouping for theaters, fronts, markets and AI planning.

Province IDs are stable content IDs, never derived from names, ISO codes, feature indexes or coordinates.

## 2. Province data

Static: ID, region ID, geometry reference, centroid, area, coastline, terrain fractions, climate, strategic tags (capital, port, strait, canal, industrial hub), resource deposits, adjacency edges and transport nodes.

Mutable: owner, controller, administrator, population cohorts, workforce, urban/rural split, infrastructure, output, employment, unrest, compliance, resistance, damage, occupation policy and claims.

Infrastructure tiers 0-5: road, rail, port, airfield, power, communications and fortification. Each has condition [0,1] and capacity. Effective throughput = base capacity × tier multiplier × condition × access factor. Tier multipliers: 0.5, 0.8, 1.0, 1.35, 1.75, 2.2.

## 3. Ownership and control state machine

Owner, controller and administrator are independent fields.

States:
1. Normal: owner=controller=administrator.
2. Contested: hostile forces present; prior controller remains until threshold.
3. Occupied: foreign belligerent controls; owner unchanged; occupier administers or delegates.
4. Liberated: original owner/controller restored; damage and displacement persist.
5. Transferred: owner changes through validated treaty/legal event.
6. Disputed: claims/recognition conflict; de facto controller remains explicit.

Occupation is not annexation. Owner changes only through treaty, annexation, decolonization, dissolution or explicit scenario event. A transfer event specifies source/destination, effective date, provinces, legal basis, treaty, citizenship policy, asset/debt settlement and recognition.

## 4. Military control algorithm

Control progress is keyed by (provinceId, candidateControllerId), not one province-wide scalar:
- garrisonCoverage = clamp(effectiveGarrison / requiredSecurity, 0, 1).
- supplyCoverage = clamp(deliveredSupply / max(requiredSupply, epsilon), 0, 1).
- presence = 1 only when a valid force is physically present and hostile combat presence is suppressed; otherwise 0.
- candidatePressure = presence × (0.40*garrisonCoverage + 0.25*supplyCoverage + 0.20*localSecurity + 0.15*communicationsAndMobility).
- oppositionPressure = clamp(defendingForcePower / max(candidateForcePower + defendingForcePower, epsilon), 0, 1).
- dailyDelta = 0.08 × (candidatePressure - oppositionPressure) × (1 - 0.5*resistance).
- progress[candidate,t+1] = clamp(progress[candidate,t] + dailyDelta, 0, 1).

A candidate becomes controller only if progress ≥ 0.75, presence=1, no unresolved active battle prevents control, and occupation authority is valid. If no candidate meets the transition conditions, existing controller remains. Liberation/reversion is a separate validated transition, not an automatic consequence of progress crossing a threshold. Weights and rates are gameplay parameters in a versioned ruleset.

Required security = base × (1 + populationMillions*0.15 + urbanization*0.25 + strategicTagWeight) × terrainSecurityModifier. Understrength garrisons can hold territory but increase resistance, sabotage and control decay.

## 5. Adjacency and movement graph

Adjacency is a graph, not visual border test. Edges: land, river crossing, bridge, strait, sea lane, air corridor and tunnel. Each stores distance, terrain/obstacle cost, border permissions, infrastructure, capacity and seasonal availability.

Land travel hours = distanceKm / unitSpeedKmH × terrainFactor × weatherFactor × infrastructureFactor × congestionFactor × oppositionFactor.

Initial terrain factors: plains 1.0, forest 1.25, hills 1.45, mountain 2.2, marsh 1.8, desert 1.35, urban 1.5. Road/rail reduces travel time only if capacity is available. Sea/air edges require transport capacity and access. Neutral territory cannot be crossed without legal access.

## 6. Population, resources and strategic value

Population is stored in cohorts by age, employment and urban/rural residence. Displaced persons retain origin and current residence to avoid double counting.

Resource deposits define commodity, recoverable quantity, extraction capacity/cost, depletion curve, infrastructure requirements and confidence. Extraction is limited by capacity, labor, energy and logistics.

Strategic value:
V = 0.25*economic + 0.20*population + 0.20*logistics + 0.15*resource + 0.10*militaryPosition + 0.10*politicalSymbolism.
Factors normalize to [0,1] within scenario. It informs AI/peace valuation, never overrides player agency.

## 7. Claims and legitimacy

Claims store claimant, province, strength [0,1], legal basis, creation date, public salience and recognition set. Claims affect diplomacy and peace scoring, not ownership.

Claim score = 0.35*historicalBasis + 0.25*ethnicCulturalLink + 0.20*legalRecognition + 0.10*recentControl + 0.10*domesticSalience. This is a game/diplomatic value, not a legal determination.

## 8. Occupation and resistance

Resistance pressure:
R = clamp(0.25*nationalIdentity + 0.20*repression + 0.20*warDamage + 0.15*foreignness + 0.10*unemployment + 0.10*externalSupport - 0.25*compliance - 0.15*legitimacy, 0, 1).

Resistance evolves as `resistance(t+1) = clamp(resistance(t) + lambda × (R - resistance(t)), 0, 1)`, with `lambda=0.04/day` when pressure is rising and `lambda=0.02/day` when pressure is falling. Policies:
- Civil administration: moderate extraction, higher compliance, lower resistance.
- Local autonomy: lower direct extraction, stronger local legitimacy, lower garrison burden.
- Military administration: higher security/extraction potential, higher resistance.
- Repression: possible short-term disruption reduction, long-term resistance and diplomatic penalties.

Sabotage probability is capped at 0.15/province/day and scales with resistance, external support and garrison deficit. Effects include infrastructure damage, production interruption and security casualties.

## 9. Transfer, annexation and liberation

Peace settlement validates all province assignments atomically. No province can transfer twice. Capital transfer, enclaves and disconnected territory are explicit rules. Annexation may create claims, sanctions, guarantee activation, resistance and recognition changes.

Liberation restores controller/administrator when valid; it does not erase casualties, damage, migration, claims or political consequences.

## 10. Events, UI and edge cases

Events: ProvinceContested, ControllerChanged, OccupationStarted, OccupationPolicyChanged, ResistanceIncident, InfrastructureDamaged, ProvinceLiberated, OwnershipTransferred, ClaimCreated, ClaimRecognized.

UI: map layer selector; province inspector with owner/controller/admin; claims; occupation; resistance/compliance; population/resources/infrastructure; border history.

Edge cases: islands require sea/air supply or local stock; enclaves require transit or air/sea; zero-population province remains valid; multipolygon is one province only when legal/statistical identity supports it; missing geometry blocks map interaction but does not silently delete simulation entity; null owner is allowed only for explicitly neutral/unowned content.

## 11. Acceptance tests

- Occupation never changes owner without transfer event.
- Movement cannot traverse closed border/blocked edge.
- Controller change requires progress ≥0.75 and valid occupation conditions.
- Resistance rises with repression/foreignness and falls with compliance/legitimacy, all else equal.
- Province transfer updates country totals exactly once and preserves owner history.
- Bidirectional graph edges are symmetric; one-way canals/lanes are explicitly directed.
- Reordering map features does not change IDs or ownership.

## 12. Control-progress correction — v1.0

Control progress is keyed by `(provinceId, candidateControllerId)`; it is never one shared scalar when several factions are present. For candidate c:

- `garrisonCoverage = clamp(effectiveGarrison / requiredSecurity, 0, 1)`
- `supplyCoverage = clamp(deliveredSupply / max(requiredSupply, epsilon), 0, 1)`
- `presence = 1` only if a valid force is physically present and hostile combat presence is suppressed; otherwise 0.
- `candidatePressure = presence × (0.40*garrisonCoverage + 0.25*supplyCoverage + 0.20*localSecurity + 0.15*communicationsAndMobility)`
- `oppositionPressure = clamp(defendingForcePower / max(candidateForcePower + defendingForcePower, epsilon), 0, 1)`
- `dailyDelta = 0.08 × (candidatePressure - oppositionPressure) × (1 - 0.5*resistance)`
- `progress[c,t+1] = clamp(progress[c,t] + dailyDelta, 0, 1)`

This is an initial gameplay model, not a legal definition of effective control. A candidate can become controller only if progress ≥ 0.75, presence=1, no unresolved active battle prevents control, and occupation authority is valid. If no candidate meets the transition conditions, existing controller remains. Liberation/reversion is a separate validated transition; it must not be inferred solely from progress falling below a threshold. Ties are resolved by documented command/force priority and stable actor ID.

The exact progress rate and weights are versioned gameplay parameters. A test must cover two competing occupiers, no supply, zero garrison, presence absent, and a liberation transition.

## 13. Campaign geography and province resolution — v1.0

Use the hybrid ADM2 strategy specified in [2025 World Baseline and Province Resolution](2025-world-data-and-province-resolution.md). The selected boundary release must be pre-cutoff and archived. ADM1 is a region grouping, not a universal game-province limit. A game province may be an ADM2 polygon or a documented child subdivision. Each child stores source parent, split recipe, topology checksum and aggregation weights.

Strategic locations such as airfields, ports, bases, factories and bridges are initially point/node entities attached to a province; they are not automatically separate provinces. Split a province only when the split creates meaningful maneuver/control gameplay and passes geometry, population and economy reconciliation tests.


## Information visibility and territorial knowledge

Province ownership, controller, administrator, claims, resistance, population, local output, stocks and infrastructure are authoritative WorldState facts. The province inspector and map overlays must show the active player's ActorKnowledge projection, not silently reveal unobserved values from the authoritative state. Public geometry and publicly available administrative facts can be visible according to source publication; enemy garrisons, hidden units, secret installations, private stockpiles, resistance networks and undisclosed damage require an observation or intelligence rule.

A territory may be legally owned by one actor, controlled by another, administered by a third, claimed by several actors, and known differently by each. Legal owner/controller/admin fields are never inferred from an actor's belief; a report changes knowledge, not territorial truth. A retrospective source may correct World Baseline, but it does not retroactively grant every actor knowledge.

Acceptance: identical province truth may produce different actor map/inspector views; unknown values remain unknown; claims and reports do not mutate owner/controller; public and private visibility rules are consistent between globe, flat map, inspector and AI read model.
