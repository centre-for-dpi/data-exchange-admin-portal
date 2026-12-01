// Google Apps Script for the bootcamp intake page (docs/bootcamp/sheet/README.md).
// Bound to the operator's spreadsheet. It receives what each entity sends and keeps ONE row per
// entity: a second send from the same entity replaces its row. It checks a token (a script
// property) so a stranger cannot fill the sheet, caps what it stores, and writes every cell as
// text so a name that starts with = + - @ is never read as a formula.

var SHEET_NAME = 'Respuestas';
var HEADERS = [
  'recibido',
  'entidad',
  'responsable',
  'contacto',
  'modelo',
  'bloqueos',
  'por_confirmar',
  'codigo',
];
var MAX_ROWS = 500;
var MAX_CELL = 5000;

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || !e || !e.parameter || e.parameter.t !== token)
      return reply_({ ok: false, error: 'token' });
    var payload = parse_(e.postData && e.postData.contents);
    if (!payload) return reply_({ ok: false, error: 'payload' });
    var result = upsert_(sheet_(), rowOf_(payload, new Date()));
    return reply_(result);
  } finally {
    lock.releaseLock();
  }
}

// Opening the address in a browser only says the service is there.
function doGet() {
  return reply_({ ok: true, service: 'den-intake' });
}

function parse_(text) {
  var p;
  try {
    p = JSON.parse(text);
  } catch (err) {
    return null;
  }
  if (!p || typeof p !== 'object' || typeof p.entidad !== 'string' || !p.entidad.trim())
    return null;
  return p;
}

function clean_(value) {
  return String(value == null ? '' : value).slice(0, MAX_CELL);
}

function list_(items) {
  return Array.isArray(items) ? clean_(items.map(clean_).join(' | ')) : '';
}

function rowOf_(p, now) {
  return [
    now.toISOString(),
    clean_(p.entidad),
    clean_(p.responsable),
    clean_(p.contacto),
    clean_(p.modelo),
    list_(p.bloqueos),
    list_(p.porConfirmar),
    clean_(p.codigo),
  ];
}

// The same key the page uses: lower case, no accents, letters and digits only.
function key_(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function sheet_() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function upsert_(sheet, row) {
  var last = sheet.getLastRow();
  var target = 0;
  if (last > 1) {
    var names = sheet.getRange(2, 2, last - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (key_(names[i][0]) === key_(row[1])) {
        target = i + 2;
        break;
      }
    }
  }
  if (!target) {
    if (last > MAX_ROWS) return { ok: false, error: 'full' };
    target = last + 1;
  }
  // Text first, then the values: nothing is parsed as a formula or a date.
  sheet.getRange(target, 1, 1, HEADERS.length).setNumberFormat('@').setValues([row]);
  return { ok: true, action: last + 1 === target ? 'added' : 'updated' };
}

function reply_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
