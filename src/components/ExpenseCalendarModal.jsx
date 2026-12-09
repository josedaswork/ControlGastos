import { useMemo, useState } from 'react'
import { CalendarDays, X, ChevronRight, CalendarX2 } from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { fmt } from '@/lib/utils'
import { getCategoryColor } from '@/lib/categoryColors'
import {
  formatLongDate,
  getRelativeDayLabel,
  getWeekOfMonth,
  getYearForMonth,
  parseIsoDate,
  todayIso,
} from '@/lib/expenseDates'
import { getWeekRangesForMonth } from '@/lib/weeklyBudget'

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const UNDATED = '__undated__'

function toAmount(v) {
  return parseFloat(String(v ?? 0).replace(',', '.')) || 0
}

function round2(n) {
  return Math.round(n * 100) / 100
}

/** Importe corto para caber en una celda del calendario. */
function fmtCompact(v) {
  if (v >= 1000) return `${(v / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}k€`
  return `${v.toLocaleString('es-ES', { maximumFractionDigits: v < 10 ? 1 : 0 })}€`
}

function heatClass(ratio) {
  if (ratio <= 0) return 'bg-slate-50 dark:bg-slate-950/50 text-slate-400 dark:text-slate-500'
  if (ratio <= 0.25) return 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
  if (ratio <= 0.5) return 'bg-blue-100 dark:bg-blue-900/50 text-blue-900 dark:text-blue-100'
  if (ratio <= 0.75) return 'bg-blue-200 dark:bg-blue-800/60 text-blue-950 dark:text-blue-50'
  return 'bg-blue-300 dark:bg-blue-700/70 text-blue-950 dark:text-white'
}

/** Año de las fechas guardadas (el más frecuente) o, si no hay, el año en curso. */
function resolveYear(expenses, monthIndex) {
  const counts = {}
  expenses.forEach((e) => {
    const p = parseIsoDate(e?.date)
    if (p && p.monthIndex === monthIndex) counts[p.year] = (counts[p.year] || 0) + 1
  })
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]
  return best ? Number(best[0]) : getYearForMonth(monthIndex)
}

export default function ExpenseCalendarModal({ month, monthIndex, expenses = [], onEditExpense, onClose }) {
  const year = useMemo(() => resolveYear(expenses, monthIndex), [expenses, monthIndex])
  const today = todayIso()
  const todayInMonth = useMemo(() => {
    const p = parseIsoDate(today)
    return p && p.year === year && p.monthIndex === monthIndex ? today : null
  }, [today, year, monthIndex])

  const [category, setCategory] = useState('all')
  const [selection, setSelection] = useState(todayInMonth) // ISO del día, UNDATED o null (todo el mes)

  const categoryTotals = useMemo(() => {
    const totals = {}
    expenses.forEach((e) => {
      const cat = String(e?.category || 'General')
      totals[cat] = (totals[cat] || 0) + toAmount(e?.amount)
    })
    return Object.entries(totals)
      .map(([name, total]) => ({ name, total: round2(total) }))
      .sort((a, b) => b.total - a.total)
  }, [expenses])

  const filtered = useMemo(
    () => (category === 'all' ? expenses : expenses.filter((e) => String(e?.category || 'General') === category)),
    [expenses, category]
  )

  const { byDay, undated, maxDay, monthTotal, weekTotals } = useMemo(() => {
    const days = {}
    const noDate = []
    const weeks = { 1: 0, 2: 0, 3: 0, 4: 0 }
    let total = 0
    filtered.forEach((e) => {
      const amount = toAmount(e?.amount)
      total += amount
      const p = parseIsoDate(e?.date)
      if (!p || p.year !== year || p.monthIndex !== monthIndex) {
        noDate.push(e)
        return
      }
      const key = e.date
      if (!days[key]) days[key] = { total: 0, items: [], categories: new Set() }
      days[key].total += amount
      days[key].items.push(e)
      days[key].categories.add(String(e.category || 'General'))
      weeks[getWeekOfMonth(key)] += amount
    })
    const max = Object.values(days).reduce((m, d) => Math.max(m, d.total), 0)
    return { byDay: days, undated: noDate, maxDay: max, monthTotal: round2(total), weekTotals: weeks }
  }, [filtered, year, monthIndex])

  const undatedTotal = useMemo(() => round2(undated.reduce((s, e) => s + toAmount(e.amount), 0)), [undated])

  const cells = useMemo(() => {
    const first = new Date(year, monthIndex, 1)
    const lead = (first.getDay() + 6) % 7
    const count = new Date(year, monthIndex + 1, 0).getDate()
    const list = Array.from({ length: lead }, (_, i) => ({ key: `blank-${i}` }))
    for (let d = 1; d <= count; d++) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      list.push({ key: iso, iso, day: d })
    }
    return list
  }, [year, monthIndex])

  const weekRanges = useMemo(() => getWeekRangesForMonth(monthIndex, year), [monthIndex, year])
  const selectedWeek = selection && selection !== UNDATED ? getWeekOfMonth(selection) : null

  const detailItems = useMemo(() => {
    if (selection === UNDATED) return undated
    if (selection) return byDay[selection]?.items || []
    return [...filtered].sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')))
  }, [selection, undated, byDay, filtered])
  const detailTotal = round2(detailItems.reduce((s, e) => s + toAmount(e.amount), 0))

  const detailBreakdown = useMemo(() => {
    if (category !== 'all') return []
    const totals = {}
    detailItems.forEach((e) => {
      const cat = String(e.category || 'General')
      totals[cat] = (totals[cat] || 0) + toAmount(e.amount)
    })
    return Object.entries(totals)
      .map(([name, total]) => ({ name, total: round2(total) }))
      .sort((a, b) => b.total - a.total)
  }, [detailItems, category])

  const detailTitle =
    selection === UNDATED
      ? 'Gastos sin fecha'
      : selection
        ? formatLongDate(selection)
        : `Todo ${month}`
  const detailSubtitle =
    selection && selection !== UNDATED ? getRelativeDayLabel(selection) : null

  const tap = () => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})

  const handleSelectDay = (iso) => {
    tap()
    setSelection((cur) => (cur === iso ? null : iso))
  }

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
        className="relative z-10 w-full max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overscroll-contain transition-colors"
      >
        <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto sm:hidden mt-3 mb-1 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Calendario de gastos
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {month} {year} · {fmt(monthTotal)}
                {category !== 'all' ? ` en ${category}` : ''}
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

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-6 space-y-4">
          {/* Filtro por categoría */}
          {categoryTotals.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-5 px-5 pb-0.5">
              {[{ name: 'all', total: null }, ...categoryTotals].map(({ name }) => {
                const active = category === name
                const color = name === 'all' ? null : getCategoryColor(name)
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      tap()
                      setCategory(name)
                    }}
                    className={`shrink-0 text-xs px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-primary text-white border-primary font-semibold'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-slate-700 font-medium'
                    }`}
                  >
                    {color && <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : color.dot}`} />}
                    {name === 'all' ? 'Todas' : name}
                  </button>
                )
              })}
            </div>
          )}

          {/* Cuadrícula del mes */}
          <div>
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((d) => (
                <div key={d} className="text-center text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                if (!cell.iso) return <div key={cell.key} />
                const info = byDay[cell.iso]
                const total = info ? round2(info.total) : 0
                const isSelected = selection === cell.iso
                const isToday = cell.iso === todayInMonth
                const dots = info && category === 'all' ? Array.from(info.categories).slice(0, 3) : []
                return (
                  <motion.button
                    key={cell.key}
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => handleSelectDay(cell.iso)}
                    aria-label={`${formatLongDate(cell.iso)}: ${fmt(total)}`}
                    className={`relative aspect-square min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${heatClass(
                      maxDay > 0 ? total / maxDay : 0
                    )} ${isSelected ? 'ring-2 ring-primary ring-offset-1 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                  >
                    <span
                      className={`text-[11px] leading-none font-semibold ${
                        isToday ? 'text-primary font-extrabold' : ''
                      }`}
                    >
                      {cell.day}
                    </span>
                    {total > 0 && (
                      <span className="text-[9.5px] leading-none font-bold tabular-nums">{fmtCompact(total)}</span>
                    )}
                    {dots.length > 0 && (
                      <span className="absolute bottom-1 flex gap-0.5">
                        {dots.map((c) => (
                          <span key={c} className={`w-1 h-1 rounded-full ${getCategoryColor(c).dot}`} />
                        ))}
                      </span>
                    )}
                    {isToday && !total && <span className="w-1 h-1 rounded-full bg-primary" />}
                  </motion.button>
                )
              })}
            </div>
          </div>

          {/* Totales por semana del presupuesto semanal */}
          <div className="grid grid-cols-4 gap-1.5">
            {weekRanges.map((wr) => (
              <div
                key={wr.week}
                className={`rounded-xl px-2 py-1.5 border text-center transition-colors ${
                  selectedWeek === wr.week
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/70'
                    : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200/70 dark:border-slate-800'
                }`}
              >
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Sem {wr.week}</p>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {fmtCompact(round2(weekTotals[wr.week] || 0))}
                </p>
              </div>
            ))}
          </div>

          {/* Gastos sin fecha (registros antiguos u hojas sin columna Fecha) */}
          {undated.length > 0 && (
            <button
              type="button"
              onClick={() => {
                tap()
                setSelection((cur) => (cur === UNDATED ? null : UNDATED))
              }}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                selection === UNDATED
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70'
                  : 'bg-amber-50/50 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <CalendarX2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-amber-950 dark:text-amber-100">
                    {undated.length} {undated.length === 1 ? 'gasto sin fecha' : 'gastos sin fecha'}
                  </span>
                  <span className="block text-[11px] text-amber-800/90 dark:text-amber-200/80">
                    Edítalos para asignarles un día
                  </span>
                </span>
              </span>
              <span className="text-sm font-bold text-amber-900 dark:text-amber-100 tabular-nums shrink-0">
                {fmt(undatedTotal)}
              </span>
            </button>
          )}

          {/* Detalle del día / sin fecha / mes */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${selection || 'month'}-${category}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-2.5"
            >
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{detailTitle}</p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {detailSubtitle ? `${detailSubtitle} · ` : ''}
                    {detailItems.length} {detailItems.length === 1 ? 'gasto' : 'gastos'}
                  </p>
                </div>
                <p className="text-base font-bold text-rose-600 dark:text-rose-300 tabular-nums shrink-0">
                  {fmt(detailTotal)}
                </p>
              </div>

              {detailBreakdown.length > 1 && (
                <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                  {detailBreakdown.slice(0, 6).map((row) => {
                    const color = getCategoryColor(row.name)
                    const pct = detailTotal > 0 ? Math.max(4, Math.round((row.total / detailTotal) * 100)) : 0
                    return (
                      <div key={row.name}>
                        <div className="flex items-center justify-between text-[11px] mb-0.5">
                          <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200 truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${color.dot}`} />
                            <span className="truncate">{row.name}</span>
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0 ml-2">
                            {fmt(row.total)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded-full ${color.dot}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {detailItems.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Sin gastos este día</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Toca otro día del calendario</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {detailItems.map((exp, i) => {
                    const color = getCategoryColor(exp.category)
                    return (
                      <button
                        key={`${exp.row ?? i}-${i}`}
                        type="button"
                        onClick={() => {
                          tap()
                          onEditExpense?.(exp)
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-left transition-colors cursor-pointer group"
                      >
                        <span
                          className={`w-9 h-9 rounded-xl ${color.bg} ${color.text} border ${color.border} flex items-center justify-center font-bold text-xs shrink-0`}
                        >
                          {String(exp.category || '?').charAt(0).toUpperCase()}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {exp.category}
                          </span>
                          {!selection && exp.date && (
                            <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                              {getRelativeDayLabel(exp.date) || formatLongDate(exp.date)}
                            </span>
                          )}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {fmt(toAmount(exp.amount))}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-slate-500 shrink-0" />
                      </button>
                    )
                  })}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  )
}
