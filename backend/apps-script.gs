/**
 * SILA — backend gratis con Google Sheets + aviso por mail.
 * 1) Crear una Google Sheet → Extensiones → Apps Script → pegar este archivo.
 * 2) Completar NOTIFY (mails que reciben el aviso, separados por coma).
 * 3) Implementar → Nueva implementación → Aplicación web
 *    Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 * 4) Copiar la URL /exec en js/config.js → appsScriptUrl.
 * 5) Correr una vez instalarAvisoIncompletos() (avisa por mail los leads que dejaron el contacto y no terminaron).
 */
const NOTIFY = ''; // ej: 'comercial@silicon-access.com'
const SHEET = 'Leads';
// Columnas nuevas SIEMPRE al final (no correr las que ya tiene la planilla).
const COLS = ['fecha', 'id', 'temperatura', 'score', 'vertical', 'cuenta', 'nombre', 'apellido', 'rol', 'localidad',
  'email', 'telefono', 'necesidad', 'etapa', 'resumen', 'utm_source', 'utm_medium', 'utm_campaign', 'pagina', 'segundos',
  'avance', 'ultimo_paso', 'avisado'];
// Un lead INCOMPLETO (dejó el contacto a mitad del flujo y no terminó) se avisa por mail pasados estos minutos.
const MINUTOS_INCOMPLETO = 30;

/* El lead llega en dos tiempos con el MISMO id:
 *  1) avance = "incompleto" apenas deja email/teléfono (mitad del flujo);
 *  2) avance = "completo" al emitir el pase.
 * Se actualiza la misma fila. Mail: al completarse, o (si nunca se completa) por avisarIncompletos(). */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = JSON.parse(e.postData.contents);
    if (!p || !p.id || (!p.email && !p.telefono)) return out({ ok: false, error: 'payload' });

    const sh = hoja();
    const fila = filaDe(sh, p.id);
    const o = p.origen || {};
    const prev = fila ? valores(sh, fila) : {};
    if (prev.avance === 'completo' && p.avance !== 'completo') return out({ ok: true }); // no pisar un completo con un parcial tardío
    const row = COLS.map((c) => {
      if (c === 'fecha' && prev.fecha) return prev.fecha;        // la fecha es la de entrada del lead
      if (c === 'avisado') return prev.avisado || '';
      const v = c in p ? p[c] : o[c];
      return v == null ? '' : String(v).replace(/^[=+\-@]/, "'$&"); // evita inyección de fórmulas
    });
    if (fila) sh.getRange(fila, 1, 1, COLS.length).setValues([row]);
    else sh.appendRow(row);

    const r = fila || sh.getLastRow();
    if (p.avance !== 'incompleto' && prev.avance !== 'completo' && NOTIFY) { // reintentos de la cola no repiten el mail
      notify(p, false);
      sh.getRange(r, COLS.indexOf('avisado') + 1).setValue(new Date().toISOString());
    }
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* Disparador por tiempo (cada 10 min): avisa los leads que quedaron INCOMPLETOS.
 * Se instala una sola vez corriendo instalarAvisoIncompletos() desde el editor. */
function avisarIncompletos() {
  if (!NOTIFY) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = hoja();
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const data = sh.getRange(2, 1, n, COLS.length).getValues();
    const lim = Date.now() - MINUTOS_INCOMPLETO * 60 * 1000;
    data.forEach((r, i) => {
      const x = {};
      COLS.forEach((c, k) => (x[c] = r[k]));
      if (x.avance !== 'incompleto' || x.avisado || new Date(x.fecha).getTime() > lim) return;
      notify(x, true);
      sh.getRange(i + 2, COLS.indexOf('avisado') + 1).setValue(new Date().toISOString());
    });
  } finally {
    lock.releaseLock();
  }
}

function instalarAvisoIncompletos() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'avisarIncompletos').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('avisarIncompletos').timeBased().everyMinutes(10).create();
}

function hoja() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(COLS);
  else if (sh.getLastColumn() < COLS.length) sh.getRange(1, 1, 1, COLS.length).setValues([COLS]); // planilla vieja: suma columnas al final
  return sh;
}
function filaDe(sh, id) {
  if (sh.getLastRow() < 2) return 0;
  const ids = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().flat();
  const i = ids.indexOf(id);
  return i === -1 ? 0 : i + 2;
}
function valores(sh, fila) {
  const r = sh.getRange(fila, 1, 1, COLS.length).getValues()[0];
  const x = {};
  COLS.forEach((c, k) => (x[c] = r[k]));
  return x;
}

function notify(p, incompleto) {
  const t = { caliente: '🔥 CALIENTE', tibio: 'TIBIO', 'frío': 'frío' }[p.temperatura] || p.temperatura;
  const head = incompleto
    ? `Lead SILA ${p.id} · INCOMPLETO (dejó el contacto y no terminó; último paso: ${p.ultimo_paso || '—'})`
    : `Nuevo lead SILA ${p.id} · ${t}`;
  const body =
    `${head}

` +
    `${p.cuenta || '(cuenta sin cargar)'} — ${p.vertical}
${p.nombre} ${p.apellido}${p.rol ? ' (' + p.rol + ')' : ''}${p.localidad ? ' · ' + p.localidad : ''}
` +
    `${p.email || ''} ${p.telefono || ''}

Necesidad: ${p.necesidad || '—'}
Etapa: ${p.etapa}

${p.resumen}`;
  const asunto = incompleto ? `SILA · INCOMPLETO · ${p.nombre} ${p.apellido} (${p.vertical})` : `SILA · ${t} · ${p.cuenta} (${p.vertical})`;
  MailApp.sendEmail({ to: NOTIFY, subject: asunto, body, replyTo: p.email || undefined });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
