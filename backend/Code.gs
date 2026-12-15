/**
 * 75 HARD — Google Sheets sync backend (v3)
 *
 * Paste this into a NEW Apps Script project attached to a NEW Google Sheet
 * (Extensions → Apps Script). See backend/README.md for the 5-minute setup.
 *
 * Safer than the old endpoint:
 *  - requires a passcode (Script Property TOKEN) on every request
 *  - each record carries its own timestamp; newer edits win, nothing is blindly overwritten
 *  - writes are locked so two phones syncing at once can't clobber each other
 *  - photos are never sent here
 *
 * Tabs it maintains:
 *  Records   — machine copy of every record (don't edit by hand)
 *  Daily Log — one readable row per person per day
 *  Workouts  — one readable row per workout / stretch session
 */
const HEAD = {
  Records: ['id', 'type', 'pid', 'date', 'updated', 'seq', 'device', 'json'],
  'Daily Log': ['Key', 'Person', 'Date', 'Water oz', 'Pages', 'Book', 'Diet followed', 'Photo taken', 'Weight', 'Sleep', 'Mood', 'Energy', 'Hand-checked tasks', 'Notes', 'Updated'],
  Workouts: ['Id', 'Person', 'Date', 'Type', 'Title', 'Minutes', 'Outdoor', 'Sets done', 'Exercises', 'Distance', 'Effort', 'Notes', 'Deleted', 'Updated']
};

function doGet() {
  return out_({ ok: true, app: '75hard-sync', version: 3 });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || req.token !== token) return out_({ ok: false, error: 'unauthorized' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return out_({ ok: false, error: 'busy, try again' });
  try {
    if (req.action === 'ping') return out_({ ok: true });
    if (req.action === 'sync') return out_(sync_(req));
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sync_(req) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const recSheet = sheet_(ss, 'Records');
  const props = PropertiesService.getScriptProperties();
  let seq = Number(props.getProperty('SEQ') || 0);

  const values = recSheet.getLastRow() > 1 ? recSheet.getRange(2, 1, recSheet.getLastRow() - 1, 8).getValues() : [];
  const rowOf = {};
  values.forEach((r, i) => { rowOf[r[0]] = i; });

  const incoming = Array.isArray(req.records) ? req.records : [];
  const appendRows = [];
  const names = profileNames_(values, incoming);
  const daily = [], workouts = [];

  incoming.forEach(r => {
    if (!r || !r.id || !r.t) return;
    const i = rowOf[r.id];
    if (i !== undefined && Number(values[i][4]) >= Number(r.u || 0)) return; // stored copy is as new or newer
    seq++;
    const row = [r.id, r.t, r.pid || '', r.date || '', Number(r.u || 0), seq, req.device || '', JSON.stringify(r.data)];
    if (i !== undefined) { values[i] = row; recSheet.getRange(i + 2, 1, 1, 8).setValues([row]); }
    else { appendRows.push(row); rowOf[r.id] = -1; }
    if (r.t === 'day') daily.push(r.data);
    if (r.t === 'session') workouts.push(r.data);
  });
  if (appendRows.length) recSheet.getRange(recSheet.getLastRow() + 1, 1, appendRows.length, 8).setValues(appendRows);
  props.setProperty('SEQ', String(seq));

  if (daily.length) upsert_(sheet_(ss, 'Daily Log'), daily.map(d => [
    d.id, names[d.pid] || d.pid, d.date, d.water || 0, d.pages || 0, d.book || '',
    d.diet === true ? 'yes' : d.diet === false ? 'no' : '', d.photo ? 'yes' : '', d.weight || '', d.sleep || '', d.mood || '', d.energy || '',
    Object.keys(d.manual || {}).filter(k => d.manual[k]).join(' '), d.notes || '', new Date(d.u || Date.now())
  ]));
  if (workouts.length) upsert_(sheet_(ss, 'Workouts'), workouts.map(s => [
    s.id, names[s.pid] || s.pid, s.date, s.kind, s.title, minutes_(s), s.outdoor ? 'yes' : 'no',
    s.items ? s.items.reduce((a, it) => a + it.sets.filter(x => x.done).length, 0) : '',
    s.items ? s.items.map(it => it.name + ': ' + it.sets.filter(x => x.done).map(x => (x.reps || '✓') + (x.wt ? '@' + x.wt : '')).join(' ')).join(' | ') : '',
    s.distance || '', s.effort || '', s.notes || '', s.del ? 'yes' : '', new Date(s.u || Date.now())
  ]));

  // everything changed since the caller's cursor (including what it just sent; the app ignores stale copies)
  const since = Number(req.since || 0);
  const all = recSheet.getLastRow() > 1 ? recSheet.getRange(2, 1, recSheet.getLastRow() - 1, 8).getValues() : [];
  const records = all.filter(r => Number(r[5]) > since && r[6] !== req.device)
    .map(r => ({ t: r[1], id: r[0], u: Number(r[4]), data: JSON.parse(r[7]) }));
  return { ok: true, cursor: seq, records: records };
}

function minutes_(s) {
  if (s.manualMin != null) return s.manualMin;
  if (!s.end) return '';
  return Math.floor(Math.max(0, s.end - s.start - (s.pausedMs || 0)) / 60000);
}

function profileNames_(values, incoming) {
  const n = {};
  values.forEach(r => { if (r[1] === 'profile') { try { const p = JSON.parse(r[7]); n[p.id] = p.name; } catch (e) {} } });
  incoming.forEach(r => { if (r && r.t === 'profile' && r.data) n[r.data.id] = r.data.name; });
  return n;
}

function upsert_(sh, rows) {
  const last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => r[0]) : [];
  const add = [];
  rows.forEach(row => {
    const i = ids.indexOf(row[0]);
    if (i >= 0) sh.getRange(i + 2, 1, 1, row.length).setValues([row]);
    else add.push(row);
  });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
}

function sheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === 'Records') sh.hideSheet();
  }
  return sh;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to create the tabs and check permissions. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEAD).forEach(n => sheet_(ss, n));
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) {
    props.setProperty('TOKEN', Utilities.getUuid().slice(0, 8));
  }
  Logger.log('Sync passcode (TOKEN): ' + props.getProperty('TOKEN'));
}
