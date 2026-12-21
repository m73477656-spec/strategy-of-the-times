# Mathematical Models and Parameter Registry

**Status:** Version 1.0 design baseline for owner approval  
**Campaign:** 2025-01-01  
**Scope:** Authoritative formula catalogue. Formula values marked gameplay are tunable ruleset parameters, not historical facts.

## 1. Numerical conventions

- Population: integer persons.
- Money: integer minor units of real 2020-equivalent international dollars (I$); nominal national currency is a separate accounting/display layer.
- Commodity inventory: integer smallest practical commodity unit, with explicit conversion to tonnes/litres/MWh/etc.
- Distance: kilometres; movement time: hours/day fractions.
- Normalized ratios and probabilities: fixed-point scale 10,000 (0–10,000 maps to 0–1).
- Percentages/rates: basis points or explicit decimal fixed point.
- All formulas declare units, valid ranges, update cadence, owning subsystem and parameter IDs.
- Use deterministic integer/fixed-point operations in authoritative state. Floating-point geometry and presentation values cannot feed game outcomes.

## 2. Data lineage rule

Every formula has formulaId, formulaVersion, parameter IDs, input field IDs, output field ID, units, cadence and owning subsystem. Every derived value stores the formula version and lineage IDs.

A formula result is:
- verified-derived only when all factual inputs are verified and the operation is deterministic arithmetic;
- estimate-derived if any input is an estimate;
- gameplay-derived if any gameplay parameter or normalized abstraction affects it.

## 3. Population and labor

### 3.1 Population conservation

For country or province p over interval t:
Pop[p,t+1] = Pop[p,t] + Births[p,t] - Deaths[p,t] + NetMigration[p,t].

Recruitment, reserve, active service, wounded and POW are statuses of resident persons and do not add to or remove from resident population. Casualties are split into deaths, wounded, missing/POW and returned-to-duty; only deaths change population totals.

### 3.2 Cohort aging

Age cohorts are integer counts. At each monthly/quarterly demographic boundary, cohort members move to the next age band using deterministic proportional allocation with carried fractional remainders. The sum of cohorts is preserved except births/deaths/migration. Cohort transitions must be idempotent by campaign tick.

### 3.3 Eligible manpower

Eligible = Σ(cohortPopulation × ageEligibility × healthShare × citizenshipShare × exemptionShare).
Each share is normalized [0,1]. Eligible is bounded by the source cohort population. Age eligibility and exemptions are law parameters, not universal historical assertions.

### 3.4 Recruitment intake

WillingnessCapacity = EligibleRemaining × Willingness. Intake[t] = min(EligibleRemaining, MonthlyCapRemaining / DaysRemainingInMonth, TrainingCapacity, EquipmentTrainingSlots, WillingnessCapacity). All terms are persons per day; monthly cap remainder is decremented exactly once per intake.
Use an exact monthly cap ledger, not a floating division reset every day. Recruits enter training, not deployable strength. Graduation occurs only after role-specific training duration and required instructor/equipment consumption.

### 3.5 Labor availability

CivilianLaborAvailable = WorkingAgePopulation × ParticipationRate - ActiveMilitary - TrainingPersonnel - OtherUnavailable.
Sector allocation is constrained by available workers and sector demand. LaborCoverage[s] = min(1, AllocatedLabor[s] / RequiredLabor[s]). Mobilization transfers people from civilian labor allocation to training/active pools once; it cannot duplicate them.

## 4. Economy, production and public finance

### 4.1 Potential and actual output

Initial potential output for province-sector s:
Y*[s] = A[s] × K[s]^alpha[s] × L[s]^beta[s].
K is effective capital; L is effective labor; A is calibrated productivity. Initial alpha=0.30 and beta=0.70, with sector-specific overrides stored in the ruleset. The scale of A is calibrated so output uses the declared accounting unit.

Actual output:
Y[s] = Y*[s] × min(1, MaterialCoverage[s], EnergyCoverage[s], LaborCoverage[s], LogisticsCoverage[s]) × Utilization[s] × Condition[s].
Coverage is delivered recipe input divided by required input. Materials and energy are constraints, not counted a second time as Cobb-Douglas input quantities. All factors are [0,1]. No essential input means zero output.

### 4.2 Price adjustment

For commodity c:
P[c,t+1] = clamp(P[c,t] × exp(eta[c] × (Demand[c]-Supply[c]) / max(Supply[c], epsilon)), Pmin[c], Pmax[c]).
Default eta=0.04/day is a gameplay starting value. If supply=0 and demand>0, apply the configured scarcity ceiling and record unmet demand. If both are zero, price remains unchanged. Market updates are deterministic and bounded.

### 4.3 Trade delivery

For each commodity, each route edge has capacity, access, risk and interdiction. Delivered quantity cannot exceed the minimum of supplier available stock, contract quantity, route bottleneck capacity, port/terminal capacity and importer demand. Sanctions and export controls remove only covered flows. Alternative suppliers are constrained by their own capacity and inventory.

### 4.4 Budget and debt

OperatingBalance = Revenue - PrimarySpending - Interest.
If positive: DebtRepayment = min(Debt, OperatingBalance); remaining surplus increases treasury/reserves.
If negative: draw available reserves first; remaining deficit is new borrowing or an explicit default/restructuring transition.
Debt[t+1] = Debt[t] - DebtRepayment + NewBorrowing + CapitalizedInterest.
Cash, reserves, debt and budget flows are separate ledgers. Every transaction is recorded exactly once.

### 4.5 Interest rate

AnnualRate = BaseRate + RiskSpread.
RiskSpread = clamp(0.01 + 0.025 × max(0, DebtToGDP-0.60) + 0.02 × DefaultRisk - 0.01 × Credibility, 0, 0.25).
Convert annual rates using the declared compounding convention and campaign day count. Parameters are gameplay values; input ratios are derived estimates/verified data.

### 4.6 Inflation pressure

InflationPressure = 0.35×DemandGap + 0.25×ImportPriceShock + 0.20×WageGap + 0.10×CreditGrowth + 0.10×SupplyShock.
Inputs are normalized, dimensionless and bounded. Monetary policy affects credit, exchange rate and unemployment with a lag. This is a strategic simulation model, not an econometric forecast.

### 4.7 Construction progress

DailyProgress = min(RemainingWork, BaseRate × LaborCoverage × MaterialCoverage × LogisticsCoverage × GovernanceEfficiency).
Money, materials, labor and construction capacity are reserved before work starts. Capacity appears only when completion reaches 100%.

## 5. Province value, control and occupation

### 5.1 Strategic value

V = 0.25×Economic + 0.20×Population + 0.20×Logistics + 0.15×Resource + 0.10×MilitaryPosition + 0.10×PoliticalSymbolism.
Each component is normalized [0,1]. V is a game valuation for AI/peace analysis, not legal or moral value.

### 5.2 Control progress

Progress is keyed by (provinceId, candidateControllerId):
- garrisonCoverage = clamp(effectiveGarrison / requiredSecurity, 0, 1);
- supplyCoverage = clamp(deliveredSupply / max(requiredSupply, epsilon), 0, 1);
- presence = 1 only for valid physical presence with hostile combat presence suppressed;
- candidatePressure = presence × (0.40×garrisonCoverage + 0.25×supplyCoverage + 0.20×localSecurity + 0.15×communicationsAndMobility);
- oppositionPressure = clamp(defendingForcePower / max(candidateForcePower + defendingForcePower, epsilon), 0, 1);
- dailyDelta = 0.08 × (candidatePressure - oppositionPressure) × (1 - 0.5×resistance);
- progress[t+1] = clamp(progress[t] + dailyDelta, 0, 1).

Controller transition requires progress ≥0.75, valid presence, no unresolved battle blocking control and valid occupation authority. Liberation is a separate transition. Owner remains unchanged until a legal transfer event.

### 5.3 Resistance

R* = clamp(0.25×NationalIdentity + 0.20×Repression + 0.20×WarDamage + 0.15×Foreignness + 0.10×Unemployment + 0.10×ExternalSupport - 0.25×Compliance - 0.15×Legitimacy, 0, 1).
R[t+1] = clamp(R[t] + lambda×(R* - R[t]), 0, 1).
Initial lambda=0.04/day while pressure rises, 0.02/day while it falls. Sabotage probability is separately bounded and uses resistance, external support and garrison deficit. All weights/rates are gameplay parameters.

## 6. Movement and logistics

### 6.1 Travel time

TravelHours = DistanceKm / BaseSpeedKmH × TerrainTime × WeatherTime × CongestionTime × OppositionTime × SupplyTime.
All modifiers are time multipliers. A multiplier above 1 increases travel time. SupplyTime is derived from supply fulfillment and is never the raw fulfillment ratio; lower fulfillment produces a larger time multiplier. Movement also reserves edge/transport capacity and requires legal access.

### 6.2 Commodity-specific supply demand

For each commodity c:
Demand[c] = Personnel × RationRate[c] + EquipmentHours × MaintenanceRate[c] + MissionUse[c] + MedicalNeed[c].
Food, fuel, ammunition, spare parts and medical supplies remain separate commodity flows. They are not summed into one scalar. Each flow is capacity-constrained across depot and transport graph.

### 6.3 Supply fulfillment

SupplyFulfillment[c] = min(1, Delivered[c] / max(Demand[c], epsilon)).
Formation readiness uses a declared weighted aggregation by role and commodity. Local stock buffers temporary route disruption. Delivered quantity is capped by source stock, route bottleneck capacity, access and interdiction.

## 7. Combat and force readiness

### 7.1 Attack and defense power

AttackPower = Σ(CommittedStrength × EquipmentRatio × Readiness × Organization × Morale × Supply × TerrainFit × Doctrine × Command).
DefensePower = Σ(CommittedStrength × EquipmentRatio × Readiness × Organization × Morale × Supply × Entrenchment × TerrainFit × Doctrine × Command).
All multipliers are normalized [0,1] except explicitly declared doctrine/terrain factors, which are bounded ruleset modifiers. Equipment category effectiveness is evaluated separately for soft/hard target classes.

### 7.2 Loss fractions

For side A:
LossFractionA = clamp(BaseLossRate × Intensity × ExposureA × (PowerB / max(PowerA + PowerB, epsilon)), 0, MaxDailyLossFraction).
Side B is calculated symmetrically. Personnel and equipment losses are separate, bounded by committed quantities and recorded by status. This is an abstract game model, not a real-world casualty prediction.

### 7.3 Organization recovery

OrganizationRecovery = BaseRecovery × Supply × Readiness × Command × MedicalSupport.
Morale changes from victory/defeat, casualties, supply, pay, leadership, home-front support and encirclement; every factor has a bounded ruleset coefficient and delayed response.

## 8. Diplomacy and domestic politics

### 8.1 Opinion modifiers

Opinion = clamp(BaseOpinion + Σ(ModifierMagnitude × exp(-ln(2) × Age / HalfLife)), -100, 100).
Every modifier stores source event, magnitude, half-life, scope and expiry. Trust is a separate state variable.

### 8.2 Tension

Tension = clamp(0.25×MilitaryThreat + 0.20×BorderDispute + 0.15×SanctionPressure + 0.15×IdeologicalConflict + 0.10×ArmsRace + 0.10×RecentIncidents + 0.05×ClaimSalience, 0, 100).
All inputs are normalized to [0,100] before aggregation.

### 8.3 Trade dependence and leverage

Dependence(A,B,c) = ImportsFromB(A,c) / max(TotalImports(A,c), DomesticConsumption(A,c), epsilon).
Leverage = Dependence × (1-Substitutability) × Exposure × Enforcement.
Each factor is normalized [0,1]. Leverage informs bargaining but never forces acceptance.

### 8.4 Negotiation

Each gain/cost term is normalized to dimensionless [0,1]:
U = Σ(WeightedNormalizedGains) - Σ(WeightedNormalizedCosts), then clamp U to [-1,1].
AcceptanceProbability = 1 / (1 + exp(-U / Temperature)), where Temperature > 0 is a ruleset parameter. Actual acceptance uses seeded RNG and stores the utility breakdown.

### 8.5 Domestic opposition and stability

Opposition = Σ(GroupPower × PolicyDisutility × Mobilization).
Stability[t+1] = clamp(Stability[t] + StabilityGain - StabilityLoss, 0, 100).
StabilityGain/Loss are calculated from legitimacy, real income, unemployment, rights, corruption, service delivery, war outcome, casualties, repression and institutional resilience with explicit weights and lag parameters. Low stability raises crisis probability; it does not force collapse.

## 9. Country AI utility

U(a) = wS×Security + wE×Economy + wD×Domestic + wI×Ideology + wP×Prestige + wR×Resource - wC×Cost - wX×EscalationRisk.
Every term is normalized and weights are ruleset parameters by archetype/regime. The AI filters infeasible actions before scoring. Stable country-ID order and seeded tie-breaks guarantee deterministic proposals. Over-budget planning reduces optional search depth only.

## 10. Formula governance and calibration

Every coefficient must have a stable parameter ID, unit, range, default, owning subsystem, source/justification class and ruleset version. No magic numbers in production code.

For each formula:
1. Add hand-computable fixtures with exact expected outputs.
2. Test monotonicity, bounds, zero-input behavior and conservation.
3. Run property-based tests across generated valid inputs.
4. Run sensitivity sweeps over every high-impact parameter.
5. Run multi-year scenarios and compare only to broad reliable historical ranges.
6. Record any calibration change as a ruleset-version update.

## 11. Known abstractions and calibration gates

The models are intentionally aggregate. They do not claim exact macroeconomic forecasting, tactical battlefield prediction, classified readiness or legal adjudication of sovereignty. Initial coefficients are gameplay parameters. Historical data supplies scenario conditions; it does not validate every causal coefficient.

Before implementation of each subsystem, the owning plan must add formula-specific tests and verify dimensions/units. Before balance lock, run sensitivity tests and multi-year scenarios. Formula changes affecting saved state or replay require ruleset versioning.


## 12. Additional state-transition equations

### 12.1 Trust update

Trust[A,B,t+1] = clamp(Trust[A,B,t] + FulfilledCommitments - VerifiedBreachSeverity - CoercionPenalty + ReliabilitySignals, 0, 100).
Each term is an explicitly weighted, bounded event contribution with a source event and expiry. Trust is directional and independent of opinion.

### 12.2 Stability update

Normalize real-income growth, unemployment gap, inflation gap, service delivery, rights protection, corruption, war pressure and institutional resilience to documented dimensionless ranges.
StabilityDelta = wLegitimacy×LegitimacyGap + wIncome×RealIncomeGrowth - wUnemployment×UnemploymentGap - wInflation×InflationGap + wServices×ServiceDelivery + wRights×RightsProtection - wCorruption×Corruption - wWar×WarPressure + wInstitutions×InstitutionalResilience.
Stability[t+1] = clamp(Stability[t] + StabilityDelta, 0, 100).
All w parameters are in the political ruleset, have units of stability points per update, and are calibrated independently by regime archetype. Crisis probability is a bounded function of low stability, shock size and institutional safeguards; low stability is not a deterministic coup.

### 12.3 Formation morale

Morale[t+1] = clamp(Morale[t] + kVictory×BattleOutcome - kLoss×CasualtyRatio - kSupply×(1-SupplyFulfillment) - kPay×PayArrears - kEncirclement×EncirclementPressure + kCommand×LeadershipSupport, 0, 1).
Each input is normalized and each coefficient is a ruleset parameter. Morale is updated after battle and supply resolution; the same battle event cannot be applied twice.

### 12.4 Sabotage probability

SabotageProbability = clamp(BaseSabotageRate × Resistance × (1+ExternalSupport) × (1+GarrisonDeficit) × PolicyModifier, 0, 0.15 per province-day).
A seeded event draw determines whether an incident occurs. Incident severity and target selection use separate deterministic streams. A successful incident consumes no resources unless a corresponding event is emitted and ledgered.


## Formula epistemic boundary

Authoritative simulation formulas that resolve production, movement, supply, combat, casualties, fiscal ledgers and territorial control use actual WorldState inputs. AI utility, threat assessment, diplomatic evaluation and player decision-support forecasts use only the relevant actor's ActorKnowledgeReadModel inputs, including estimates and uncertainty ranges. The same formula may therefore produce different actor forecasts from the same world truth; only the authoritative simulation phase commits actual outcomes.

No formula may access hidden truth through a shared object, cache, pathfinding result, aggregate, or event payload that bypasses actor visibility. Formula inputs should declare whether they are authoritative values or actor-scoped estimates. Unknown information must be handled explicitly and must not be coerced to numeric zero. This amendment does not change any approved v1.0 coefficients, units or equations.
