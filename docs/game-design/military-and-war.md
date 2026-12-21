# Military, Logistics, War and Peace

**Status:** Version 1.0 design baseline for owner approval

## 1. Organization and unit state

Hierarchy: armed service → theater → army group → army → corps → division/brigade → battalion-equivalent component. Initial implementation may aggregate at division/brigade while preserving hierarchy.

Formation state: personnel, equipment by category, doctrine, training, organization [0,1], morale [0,1], readiness [0,1], supply demand, location, command and orders. Strength is not one hit-point value.

## 2. War authorization

War starts only through valid declaration or scenario event. Declaration requires war goal/casus belli, domestic authorization, diplomatic status and treaty constraints. Aggression without justification raises tension, lowers legitimacy, may activate guarantees and triggers sanctions.

War state: participants, sides, start date, goals, theaters, rules of engagement, escalation, casualties, war support, occupation and negotiation status. Alliances invoke only binding clauses whose triggers match.

## 3. Fronts and orders

A front is a strategic grouping of adjacent contested provinces, not a single line. It contains sector assignments, objectives, reserves, supply nodes and planned axes. Fronts split/merge when topology/control changes.

Orders: defend, hold, probe, attack, breakthrough, withdraw, reserve, secure, amphibious landing and strategic redeployment. Each stores objectives, start conditions, priority, acceptable loss threshold and expiry. AI and player use identical validators.

## 4. Movement

Movement uses province/transport graph. travelHours = edgeDistanceKm / baseSpeedKmH × terrainTime × weatherTime × congestionTime × oppositionTime × supplyTime. Each multiplier is a time multiplier: values above 1 increase travel time; supply coverage below 1 increases travel time. Movement requires legal path, reserved transport capacity and supply/command constraints. Rail consumes rail capacity; sea movement needs transport hulls and sea control; airlift consumes aircraft and airfield throughput.

Strategic redeployment reduces combat effectiveness during transit. Enemy interception, interdiction and infrastructure damage can delay or abort movement. No instant movement on map click.

## 5. Supply

Daily supply demand is a vector by commodity c, not one scalar sum: `demand[c] = personnel × rationRate[c] + equipmentHours × maintenanceRate[c] + missionUse[c] + medicalNeed[c]`. Food, fuel, ammunition, spare parts and medical supplies remain separate units and are routed/allocated independently. The initial allocator runs deterministic capacity-constrained flow per commodity, then applies documented priority across formations.

Supply sources: depots, ports and connected national hubs. A max-flow/min-cost allocation distributes supplies through transport graph, respecting edge capacity, ownership/access and interdiction.

Delivered fraction S = min(1, delivered/demand). Supply affects organization recovery, movement and combat. Below 0.5, offensive operations incur severe penalty; below 0.2, attrition/readiness loss rise. Local depot stock buffers temporary disruption.

## 6. Combat

Daily attack power:
A = Σ(strength × equipmentRatio × readiness × organization × morale × supply × terrainFit × doctrine × command).

Defense power:
D = Σ(strength × equipmentRatio × readiness × organization × morale × supply × entrenchment × terrainFit × doctrine × command).

Soft/hard attack and armor/piercing are separate channels by equipment. Terrain, weather, river crossing, fortification, air superiority, naval support, reconnaissance, surprise and command apply bounded modifiers.

For side A, lossFractionA = clamp(baseLossRate × battleIntensity × exposureA × (powerB / max(powerA + powerB, epsilon)), 0, maxDailyLossFraction); calculate side B symmetrically. Apply personnel and equipment losses separately, capped by committed strength and physically available quantities. This is a gameplay abstraction, not a real-world casualty prediction. Battle changes control pressure; it never automatically changes legal ownership. Retreat occurs on organization/morale thresholds, withdrawal order or encirclement/supply collapse.

## 7. Losses and recovery

Personnel losses: killed, wounded, missing, captured and returned-to-duty. Wounded recover according to medical capacity/time; POW may return through treaty/release. Equipment losses: destroyed, damaged, abandoned, captured. Repairable items enter workshop queue.

Organization recovery = baseRecovery × supply × readiness × command × medicalSupport. Morale responds to victory/defeat, casualties, supply, pay, leadership, home-front support and encirclement.

## 8. Recruitment and replacement

Recruitment draws from eligible national population. Training requires duration, capacity, instructors, equipment and doctrine. Units reinforce only when manpower, equipment, route and unit capacity are available. Replacement priority is policy-driven. Replacements reduce training quality until integrated.

## 9. Air and naval operations

Air missions: superiority, interception, close support, interdiction, reconnaissance, strategic strike and transport. Sorties are constrained by aircraft condition, pilots, fuel, basing, airfield throughput and weather.

Naval missions: patrol, escort, blockade, invasion support and convoy raiding. Sea control uses deterministic seeded resolution from force presence, detection, readiness, doctrine, weather and intelligence. Convoy risk affects trade and supply.

## 10. Capitulation

War support [0,1] responds to casualties, occupation, economic disruption, strategic victories, regime legitimacy, external aid and public goals.

Capitulation pressure:
C = 0.30*capitalThreat + 0.20*strategicProvinceLoss + 0.15*casualtyBurden + 0.15*economicDisruption + 0.10*warExhaustion + 0.10*allyCollapse.
Surrender occurs when pressure exceeds state threshold and no viable external support exists or government chooses capitulation. Threshold depends on regime cohesion, national unity, geography and war goals.

## 11. Peace negotiations

Terms: ceasefire line, province transfer, demilitarization, reparations, disarmament, occupation duration, guarantees, recognition and prisoner exchange.

Offer value = Σ(provinceStrategicValue × claimLegitimacy × transferWeight) + reparationsPV + treatyValue - domesticCost - enforcementRisk.
Each side evaluates utility and probability of continued war. Acceptance requires utility and political thresholds. Settlement validates atomically; no province may be assigned twice or violate protected capital rules without explicit regime-change outcome.

Armistice stops combat but does not automatically end occupation or transfer ownership. Final peace treaty resolves legal state.

## 12. UI, events and edge cases

UI: order of battle, unit inspector, front map, supply map, battle report, recruitment, equipment, war overview, peace negotiation and occupation panel.

Events: WarDeclared, AllianceActivated, FrontCreated, UnitMoved, BattleResolved, SupplyShortage, UnitRetreated, ProvinceOccupied, CapitulationOffered, ArmisticeSigned, PeaceTreatySigned.

Edge cases: surrounded formation fights while local stock lasts; neutral territory cannot be crossed without access; irregular resistance is distinct from conventional divisions; occupied capital with viable government-in-exile reduces capitulation pressure; zero-equipment unit remains but combat power collapses; casualties cannot exceed available personnel.

## 13. Acceptance tests

- No movement across unauthorized borders.
- Supply never exceeds source stock or edge capacity.
- Supplied/entrenched defender has advantage over otherwise identical unsupplied defender.
- Fixed state/RNG produces deterministic battle result.
- Losses reconcile with unit and national ledgers.
- Occupation does not transfer ownership.
- Armistice stops combat but preserves occupation.
- Peace settlement is atomic and maintains territorial uniqueness.

## 14. Movement and combat equation corrections — v1.0

Movement uses one convention: terrain, weather, congestion, opposition and supply multipliers are **time multipliers**, where values above 1 increase travel time and supply coverage below 1 increases travel time. For an edge:
`travelHours = distanceKm / baseSpeedKmH × terrainTime × weatherTime × congestionTime × oppositionTime × supplyTime`.
The engine converts hours to tick progress using the unit's remaining movement budget. Do not multiply base speed by these same penalties.

Casualty allocation must explicitly identify the receiving side. A bounded initial loss fraction for side A is:
`lossFractionA = clamp(baseLossRate × intensity × exposureA × (powerB / max(powerA + powerB, epsilon)), 0, maxDailyLossFraction)`.
Side B is calculated symmetrically. Apply personnel/equipment losses separately by committed strength and category; cap losses at physically available quantities. This formula is a gameplay abstraction and must be calibrated against broad historical ranges, not presented as a prediction model.

Combat resolution is per battle instance and tick. A single province can contain several battles or no battle while control pressure continues. Control changes are resolved only by the province-control state machine, never by casualty calculation alone.


## Intelligence, reconnaissance and military Actor Knowledge

Military simulation resolves against actual unit locations, readiness, supply, stocks and command state in WorldState. A country AI does not receive these true values for foreign forces. It plans from its own ActorKnowledgeReadModel: public order-of-battle sources, satellite/air/naval observation events, signals/human intelligence abstractions, diplomatic reporting, combat contact and stale historical estimates.

Every report records actorId, subject (country/unit/formation/territory), reported value or range, confidence, validAt/observationPeriod, publishedAt if public, knownAt for the acquiring actor, sourceVersion, acquisition event, and expiry/reassessment policy. Reports can be wrong, stale, deceptive or deliberately incomplete. Actual combat and movement never use the enemy estimate as authoritative state.

Initial campaign intelligence must reflect only sources available to that actor by 2025-01-01. A later historical publication may be used to construct the World Baseline or audit true initial force state, but it does not become initial AI knowledge. Reconnaissance and intelligence events update only the acquiring actor's knowledge unless a publication or explicit sharing event makes it available to others.

Acceptance: identical actual force state can produce different actor beliefs; hidden forces are not leaked; an actor cannot target with exact hidden state absent a valid observation rule; stale reports lose confidence or become stale according to their defined policy; unknown strength is not zero.
