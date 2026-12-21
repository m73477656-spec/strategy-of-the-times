# Manpower, Recruitment, Equipment and Arms Industry

**Status:** Version 1.0 design baseline for owner approval

## 1. Demographic manpower model

Population is divided into age bands (0-14, 15-17, 18-24, 25-34, 35-49, 50-64, 65+), employment, health/fitness and urban/rural residence. Avoid person-level records.

Eligible manpower = Σ(cohortPopulation × ageEligibility × healthShare × citizenshipShare × exemptionShare).

Initial standard conscription window: 18-35; expanded law may extend to 18-45 with increasing economic/political cost. These are game rules, not universal historical claims.

Recruit pool = eligible × mobilizationLawFactor × willingness × trainingAccess. Willingness depends on legitimacy, threat, pay, ideology, casualties, regional identity and coercion. Coercion can increase intake while increasing desertion, unrest and long-term resistance.

## 2. Laws, mobilization and training

Laws: volunteer-only, selective service, limited conscription, broad conscription, total mobilization. Each defines eligible cohorts, monthly intake cap, reserve call-up, exemptions, training throughput and political/economic cost.

Mobilization is a command with target force and deadline, never instant manpower. Daily intake = min(poolRemaining, monthlyCap/30, trainingCapacity, equipmentTrainingSlots). Training duration initially 60-180 days by role/tier. Trainees consume pay, food, training equipment and instructor time; they are not deployable before graduation.

## 3. Labor and demographic feedback

Active service, training and casualties are deducted from civilian labor availability. Skilled/critical workers may receive deferments. Excessive mobilization lowers sector labor coverage, raises wages/inflation, reduces tax receipts/output and household consumption, increases dependency burden and affects public support.

Demography is cohort-based: births enter youngest cohort; aging advances cohorts; mortality varies by age, health, healthcare and conflict; migration moves population between provinces. Military deaths/disability update cohorts and labor supply.

## 4. Reserves and reinforcement

Pools: eligible civilian, called-up, training, trained reserve, active, wounded, POW, returned-to-duty and discharged.

Population conservation:
population(t+1) = population(t) + births - deaths + netMigration.
Military transitions redistribute status; they do not create/destroy population.

Reinforcement reserves manpower/equipment and schedules transport. If any input is missing, request remains partially fulfilled with visible deficit.

## 5. Equipment taxonomy and model data

Families: small arms/infantry support, artillery/rockets, armored vehicles, logistics/engineering, air defense, aircraft/helicopters, surface ships/submarines, communications/sensors/electronic systems, medical/support equipment and scenario-limited strategic systems.

Each model: stable ID, family, generation, role tags, recipe, industrial capacity cost, materials/energy, reliability, maintainability, weight/size, combat stats by target class, fuel/ammunition/maintenance, crew, training, technology prerequisites, license/export restrictions, service date, upgrade path and obsolescence curve.

Stats are normalized game-balance values, not claims of precise classified performance.

## 6. Stockpiles and equipment allocation

Equipment enters national stockpile only after production completion. Export contracts reserve stock/capacity; equipment leaves only when delivered. Units receive equipment through depot allocation and transport.

Operational equipment ratio = assignedOperationalEquipment / requiredEquipment. Exclude repair, transit, reserve and captured status. Combat effectiveness uses category-specific ratios, not one average.

## 7. Wear, repair and modernization

Condition(t+1) = clamp(condition(t) - wearRate×usage×environment + repairRate×maintenance, 0, 1).

Repair consumes spare parts, workshops, skilled labor and downtime. Modernization replaces selected modules, consumes capacity and may require retraining; it cannot create a new model from nothing.

Obsolescence = exp(-lambda × generationGap). Old equipment remains usable with reduced reliability/effectiveness/value.

## 8. Arms exports and imports

Arms trade requires export license, recipient eligibility, payment terms, delivery capacity and route. Exports may improve influence/industrial utilization but reduce domestic readiness or trigger sanctions/arms races. Embargoes/treaties can prohibit categories.

Imported equipment retains foreign model identity, spare-part compatibility and maintenance dependence. Repair requires parts, license or conversion capability.

## 9. UI, events, edge cases and acceptance

UI: manpower pyramid, conscription law, mobilization progress, training pipeline, reserves, reinforcement, equipment catalog, production line, stockpile, maintenance and export contracts.

Events: MobilizationOrdered, RecruitIntakeCompleted, TrainingGraduated, EquipmentProduced, EquipmentDelivered, UnitReinforced, EquipmentDamaged, RepairCompleted, ModernizationCompleted, ArmsExportSigned.

Edge cases: zero eligible pool stops recruitment; zero training capacity prevents intake; stock cannot be double-reserved; captured equipment enters separate pool with compatibility/condition penalties; demobilization returns people gradually and may create unemployment; foreign equipment without parts degrades faster.

Acceptance:
- Mobilization changes military pools and civilian labor once.
- Intake never exceeds eligible pool, law cap or throughput.
- Training requires time and resources.
- Population conservation holds across recruitment/casualty/POW/demobilization.
- Production consumes exact recipe and creates stock only on completion.
- Unit cannot receive unavailable/reserved equipment.
- Repair consumes parts/workshop capacity and condition never exceeds 1.

## 10. Historical inventory provenance — v1.0

Initial armed forces, unit structure and equipment inventory are stored as dated estimates where public records do not disclose readiness, serviceability or exact deployed quantities. Separate:
- total inventory;
- active/in-service inventory;
- stored/reserve inventory;
- deployed/assigned inventory;
- operational/serviceable estimate;
- order/delivery pipeline.
Do not collapse these into one number. For each equipment record store source date, model/variant, country/operator, count range, status, confidence and evidence. Classified or unavailable data is unknown, not zero. Combat statistics remain gameplay-normalized and must not be described as exact real-world performance.


## Equipment intelligence and actor visibility

Actual military personnel, equipment inventories, depot stocks, readiness, repair state, production throughput and reserve strength remain authoritative WorldState values. An opponent AI receives only its own ActorKnowledge reports and estimates about these values. Public budget/procurement disclosures, imagery, combat contact, signals reporting and intelligence collection have distinct precision, delay and reliability.

Reported equipment counts, readiness, operational availability and delivery schedules store observationPeriod, validAt, publishedAt, knownAt per actor, sourceVersion, confidence, range and acquisition lineage. Classified state or unpublished estimates must not enter all countries' knowledge by default. A later historical audit may reveal an actual 2025 inventory for World Baseline without exposing it to initial AI perception.

Acceptance: hidden personnel/equipment stocks are not leaked; estimates cannot mutate the actual stockpile ledger; unknown inventory is not zero; captured/observed equipment enters the acquiring actor's knowledge only according to explicit event and access rules.
