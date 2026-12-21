# World, Countries, Regions and Provinces

**Status:** Design proposal v0.1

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

For province p on day t:
- ownPressure = 0.45*garrisonRatio + 0.20*supplyRatio + 0.20*localSecurity + 0.15*airSeaSupport.
- enemyPressure is calculated identically for opposing force.
- net = ownPressure - enemyPressure.
- progress(t+1) = clamp(progress(t) + 0.08*net*(1 - resistance*0.5), 0, 1).

Controller changes only when progress ≥ 0.75, hostile combat presence is absent/suppressed and valid occupation authority exists. Below 0.35, status is contested; below 0.15, controller reverts through liberation transition. Thresholds are ruleset parameters.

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

Resistance approaches R with rate 0.04/day when growing and 0.02/day when declining. Policies:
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
