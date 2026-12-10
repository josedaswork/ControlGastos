import { useState, useMemo } from 'react'
import {
  CalendarRange,
  X,
  Check,
  PiggyBank,
  AlertTriangle,
  Trash2,
  Euro,
  Calculator,
  RefreshCw,
} from 'lucide-react'
import { motion } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fmt } from '@/lib/utils'
import {
  getWeekRangesForMonth,
  computeSummaryRemaining,
} from '@/lib/weeklyBudget'

export default function WeeklyBudgetModal({
  month,
  monthIndex,
  summary,
  budgetState,
  initialFocus = 'config', // 'config' | 'overspend' | 'rollover'
  onSaveBudget,
  onDisableBudget,
  onResolveRollover,
  onResolveOverspend,
  onRecalculate,
  onClose,
}) {
  const remainingMonth = computeSummaryRemaining(summary)
  const desiredSavings = Math.round((summary?.desiredSavings ?? 0) * 100) / 100
  const currentWeek = budgetState?.weekIndex || 1
  const remainingWeeks = Math.max(1, 5 - currentWeek)
  const spentThisWeek = budgetState?.enabled ? budgetState.spentThisWeek || 0 : 0
  const availableFromWeekStart = Math.max(0, Math.round((remainingMonth + spentThisWeek) * 100) / 100)
  const autoAmount = Math.round((availableFromWeekStart / remainingWeeks) * 100) / 100

  const [mode, setMode] = useState(budgetState?.enabled ? budgetState.mode : 'auto')
  const [customAmount, setCustomAmount] = useState(
    budgetState?.enabled && budgetState.mode === 'custom'
      ? String(budgetState.weekBudget || autoAmount)
      : autoAmount > 0
        ? String(autoAmount)
        : ''
  )
  const [customSavingsInput, setCustomSavingsInput] = useState(() =>
    String(
      budgetState?.newSavingsGoalIfReduced ??
        Math.max(0, desiredSavings - (budgetState?.savingsAdjustmentNeeded || 0))
    )
  )

  const weekRanges = useMemo(() => getWeekRangesForMonth(monthIndex), [monthIndex])

  const parsedCustom = parseFloat(String(customAmount).replace(',', '.'))
  const isCustomValid = !Number.isNaN(parsedCustom) && parsedCustom >= 0

  const effectivePreviewWeekly =
    mode === 'auto' ? autoAmount : isCustomValid ? parsedCustom : 0

  // Si el usuario elige un presupuesto semanal personalizado, calculamos qué impacto tendría en la meta de ahorro
  const preSavingsPoolFromWeekStart = Math.max(
    0,
    Math.round((availableFromWeekStart + desiredSavings) * 100) / 100
  )
  const impliedTotalForRemainingWeeks = Math.round(effectivePreviewWeekly * remainingWeeks * 100) / 100
  const impliedMonthlySavings = Math.round((preSavingsPoolFromWeekStart - impliedTotalForRemainingWeeks) * 100) / 100

  const keepsFixedAuto = budgetState?.enabled && budgetState.mode === 'auto' && mode === 'auto'

  const handleSave = (e) => {
    e.preventDefault()
    if (mode === 'custom' && !isCustomValid) return
    // En automático ya activo el importe es fijo: solo cambia con "Recalcular".
    if (keepsFixedAuto) {
      onClose?.()
      return
    }
    Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
    onSaveBudget?.({
      mode,
      customAmount: mode === 'custom' ? parsedCustom : autoAmount,
    })
    onClose?.()
  }

  const showOverspendSection =
    budgetState?.enabled &&
    (initialFocus === 'overspend' || budgetState.overspent > 0.01 || budgetState.monthDeficit > 0.01)

  const showRolloverSection =
    budgetState?.enabled && Boolean(budgetState.pendingRollover)

  const parsedSavingsAdjust = parseFloat(String(customSavingsInput).replace(',', '.'))
  const isSavingsAdjustValid = !Number.isNaN(parsedSavingsAdjust) && parsedSavingsAdjust >= 0

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-contain">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-slate-900/45 dark:bg-black/65 backdrop-blur-xs touch-none overscroll-none"
        onClick={onClose}
        onTouchMove={(e) => e.preventDefault()}
      />

      <motion.div
        initial={{ y: '100%', opacity: 0.92 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.92 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        className="relative z-10 w-full max-w-md max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overscroll-contain transition-colors"
      >
        <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto sm:hidden mt-3 mb-1 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CalendarRange className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Presupuesto Semanal
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {month} · Semana {currentWeek} de 4
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
          {/* Sección 1: Pregunta de sobrante de semana anterior */}
          {showRolloverSection && (
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 space-y-3">
              <div className="flex items-start gap-2.5">
                <PiggyBank className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-emerald-950 dark:text-emerald-100">
                    Sobrante en Semana {budgetState.pendingRollover.fromWeek}: +{fmt(budgetState.pendingRollover.unspent)}
                  </p>
                  <p className="text-emerald-800/90 dark:text-emerald-200/90 leading-relaxed">
                    Si lo añades a tu Meta de Ahorro (pasaría de {fmt(desiredSavings)} a{' '}
                    <strong className="tabular-nums">
                      {fmt(desiredSavings + budgetState.pendingRollover.unspent)}
                    </strong>
                    ), las {remainingWeeks} semanas restantes quedan en{' '}
                    <strong className="tabular-nums">
                      {fmt(budgetState.rolloverNextWeeklyIfAddedToSavings)}/sem
                    </strong>
                    . Si prefieres gastarlo, subiría a{' '}
                    <strong className="tabular-nums">
                      {fmt(budgetState.rolloverNextWeeklyIfKept)}/sem
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  onClick={() => {
                    Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
                    onResolveRollover?.('add_to_savings')
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Añadir +{fmt(budgetState.pendingRollover.unspent)} a Meta de Ahorro y recalcular
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                    onResolveRollover?.('recalculate_only')
                  }}
                  className="w-full min-h-[44px] rounded-xl text-xs font-semibold border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                >
                  Mantener ahorro y recalcular semanas ({fmt(budgetState.rolloverNextWeeklyIfKept)}/sem)
                </Button>
              </div>
            </div>
          )}

          {/* Sección 2: Pregunta por exceso de gasto */}
          {showOverspendSection && (
            <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/90 dark:border-amber-800/70 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-amber-950 dark:text-amber-100">
                    Has gastado más de lo presupuestado
                  </p>
                  <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                    {budgetState.overspent > 0.01 && (
                      <>
                        Llevas <strong className="tabular-nums">{fmt(budgetState.spentThisWeek)}</strong> de{' '}
                        <strong className="tabular-nums">{fmt(budgetState.weekBudget)}</strong> esta semana (exceso de{' '}
                        <strong className="tabular-nums">{fmt(budgetState.overspent)}</strong>).{' '}
                      </>
                    )}
                    {budgetState.futureWeeksCount > 0
                      ? `Sin tocar tu ahorro, las próximas ${budgetState.futureWeeksCount} semanas bajarían a ${fmt(budgetState.projectedFutureWeeklyBudget)}/sem.`
                      : 'Es la última semana del mes; para cuadrar el balance conviene ajustar tu Meta de Ahorro.'}
                  </p>
                </div>
              </div>

              {desiredSavings > 0 && (
                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] font-bold text-amber-900 dark:text-amber-200">
                    Nueva Meta de Ahorro sugerida (€)
                  </label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={customSavingsInput}
                      onChange={(e) => setCustomSavingsInput(e.target.value)}
                      className="h-11 pl-10 bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800 rounded-xl font-bold text-sm tabular-nums"
                    />
                    <Euro className="w-4 h-4 text-amber-600 dark:text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <Button
                    type="button"
                    disabled={!isSavingsAdjustValid}
                    onClick={() => {
                      Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
                      onResolveOverspend?.('reduce_savings', parsedSavingsAdjust)
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                  >
                    Ajustar Meta de Ahorro a {isSavingsAdjustValid ? fmt(parsedSavingsAdjust) : '0,00 €'}
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {budgetState.futureWeeksCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                      onResolveOverspend?.('recalculate_future')
                    }}
                    className="min-h-[42px] rounded-xl text-xs font-semibold border-amber-300 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
                  >
                    Ajustar semanas
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                    onResolveOverspend?.('dismiss')
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 ${
                    budgetState.futureWeeksCount === 0 ? 'col-span-2' : ''
                  }`}
                >
                  Mantener sin cambios
                </Button>
              </div>
            </div>
          )}

          {/* Presupuesto fijado de la semana y botón Recalcular (modo automático) */}
          {budgetState?.enabled && (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/60 space-y-2.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {fmt(budgetState.weekBudget)} − {fmt(budgetState.spentThisWeek)} ={' '}
                    <span className={budgetState.remainingThisWeek < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      {fmt(budgetState.remainingThisWeek)}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Presupuesto de esta semana − gastado. Las próximas semanas siguen en{' '}
                    <strong className="tabular-nums">{fmt(budgetState.nextWeeksBudget)}</strong> hasta que recalcules.
                  </p>
                </div>
              </div>
              {budgetState.mode === 'auto' && budgetState.recalcWeekly !== null && (
                <Button
                  type="button"
                  onClick={() => onRecalculate?.()}
                  className="w-full min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  {budgetState.recalcScope === 'future'
                    ? `Recalcular: cerrar esta semana y ${fmt(budgetState.recalcWeekly)}/sem las siguientes`
                    : `Recalcular a ${fmt(budgetState.recalcWeekly)}/sem`}
                </Button>
              )}
            </div>
          )}

          {/* Resumen base del mes */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Restante del mes
              </p>
              <p
                className={`text-sm font-bold tabular-nums mt-0.5 ${
                  remainingMonth >= 0
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {fmt(remainingMonth)}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Meta de Ahorro
              </p>
              <p className="text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                {fmt(desiredSavings)}
              </p>
            </div>
          </div>

          {/* Formulario de configuración semanal */}
          <form id="weekly-budget-form" onSubmit={handleSave} className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-400">
                Modo de cálculo
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                    setMode('auto')
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'auto'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Automático
                </button>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                    setMode('custom')
                    if (!customAmount && autoAmount > 0) {
                      setCustomAmount(String(autoAmount))
                    }
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    mode === 'custom'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Personalizado
                </button>
              </div>
            </div>

            {mode === 'auto' && keepsFixedAuto ? (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-start gap-2.5">
                <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  En automático el presupuesto se fija al activarlo y no cambia con cada gasto. Si te pasas o empiezas
                  semana con dinero sobrante, pulsa <strong>Recalcular</strong> para repartir lo que queda.
                </p>
              </div>
            ) : mode === 'auto' ? (
              <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {fmt(autoAmount)} / semana
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {fmt(availableFromWeekStart)} entre {remainingWeeks}{' '}
                      {remainingWeeks === 1 ? 'semana restante' : 'semanas restantes'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400">
                  Límite semanal deseado (€)
                </label>
                <div className="relative">
                  <Input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className="h-12 pl-10 pr-4 text-lg font-bold bg-slate-50/80 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                  <Euro className="w-4 h-4 text-blue-600 dark:text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Con {fmt(effectivePreviewWeekly)}/sem durante {remainingWeeks}{' '}
                  {remainingWeeks === 1 ? 'semana' : 'semanas'}, tu ahorro estimado a fin de mes sería{' '}
                  <strong
                    className={`tabular-nums ${
                      impliedMonthlySavings >= desiredSavings
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {fmt(impliedMonthlySavings)}
                  </strong>
                  .
                </p>
              </div>
            )}

            {/* Desglose de las 4 semanas del mes */}
            <div className="space-y-1.5 pt-1">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-400">
                Plan del mes (4 semanas)
              </span>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950/40">
                {weekRanges.map((wr) => {
                  const base = budgetState?.weekBaselines?.[String(wr.week)]
                  const isCurrent = wr.week === currentWeek
                  const isPast = wr.week < currentWeek
                  const shownAmount = budgetState?.enabled
                    ? isCurrent
                      ? budgetState.weekBudget
                      : isPast
                        ? base?.closedBudget ?? base?.budget ?? 0
                        : budgetState.nextWeeksBudget
                    : isPast
                      ? base?.closedBudget ?? base?.budget ?? 0
                      : effectivePreviewWeekly
                  const realSpent = budgetState?.weekSpent?.[wr.week]
                  const pastSpent = typeof realSpent === 'number' ? realSpent : base?.closedSpent
                  return (
                    <div
                      key={wr.week}
                      className={`px-3.5 py-2.5 flex items-center justify-between text-xs ${
                        isCurrent ? 'bg-blue-50/50 dark:bg-blue-950/25' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            isCurrent
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {wr.label}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {wr.rangeLabel}
                        </span>
                        {isCurrent && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                              Actual
                            </span>
                          </>
                        )}
                      </div>
                      <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {isPast && base && pastSpent !== undefined && pastSpent !== null
                          ? `${fmt(pastSpent)} / ${fmt(shownAmount)}`
                          : isPast && !base
                            ? typeof pastSpent === 'number' && pastSpent > 0
                              ? `${fmt(pastSpent)} gastado`
                              : '—'
                            : fmt(shownAmount)}
                      </span>
                    </div>
                  )
                })}
              </div>
              {budgetState?.tracking === 'exact' && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  Cálculo exacto: cada gasto resta de la semana de su fecha.
                </p>
              )}
              {budgetState?.tracking === 'mixed' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Los gastos con fecha restan de su semana real.{' '}
                  {budgetState.undatedCount} {budgetState.undatedCount === 1 ? 'gasto sin fecha se estima' : 'gastos sin fecha se estiman'}{' '}
                  según cuándo se registraron.
                </p>
              )}
            </div>
          </form>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 shrink-0">
          {budgetState?.enabled && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                onDisableBudget?.()
                onClose?.()
              }}
              aria-label="Desactivar presupuesto semanal"
              className="h-12 px-3.5 rounded-xl border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1 h-12 rounded-xl text-sm font-semibold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="weekly-budget-form"
            disabled={mode === 'custom' && !isCustomValid}
            className="flex-1 h-12 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20"
          >
            <Check className="w-4 h-4 mr-1.5" />
            {keepsFixedAuto ? 'Listo' : budgetState?.enabled ? 'Actualizar' : 'Activar'}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
