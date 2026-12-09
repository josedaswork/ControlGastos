import { useMemo } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { motion } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import {
  addDaysIso,
  formatLongDate,
  getMonthDateBounds,
  getRelativeDayLabel,
  getYearForMonth,
  normalizeIsoDate,
  todayIso,
} from '@/lib/expenseDates'

/**
 * Selector de fecha del gasto: botón grande con la fecha legible que abre el
 * calendario nativo, flechas para cambiar de día y acceso rápido a "Hoy".
 * Limita la selección al mes que se está viendo (salvo que la fecha ya esté fuera).
 */
export default function ExpenseDateField({ value, onChange, monthIndex, label = 'Fecha', allowClear = false }) {
  const iso = normalizeIsoDate(value)

  const bounds = useMemo(() => {
    const year = iso ? Number(iso.slice(0, 4)) : getYearForMonth(monthIndex)
    return getMonthDateBounds(monthIndex, year)
  }, [monthIndex, iso])

  const inBounds = (d) => Boolean(d && d >= bounds.min && d <= bounds.max)
  const today = todayIso()
  const prevDay = iso ? addDaysIso(iso, -1) : null
  const nextDay = iso ? addDaysIso(iso, 1) : null
  const canPrev = inBounds(prevDay) || (iso && !inBounds(iso))
  const canNext = inBounds(nextDay) || (iso && !inBounds(iso))
  const showToday = iso !== today && inBounds(today)
  const relative = iso ? getRelativeDayLabel(iso) : null

  const pick = (next) => {
    if (!next) return
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    onChange?.(next)
  }

  const openPicker = (el) => {
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') el.showPicker()
    } catch {
      // Algunos WebView no permiten showPicker; el input nativo ya abre su selector al tocarlo.
    }
  }

  const arrowClass =
    'w-12 h-12 shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed'

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
          {label}
        </label>
        {(showToday || (allowClear && iso)) && (
          <div className="flex items-center gap-1.5">
            {allowClear && iso && (
              <button
                type="button"
                onClick={() => {
                  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                  onChange?.(null)
                }}
                className="inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
              >
                Quitar
              </button>
            )}
            {showToday && (
              <button
                type="button"
                onClick={() => pick(today)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold text-primary bg-primary/10 dark:bg-primary/20 hover:bg-primary/20 dark:hover:bg-primary/30 active:scale-95 transition-all cursor-pointer"
              >
                Hoy
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => pick(inBounds(prevDay) ? prevDay : bounds.max)}
          disabled={!canPrev}
          aria-label="Día anterior"
          className={arrowClass}
        >
          <ChevronLeft className="w-4 h-4" />
        </motion.button>

        <div className="relative flex-1 min-w-0">
          <div
            aria-hidden="true"
            className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 flex items-center gap-2.5 text-left transition-colors"
          >
            <CalendarDays className="w-4 h-4 text-primary shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {iso ? formatLongDate(iso) : 'Sin fecha · toca para elegir'}
              </span>
              {relative && (
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                  {relative}
                </span>
              )}
            </span>
          </div>
          {/* Input nativo invisible encima: al tocarlo se abre el selector de fecha del sistema */}
          <input
            type="date"
            value={iso || ''}
            min={iso && !inBounds(iso) ? undefined : bounds.min}
            max={iso && !inBounds(iso) ? undefined : bounds.max}
            onClick={(e) => openPicker(e.currentTarget)}
            onChange={(e) => {
              const next = normalizeIsoDate(e.target.value)
              if (next) pick(next)
            }}
            aria-label={label}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => pick(inBounds(nextDay) ? nextDay : bounds.min)}
          disabled={!canNext}
          aria-label="Día siguiente"
          className={arrowClass}
        >
          <ChevronRight className="w-4 h-4" />
        </motion.button>
      </div>
    </div>
  )
}
