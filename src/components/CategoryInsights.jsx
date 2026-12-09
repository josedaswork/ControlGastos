import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Tags, TrendingUp, CalendarDays, ChevronDown, ChevronUp, Info } from 'lucide-react'
import { motion } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Cell,
  CartesianGrid,
  LabelList,
} from 'recharts'
import { toast } from 'sonner'
import { fmt } from '@/lib/utils'
import { useTheme } from '@/lib/theme'
import { getCategoryColor } from '@/lib/categoryColors'
import { getVariableExpensesHistory, refreshVariableExpensesHistory } from '@/lib/sheetsApi'
import {
  buildCategoryStats,
  getMonthRanking,
  describeHabitualDays,
  STATS_MONTHS,
  STATS_SHORT_MONTHS,
  WEEKDAY_SHORT_LABELS,
  WEEKDAY_LABELS,
} from '@/lib/categoryStats'

const AUTO_REFRESH_MS = 6 * 60 * 60 * 1000
const RANKING_PREVIEW = 6

const tap = () => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})

function ChartTooltip({ active, payload, label, valueLabel = 'Gastado', formatter = fmt }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl border border-slate-700/80 text-xs">
      <p className="font-bold text-slate-200 mb-0.5">{payload[0]?.payload?.fullLabel || label}</p>
      <p className="font-mono font-semibold">
        {valueLabel}: {formatter(payload[0].value)}
      </p>
      {payload[0]?.payload?.extra && <p className="text-[10px] text-slate-400 mt-0.5">{payload[0].payload.extra}</p>}
    </div>
  )
}

export default function CategoryInsights({ currentMonthIndex = new Date().getMonth() }) {
  const { isDark } = useTheme()
  const [history, setHistory] = useState(() => getVariableExpensesHistory())
  const [refreshing, setRefreshing] = useState(false)
  const [rankingMonth, setRankingMonth] = useState(null) // null = media mensual
  const [showAllRanking, setShowAllRanking] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const detailRef = useRef(null)

  const stats = useMemo(() => buildCategoryStats(history.months), [history])
  const category = useMemo(
    () => stats.categories.find((c) => c.name === selectedCategory) || stats.categories[0] || null,
    [stats, selectedCategory]
  )
  const ranking = useMemo(() => getMonthRanking(stats, rankingMonth), [stats, rankingMonth])
  const rankingTotal = rankingMonth === null
    ? (stats.activeMonths > 0 ? stats.grandTotal / stats.activeMonths : 0)
    : stats.monthTotals[rankingMonth] || 0

  // Por defecto, mostrar el mes en curso si tiene datos
  useEffect(() => {
    if (rankingMonth === null && stats.monthTotals[currentMonthIndex] > 0) setRankingMonth(currentMonthIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.activeMonths])

  const handleRefresh = async (silent = false) => {
    setRefreshing(true)
    try {
      const fresh = await refreshVariableExpensesHistory()
      setHistory(fresh)
      if (!silent) toast.success('Gastos de los 12 meses actualizados desde Google Sheets')
    } catch (err) {
      if (!silent) toast.error('No se pudieron descargar los meses: ' + (err?.message || 'Error de red'))
    } finally {
      setRefreshing(false)
    }
  }

  // Descarga automática en segundo plano si nunca se ha hecho o está desactualizada
  useEffect(() => {
    if (!history.lastFullSync || Date.now() - history.lastFullSync > AUTO_REFRESH_MS) handleRefresh(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const axisColor = isDark ? '#64748b' : '#94a3b8'
  const gridColor = isDark ? '#1e293b' : '#f1f5f9'

  const activeMonthChips = stats.activeMonthIdx

  const monthlyChartData = useMemo(() => {
    if (!category) return []
    return stats.activeMonthIdx.map((i) => ({
      label: STATS_SHORT_MONTHS[i],
      fullLabel: STATS_MONTHS[i],
      value: category.byMonth[i],
      extra: `${category.countByMonth[i]} ${category.countByMonth[i] === 1 ? 'gasto' : 'gastos'}`,
    }))
  }, [category, stats.activeMonthIdx])

  const weekdayChartData = useMemo(() => {
    if (!category) return []
    return WEEKDAY_SHORT_LABELS.map((l, i) => ({
      label: l,
      fullLabel: WEEKDAY_LABELS[i],
      value: category.weekdayCount[i],
      extra: fmt(category.weekdayAmount[i]),
    }))
  }, [category])

  const selectCategory = (name, scroll = false) => {
    tap()
    setSelectedCategory(name)
    if (scroll) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
  }

  const color = category ? getCategoryColor(category.name) : null
  const habitual = describeHabitualDays(category)
  const visibleRanking = showAllRanking ? ranking : ranking.slice(0, RANKING_PREVIEW)

  if (stats.categories.length === 0) {
    return (
      <div className="py-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
          <Tags className="w-5 h-5" />
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {refreshing ? 'Descargando los gastos de los 12 meses…' : 'Aún no hay gastos variables para analizar'}
        </p>
        {!refreshing && (
          <button
            type="button"
            onClick={() => handleRefresh(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-primary bg-primary/10 dark:bg-primary/20 hover:bg-primary/20 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar desde Excel
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          {stats.categories.length} categorías · {stats.activeMonths} {stats.activeMonths === 1 ? 'mes' : 'meses'} con gastos ·{' '}
          <strong className="text-slate-700 dark:text-slate-200 tabular-nums">{fmt(stats.grandTotal)}</strong>
        </p>
        <button
          type="button"
          onClick={() => {
            tap()
            handleRefresh(false)
          }}
          disabled={refreshing}
          className="shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Download className={`w-3.5 h-3.5 ${refreshing ? 'animate-bounce text-primary' : 'text-slate-500 dark:text-slate-400'}`} />
          <span>{refreshing ? 'Actualizando…' : 'Actualizar meses'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* 1. Gasto por categoría en el mes */}
        <section className="bg-white dark:bg-slate-950/60 rounded-2xl p-3.5 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Tags className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Gasto por categoría</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {rankingMonth === null ? 'Media mensual' : STATS_MONTHS[rankingMonth]} ·{' '}
                <strong className="tabular-nums">{fmt(rankingTotal)}</strong>
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-3.5 px-3.5 pb-0.5">
            {[null, ...activeMonthChips].map((m) => {
              const active = rankingMonth === m
              return (
                <button
                  key={m === null ? 'avg' : m}
                  type="button"
                  onClick={() => {
                    tap()
                    setRankingMonth(m)
                  }}
                  className={`shrink-0 text-xs px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-white border-primary font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-slate-700 font-medium'
                  }`}
                >
                  {m === null ? 'Media/mes' : STATS_SHORT_MONTHS[m]}
                </button>
              )
            })}
          </div>

          <div className="space-y-2.5">
            {visibleRanking.map((row) => {
              const c = getCategoryColor(row.name)
              const pct = Math.round(row.share * 100)
              return (
                <button
                  key={row.name}
                  type="button"
                  onClick={() => selectCategory(row.name, true)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="flex items-center gap-1.5 min-w-0 font-semibold text-slate-700 dark:text-slate-200">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${c.dot}`} />
                      <span className="truncate group-hover:text-primary transition-colors">{row.name}</span>
                    </span>
                    <span className="shrink-0 flex items-baseline gap-1.5">
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">{pct}%</span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">{fmt(row.amount)}</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${Math.max(3, pct)}%` }}
                      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                      className={`h-full rounded-full ${c.dot}`}
                    />
                  </div>
                </button>
              )
            })}
            {ranking.length === 0 && (
              <p className="text-xs text-slate-400 dark:text-slate-500 text-center py-3">Sin gastos este mes</p>
            )}
          </div>

          {ranking.length > RANKING_PREVIEW && (
            <button
              type="button"
              onClick={() => {
                tap()
                setShowAllRanking((v) => !v)
              }}
              className="w-full flex items-center justify-center gap-1 text-xs font-semibold text-primary py-1.5 rounded-lg hover:bg-primary/5 transition-colors cursor-pointer"
            >
              {showAllRanking ? (
                <>
                  Ver menos <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Ver las {ranking.length} categorías <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </section>

        {/* 2. Evolución mensual de una categoría */}
        {category && (
          <section
            ref={detailRef}
            className="bg-white dark:bg-slate-950/60 rounded-2xl p-3.5 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 scroll-mt-3"
          >
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">Evolución por mes</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Elige una categoría</p>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-3.5 px-3.5 pb-0.5">
              {stats.categories.map((c) => {
                const active = c.name === category.name
                const cc = getCategoryColor(c.name)
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => selectCategory(c.name)}
                    className={`shrink-0 text-xs px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-primary text-white border-primary font-semibold'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-slate-700 font-medium'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : cc.dot}`} />
                    {c.name}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                ['Total', fmt(category.total)],
                ['Media/mes', fmt(category.avgPerMonth)],
                ['Nº gastos', String(category.count)],
                ['Ticket medio', fmt(category.avgTicket)],
              ].map(([label, value]) => (
                <div key={label} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">{value}</p>
                </div>
              ))}
            </div>

            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={gridColor} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: axisColor }} axisLine={false} tickLine={false} width={42} />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(148,163,184,0.12)' }}
                    content={<ChartTooltip />}
                  />
                  {category.avgPerMonth > 0 && (
                    <ReferenceLine
                      y={category.avgPerMonth}
                      stroke={axisColor}
                      strokeDasharray="4 4"
                      label={{ value: 'media', position: 'insideTopRight', fontSize: 9, fill: axisColor }}
                    />
                  )}
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={34}>
                    {monthlyChartData.map((d) => (
                      <Cell key={d.label} fill={color.hex} fillOpacity={d.value > 0 ? 1 : 0.25} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* 3. Días habituales */}
        {category && (
          <section className="bg-white dark:bg-slate-950/60 rounded-2xl p-3.5 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 lg:col-span-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  ¿Qué días gastas en {category.name}?
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {category.datedCount > 0
                    ? `Según ${category.datedCount} de ${category.count} gastos con fecha`
                    : 'Necesita gastos con fecha'}
                </p>
              </div>
            </div>

            {category.datedCount === 0 ? (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <p>
                  Los gastos de esta categoría aún no tienen fecha. Al añadir o editar un gasto, elige el día y aquí verás en qué días de la semana y del mes sueles gastar.
                </p>
              </div>
            ) : (
              <>
                {habitual && (
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50">
                    Sueles gastar en <strong>{category.name}</strong> {habitual}.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                  <div className="h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weekdayChartData} margin={{ top: 16, right: 4, left: 4, bottom: 0 }}>
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor, fontWeight: 600 }} axisLine={false} tickLine={false} />
                        <YAxis hide allowDecimals={false} />
                        <Tooltip
                          cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(148,163,184,0.12)' }}
                          content={<ChartTooltip valueLabel="Veces" formatter={(v) => String(v)} />}
                        />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={30}>
                          <LabelList
                            dataKey="value"
                            position="top"
                            formatter={(v) => (v > 0 ? v : '')}
                            style={{ fontSize: 10, fontWeight: 700, fill: axisColor }}
                          />
                          {weekdayChartData.map((d, i) => (
                            <Cell key={d.label} fill={color.hex} fillOpacity={category.topWeekdays.includes(i) ? 1 : 0.4} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-2 gap-1.5 sm:w-48">
                    {category.weekAmount.map((amt, i) => {
                      const top = category.topWeeks.includes(i + 1)
                      return (
                        <div
                          key={i}
                          className={`rounded-xl px-2 py-1.5 border text-center ${
                            top
                              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70'
                              : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200/70 dark:border-slate-800'
                          }`}
                        >
                          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Sem {i + 1}</p>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">{fmt(amt)}</p>
                          <p className="text-[9px] text-slate-400 dark:text-slate-500">
                            {category.weekCount[i]} {category.weekCount[i] === 1 ? 'vez' : 'veces'}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
