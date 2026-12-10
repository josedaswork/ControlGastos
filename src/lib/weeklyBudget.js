import { getWeekOfMonth, parseIsoDate } from './expenseDates.js'

const STORAGE_KEY = 'weekly_budget_v1'

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function monthIndexFromName(monthName) {
  const norm = String(monthName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
  return MONTH_NAMES.indexOf(norm)
}

/**
 * Reparte los gastos con fecha del mes en sus semanas reales.
 * Los gastos sin fecha (o con fecha de otro mes) quedan como "sin fecha" y se
 * siguen estimando con el método anterior (instantánea `startSpent`).
 */
export function computeDatedWeeklySpending(expenses, monthIndex) {
  const byWeek = { 1: 0, 2: 0, 3: 0, 4: 0 }
  let datedTotal = 0
  let datedCount = 0
  let undatedTotal = 0
  let undatedCount = 0

  ;(Array.isArray(expenses) ? expenses : []).forEach((e) => {
    if (!e) return
    const amount = parseFloat(String(e.amount ?? 0).replace(',', '.')) || 0
    const parsed = parseIsoDate(e.date)
    const week = parsed && parsed.monthIndex === monthIndex ? getWeekOfMonth(e.date) : null
    if (week) {
      byWeek[week] += amount
      datedTotal += amount
      datedCount++
    } else {
      undatedTotal += amount
      undatedCount++
    }
  })

  return {
    byWeek: { 1: round2(byWeek[1]), 2: round2(byWeek[2]), 3: round2(byWeek[3]), 4: round2(byWeek[4]) },
    datedTotal: round2(datedTotal),
    datedCount,
    undatedTotal: round2(undatedTotal),
    undatedCount,
  }
}

/**
 * Contexto de cálculo: con gastos fechados, la instantánea `startSpent` solo
 * mide el gasto SIN fecha y cada gasto fechado suma directamente a su semana.
 */
function buildSpendingContext(monthName, summary, options = {}) {
  const currentVariable = round2(summary?.variableExpenses ?? summary?.variable ?? 0)
  const monthIndex = Number.isInteger(options.monthIndex) ? options.monthIndex : monthIndexFromName(monthName)
  const dated =
    Array.isArray(options.expenses) && monthIndex >= 0
      ? computeDatedWeeklySpending(options.expenses, monthIndex)
      : null
  const exact = Boolean(dated && dated.datedCount > 0)
  const trackedVariable = exact ? round2(Math.max(0, currentVariable - dated.datedTotal)) : currentVariable

  return {
    currentVariable,
    trackedVariable,
    exact,
    dated,
    datedSpentInWeek: (week) => (exact ? dated.byWeek[week] || 0 : 0),
    tracking: !exact ? 'estimated' : dated.undatedCount > 0 ? 'mixed' : 'exact',
    undatedCount: dated ? dated.undatedCount : null,
  }
}

function safeReadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function safeWriteStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch (err) {
    console.warn('No se pudo guardar el presupuesto semanal:', err)
  }
}

export function getMonthDaysCount(monthIndex, year = new Date().getFullYear()) {
  const safeIdx = Math.max(0, Math.min(11, Number(monthIndex) || 0))
  return new Date(year, safeIdx + 1, 0).getDate()
}

export function getWeekRangesForMonth(monthIndex, year = new Date().getFullYear()) {
  const lastDay = getMonthDaysCount(monthIndex, year)
  return [
    { week: 1, startDay: 1, endDay: 7, label: 'Semana 1', rangeLabel: 'Días 1–7' },
    { week: 2, startDay: 8, endDay: 14, label: 'Semana 2', rangeLabel: 'Días 8–14' },
    { week: 3, startDay: 15, endDay: 21, label: 'Semana 3', rangeLabel: 'Días 15–21' },
    { week: 4, startDay: 22, endDay: lastDay, label: 'Semana 4', rangeLabel: `Días 22–${lastDay}` },
  ]
}

export function getWeekIndexForMonth(monthIndex, effectiveCurrentMonthIndex, now = new Date()) {
  const safeMonth = Number(monthIndex)
  const safeEffective = Number(effectiveCurrentMonthIndex)
  if (safeMonth === safeEffective && now.getMonth() === safeMonth) {
    return Math.min(4, Math.max(1, Math.floor((now.getDate() - 1) / 7) + 1))
  }
  return 1
}

export function getWeeklyBudgetConfig(monthName) {
  if (!monthName) return null
  const store = safeReadStore()
  const cfg = store[monthName]
  return cfg && typeof cfg === 'object' ? cfg : null
}

export function saveWeeklyBudgetConfig(monthName, config) {
  if (!monthName) return null
  const store = safeReadStore()
  if (!config) {
    delete store[monthName]
  } else {
    store[monthName] = {
      ...config,
      updatedAt: Date.now(),
    }
  }
  safeWriteStore(store)
  return store[monthName] || null
}

export function disableWeeklyBudget(monthName) {
  return saveWeeklyBudgetConfig(monthName, null)
}

export function computeSummaryRemaining(summary) {
  if (!summary) return 0
  if (typeof summary.remainingMonth === 'number' && !Number.isNaN(summary.remainingMonth)) {
    return round2(summary.remainingMonth)
  }
  if (typeof summary.savings === 'number' && !Number.isNaN(summary.savings)) {
    return round2(summary.savings)
  }
  const inc = Number(summary.income ?? summary.totalIncome ?? 0)
  const fix = Number(summary.fixedExpenses ?? summary.fixed ?? 0)
  const vari = Number(summary.variableExpenses ?? summary.variable ?? 0)
  const sav = Number(summary.desiredSavings ?? 0)
  return round2(inc - fix - vari - sav)
}

export function enableOrUpdateWeeklyBudget(
  monthName,
  summary,
  { mode = 'auto', customAmount = 0, weekIndex = 1, expenses, monthIndex } = {}
) {
  const safeWeek = Math.min(4, Math.max(1, Number(weekIndex) || 1))
  const remainingWeeks = Math.max(1, 5 - safeWeek)
  const ctx = buildSpendingContext(monthName, summary, { expenses, monthIndex })
  const trackedVariable = ctx.trackedVariable
  const remainingMonth = computeSummaryRemaining(summary)

  const existing = getWeeklyBudgetConfig(monthName)
  const existingBaseline = existing?.weekBaselines?.[String(safeWeek)]
  const startSpent =
    existing?.enabled && existingBaseline && typeof existingBaseline.startSpent === 'number'
      ? Math.min(trackedVariable, existingBaseline.startSpent)
      : trackedVariable

  const spentThisWeek = round2(ctx.datedSpentInWeek(safeWeek) + Math.max(0, trackedVariable - startSpent))
  const availableFromWeekStart = round2(Math.max(0, remainingMonth + spentThisWeek))

  const weeklyBudget =
    mode === 'custom'
      ? round2(Math.max(0, Number(customAmount) || 0))
      : round2(availableFromWeekStart / remainingWeeks)

  const weekBaselines = {
    ...(existing?.weekBaselines || {}),
    [String(safeWeek)]: {
      startSpent,
      budget: weeklyBudget,
    },
  }

  return saveWeeklyBudgetConfig(monthName, {
    enabled: true,
    mode: mode === 'custom' ? 'custom' : 'auto',
    targetWeeklyAmount: weeklyBudget,
    activeWeek: safeWeek,
    weekBaselines,
    pendingRollover: null,
    dismissedOverspendKey: null,
  })
}

/**
 * Evalúa el estado del presupuesto semanal para un mes:
 * - Detecta cambio de semana y genera `pendingRollover` si sobró presupuesto sin gastar.
 * - Calcula gasto de la semana actual, sobrante o exceso respecto al presupuesto y meta de ahorro.
 * - `options.expenses` (opcional): con gastos fechados, cada uno resta de su semana real
 *   aunque se registre o edite más tarde; los gastos sin fecha se siguen estimando.
 */
export function evaluateWeeklyBudgetState(monthName, summary, weekIndex = 1, options = {}) {
  const safeWeek = Math.min(4, Math.max(1, Number(weekIndex) || 1))
  const config = getWeeklyBudgetConfig(monthName)
  const ctx = buildSpendingContext(monthName, summary, options)

  const remainingMonth = computeSummaryRemaining(summary)
  const desiredSavings = round2(summary?.desiredSavings ?? 0)
  const currentVariable = ctx.trackedVariable
  const remainingWeeks = Math.max(1, 5 - safeWeek)
  const futureWeeksCount = Math.max(0, 4 - safeWeek)

  if (!config || !config.enabled) {
    return {
      enabled: false,
      weekIndex: safeWeek,
      remainingWeeks,
      futureWeeksCount,
      remainingMonth,
      desiredSavings,
      tracking: ctx.tracking,
      undatedCount: ctx.undatedCount,
      recommendedWeekly: round2(Math.max(0, remainingMonth) / remainingWeeks),
    }
  }

  let nextConfig = {
    ...config,
    weekBaselines: { ...(config.weekBaselines || {}) },
  }
  let dirty = false

  const prevWeek = Math.min(4, Math.max(1, Number(nextConfig.activeWeek) || safeWeek))

  // Si ha avanzado la semana respecto a la última registrada, cerramos la semana anterior
  if (safeWeek > prevWeek) {
    const prevBaseline = nextConfig.weekBaselines[String(prevWeek)] || {
      startSpent: currentVariable,
      budget: round2(nextConfig.targetWeeklyAmount || 0),
    }
    const prevBudget = round2(
      prevBaseline.budgetOverride ?? prevBaseline.budget ?? nextConfig.targetWeeklyAmount ?? 0
    )
    const prevSpent = round2(
      ctx.datedSpentInWeek(prevWeek) + Math.max(0, currentVariable - (prevBaseline.startSpent || 0))
    )
    const prevUnspent = round2(prevBudget - prevSpent)

    nextConfig.weekBaselines[String(prevWeek)] = {
      ...prevBaseline,
      closedSpent: prevSpent,
      closedUndated: round2(Math.max(0, currentVariable - (prevBaseline.startSpent || 0))),
      closedBudget: prevBudget,
      closedAt: Date.now(),
    }

    if (prevUnspent > 0.01) {
      nextConfig.pendingRollover = {
        fromWeek: prevWeek,
        toWeek: safeWeek,
        budget: prevBudget,
        spent: prevSpent,
        unspent: prevUnspent,
      }
    }

    // El presupuesto semanal es FIJO: la semana nueva hereda el mismo importe.
    // Lo sobrante o el exceso solo se reparte cuando el usuario pulsa "Recalcular".
    const newBudget = round2(nextConfig.targetWeeklyAmount || prevBudget || 0)

    nextConfig.activeWeek = safeWeek
    nextConfig.targetWeeklyAmount = newBudget
    nextConfig.dismissedOverspendKey = null
    nextConfig.weekBaselines[String(safeWeek)] = {
      startSpent: currentVariable,
      budget: newBudget,
    }
    dirty = true
  }

  let activeBaseline = nextConfig.weekBaselines[String(safeWeek)]
  if (!activeBaseline) {
    const fallbackBudget =
      nextConfig.targetWeeklyAmount > 0
        ? round2(nextConfig.targetWeeklyAmount)
        : round2(Math.max(0, remainingMonth) / remainingWeeks)
    activeBaseline = {
      startSpent: currentVariable,
      budget: fallbackBudget,
    }
    nextConfig.weekBaselines[String(safeWeek)] = activeBaseline
    nextConfig.activeWeek = safeWeek
    dirty = true
  }

  // Si el usuario borró un gasto anterior al punto de partida, reajustamos el suelo de startSpent
  if (currentVariable < (activeBaseline.startSpent || 0)) {
    activeBaseline = {
      ...activeBaseline,
      startSpent: currentVariable,
    }
    nextConfig.weekBaselines[String(safeWeek)] = activeBaseline
    dirty = true
  }

  const undatedSpentThisWeek = round2(Math.max(0, currentVariable - (activeBaseline.startSpent || 0)))
  const spentThisWeek = round2(ctx.datedSpentInWeek(safeWeek) + undatedSpentThisWeek)

  const isSettled = typeof activeBaseline.budgetOverride === 'number'
  const weekBudget = isSettled
    ? round2(activeBaseline.budgetOverride)
    : round2(activeBaseline.budget ?? nextConfig.targetWeeklyAmount ?? 0)

  if (dirty) {
    nextConfig = saveWeeklyBudgetConfig(monthName, nextConfig)
  }

  const remainingThisWeek = round2(weekBudget - spentThisWeek)
  const overspent = round2(Math.max(0, spentThisWeek - weekBudget))
  const nextWeeksBudget = round2(nextConfig.targetWeeklyAmount ?? weekBudget)

  // "Recalcular" (solo automático): con exceso o semana ya asentada, se reparte lo que queda
  // entre las semanas futuras; si no, se rehace el presupuesto incluyendo la semana actual.
  let recalcWeekly = null
  let recalcScope = null
  if (isSettled || overspent > 0.01) {
    if (futureWeeksCount > 0) {
      recalcWeekly = round2(Math.max(0, remainingMonth) / futureWeeksCount)
      recalcScope = 'future'
    }
  } else {
    recalcWeekly = round2(Math.max(0, remainingMonth + spentThisWeek) / remainingWeeks)
    recalcScope = 'current'
  }
  const recalcCompare = recalcScope === 'future' ? nextWeeksBudget : weekBudget
  const recalcAvailable = Boolean(
    (nextConfig.mode || 'auto') === 'auto' &&
      recalcWeekly !== null &&
      (Math.abs(recalcWeekly - recalcCompare) > 0.01 || (recalcScope === 'future' && overspent > 0.01))
  )
  const monthDeficit = remainingMonth < -0.01 ? round2(Math.abs(remainingMonth)) : 0

  const savingsAdjustmentNeeded = round2(
    Math.min(desiredSavings, Math.max(overspent, monthDeficit))
  )

  const overspendKey =
    overspent > 0.01 || monthDeficit > 0.01
      ? `w${safeWeek}:${overspent.toFixed(2)}:${monthDeficit.toFixed(2)}`
      : null

  const hasOverspendAlert = Boolean(
    overspendKey && nextConfig.dismissedOverspendKey !== overspendKey
  )

  const projectedFutureWeeklyBudget =
    futureWeeksCount > 0 ? round2(Math.max(0, remainingMonth) / futureWeeksCount) : 0

  const unspentAfterOverspendIfSavingsReduced = round2(
    Math.max(0, desiredSavings - savingsAdjustmentNeeded)
  )

  const projectedFutureWithSavingsReduction =
    futureWeeksCount > 0
      ? round2(
          Math.max(0, remainingMonth + savingsAdjustmentNeeded) / futureWeeksCount
        )
      : 0

  const rollover = nextConfig.pendingRollover || null
  const rolloverNextWeeklyIfAddedToSavings = rollover
    ? round2(Math.max(0, remainingMonth - rollover.unspent) / remainingWeeks)
    : 0
  const rolloverNextWeeklyIfKept = rollover
    ? round2(Math.max(0, remainingMonth) / remainingWeeks)
    : 0

  // Gasto por semana: exacto para los gastos fechados (aunque la semana ya esté cerrada).
  const weekSpent = {}
  ;[1, 2, 3, 4].forEach((w) => {
    const base = nextConfig.weekBaselines?.[String(w)]
    if (w === safeWeek) {
      weekSpent[w] = spentThisWeek
    } else if (ctx.exact) {
      weekSpent[w] = round2(ctx.datedSpentInWeek(w) + (w < safeWeek ? base?.closedUndated || 0 : 0))
    } else {
      weekSpent[w] = w < safeWeek && typeof base?.closedSpent === 'number' ? base.closedSpent : null
    }
  })

  return {
    enabled: true,
    mode: nextConfig.mode || 'auto',
    weekIndex: safeWeek,
    remainingWeeks,
    futureWeeksCount,
    weekBudget,
    spentThisWeek,
    remainingThisWeek,
    overspent,
    monthDeficit,
    remainingMonth,
    desiredSavings,
    savingsAdjustmentNeeded,
    newSavingsGoalIfReduced: unspentAfterOverspendIfSavingsReduced,
    overspendKey,
    hasOverspendAlert,
    pendingRollover: rollover,
    rolloverNextWeeklyIfAddedToSavings,
    rolloverNextWeeklyIfKept,
    projectedFutureWeeklyBudget,
    projectedFutureWithSavingsReduction,
    weekBaselines: nextConfig.weekBaselines || {},
    weekSpent,
    nextWeeksBudget,
    recalcAvailable,
    recalcWeekly,
    recalcScope,
    tracking: ctx.tracking,
    undatedCount: ctx.undatedCount,
    recommendedWeekly: round2(Math.max(0, remainingMonth + spentThisWeek) / remainingWeeks),
  }
}

/**
 * Resuelve el sobrante de una semana anterior:
 * - action = 'add_to_savings': sube Meta Ahorro en `rollover.unspent` y recalcula semanas restantes
 * - action = 'recalculate_only': deja Meta Ahorro igual y recalcula al alza el presupuesto semanal
 */
export function resolveWeeklyRollover(monthName, summary, action, weekIndex = 1, options = {}) {
  const state = evaluateWeeklyBudgetState(monthName, summary, weekIndex, options)
  const rollover = state.pendingRollover
  const cfg = getWeeklyBudgetConfig(monthName)
  if (!cfg || !rollover) return { newSavingsGoal: null, config: cfg }

  const remainingWeeks = Math.max(1, 5 - state.weekIndex)
  let newSavingsGoal = null

  if (action === 'add_to_savings') {
    newSavingsGoal = round2(state.desiredSavings + rollover.unspent)
    const nextRemaining = round2(state.remainingMonth - rollover.unspent)
    const nextBudget = round2(Math.max(0, nextRemaining) / remainingWeeks)
    const nextBaselines = {
      ...(cfg.weekBaselines || {}),
      [String(state.weekIndex)]: {
        ...(cfg.weekBaselines?.[String(state.weekIndex)] || { startSpent: round2(summary?.variableExpenses ?? 0) }),
        budget: nextBudget,
      },
    }
    const updated = saveWeeklyBudgetConfig(monthName, {
      ...cfg,
      mode: 'auto',
      targetWeeklyAmount: nextBudget,
      pendingRollover: null,
      weekBaselines: nextBaselines,
    })
    return { newSavingsGoal, newWeeklyBudget: nextBudget, config: updated }
  }

  // 'recalculate_only' o 'keep'
  const nextBudget =
    action === 'recalculate_only'
      ? round2(Math.max(0, state.remainingMonth) / remainingWeeks)
      : round2(cfg.targetWeeklyAmount || state.weekBudget)

  const nextBaselines = {
    ...(cfg.weekBaselines || {}),
    [String(state.weekIndex)]: {
      ...(cfg.weekBaselines?.[String(state.weekIndex)] || { startSpent: round2(summary?.variableExpenses ?? 0) }),
      budget: nextBudget,
    },
  }

  const updated = saveWeeklyBudgetConfig(monthName, {
    ...cfg,
    mode: action === 'recalculate_only' ? 'auto' : cfg.mode,
    targetWeeklyAmount: nextBudget,
    pendingRollover: null,
    weekBaselines: nextBaselines,
  })
  return { newSavingsGoal: null, newWeeklyBudget: nextBudget, config: updated }
}

/**
 * Resuelve un exceso de gasto respecto al presupuesto semanal:
 * - action = 'reduce_savings': reduce Meta Ahorro (cantidad opcional o calculada) y asienta la semana
 * - action = 'recalculate_future': mantiene Meta Ahorro y asienta la semana (futuras semanas absorben)
 * - action = 'dismiss': oculta el aviso para el exceso actual
 */
export function resolveWeeklyOverspend(
  monthName,
  summary,
  action,
  weekIndex = 1,
  customSavingsAmount = null,
  options = {}
) {
  const state = evaluateWeeklyBudgetState(monthName, summary, weekIndex, options)
  const cfg = getWeeklyBudgetConfig(monthName)
  if (!cfg) return { newSavingsGoal: null, config: null }

  if (action === 'dismiss') {
    const updated = saveWeeklyBudgetConfig(monthName, {
      ...cfg,
      dismissedOverspendKey: state.overspendKey,
    })
    return { newSavingsGoal: null, config: updated }
  }

  let newSavingsGoal = null
  if (action === 'reduce_savings') {
    const targetGoal =
      customSavingsAmount !== null && !Number.isNaN(Number(customSavingsAmount))
        ? round2(Math.max(0, Number(customSavingsAmount)))
        : state.newSavingsGoalIfReduced
    newSavingsGoal = targetGoal
  }

  const futureWeeksCount = Math.max(0, 4 - state.weekIndex)
  const deltaSaved = newSavingsGoal !== null ? round2(state.desiredSavings - newSavingsGoal) : 0
  const effectiveRemainingAfter = round2(state.remainingMonth + deltaSaved)
  const nextFutureBudget =
    futureWeeksCount > 0
      ? round2(Math.max(0, effectiveRemainingAfter) / futureWeeksCount)
      : round2(Math.max(0, state.spentThisWeek))

  const nextBaselines = {
    ...(cfg.weekBaselines || {}),
    [String(state.weekIndex)]: {
      ...(cfg.weekBaselines?.[String(state.weekIndex)] || {
        startSpent: round2((summary?.variableExpenses ?? 0) - state.spentThisWeek),
      }),
      budget: state.weekBudget,
      budgetOverride: state.spentThisWeek,
    },
  }

  const updated = saveWeeklyBudgetConfig(monthName, {
    ...cfg,
    targetWeeklyAmount: futureWeeksCount > 0 ? nextFutureBudget : state.spentThisWeek,
    dismissedOverspendKey: null,
    weekBaselines: nextBaselines,
  })

  return {
    newSavingsGoal,
    nextFutureBudget,
    config: updated,
  }
}

/**
 * Botón "Recalcular" del modo automático. Es el ÚNICO momento en que el sobrante
 * o el exceso se reparte entre las semanas que quedan:
 * - Con exceso (o semana ya asentada): la semana actual queda cerrada en lo gastado
 *   y lo que queda del mes se divide entre las semanas futuras.
 * - Si no: se rehace el presupuesto incluyendo la semana actual (p. ej. al empezar
 *   una semana nueva con dinero sobrante de la anterior).
 */
export function recalculateWeeklyBudget(monthName, summary, weekIndex = 1, options = {}) {
  const state = evaluateWeeklyBudgetState(monthName, summary, weekIndex, options)
  const cfg = getWeeklyBudgetConfig(monthName)
  if (!cfg || !state.enabled || state.recalcWeekly === null) {
    return { newWeeklyBudget: null, scope: null, config: cfg }
  }

  if (state.recalcScope === 'future') {
    const res = resolveWeeklyOverspend(monthName, summary, 'recalculate_future', weekIndex, null, options)
    const updated = saveWeeklyBudgetConfig(monthName, {
      ...getWeeklyBudgetConfig(monthName),
      mode: 'auto',
      pendingRollover: null,
    })
    return { newWeeklyBudget: res.nextFutureBudget, scope: 'future', config: updated }
  }

  const key = String(state.weekIndex)
  const baseline = { ...(cfg.weekBaselines?.[key] || { startSpent: round2(summary?.variableExpenses ?? 0) }) }
  delete baseline.budgetOverride
  const updated = saveWeeklyBudgetConfig(monthName, {
    ...cfg,
    mode: 'auto',
    targetWeeklyAmount: state.recalcWeekly,
    pendingRollover: null,
    dismissedOverspendKey: null,
    weekBaselines: { ...(cfg.weekBaselines || {}), [key]: { ...baseline, budget: state.recalcWeekly } },
  })
  return { newWeeklyBudget: state.recalcWeekly, scope: 'current', config: updated }
}
