import test from 'node:test'
import assert from 'node:assert/strict'

const memStorage = new Map()
globalThis.localStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(k, String(v)),
  removeItem: (k) => memStorage.delete(k),
  clear: () => memStorage.clear(),
}

const weeklyBudget = await import('../src/lib/weeklyBudget.js')

test('enableOrUpdateWeeklyBudget en modo auto reparte lo restante entre las semanas que quedan', () => {
  localStorage.clear()

  const summary = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 0,
    desiredSavings: 400,
    remainingMonth: 800,
  }

  // En semana 1 quedan 4 semanas -> 800 / 4 = 200 €
  weeklyBudget.enableOrUpdateWeeklyBudget('Mayo', summary, { mode: 'auto', weekIndex: 1 })
  let state = weeklyBudget.evaluateWeeklyBudgetState('Mayo', summary, 1)
  assert.equal(state.enabled, true)
  assert.equal(state.mode, 'auto')
  assert.equal(state.weekBudget, 200)
  assert.equal(state.spentThisWeek, 0)
  assert.equal(state.remainingThisWeek, 200)

  // En semana 3 quedan 2 semanas -> 800 / 2 = 400 €
  localStorage.clear()
  weeklyBudget.enableOrUpdateWeeklyBudget('Mayo', summary, { mode: 'auto', weekIndex: 3 })
  state = weeklyBudget.evaluateWeeklyBudgetState('Mayo', summary, 3)
  assert.equal(state.weekBudget, 400)
  assert.equal(state.remainingWeeks, 2)
})

test('gastos dentro de la misma semana actualizan spentThisWeek sin encoger el presupuesto de la semana actual', () => {
  localStorage.clear()

  const startSummary = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 100,
    desiredSavings: 300,
    remainingMonth: 800, // 2000 - 800 - 100 - 300
  }

  weeklyBudget.enableOrUpdateWeeklyBudget('Junio', startSummary, { mode: 'auto', weekIndex: 1 })

  // Añadimos un gasto variable de 60€ dentro de la semana 1
  const afterSpendSummary = {
    ...startSummary,
    variableExpenses: 160,
    remainingMonth: 740,
  }

  const state = weeklyBudget.evaluateWeeklyBudgetState('Junio', afterSpendSummary, 1)
  assert.equal(state.weekBudget, 200)
  assert.equal(state.spentThisWeek, 60)
  assert.equal(state.remainingThisWeek, 140)
  assert.equal(state.hasOverspendAlert, false)
})

test('cambio de semana con sobrante genera pendingRollover y permite sumarlo a meta de ahorro o recalcular', () => {
  localStorage.clear()

  const week1Start = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 0,
    desiredSavings: 400,
    remainingMonth: 800, // 200€/sem
  }
  weeklyBudget.enableOrUpdateWeeklyBudget('Julio', week1Start, { mode: 'auto', weekIndex: 1 })

  // Al terminar semana 1 solo gastó 110€ (sobran 90€) -> remainingMonth = 690€
  const week2Start = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 110,
    desiredSavings: 400,
    remainingMonth: 690,
  }

  const stateAtWeek2 = weeklyBudget.evaluateWeeklyBudgetState('Julio', week2Start, 2)
  assert.ok(stateAtWeek2.pendingRollover)
  assert.equal(stateAtWeek2.pendingRollover.fromWeek, 1)
  assert.equal(stateAtWeek2.pendingRollover.budget, 200)
  assert.equal(stateAtWeek2.pendingRollover.spent, 110)
  assert.equal(stateAtWeek2.pendingRollover.unspent, 90)
  assert.equal(stateAtWeek2.rolloverNextWeeklyIfAddedToSavings, 200) // (690 - 90) / 3
  assert.equal(stateAtWeek2.rolloverNextWeeklyIfKept, 230) // 690 / 3

  // Opción A: Añadir sobrante (90€) a Meta de Ahorro (400 -> 490€) y recalcular -> se mantiene 200€/sem
  const resAdd = weeklyBudget.resolveWeeklyRollover('Julio', week2Start, 'add_to_savings', 2)
  assert.equal(resAdd.newSavingsGoal, 490)
  assert.equal(resAdd.newWeeklyBudget, 200)

  const stateAfterAdd = weeklyBudget.evaluateWeeklyBudgetState(
    'Julio',
    { ...week2Start, desiredSavings: 490, remainingMonth: 600 },
    2
  )
  assert.equal(stateAfterAdd.pendingRollover, null)
  assert.equal(stateAfterAdd.weekBudget, 200)

  // Opción B: Recalcular sin subir ahorro -> reparte los 690€ entre 3 semanas = 230€/sem
  localStorage.clear()
  weeklyBudget.enableOrUpdateWeeklyBudget('Julio', week1Start, { mode: 'auto', weekIndex: 1 })
  weeklyBudget.evaluateWeeklyBudgetState('Julio', week2Start, 2)
  const resRecalc = weeklyBudget.resolveWeeklyRollover('Julio', week2Start, 'recalculate_only', 2)
  assert.equal(resRecalc.newSavingsGoal, null)
  assert.equal(resRecalc.newWeeklyBudget, 230)
})

test('exceso de gasto activa hasOverspendAlert y resolveWeeklyOverspend ajusta meta de ahorro o descarta', () => {
  localStorage.clear()

  const week1Start = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 0,
    desiredSavings: 400,
    remainingMonth: 800, // 200€/sem
  }
  weeklyBudget.enableOrUpdateWeeklyBudget('Agosto', week1Start, { mode: 'auto', weekIndex: 1 })

  // Gasta 260€ en semana 1 -> se pasa 60€
  const overspentSummary = {
    income: 2000,
    fixedExpenses: 800,
    variableExpenses: 260,
    desiredSavings: 400,
    remainingMonth: 540,
  }

  const state = weeklyBudget.evaluateWeeklyBudgetState('Agosto', overspentSummary, 1)
  assert.equal(state.spentThisWeek, 260)
  assert.equal(state.overspent, 60)
  assert.equal(state.hasOverspendAlert, true)
  assert.equal(state.savingsAdjustmentNeeded, 60)
  assert.equal(state.newSavingsGoalIfReduced, 340)
  // Sin reducir ahorro: 540 / 3 = 180€. Reduciendo ahorro 60€: (540 + 60) / 3 = 200€.
  assert.equal(state.projectedFutureWeeklyBudget, 180)
  assert.equal(state.projectedFutureWithSavingsReduction, 200)

  // Descartar para el exceso actual oculta la alerta sin tocar la meta
  const dismissRes = weeklyBudget.resolveWeeklyOverspend('Agosto', overspentSummary, 'dismiss', 1)
  assert.equal(dismissRes.newSavingsGoal, null)
  const stateDismissed = weeklyBudget.evaluateWeeklyBudgetState('Agosto', overspentSummary, 1)
  assert.equal(stateDismissed.hasOverspendAlert, false)

  // Reducir meta de ahorro a 340€ asienta la semana 1 y mantiene futuras semanas en 200€
  const reduceRes = weeklyBudget.resolveWeeklyOverspend('Agosto', overspentSummary, 'reduce_savings', 1)
  assert.equal(reduceRes.newSavingsGoal, 340)
  assert.equal(reduceRes.nextFutureBudget, 200)

  const settledSummary = {
    ...overspentSummary,
    desiredSavings: 340,
    remainingMonth: 600,
  }
  const stateSettled = weeklyBudget.evaluateWeeklyBudgetState('Agosto', settledSummary, 1)
  assert.equal(stateSettled.hasOverspendAlert, false)
  assert.equal(stateSettled.weekBudget, 260) // asentada en lo gastado esta semana
})
