import { CalendarRange, ChevronRight, ArrowDownRight, PiggyBank, AlertTriangle, RefreshCw } from 'lucide-react'
import { motion } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { fmt } from '@/lib/utils'

export default function WeeklyBudgetCard({
  budgetState,
  isFinalized = false,
  onOpenModal,
  onResolveRollover,
  onOpenOverspendOptions,
  onRecalculate,
}) {
  const handleOpen = () => {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    onOpenModal?.()
  }

  if (!budgetState?.enabled) {
    return (
      <motion.button
        type="button"
        onClick={handleOpen}
        whileTap={{ scale: 0.98 }}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.04 }}
        className="w-full min-h-[52px] bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/70 rounded-2xl px-4 py-3 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
              Presupuesto semanal
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isFinalized
                ? 'Mes finalizado'
                : budgetState?.recommendedWeekly > 0
                  ? `Sugerido: ${fmt(budgetState.recommendedWeekly)} / sem según tu restante`
                  : 'Calcular límite semanal según tu restante y ahorro'}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0">
          <span>Añadir</span>
          <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </span>
      </motion.button>
    )
  }

  const {
    weekIndex,
    weekBudget,
    spentThisWeek,
    remainingThisWeek,
    overspent,
    pendingRollover,
    hasOverspendAlert,
  } = budgetState

  const progressPct =
    weekBudget > 0 ? Math.min(100, Math.round((spentThisWeek / weekBudget) * 100)) : spentThisWeek > 0 ? 100 : 0
  const isOver = overspent > 0.01

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden transition-colors"
    >
      <button
        type="button"
        onClick={handleOpen}
        className="w-full p-3.5 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isOver
                  ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
                  : 'bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                  Presupuesto semanal
                </span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Semana {weekIndex} de 4
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                Gastado {fmt(spentThisWeek)} de {fmt(weekBudget)}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 flex items-center gap-1">
            <div>
              <p
                className={`text-sm font-bold tabular-nums leading-tight ${
                  isOver
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isOver ? `-${fmt(overspent)}` : fmt(remainingThisWeek)}
              </p>
              <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                {isOver ? 'Excedido' : 'Disponible'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600" />
          </div>
        </div>

        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isOver
                ? 'bg-rose-500'
                : progressPct > 80
                  ? 'bg-amber-500'
                  : 'bg-blue-600 dark:bg-blue-500'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </button>

      {/* Aviso de sobrante al cambiar de semana */}
      {!isFinalized && pendingRollover && (
        <div className="px-3.5 py-2.5 bg-emerald-50/70 dark:bg-emerald-950/35 border-t border-emerald-100 dark:border-emerald-900/60 space-y-2">
          <div className="flex items-start gap-2 text-xs text-emerald-950 dark:text-emerald-100">
            <PiggyBank className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-snug">
              En la Semana {pendingRollover.fromWeek} te sobraron{' '}
              <strong className="tabular-nums">{fmt(pendingRollover.unspent)}</strong>. ¿Los añadimos a tu Meta de Ahorro y recalculamos?
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
                onResolveRollover?.('add_to_savings')
              }}
              className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Añadir +{fmt(pendingRollover.unspent)} al ahorro
            </button>
            <button
              type="button"
              onClick={() => {
                Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                onResolveRollover?.('recalculate_only')
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Recalcular
            </button>
          </div>
        </div>
      )}

      {/* Aviso de exceso semanal respecto a Meta de Ahorro */}
      {!isFinalized && hasOverspendAlert && (
        <div className="px-3.5 py-2.5 bg-amber-50/80 dark:bg-amber-950/35 border-t border-amber-200/80 dark:border-amber-900/60 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-snug">
              {budgetState.desiredSavings > 0
                ? `Superaste el presupuesto en ${fmt(Math.max(overspent, budgetState.monthDeficit))}. ¿Ajustar Meta de Ahorro?`
                : `Superaste el presupuesto semanal en ${fmt(overspent)}.`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {budgetState.recalcAvailable && budgetState.recalcScope === 'future' && (
              <button
                type="button"
                onClick={() => onRecalculate?.()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Recalcular</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                onOpenOverspendOptions?.()
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                budgetState.recalcAvailable && budgetState.recalcScope === 'future'
                  ? 'bg-white dark:bg-slate-900 hover:bg-amber-100/60 dark:hover:bg-slate-800 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800/70'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>Revisar</span>
            </button>
          </div>
        </div>
      )}

      {/* Restante del mes distinto del presupuesto fijado (p. ej. gasto de otra semana o cambio de ingresos) */}
      {!isFinalized &&
        budgetState.recalcAvailable &&
        !pendingRollover &&
        !isOver &&
        budgetState.recalcScope === 'current' && (
          <div className="px-3.5 py-2.5 bg-blue-50/70 dark:bg-blue-950/35 border-t border-blue-100 dark:border-blue-900/60 flex items-center justify-between gap-2.5">
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-snug min-w-0">
              Con lo que queda del mes tocarían{' '}
              <strong className="tabular-nums">{fmt(budgetState.recalcWeekly)}/sem</strong>.
            </p>
            <button
              type="button"
              onClick={() => onRecalculate?.()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recalcular</span>
            </button>
          </div>
        )}

      {/* Recalcular siempre disponible en automático cuando no hay otro aviso con su propio botón */}
      {!isFinalized &&
        budgetState.mode === 'auto' &&
        budgetState.recalcWeekly !== null &&
        !pendingRollover &&
        !(hasOverspendAlert && budgetState.recalcAvailable && budgetState.recalcScope === 'future') &&
        !(budgetState.recalcAvailable && !isOver && budgetState.recalcScope === 'current') && (
          <div className="px-3.5 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug min-w-0 tabular-nums">
              Próximas semanas: <strong className="text-slate-700 dark:text-slate-200">{fmt(budgetState.nextWeeksBudget)}/sem</strong>
            </p>
            <button
              type="button"
              onClick={() => onRecalculate?.()}
              className="min-h-[32px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recalcular</span>
            </button>
          </div>
        )}
    </motion.div>
  )
}
