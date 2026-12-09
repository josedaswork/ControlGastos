/**
 * ============================================================
 *  Crear versión anual (2027) del Control de Gastos
 * ============================================================
 *
 *  Crea una COPIA del spreadsheet actual (el original no se toca) y la deja
 *  lista para el nuevo año:
 *    - Los 12 meses con la estructura de Marzo–Diciembre (casilla en G,
 *      gastos variables en I:K). Enero y Febrero se regeneran desde Marzo.
 *    - Nueva columna L "Fecha" en Gastos Variables (libre: ninguna fórmula
 *      ni hoja de control la referencia).
 *    - Datos vaciados (ingresos, gastos variables, ahorro del mes, FINALIZADO,
 *      gasto de ahorro), gastos fijos copiados de Diciembre como plantilla
 *      con todas las casillas en FALSO, y objetivo anual ('Plan de Ahorro'!C5)
 *      conservado. Títulos "2026" -> "2027" y configuración regional es_ES.
 *    - Fórmulas escritas con el separador que acepte la hoja (',' o ';').
 *    - Fórmulas de 'Panel de control', 'Plan de Ahorro', 'Data gráficos',
 *      'SumaDatos' y bloque Resumen de cada mes reescritas con un patrón único
 *      (corrige: Panel H11 -> $E$106, SumaDatos saltando Marzo!E13,
 *      Resumen sumando la columna de casillas y leyendo siempre el ahorro de Enero).
 *
 *  USO:
 *    1. En el Google Sheet 2026: Extensiones → Apps Script.
 *    2. Archivo "+" → Script → pega este fichero (junto al backend existente).
 *    3. Selecciona la función `crearVersion2027` y pulsa Ejecutar.
 *    4. La URL de la copia aparece en el registro de ejecución.
 *    5. En la copia: Extensiones → Apps Script → Implementar → Nueva
 *       implementación y usa esa URL /exec en la app.
 *
 *  ¿YA GENERASTE LA COPIA Y SALE #ERROR!? Abre el Apps Script de la hoja 2027
 *  (la copia incluye este fichero) y ejecuta `repararVersion2027`. No borra datos.
 * ============================================================
 */

var CVA_MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
var CVA_TEMPLATE_MONTH = 'Marzo';
var CVA_FIXED_TEMPLATE_MONTH = 'Diciembre';
var CVA_FIXED_RANGE = 'E13:G32';
var CVA_DATE_COL = 12; // L

var CVA_LOCALE = 'es_ES';

function crearVersion2027() {
  return crearVersionAnual(2027);
}

/**
 * Arregla una copia ya generada (ejecutar desde el Apps Script de la hoja 2027):
 * reescribe fórmulas con el separador correcto, desmarca casillas, ajusta la
 * columna Fecha y cambia el año en los títulos. No borra datos.
 */
function repararVersion2027() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  for (var i = 0; i < CVA_MONTHS.length; i++) {
    var sheet = ss.getSheetByName(CVA_MONTHS[i]);
    if (!sheet || !cva_isNewLayout_(sheet)) throw new Error('La hoja ' + CVA_MONTHS[i] + ' no tiene la estructura unificada');
  }
  cva_finalize_(ss, 2027);
  Logger.log('Versión reparada: ' + ss.getUrl());
  return ss.getUrl();
}

function crearVersionAnual(year) {
  var src = SpreadsheetApp.getActiveSpreadsheet();
  var srcName = src.getName();
  var newName = /20\d\d/.test(srcName)
    ? srcName.replace(/20\d\d/, String(year))
    : 'Control Dinero ' + year;

  var ss = src.copy(newName);

  cva_assertStructure_(ss);
  var replacedOld = cva_rebuildLegacyMonths_(ss);
  cva_resetMonths_(ss);
  cva_resetSavingsSpent_(ss);
  cva_finalize_(ss, year);
  for (var i = 0; i < replacedOld.length; i++) ss.deleteSheet(replacedOld[i]);

  SpreadsheetApp.flush();
  Logger.log('Versión ' + year + ' creada: ' + ss.getUrl());
  return ss.getUrl();
}

/** Pasos comunes a crear y reparar (idempotentes). */
function cva_finalize_(ss, year) {
  if (ss.getSpreadsheetLocale() !== CVA_LOCALE) ss.setSpreadsheetLocale(CVA_LOCALE);
  SpreadsheetApp.flush();

  var failed = cva_applyFormulaPlan_(ss, cva_buildFormulaPlan_());
  for (var i = 0; i < CVA_MONTHS.length; i++) {
    var sheet = ss.getSheetByName(CVA_MONTHS[i]);
    cva_uncheckAll_(sheet);
    cva_addDateColumn_(sheet, sheet.getMaxRows() - 12);
  }
  cva_replaceYearInTitles_(ss, year);

  if (failed.length) Logger.log('Fórmulas con error tras reintentar: ' + failed.join(', '));
}

/* ---------------- Año y casillas ---------------- */

function cva_replaceYearInTitles_(ss, year) {
  var prev = String(year - 1);
  ['Panel de control', 'Plan de Ahorro', 'SumaDatos'].forEach(function(name) {
    var sheet = ss.getSheetByName(name);
    if (sheet) sheet.getRange('B2').createTextFinder(prev).replaceAllWith(String(year));
  });
}

/** Pone a FALSO todas las casillas marcadas (G y las sueltas de F bajo los fijos). */
function cva_uncheckAll_(sheet) {
  var rows = sheet.getMaxRows() - 12;
  var g = sheet.getRange(13, 7, rows, 1);
  cva_uncheckRange_(g);
  var fRows = sheet.getMaxRows() - 32;
  if (fRows > 0) cva_uncheckRange_(sheet.getRange(33, 6, fRows, 1));
}

function cva_uncheckRange_(range) {
  var values = range.getValues();
  var formulas = range.getFormulas();
  var changed = false;
  for (var r = 0; r < values.length; r++) {
    if (values[r][0] === true && !formulas[r][0]) {
      range.getCell(r + 1, 1).setValue(false);
      changed = true;
    }
  }
  return changed;
}

/* ---------------- Estructura ---------------- */

function cva_isNewLayout_(sheet) {
  return cva_norm_(sheet.getRange('K12').getValue()) === 'cantidad';
}

function cva_norm_(v) {
  return String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function cva_assertStructure_(ss) {
  var required = CVA_MONTHS.concat(['Panel de control', 'Plan de Ahorro', 'Data gráficos', 'SumaDatos']);
  for (var i = 0; i < required.length; i++) {
    if (!ss.getSheetByName(required[i])) throw new Error('Falta la hoja: ' + required[i]);
  }
  if (!cva_isNewLayout_(ss.getSheetByName(CVA_TEMPLATE_MONTH))) {
    throw new Error('La hoja ' + CVA_TEMPLATE_MONTH + ' no tiene la estructura esperada (K12 = "Cantidad")');
  }
}

/**
 * Sustituye los meses con la estructura antigua (Enero/Febrero) por copias de
 * Marzo. Las hojas antiguas se renombran y se devuelven para borrarlas al final,
 * cuando ya ninguna fórmula apunta a ellas.
 */
function cva_rebuildLegacyMonths_(ss) {
  var template = ss.getSheetByName(CVA_TEMPLATE_MONTH);
  var old = [];
  for (var i = 0; i < CVA_MONTHS.length; i++) {
    var name = CVA_MONTHS[i];
    var sheet = ss.getSheetByName(name);
    if (cva_isNewLayout_(sheet)) continue;

    var index = sheet.getIndex();
    var wasHidden = sheet.isSheetHidden();
    sheet.setName(name + ' (antiguo)');
    var copy = template.copyTo(ss);
    copy.setName(name);
    ss.setActiveSheet(copy);
    ss.moveActiveSheet(index);
    if (wasHidden) copy.hideSheet();
    cva_repointCharts_(copy);
    old.push(sheet);
  }
  return old;
}

/** Los gráficos copiados pueden seguir apuntando a la hoja plantilla. */
function cva_repointCharts_(sheet) {
  var charts = sheet.getCharts();
  for (var c = 0; c < charts.length; c++) {
    var ranges = charts[c].getRanges();
    var needsFix = ranges.some(function(r) {
      return r.getSheet().getSheetId() !== sheet.getSheetId() && CVA_MONTHS.indexOf(r.getSheet().getName()) !== -1;
    });
    if (!needsFix) continue;
    var builder = charts[c].modify().clearRanges();
    ranges.forEach(function(r) {
      var isOtherMonth = r.getSheet().getSheetId() !== sheet.getSheetId() && CVA_MONTHS.indexOf(r.getSheet().getName()) !== -1;
      builder.addRange(isOtherMonth ? sheet.getRange(r.getA1Notation()) : r);
    });
    sheet.updateChart(builder.build());
  }
}

/* ---------------- Fórmulas ---------------- */

function cva_colLetter_(n) {
  var s = '';
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Plan completo de fórmulas para la estructura unificada:
 *   C10 ingresos, G10 gastos fijos (=SUM(F)), K10 gastos variables, P5 gasto total.
 * Devuelve [{ sheet, a1, formula }] (formula '' = vaciar celda).
 */
function cva_buildFormulaPlan_() {
  var plan = [];
  var PLAN = "'Plan de Ahorro'";
  var PANEL = "'Panel de control'";

  for (var i = 0; i < CVA_MONTHS.length; i++) {
    var m = CVA_MONTHS[i];
    var planCol = cva_colLetter_(3 + i);  // C..N en 'Plan de Ahorro'
    var panelCol = cva_colLetter_(4 + i * 2); // D,F,H..Z en 'Panel de control'

    // Hoja del mes
    plan.push({ sheet: m, a1: 'C10', formula: '=SUM(C13:C993)' });
    plan.push({ sheet: m, a1: 'G10', formula: '=SUM(F13:F993)' });
    plan.push({ sheet: m, a1: 'K10', formula: '=SUM(K13:K993)' });
    plan.push({ sheet: m, a1: 'I4', formula: '=' + PLAN + '!' + planCol + '11' });
    plan.push({ sheet: m, a1: 'J6', formula: '=C10-I3-G10-K10' });
    plan.push({ sheet: m, a1: 'P5', formula: '=SUM(G10+K10)' });
    plan.push({ sheet: m, a1: 'P6', formula: i === 0 ? '' : '=' + CVA_MONTHS[i - 1] + '!P5' });
    plan.push({ sheet: m, a1: 'P7', formula: '=IF(N(P6)=0,"",(P6-P5)/P6)' });
    plan.push({ sheet: m, a1: 'O65', formula: '=SUM($C$13:$C$995)' });
    plan.push({ sheet: m, a1: 'O66', formula: '=$O$65-$O$67' });
    plan.push({ sheet: m, a1: 'O67', formula: '=SUM(F13:F995)' });
    plan.push({ sheet: m, a1: 'S65', formula: '=SUM($C$13:$C$995)' });
    plan.push({ sheet: m, a1: 'S66', formula: '=S65-S67' });
    plan.push({ sheet: m, a1: 'S67', formula: '=SUM($K$13:$K$995)' });
    plan.push({ sheet: m, a1: 'V65', formula: '=SUM(C13:C995)' });
    plan.push({ sheet: m, a1: 'V66', formula: '=V65-V67' });
    plan.push({ sheet: m, a1: 'V67', formula: '=SUM(F13:F995)+SUM(K13:K995)' });
    plan.push({ sheet: m, a1: 'Y65', formula: '=SUM(C13:C995)' });
    plan.push({ sheet: m, a1: 'Y66', formula: '=Y65-Y67' });
    plan.push({ sheet: m, a1: 'Y67', formula: '=' + PLAN + '!' + planCol + '10' });

    // Plan de Ahorro
    plan.push({ sheet: 'Plan de Ahorro', a1: planCol + '10', formula: '=' + m + '!$C$10-' + m + '!$G$10-' + m + '!$K$10' });
    plan.push({ sheet: 'Plan de Ahorro', a1: planCol + '11', formula: '=$C$5/12' });

    // Panel de control
    plan.push({ sheet: 'Panel de control', a1: panelCol + '7', formula: '=IF(' + m + '!$C$10=0,"",(SUM(' + m + '!$C$13:$C$995)))' });
    plan.push({ sheet: 'Panel de control', a1: panelCol + '8', formula: '=IF(' + m + '!$P$5=0,"",' + m + '!$P$5)' });
    plan.push({ sheet: 'Panel de control', a1: panelCol + '10', formula: '=IF(' + PLAN + '!$' + planCol + '$10=0,"",' + PLAN + '!$' + planCol + '$10)' });
    plan.push({ sheet: 'Panel de control', a1: panelCol + '11', formula: '=IF(' + PLAN + '!$' + planCol + '$16=0,"",' + PLAN + '!$' + planCol + '$16)' });
    plan.push({ sheet: 'Panel de control', a1: panelCol + '13', formula: '=IF(' + m + '!$C$10=0,"",(' + m + '!$G$10/' + m + '!$C$10))' });
    plan.push({ sheet: 'Panel de control', a1: panelCol + '14', formula: '=IF(' + m + '!$C$10=0,"",(' + m + '!$K$10/' + m + '!$C$10))' });

    // Data gráficos (filas 4..15)
    var gRow = 4 + i;
    plan.push({ sheet: 'Data gráficos', a1: 'C' + gRow, formula: '=' + PANEL + '!' + panelCol + '$7' });
    plan.push({ sheet: 'Data gráficos', a1: 'D' + gRow, formula: '=' + m + '!$G$10' });
    plan.push({ sheet: 'Data gráficos', a1: 'E' + gRow, formula: '=' + m + '!$K$10' });
    plan.push({ sheet: 'Data gráficos', a1: 'F' + gRow, formula: '=' + PANEL + '!' + panelCol + '$8' });
  }

  // SumaDatos: los fijos se limitan a E13:F32 porque más abajo hay casillas
  // sueltas (TRUE/FALSE) que harían que QUERY trate la columna como booleana.
  var query = function(range, sumCol) {
    var parts = CVA_MONTHS.map(function(m) { return m + '!' + range; });
    return '=IFERROR(QUERY({' + parts.join(';') + '}, "select Col1, sum(Col' + sumCol +
      ') where Col1 is not null group by Col1 order by sum(Col' + sumCol + ') desc", 0),"")';
  };
  plan.push({ sheet: 'SumaDatos', a1: 'B8', formula: query('B13:C', 2) });
  plan.push({ sheet: 'SumaDatos', a1: 'E8', formula: query('E13:F32', 2) });
  plan.push({ sheet: 'SumaDatos', a1: 'H8', formula: query('I13:K', 3) });

  return plan;
}

/** Cambia las comas separadoras de argumentos (fuera de comillas) por ';'. */
function cva_toSemicolonSyntax_(formula) {
  var out = '';
  var inQuotes = false;
  for (var i = 0; i < formula.length; i++) {
    var ch = formula.charAt(i);
    if (ch === '"') inQuotes = !inQuotes;
    out += (ch === ',' && !inQuotes) ? ';' : ch;
  }
  return out;
}

/** Comprueba qué separador acepta la hoja (depende de la configuración regional). */
function cva_detectSemicolon_(ss) {
  var probe = ss.insertSheet('__cva_probe__');
  try {
    var cell = probe.getRange('A1');
    cell.setFormula('=IF(1=1,1,0)');
    SpreadsheetApp.flush();
    if (cell.getValue() === 1) return false;
    cell.setFormula('=IF(1=1;1;0)');
    SpreadsheetApp.flush();
    if (cell.getValue() === 1) return true;
    throw new Error('No se pudo detectar el separador de fórmulas de la hoja');
  } finally {
    ss.deleteSheet(probe);
  }
}

/** Escribe el plan; devuelve las celdas que siguen en #ERROR! tras reintentar. */
function cva_applyFormulaPlan_(ss, plan) {
  var semicolon = cva_detectSemicolon_(ss);
  var cache = {};
  var getCell = function(p) {
    var sheet = cache[p.sheet] || (cache[p.sheet] = ss.getSheetByName(p.sheet));
    return sheet.getRange(p.a1);
  };
  var write = function(cell, formula, useSemicolon) {
    cell.setFormula(useSemicolon ? cva_toSemicolonSyntax_(formula) : formula);
  };

  for (var i = 0; i < plan.length; i++) {
    var p = plan[i];
    var cell = getCell(p);
    if (p.formula) write(cell, p.formula, semicolon);
    else cell.clearContent();
  }
  SpreadsheetApp.flush();

  var failed = [];
  var retried = [];
  for (var j = 0; j < plan.length; j++) {
    var q = plan[j];
    if (!q.formula || q.formula.indexOf(',') === -1) continue;
    var c = getCell(q);
    if (c.getDisplayValue() !== '#ERROR!') continue;
    write(c, q.formula, !semicolon);
    retried.push(q);
  }
  if (retried.length) SpreadsheetApp.flush();
  for (var k = 0; k < retried.length; k++) {
    if (getCell(retried[k]).getDisplayValue() === '#ERROR!') failed.push(retried[k].sheet + '!' + retried[k].a1);
  }
  return failed;
}

/* ---------------- Datos y columna Fecha ---------------- */

function cva_resetMonths_(ss) {
  var fixedTemplate = ss.getSheetByName(CVA_FIXED_TEMPLATE_MONTH).getRange(CVA_FIXED_RANGE);

  for (var i = 0; i < CVA_MONTHS.length; i++) {
    var sheet = ss.getSheetByName(CVA_MONTHS[i]);
    var dataRows = sheet.getMaxRows() - 12;

    sheet.getRange('B2').setValue(CVA_MONTHS[i]);
    sheet.getRange('I3:J3').clearContent(); // ahorro previsto + FINALIZADO
    sheet.getRange(13, 2, dataRows, 2).clearContent(); // Ingresos B:C
    sheet.getRange(13, 9, dataRows, 3).clearContent(); // Gastos variables I:K

    if (CVA_MONTHS[i] !== CVA_FIXED_TEMPLATE_MONTH) {
      fixedTemplate.copyTo(sheet.getRange(CVA_FIXED_RANGE));
    }
  }
}

function cva_addDateColumn_(sheet, dataRows) {
  var header = sheet.getRange(12, CVA_DATE_COL);
  sheet.getRange('K12').copyTo(header, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  header.setValue('Fecha');

  sheet.getRange('I11:L11').breakApart();
  sheet.getRange('K11').copyTo(sheet.getRange(11, CVA_DATE_COL), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sheet.getRange('I11:L11').merge();

  // Bordes/colores de K, pero el formato de número de K es moneda: se pisa
  // después del flush con un formato de fecha día/mes/año.
  var body = sheet.getRange(13, CVA_DATE_COL, dataRows, 1);
  sheet.getRange(13, 11, dataRows, 1).copyTo(body, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  SpreadsheetApp.flush();
  body.setNumberFormat('dd/mm/yyyy');
  body.setHorizontalAlignment('center');
  body.setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireDate()
      .setAllowInvalid(false)
      .setHelpText('Fecha del gasto (día/mes/año, p. ej. 15/01/2027)')
      .build()
  );
  sheet.setColumnWidth(CVA_DATE_COL, 90);
}

function cva_resetSavingsSpent_(ss) {
  var plan = ss.getSheetByName('Plan de Ahorro');
  var values = [];
  var concepts = [];
  for (var i = 0; i < CVA_MONTHS.length; i++) {
    values.push(0);
    concepts.push('-');
  }
  plan.getRange('C16:N16').setValues([values]);
  plan.getRange('C17:N17').setValues([concepts]);
}

if (typeof module !== 'undefined') {
  module.exports = { cva_buildFormulaPlan_: cva_buildFormulaPlan_, cva_colLetter_: cva_colLetter_, CVA_MONTHS: CVA_MONTHS };
}
