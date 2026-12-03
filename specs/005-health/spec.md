# Spec 005 — Health & wellbeing

**Status:** implemented
**Depends on:** 001-foundation
**Source files:** `app/views/health.js`, `app/core/selectors.js`, `app/core/reducer.js`

## Problem

Fitness, sport, food and sleep are tracked in different apps, if at all. The point here
is not precision — it is a weekly picture honest enough to change one decision.

## Users & jobs

- **US-13** As a student, I want to log a gym session or a match in one line.
- **US-14** As a student, I want to know whether this week was active or sedentary.
- **US-15** As a student, I want food tracked as quality, with optional nutrition totals.

## Functional requirements

| ID | Requirement |
| --- | --- |
| FR-HLTH-01 | Log a health entry of kind workout, sport, meal, sleep or weigh-in with date, title, optional minutes, intensity (easy/moderate/hard), quality (good/ok/poor for meals), value + unit (hours for sleep, kg for weigh-in) and note. |
| FR-HLTH-02 | Weekly view: seven-day strip showing logged activity per day, plus totals for workout+sport minutes, session count, average sleep hours and latest weight. |
| FR-HLTH-03 | Show an activity mix (minutes per activity title) for the selected week. |
| FR-HLTH-04 | Delete a health entry behind a confirmation. |
| FR-HLTH-05 | Show an active-days count for the week and whether the week is "on track" against a 3-session target. |
| FR-HLTH-06 | Meals track quality (good/ok/poor) and an optional note; food logging may add a nutrition total (FR-HLTH-08), but a meal without food shows no calorie number. |
| FR-HLTH-07 | Health entries feed the shared weekly streak and Review. |
| FR-HLTH-08 | A food log (`foodLogs` collection) stores date, foodName, quantity, unit (g or ml), mealType (breakfast, lunch, dinner or snack; defaults to snack) and a per-unit nutrient breakdown: calories, protein, carbs, fat, fiber, iron, calcium, vitamin D, sodium, potassium. Every entry is flagged isEstimated: false because values come from the local food catalog. |
| FR-HLTH-09 | Food is resolved against the local `foodCatalog`; an unknown food is rejected with a readable message listing known foods. Nothing is guessed. |
| FR-HLTH-10 | Daily nutrition totals for a date are computed by summing all `foodLogs` entries for that date (entry quantity times the per-unit nutrients), and are shown in the Health view and answerable in the assistant, always with units (kcal, g, mg, µg). |

## Acceptance criteria

- **AC-HLTH-01** Logging "Gym 45 min hard" adds 45 minutes and 1 session to this week.
- **AC-HLTH-02** Logging sleep 7.5 h twice shows an average of 7.5 h, not a sum.
- **AC-HLTH-03** Weigh-ins show the latest value and the change since the previous weigh-in.
- **AC-HLTH-04** A week with two sessions shows "2 of 3 sessions" and a partial progress bar.
- **AC-HLTH-05** Deleting an entry updates totals immediately and asks for confirmation first.
- **AC-HLTH-06** A meal entry displays its quality tag and shows no calorie number unless food was logged for it (FR-HLTH-08).
- **AC-HLTH-07** Logging "2 apples" creates a food log with foodName "apples", quantity 2, unit g, a mealType and per-entry nutrients; an unknown food ("dragon fruit") is rejected with a message listing known foods.
- **AC-HLTH-08** Summing the food logs of one date gives the daily totals (for example 2 apples and 1 banana give 295 kcal).
- **AC-HLTH-09** The Health view shows the selected date's totals with units, and the assistant answers "calories today" with the same total.

## Non-functional

- **NFR-HLTH-01** Units are always printed with the number (min, h, kg) — never a bare figure.
- **NFR-HLTH-02** Sleep averages ignore days with no sleep entry rather than counting zero.
- **NFR-HLTH-03** Nothing here frames food as moral judgement; quality is descriptive.
- **NFR-HLTH-04** Nutrition totals are sums of stored food log data only; no estimate is ever invented.

## Non-goals

External nutrition databases (USDA/Off API), wearable sync, medical advice, body-fat or BMI judgement, strength-progression programmes, injury tracking.

## Open questions

- Rest days are intentionally not penalised; the streak counts any logged activity.
