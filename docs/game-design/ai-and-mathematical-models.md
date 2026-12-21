# Country AI, Simulation Mathematics and Global Rules

**Status:** Version 1.0 design baseline for owner approval

## 1. AI layers

Every one of 196 states is active, but expensive search is tiered. AI uses the same command API and constraints as the player; it never directly edits ownership, stockpiles, units or treaties. Each planner receives only its own `ActorKnowledgeReadModel(actorId, asOfTick)`, never raw WorldBaseline/WorldState truth or another actor's private intelligence. AI can reason from incomplete, stale, disputed or incorrect reports; actual outcomes still resolve against authoritative world state.

1. Strategic planner: every 30 days or major event; goals, threat, economic priorities, alliance posture and war willingness.
2. Operational planner: weekly; fronts, production, recruitment, trade and construction; daily in active theaters.
3. Tactical executor: daily in active war; unit orders, supply priority and local defense.
4. Reactive handler: event-driven crisis, sanctions, invasion, shortage, coup risk and treaty trigger.

## 2.1 Information boundary and perception

The AI's perception is a deliberate simulation input, not a filtered UI convenience. Publicly available facts enter at their documented publication/availability time. Private reports enter only through actor-specific acquisition events. A retrospective report published after 2025-01-01 can reconstruct World Baseline truth at the epoch, but cannot become initial knowledge for the AI. Actor A's private intelligence is not visible to actor B. Enemy force size, deployment, stockpiles, mobilisation, economic capacity and diplomatic intentions are estimates with confidence/range, or explicit unknown, until observed. Unknown is never converted to zero.

Planner function contracts must accept an actor-scoped read model, not an unfiltered `WorldState`. The output is still a proposed command bundle and must pass normal command validation.

## 2. Archetypes and utility

Archetypes are weights, not scripts: status-quo trader, regional hegemon, revisionist, defensive neutral, ideological exporter, resource exporter, industrial power, fragile state and non-aligned balancer.

Candidate action utility:
U(a)=wS*security+wE*economy+wD*domestic+wI*ideology+wP*prestige+wR*resource-wC*cost-wX*escalationRisk.
Weights depend on regime, leadership, doctrine, strategic culture and crisis. Choose highest feasible action; near-equal choices may use bounded exploration with deterministic tie-break.

## 3. Threat and war decision

Threat(i,j)=capabilityRatio × proximity × hostility × offensivePosture × uncertainty.

War requires expected utility of war > status quo/negotiation, sufficient war support/authorization, viable logistics/readiness, acceptable coalition risk and no binding game-rule prohibition. AI may misjudge uncertainty, but estimates and doctrine must be inspectable.

## 4. Compute budgets

Strategic plan every 30 days or major event. Operational plan every 7 days, daily in active war. Tactical orders daily only in active theaters. Small states use reduced candidate sets. Cache pathfinding, forecasts and diplomacy inputs until dependencies change. Candidate actions are capped. Overrun reduces planning depth, never skips simulation systems. Stable country-ID order ensures determinism.

## 5. Numerical stability and randomness

Use domain-specific integer representations: whole persons for population, integer minor units for money, declared smallest units for inventory, and fixed-point scale 10,000 for normalized ratios/probabilities. Check overflow and preserve scaled remainders for repeated flows. Keep scaled remainders for repeated flows to avoid rounding drift. Aggregate totals reconcile within documented tolerance.

Use separate seeded PRNG streams for demographics, events, AI exploration, combat, market shocks and resistance. One subsystem consuming extra randomness must not perturb another. Record outcomes with stream/counter metadata.

## 6. Global tick and invariants

Daily tick follows master design order. Every system declares read/write sets. Event handlers schedule commands for defined effective tick; no recursive same-tick mutation.

Invariants:
- province populations reconcile with national resident totals;
- population changes only by births, deaths and migration;
- resources/equipment conserve quantities;
- money ledgers reconcile; debt changes only by borrowing, repayment, interest or restructuring;
- each unit's people/equipment occupy exactly one state: field, reserve, training, depot, repair, transit, captured or destroyed;
- each province has exactly one owner or explicit neutral/null state and at most one controller;
- wars/treaties reference valid actors or explicit successors;
- map province IDs resolve to static data and geometry status.

## 7. Calibration

For each formula: define units and causal direction; build hand-computable fixtures; test monotonicity and bounds; run sensitivity sweeps; run multi-year scenarios; compare broad historical ranges only with reliable sources; record balance changes and ruleset version.

Avoid fitting many coefficients to one historical case. Prefer interpretable parameters and scenario-level calibration.

## 8. Event system

Data-driven events have trigger predicates, cooldown, weight, options, effects and provenance. Effects are validated command bundles, not arbitrary code. Probability uses normalized weights and deterministic PRNG. History stores trigger conditions and selected option.

## 9. Example coupled chain: conscription

A country raises conscription:
1. Law expands eligible cohort and monthly intake cap.
2. Mobilization schedules intake; training capacity limits daily recruits.
3. Recruits leave civilian labor pool; labor coverage falls.
4. Manufacturing output falls where skilled labor is scarce; wages rise.
5. Tax revenue and household consumption change; budget may worsen.
6. Training consumes money, food, equipment and instructors.
7. Graduates become reserve/active; unit reinforcement still needs equipment and transport.
8. Readiness changes threat assessments and neighboring AI plans.
9. Neighbors may mobilize, seek guarantees, sanction arms imports or negotiate.
10. War causes supply use, casualties, labor/budget/legitimacy changes and new diplomatic effects.

## 10. Acceptance tests

- AI commands pass same validators as player commands.
- Fixed seed/state yields identical AI proposals.
- Increasing threat input does not reduce threat score, all else equal.
- AI planning remains within configured benchmark budget.
- AI cannot read hidden WorldBaseline facts outside its ActorKnowledgeReadModel.
- A fact acquired by actor A is not visible to actor B without a valid publication/access/transfer event.
- A late-published retrospective observation may refine WorldBaseline but does not appear in initial 2025 AI perception.
- Combat RNG consumption does not alter demographic stream results.
- Every global invariant is checked in daily integration fixtures.

## 11. Deterministic cadence and bounded decision work — v1.0

Strategic AI evaluates every 30 campaign days and on major world events; operational AI evaluates weekly and daily in active theaters; tactical order execution is daily only for active formations/theaters. AI candidate sets are bounded by role, capability and current strategic context. Pathfinding, supply forecasts, threat maps and diplomacy summaries are cached with dependency versions.

All 196 countries remain represented and continue to receive simulation updates even when their strategic planner is not scheduled. A sleeping planner is not a frozen country. It means its standing policies/orders continue to execute through the same simulation systems.

A fixed seed must produce the same AI proposals, tie breaks and command stream. AI computation over budget reduces search depth or defers optional evaluation; it must not skip mandatory economic, military, diplomatic or invariant updates.
