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
const expenseDates = await import('../src/lib/expenseDates.js')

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

test('gastos fechados restan de su semana real aunque se registren más tarde', () => {
  localStorage.clear()

  const base = { income: 2000, fixedExpenses: 800, desiredSavings: 400 }
  const week3Start = { ...base, variableExpenses: 0, remainingMonth: 800 }
  weeklyBudget.enableOrUpdateWeeklyBudget('Mayo', week3Start, { mode: 'auto', weekIndex: 3, expenses: [] })

  // Estando en la semana 3 se apunta un gasto de 50€ del día 3 (semana 1) y otro de 30€ del día 16 (semana 3)
  const expenses = [
    { row: 13, category: 'Super', amount: 50, date: '2027-05-03' },
    { row: 14, category: 'Bar', amount: 30, date: '2027-05-16' },
  ]
  const summary = { ...base, variableExpenses: 80, remainingMonth: 720 }
  const state = weeklyBudget.evaluateWeeklyBudgetState('Mayo', summary, 3, { expenses })

  assert.equal(state.tracking, 'exact')
  assert.equal(state.spentThisWeek, 30)
  assert.equal(state.weekSpent[1], 50)
  assert.equal(state.weekSpent[3], 30)
  assert.equal(state.weekSpent[4], 0)
})

test('mezcla de gastos con y sin fecha: los sin fecha se estiman desde el inicio de la semana', () => {
  localStorage.clear()

  const base = { income: 2000, fixedExpenses: 800, desiredSavings: 400 }
  const oldUndated = [{ row: 13, category: 'Antiguo', amount: 100 }]
  weeklyBudget.enableOrUpdateWeeklyBudget(
    'Junio',
    { ...base, variableExpenses: 100, remainingMonth: 700 },
    { mode: 'auto', weekIndex: 2, expenses: oldUndated }
  )

  const expenses = [
    ...oldUndated,
    { row: 14, category: 'Sin fecha nuevo', amount: 20 },
    { row: 15, category: 'Semana 2', amount: 15, date: '2027-06-10' },
    { row: 16, category: 'Otro mes', amount: 5, date: '2027-07-01' },
  ]
  const summary = { ...base, variableExpenses: 140, remainingMonth: 660 }
  const state = weeklyBudget.evaluateWeeklyBudgetState('Junio', summary, 2, { expenses })

  assert.equal(state.tracking, 'mixed')
  assert.equal(state.undatedCount, 3) // el de otro mes cuenta como sin fecha
  // 15€ fechados en semana 2 + 25€ sin fecha añadidos tras activar el presupuesto
  assert.equal(state.spentThisWeek, 40)
})

test('sin gastos fechados el cálculo es idéntico al de antes', () => {
  localStorage.clear()

  const startSummary = { income: 2000, fixedExpenses: 800, variableExpenses: 100, desiredSavings: 300, remainingMonth: 800 }
  weeklyBudget.enableOrUpdateWeeklyBudget('Julio', startSummary, { mode: 'auto', weekIndex: 1, expenses: [{ row: 13, category: 'A', amount: 100 }] })

  const afterSpend = { ...startSummary, variableExpenses: 160, remainingMonth: 740 }
  const withExpenses = weeklyBudget.evaluateWeeklyBudgetState('Julio', afterSpend, 1, {
    expenses: [{ row: 13, category: 'A', amount: 100 }, { row: 14, category: 'B', amount: 60 }],
  })
  const withoutExpenses = weeklyBudget.evaluateWeeklyBudgetState('Julio', afterSpend, 1)

  assert.equal(withExpenses.tracking, 'estimated')
  assert.equal(withExpenses.spentThisWeek, 60)
  assert.equal(withExpenses.weekBudget, withoutExpenses.weekBudget)
  assert.equal(withExpenses.spentThisWeek, withoutExpenses.spentThisWeek)
})

test('la memoria local de fechas se aplica por fila y categoría y respeta la hoja si tiene columna Fecha', () => {
  localStorage.clear()
  const ns = 'https://script.google.com/x/exec'

  expenseDates.rememberExpenseDate(ns, 'Enero', 15, { date: '15/01/2027', category: 'Bebidas' })
  expenseDates.rememberExpenseDate(ns, 'Enero', 16, { date: '2027-01-20', category: 'Ocio' })

  const server = [
    { row: 15, category: 'bebidas ', amount: 5 },
    { row: 16, category: 'Super', amount: 9 }, // fila reutilizada en la hoja: no hereda la fecha
    { row: 17, category: 'Cafe', amount: 2 },
  ]
  const merged = expenseDates.attachRememberedDates(ns, 'Enero', server)
  assert.equal(merged[0].date, '2027-01-15')
  assert.equal(merged[1].date, undefined)
  assert.equal(merged[2].date, undefined)

  // La entrada obsoleta de la fila 16 se descarta
  const again = expenseDates.attachRememberedDates(ns, 'Enero', [{ row: 16, category: 'Ocio', amount: 1 }])
  assert.equal(again[0].date, undefined)

  // Con columna Fecha en la hoja, la hoja manda (no se completa nada)
  const authoritative = expenseDates.attachRememberedDates(ns, 'Enero', server, { serverHasDates: true })
  assert.equal(authoritative[0].date, undefined)

  // Otro spreadsheet (otro año) no comparte memoria
  assert.equal(expenseDates.attachRememberedDates('otra-url', 'Enero', server)[0].date, undefined)
})

test('ejemplo: 400€ y 4 semanas -> 100€/sem fijos; gastar no cambia las semanas venideras', () => {
  localStorage.clear()
  const base = { income: 1400, fixedExpenses: 700, desiredSavings: 300 }
  weeklyBudget.enableOrUpdateWeeklyBudget('Enero', { ...base, variableExpenses: 0, remainingMonth: 400 }, { mode: 'auto', weekIndex: 1 })

  const s = weeklyBudget.evaluateWeeklyBudgetState('Enero', { ...base, variableExpenses: 30, remainingMonth: 370 }, 1)
  assert.equal(s.weekBudget, 100)
  assert.equal(s.spentThisWeek, 30)
  assert.equal(s.remainingThisWeek, 70) // 100 - gastado esa semana
  assert.equal(s.nextWeeksBudget, 100)
  assert.equal(s.recalcAvailable, false)
})

test('semana nueva con sobrante: sigue en 100€ hasta pulsar Recalcular, que reparte lo que queda', () => {
  localStorage.clear()
  const base = { income: 1400, fixedExpenses: 700, desiredSavings: 300 }
  weeklyBudget.enableOrUpdateWeeklyBudget('Enero', { ...base, variableExpenses: 0, remainingMonth: 400 }, { mode: 'auto', weekIndex: 1 })

  const week2 = { ...base, variableExpenses: 30, remainingMonth: 370 }
  const s = weeklyBudget.evaluateWeeklyBudgetState('Enero', week2, 2)
  assert.equal(s.weekBudget, 100)
  assert.equal(s.pendingRollover.unspent, 70)
  assert.equal(s.recalcAvailable, true)
  assert.equal(s.recalcWeekly, 123.33) // 370 / 3

  const res = weeklyBudget.recalculateWeeklyBudget('Enero', week2, 2)
  assert.equal(res.newWeeklyBudget, 123.33)
  const after = weeklyBudget.evaluateWeeklyBudgetState('Enero', week2, 2)
  assert.equal(after.weekBudget, 123.33)
  assert.equal(after.nextWeeksBudget, 123.33)
  assert.equal(after.pendingRollover, null)
  assert.equal(after.recalcAvailable, false)
})

test('exceso: Recalcular cierra la semana y reparte lo que queda solo entre las semanas siguientes', () => {
  localStorage.clear()
  const base = { income: 1400, fixedExpenses: 700, desiredSavings: 300 }
  weeklyBudget.enableOrUpdateWeeklyBudget('Enero', { ...base, variableExpenses: 0, remainingMonth: 400 }, { mode: 'auto', weekIndex: 1 })

  const over = { ...base, variableExpenses: 130, remainingMonth: 270 }
  const s = weeklyBudget.evaluateWeeklyBudgetState('Enero', over, 1)
  assert.equal(s.overspent, 30)
  assert.equal(s.nextWeeksBudget, 100) // sin recalcular, las siguientes no cambian
  assert.equal(s.recalcAvailable, true)
  assert.equal(s.recalcWeekly, 90) // 270 / 3

  weeklyBudget.recalculateWeeklyBudget('Enero', over, 1)
  const settled = weeklyBudget.evaluateWeeklyBudgetState('Enero', over, 1)
  assert.equal(settled.overspent, 0)
  assert.equal(settled.nextWeeksBudget, 90)
  assert.equal(settled.recalcAvailable, false)

  const week2 = weeklyBudget.evaluateWeeklyBudgetState('Enero', over, 2)
  assert.equal(week2.weekBudget, 90)
})
