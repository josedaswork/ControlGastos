# Roadmap: Fechas por gasto, Calendario por categoría y Presupuesto semanal exacto

Requisito guardado a petición del usuario para una futura implementación.

## 1. Fecha en cada gasto variable
- Añadir un campo `date` (`YYYY-MM-DD`, por defecto hoy o dentro del mes seleccionado) al crear y editar un gasto (`AddExpenseModal.jsx`, `EditExpenseModal.jsx`).
- Mostrar la fecha (día/mes o agrupación por día) en el listado de gastos (`ExpenseList.jsx`).
- **Persistencia y sincronización (`sheetsApi.js` + `Files/google-apps-script.js`)**:
  - Definir si la fecha se guarda en Google Sheets (columna auxiliar junto a la fila del gasto o nota de celda para no romper fórmulas existentes) además del caché local y la cola de push offline (`addExpense`, `updateExpense`, `pushBatchChanges`).

## 2. Vista de Calendario de gastos por categoría
- Incorporar una vista/modal de calendario mensual donde cada día muestre el total gastado y permita filtrar o desglosar por **categoría** (cuánto se gastó cada día según qué categoría).
- Al pulsar un día del calendario, ver el detalle de los gastos realizados en esa fecha.

## 3. Cálculo semanal exacto en el Presupuesto Semanal
- Conectar `src/lib/weeklyBudget.js` con la fecha (`date`) de cada gasto:
  - Asignar cada gasto a su semana real del mes (`1–7`, `8–14`, `15–21`, `22–fin de mes`) según su día.
  - Hacer que cada gasto vaya restando directamente del presupuesto de la semana a la que pertenece (reemplazando la estimación actual por snapshot `startSpent`), incluso si se registran o editan gastos de días/semanas anteriores.
