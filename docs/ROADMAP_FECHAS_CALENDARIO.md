# Roadmap: Fechas por gasto, Calendario por categoría y Presupuesto semanal exacto

> Nota: en la rama `main-cleaner` el Presupuesto semanal fue eliminado; las secciones que lo mencionan son solo histórico.

Estado: **implementado**. La fecha es siempre opcional: los gastos sin fecha (registros antiguos u hojas sin columna "Fecha") siguen funcionando como antes.

## 1. Fecha en cada gasto variable ✅
- Campo `date` (`YYYY-MM-DD`) en `AddExpenseModal.jsx` (por defecto hoy, o el día 1 si se ve otro mes) y `EditExpenseModal.jsx` (con opción "Quitar"), mediante `ExpenseDateField.jsx`: selector nativo del sistema, flechas día anterior/siguiente y acceso rápido "Hoy", limitado al mes seleccionado.
- `ExpenseList.jsx` muestra la fecha ("Hoy", "Ayer", "Lun 15 ene"); sin fecha mantiene "Toca para editar".
- Utilidades en `src/lib/expenseDates.js` (año asumido = año en curso, porque la app trabaja con nombres de mes).
- **Hoja:** columna auxiliar a la derecha del importe (`variable.amtCol + 1`): **L** en la estructura nueva (Mar–Dic 2026 y los 12 meses de 2027) y **K** en Enero/Febrero 2026. Ninguna fórmula ni hoja de control la lee. `Files/crear-version-anual.gs` crea la cabecera `Fecha` en `L12` con validación de fecha.
- **Backend (v4.2.0):** `getDateColumn` solo activa la fecha si la cabecera de la fila 12 es "Fecha". `getMonthData` devuelve `expense.date` opcional y `hasDateColumn`; `addExpense`/`updateExpense` aceptan `date` (`undefined` = no tocar, `null`/`''` = vaciar, inválida = se ignora sin fallar); `deleteExpense` la limpia. Capacidad `expenseDates` en el ping.
- **App (`sheetsApi.js`):** `stageAddExpense`/`stageUpdateExpense` guardan la fecha en caché y en el payload de Push; `reapplyPendingTasksOnMonth` la conserva al descargar con cambios pendientes.
- **Hojas sin columna Fecha:** al confirmar un Push (`applyPushResultsToQueue`) la fecha se recuerda en local por fila real + categoría (`expense_dates_v1`, separado por URL del script) y `attachRememberedDates` la vuelve a aplicar al descargar. Si la fila cambia de categoría en la hoja, la fecha recordada se descarta. Con columna Fecha, manda la hoja.

## 2. Vista de Calendario de gastos por categoría ✅
- `ExpenseCalendarModal.jsx` (botón "Calendario" en la cabecera de Gastos Variables): cuadrícula del mes con intensidad de color según lo gastado, importe por día y puntos de categoría; filtro por categoría; totales por semana; detalle del día con desglose por categoría y acceso a editar cada gasto; bloque "Sin fecha" para los gastos sin día asignado.

## 3. Cálculo semanal exacto en el Presupuesto Semanal ✅
- `evaluateWeeklyBudgetState(..., { expenses })`: cada gasto fechado del mes suma a su semana real (`1–7`, `8–14`, `15–21`, `22–fin`), aunque se registre o edite después. La instantánea `startSpent` solo mide ya los gastos **sin fecha** (estimación anterior).
- Estado `tracking`: `exact` (todos con fecha), `mixed` o `estimated` (sin fechas → comportamiento idéntico al anterior). `weekSpent` da el gasto por semana para el desglose de `WeeklyBudgetModal.jsx`.
- Tests en `tests/weeklyBudget.test.mjs` (`node --test tests/weeklyBudget.test.mjs`).

## 4. Análisis por categoría (Balance → "Por categoría") ✅
- `ChartsModal.jsx` tiene un selector "Balance" / "Por categoría"; la vista de balance no cambia.
- `CategoryInsights.jsx`: gasto por categoría de cada mes (o media mensual) con porcentaje, evolución mensual de una categoría (gráfica con línea de media, total, media/mes, nº de gastos y ticket medio) y "¿Qué días gastas…?" (días de la semana, semanas del mes y una frase resumen; solo con gastos fechados).
- Cálculos en `src/lib/categoryStats.js` (tests en `tests/categoryStats.test.mjs`).
- Datos: `getVariableExpensesHistory()` combina la caché de cada mes (con cambios locales sin Push) y la última descarga completa; `refreshVariableExpensesHistory()` usa la acción `getVariableExpensesByMonth` del backend (v4.2, 1 llamada) y, con scripts antiguos, pide los meses con `getExpenses`. Se descarga sola en segundo plano si no se ha hecho en 6 h.
- **Presupuesto fijo + "Recalcular" (modo automático):** el importe semanal se fija al activarlo y ya no cambia con cada gasto ni al empezar semana. La tarjeta muestra `presupuesto − gastado`. Con exceso, "Recalcular" cierra la semana en lo gastado y reparte el restante del mes entre las semanas siguientes; si no hay exceso (p. ej. semana nueva con sobrante), rehace el importe incluyendo la semana actual (`recalculateWeeklyBudget`, estado `recalcAvailable` / `recalcWeekly` / `recalcScope` / `nextWeeksBudget`).
