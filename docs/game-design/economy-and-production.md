# Economy, Trade, Infrastructure and Production

**Status:** Version 1.0 design baseline for owner approval

## 1. Economic model and units

Each country has households, firms, government and external sector. Output is computed by province-sector cells and consolidated nationally. Sectors: agriculture, extraction, energy, manufacturing, construction, transport, services and defense. Use fixed-point real I$ at documented base year; nominal currency, exchange rate and inflation are separate accounting/display layers.

## 2. Production function

Initial potential daily output:
Y* = A × K^alpha × L^beta.
K=effective capital, L=effective labor, A=total factor productivity. Initial alpha=0.30 and beta=0.70 are gameplay parameters; sector-specific calibration is stored in the ruleset.

Actual output:
Y = Y* × min(1, materialCoverage, energyCoverage, laborCoverage, logisticsCoverage) × utilization.
Coverage is delivered/required recipe input, capped at 1. Materials and energy are constraints here, not also counted as independent Cobb-Douglas input quantities. If an essential input is zero, output is zero. This avoids double-counting the same physical input.

## 3. Prices, trade and supply

Daily price update:
P(t+1) = clamp(P(t) × exp(eta × (D-S)/max(S,epsilon)), Pmin, Pmax).
Default eta=0.04/day; commodity-specific elasticity. UI may show 7-day moving average, while simulation uses current deterministic price.

Imports are allocated by priority: essential civilian consumption, energy, military maintenance, strategic production inputs, discretionary consumption. Contracts, sanctions, port capacity, transit rights, convoy risk and foreign exchange constrain delivery.

Trade contract fields: quantity, price formula, duration, delivery route, payment terms and interruption clauses. Goods require a valid path and capacity.

## 4. Budget and debt

Revenue: income/payroll, consumption, corporate/profit, royalties, tariffs, state dividends and borrowing. Spending: administration, healthcare, education, infrastructure, defense, interest, subsidies, transfers and occupation.

operatingBalance = revenue - primary spending - interest.
If operatingBalance > 0: repay debt by min(debt, operatingBalance); residual surplus increases treasury/reserves.
If operatingBalance < 0: draw available reserves first; any residual deficit becomes new borrowing or an explicit default/restructuring event. Debt, cash and reserves are separate ledgers. No surplus or deficit disappears.

Annual interest rate = baseRate + riskSpread. Initial risk spread:
riskSpread = clamp(0.01 + 0.025*max(0,debtToGDP-0.60) + 0.02*defaultRisk - 0.01*credibility, 0, 0.25).
Convert annual rates to daily compounding. Default is a political/economic decision; it does not erase liabilities.

## 5. Inflation and currency

Inflation combines demand pressure, import-price pass-through, wage growth, credit expansion and supply shocks:
pi = 0.35*demandGap + 0.25*importShock + 0.20*wageGap + 0.10*creditGrowth + 0.10*supplyShock.
Inputs are normalized and calibrated; this is a game model, not an econometric forecast. Central-bank policy affects credit, exchange rate and unemployment with a lag. Depreciation raises import costs and external debt burden.

## 6. Labor and mobilization feedback

Available labor = workingAge × participationRate - activeMilitary - unavailable. Recruitment moves people from civilian labor pools to training/active service. Sector output falls where labor becomes scarce; wages and automation investment respond over time. Conscription cannot exceed eligible pool after exemptions/health filters.

## 7. Construction and infrastructure

Projects reserve money, materials, workforce and construction capacity. Daily progress = min(remaining, baseRate × laborCoverage × materialCoverage × logisticsCoverage × governanceEfficiency). Completion creates capacity only at 100%. Canceling returns unconsumed resources; sunk cost loss is explicit. Repairs compete with new construction.

## 8. Industrial capacity and production lines

Factories are province-sector capacity points. Equipment production consumes industrial capacity-days, labor, energy, materials, overhead and optional licensed technology.

Daily output = min(lineCapacity, materialLimitedOutput, energyLimitedOutput, laborLimitedOutput) × efficiency × condition.

A production line stores target equipment, assigned factories, priority, efficiency, queue, start date, stockpile destination and export allocation. Retooling initially loses 10% capacity for 30 days, reduced by technology/flexibility. A factory cannot be assigned twice.

## 9. Stockpile conservation

Each stockpile records opening, production, imports, consumption, exports, transfers, losses and closing.
Closing = opening + produced + imported + received - consumed - exported - shipped - losses.
No negative stockpiles. Allocation is reserved before consumption. Military equipment stockpiles are separate from civilian inventory; units draw replacements from depot through logistics.

## 10. Maintenance and obsolescence

Capital depreciates daily: K(t+1)=K(t)*(1-dailyDepreciation)+completedInvestment-damage.

Equipment condition changes with use, age, climate and maintenance:
condition(t+1)=clamp(condition(t)-wearRate*usage*environment+repairRate*maintenance,0,1).
Below 0.6 performance declines; below 0.3 breakdown risk rises. Repair consumes spare parts, labor and workshops.

Obsolescence = exp(-lambda × generationGap). Old equipment remains usable but has lower reliability, effectiveness and export price. Modernization costs capacity, parts, downtime and retraining.

## 11. UI, events, edge cases

Dashboards: national accounts, sector output, labor, budget, debt, inflation, market, import dependencies, construction queue, factory allocation, production lines and stockpiles. Every value exposes period, unit, provenance and main drivers.

Events: MarketShortage, PriceShock, BudgetDeficit, DebtRestructuring, FactoryCompleted, ProductionLineChanged, EquipmentProduced, InfrastructureDamaged, TradeContractInterrupted.

Edge cases: no supplier means unmet imports; high factory count does not guarantee output; blockade reduces route delivery rather than magically deleting all imports; zero-capacity line produces zero; bankruptcy does not erase liabilities; price update is bounded.

## 12. Acceptance tests

- Resource and stockpile conservation every tick.
- Mobilization reduces available labor and affects labor-constrained output in a fixture.
- Factory output is zero when an essential input is zero.
- Sanctions/route closure reduce affected deliveries without directly changing unrelated domestic production.
- Budget identity reconciles to ledger.
- Factory capacity cannot be double allocated.
- Equipment enters stockpile before unit assignment.

## 13. Accounting and production clarifications — v1.0

The Cobb-Douglas expression computes potential output from effective capital, labor and *required* input capacity. Material and energy coverage then represent the fraction actually delivered relative to the recipe requirement. Do not use the same physical quantity twice as both a Cobb-Douglas input and a coverage multiplier. Implement either:
- calibrated potential function over capital/labor/productivity, with materials/energy/logistics as binding coverage; or
- a full multi-input production function with explicit constrained optimization.
The first form is the approved initial implementation because it is easier to audit.

Budget identity is corrected to preserve surplus:
`operatingBalance = revenue - primarySpending - interest`.
If balance > 0, repay debt by `min(debt, balance)`; residual becomes treasury/reserve accumulation. If balance < 0, draw available reserves first; the remainder is new borrowing, subject to credit/default rules. Debt, cash and reserves are separate ledgers. No surplus or deficit may disappear.

A price update is applied only when market data for the commodity is valid. With no supply and positive demand, use a configured scarcity ceiling and record unmet demand; never divide by zero. With both demand and supply zero, price is unchanged.

The daily stockpile ledger distinguishes physical location/status: national depot, provincial depot, in-transit, unit-held, repair, captured and reserved. Reservation is not a second physical quantity. Transfers debit source when shipped and credit destination only when received; losses in transit are explicit.


## Economic information and actor knowledge

Actual province output, inventories, reserves, production capacity, industrial bottlenecks, tax base and trade flows belong to the World Baseline / authoritative WorldState. Each government and AI sees only the economic information available to it: published national accounts, customs/trade reports, market prices, public budgets, licensed data, diplomatic reports and its own administrative records.

Do not expose another state's true province production, stockpile, reserve, industrial readiness, resource deposits, or fiscal distress directly to an AI planner. External indicators may be incomplete, delayed, differently defined, or strategically manipulated. Store actor-scoped estimates, ranges, confidence and observation periods. Distinguish an actual value from an actor's forecast or belief.

A post-epoch historical revision can improve the factual World Baseline only when it describes the 2025 epoch and provenance/licence are valid. It cannot retroactively provide the AI with a data vintage that was unavailable at campaign start. Initial AI economic decisions use the information state available to that actor by 2025-01-01; later publications or observations arrive through dated knowledge events.

Acceptance: private inventories and accounts are hidden across actors; public releases become visible only from their availability date; actor-specific estimates do not mutate actual economy values; unknown is not interpreted as zero.
