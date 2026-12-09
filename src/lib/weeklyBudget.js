const STORAGE_KEY = 'weekly_budget_v1'

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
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
  { mode = 'auto', customAmount = 0, weekIndex = 1 } = {}
) {
  const safeWeek = Math.min(4, Math.max(1, Number(weekIndex) || 1))
  const remainingWeeks = Math.max(1, 5 - safeWeek)
  const currentVariable = round2(summary?.variableExpenses ?? summary?.variable ?? 0)
  const remainingMonth = computeSummaryRemaining(summary)

  const existing = getWeeklyBudgetConfig(monthName)
  const existingBaseline = existing?.weekBaselines?.[String(safeWeek)]
  const startSpent =
    existing?.enabled && existingBaseline && typeof existingBaseline.startSpent === 'number'
      ? Math.min(currentVariable, existingBaseline.startSpent)
      : currentVariable

  const spentThisWeek = round2(Math.max(0, currentVariable - startSpent))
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
 */
export function evaluateWeeklyBudgetState(monthName, summary, weekIndex = 1) {
  const safeWeek = Math.min(4, Math.max(1, Number(weekIndex) || 1))
  const config = getWeeklyBudgetConfig(monthName)

  const remainingMonth = computeSummaryRemaining(summary)
  const desiredSavings = round2(summary?.desiredSavings ?? 0)
  const currentVariable = round2(summary?.variableExpenses ?? summary?.variable ?? 0)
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
    const prevSpent = round2(Math.max(0, currentVariable - (prevBaseline.startSpent || 0)))
    const prevUnspent = round2(prevBudget - prevSpent)

    nextConfig.weekBaselines[String(prevWeek)] = {
      ...prevBaseline,
      closedSpent: prevSpent,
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

    const newBudget =
      nextConfig.mode === 'custom'
        ? round2(nextConfig.targetWeeklyAmount || 0)
        : round2(Math.max(0, remainingMonth) / remainingWeeks)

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
      nextConfig.mode === 'custom'
        ? round2(nextConfig.targetWeeklyAmount || 0)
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

  const spentThisWeek = round2(Math.max(0, currentVariable - (activeBaseline.startSpent || 0)))

  const weekBudget =
    typeof activeBaseline.budgetOverride === 'number'
      ? round2(activeBaseline.budgetOverride)
      : nextConfig.mode === 'custom'
        ? round2(nextConfig.targetWeeklyAmount || 0)
        : round2(Math.max(0, remainingMonth + spentThisWeek) / remainingWeeks)

  if (
    nextConfig.mode === 'auto' &&
    typeof activeBaseline.budgetOverride !== 'number' &&
    Math.abs((nextConfig.targetWeeklyAmount || 0) - weekBudget) > 0.01
  ) {
    nextConfig.targetWeeklyAmount = weekBudget
    nextConfig.weekBaselines[String(safeWeek)] = {
      ...activeBaseline,
      budget: weekBudget,
    }
    dirty = true
  }

  if (dirty) {
    nextConfig = saveWeeklyBudgetConfig(monthName, nextConfig)
  }

  const remainingThisWeek = round2(weekBudget - spentThisWeek)
  const overspent = round2(Math.max(0, spentThisWeek - weekBudget))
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
    recommendedWeekly: round2(Math.max(0, remainingMonth + spentThisWeek) / remainingWeeks),
  }
}

/**
 * Resuelve el sobrante de una semana anterior:
 * - action = 'add_to_savings': sube Meta Ahorro en `rollover.unspent` y recalcula semanas restantes
 * - action = 'recalculate_only': deja Meta Ahorro igual y recalcula al alza el presupuesto semanal
 */
export function resolveWeeklyRollover(monthName, summary, action, weekIndex = 1) {
  const state = evaluateWeeklyBudgetState(monthName, summary, weekIndex)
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
  customSavingsAmount = null
) {
  const state = evaluateWeeklyBudgetState(monthName, summary, weekIndex)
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
