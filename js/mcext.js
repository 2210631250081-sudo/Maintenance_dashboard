/* Kunci mesin: nomor SAP (berakhir 5 angka) dipotong jadi 5 angka terakhir; tag lain (AC 16, P1-1/F2) dipakai utuh. */
window.mcKey = function (v) { var s = String(v == null ? '' : v).trim(); return /\d{5}$/.test(s) ? s.slice(-5) : s; };
/* =====================================================================
   mcext.js - Menu 02 Maintenance Calendar: data tambahan per order.
     Priority, Type, Planned/Actual, Status (Planned / In Progress / Completed / Cancelled,
     Overdue dihitung otomatis), History perubahan, role, form Edit, Cancel, Export Excel.
   Status SAP (Created / Release / TECO) tetap kolom referensi terpisah (mcorders.js).
   Disimpan di localStorage browser ini (demo). Order dari Google Sheet tidak diubah: perubahan
   disimpan sebagai lapisan di atasnya. Dimuat setelah dummy.js, sebelum mcorders.js.
   ===================================================================== */
(function () {
var KE = 'pm.mcExt.v1', ext = rd(KE, {}), RANK = { Cancelled: 0, Completed: 1, Planned: 2, 'In Progress': 3, Overdue: 4 };
/* Pengguna yang sedang login. Di B2E diganti akun login (nama dan role dari backend). Role: Maintenance Planner / Administrator = tambah, edit, cancel; Maintenance User = update progres; Supervisor = hanya melihat. */
var ME = { name: 'User B2E', role: 'Maintenance Planner' };
var LBL = { plannedStart: 'Planned start', finish: 'Planned finish', actStart: 'Actual start', actFinish: 'Actual finish', mstatus: 'Status', description: 'Description', cancelReason: 'Alasan batal' };
var PLANT = { '6410': 'Cikarang', '6420': 'Karawang' };

function $(i) { return document.getElementById(i); }
function rd(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function wr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function esc(s) { return window.Dummy.e(s == null ? '' : String(s)); }
function fd(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }
function today() { return new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
function days(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1; }
function user() { return ME; }
function can(a) { var r = user().role, p = r === 'Maintenance Planner' || r === 'Administrator'; return a === 'edit' ? p || r === 'Maintenance User' : p; }
function baseStatus(o) { return o.mstatus || (o.status === 'Complete' ? 'Completed' : 'Planned'); }

/* Status maintenance: Cancelled / Completed dari data, Overdue otomatis (lewat jadwal dan belum selesai) */
function status(o) {
  var m = baseStatus(o);
  if (m === 'Cancelled' || m === 'Completed') return m;
  return (o.finish || o.plannedStart) < today() ? 'Overdue' : m;
}
function canEdit(o) { var s = status(o); return can('edit') && s !== 'Cancelled' && (s !== 'Completed' || can('add')); }
/* Delay (hari): Actual finish - Planned finish; kalau belum selesai tapi lewat jadwal: sampai hari ini */
function delay(o) {
  var t = o.finish || o.plannedStart, e = o.actFinish || (status(o) === 'Overdue' ? today() : '');
  return e && t ? Math.round((Date.parse(e) - Date.parse(t)) / 864e5) : null;
}
function apply(o) {
  var e = ext[o.order], k, c;
  if (!e) return o;
  c = {}; for (k in o) c[k] = o[k];
  for (k in e) if (k !== 'hist' && e[k] !== '' && e[k] != null) c[k] = e[k];
  return c;
}
function cur(o) {
  return { plannedStart: o.plannedStart || '', finish: o.finish || '',
    actStart: o.actStart || '', actFinish: o.actFinish || '', mstatus: baseStatus(o), description: o.description || '', cancelReason: o.cancelReason || '' };
}
function log(no, text) {
  var e = ext[no] || (ext[no] = {});
  (e.hist = e.hist || []).push({ t: new Date().toISOString(), u: user().name + ' (' + user().role + ')', a: text });
}
function drop(no) { delete ext[no]; }   /* buang data tambahan (status, History, ...) satu order */
function flush() { return wr(KE, ext); }
/* pend: 1 = perubahan order ini belum sampai ke Google Sheets. settle: buang lapisan edit setelah Sheets memegang nilai terbaru (History tetap) */
function pend(no, v) {
  var e = ext[no];
  if (v === undefined) return !!(e && e.pend);
  if (!e) e = ext[no] = {};
  if (v) e.pend = 1; else delete e.pend;
  flush();
}
function settle(no) {
  var e = ext[no];
  if (!e) return;
  Object.keys(e).forEach(function (k) { if (k !== 'hist' && k !== 'rs') delete e[k]; });
  flush();
}
function save(no, c, n) {
  var e = ext[no] || (ext[no] = {}), d = [], k;
  for (k in n) if (String(c[k]) !== String(n[k])) { e[k] = n[k]; d.push(LBL[k] + ': ' + (c[k] || '-') + ' \u2192 ' + (n[k] || '-')); }
  if (c.plannedStart && n.plannedStart && c.plannedStart !== n.plannedStart) e.rs = (e.rs || 0) + 1;   /* reschedule: planned start diubah */
  if (d.length) log(no, d.join('; '));
  return flush();
}
function refresh() {
  if (window.McOrders) window.McOrders.refresh();
  if (window.McApp) window.McApp.render();
  if (window.CalDetailRefresh) window.CalDetailRefresh();
}
/* Description: 4 pekerjaan standar + Other (diisi sendiri). Dipakai form Add (mcorders.js) dan form Edit. */
var DESC = ['Annual Check Machine', 'Calibration', 'Penggantian Meshbelt', 'Penggantian Filter Dust Collector', 'Other'];
function descHtml(p, v, dis) {
  var known = DESC.slice(0, 4).indexOf(v) >= 0, d = dis || '';
  return '<label class="w">Description<select id="' + p + '-ds"' + d + '>' + DESC.map(function (x) {
    return '<option' + ((known ? x === v : x === 'Other') ? ' selected' : '') + '>' + x + '</option>';
  }).join('') + '</select></label>' +
  '<label class="w" id="' + p + '-dw"' + (known ? ' style="display:none"' : '') + '>Isi sendiri (Other)<input id="' + p + '-dt" value="' + (known ? '' : esc(v)) + '"' + d + '></label>';
}
function descBind(p) { var s = $(p + '-ds'); s.onchange = function () { $(p + '-dw').style.display = s.value === 'Other' ? '' : 'none'; }; }
function descVal(p) { var s = $(p + '-ds').value; return s === 'Other' ? $(p + '-dt').value.trim() : s; }
function check(n, c) {
  if (!n.description) return 'Isi deskripsi pekerjaan untuk pilihan Other.';
  if (!n.plannedStart) return 'Planned start wajib diisi.';
  if (n.finish && n.finish < n.plannedStart) return 'Planned finish tidak boleh lebih awal dari Planned start.';
  if (n.actFinish && !n.actStart) return 'Isi Actual start lebih dulu.';
  if (n.actFinish && n.actFinish < n.actStart) return 'Actual finish tidak boleh lebih awal dari Actual start.';
  if (n.mstatus === 'In Progress' && !n.actStart) return 'Status In Progress memerlukan Actual start.';
  if (n.mstatus === 'Completed' && c.mstatus !== 'Completed' && !(n.actStart && n.actFinish)) return 'Status Completed memerlukan Actual start dan Actual finish.';
  return '';
}

/* ---- form Edit (pop-up, gaya sama dengan pop-up lain) ---- */
function form(o) {
  var c = cur(o), p = can('add'), dis = p ? '' : ' disabled', d = $('me-pop');
  var opt = function (a, v) { return a.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + x + '</option>'; }).join(''); };
  if (!o || !canEdit(o)) return;
  if (!d) {
    d = document.createElement('div'); d.id = 'me-pop'; d.className = 'cp-pop'; d.hidden = true; document.body.appendChild(d);
    d.onclick = function (ev) { if (ev.target === d || ev.target.id === 'me-x') d.hidden = true; };
  }
  d.innerHTML = '<div><div class="cp-h"><b>Edit order ' + esc(o.order) + '</b><button id="me-x" aria-label="Tutup">&times;</button></div><div class="mo-f">' +
    '<label>Planned start<input id="me-ps" type="date" value="' + c.plannedStart + '"' + dis + '></label>' +
    '<label>Planned finish<input id="me-pf" type="date" value="' + c.finish + '"' + dis + '></label>' +
    '<label>Actual start<input id="me-as" type="date" value="' + c.actStart + '"></label>' +
    '<label>Actual finish<input id="me-af" type="date" value="' + c.actFinish + '"></label>' +
    '<label>Status<select id="me-st">' + opt(['Planned', 'In Progress', 'Completed'], c.mstatus) + '</select></label>' +
    descHtml('me', c.description, dis) + '</div>' +
    '<div class="mo-m" id="me-m"></div><button type="button" class="rp-b blue" id="me-save">Simpan perubahan</button></div>';
  d.hidden = false;
  descBind('me');
  $('me-save').onclick = function () {
    var v = function (i) { return $(i).value; }, m = $('me-m');
    var n = { plannedStart: v('me-ps'), finish: v('me-pf'), actStart: v('me-as'), actFinish: v('me-af'), mstatus: v('me-st'), description: descVal('me') };
    var err = check(n, c);
    if (err) { m.className = 'mo-m bad'; m.textContent = err; return; }
    if (!save(o.order, c, n)) { m.className = 'mo-m bad'; m.textContent = 'Penyimpanan browser penuh, perubahan tidak tersimpan.'; return; }
    d.hidden = true; refresh();
    if (window.McOrders && window.McOrders.pushEdit) window.McOrders.pushEdit(o.order);
  };
}
function cancel(o) {
  var r;
  if (!o || !can('cancel') || status(o) === 'Cancelled' || status(o) === 'Completed') return;
  r = window.prompt('Alasan pembatalan order ' + o.order + '?');
  if (!r || !r.trim()) return;
  save(o.order, cur(o), { mstatus: 'Cancelled', cancelReason: r.trim() });
  refresh();
  if (window.McOrders && window.McOrders.pushEdit) window.McOrders.pushEdit(o.order);
}

/* ---- bagian HTML untuk pop-up Detail (calphoto.js) ---- */
function infoHtml(o) {
  var c = cur(o), s = status(o), dp = days(o.plannedStart, o.finish || o.plannedStart), da = o.actStart && o.actFinish ? days(o.actStart, o.actFinish) : null, dl = delay(o);
  var h = '<div class="cp-info">Actual: ' + fd(o.actStart) + ' s/d ' + fd(o.actFinish) + ' &middot; Durasi rencana ' + dp + ' hari' + (da ? ', aktual ' + da + ' hari' : '') +
    (dl == null ? '' : ' &middot; Delay <b>' + (dl > 0 ? '+' : '') + dl + ' hari</b>') + '</div>';
  if (s === 'Cancelled') h += '<div class="cp-info">Dibatalkan: ' + esc(o.cancelReason || '-') + '</div>';
  if (canEdit(o)) h += '<button type="button" class="rp-b blue" data-edit="' + esc(o.order) + '">Edit</button> ';
  if (s === 'Completed' && !canEdit(o)) h += '<div class="cp-info">Order Completed terkunci: hanya Planner / Administrator yang dapat mengubah.</div>';
  return h;
}
function histHtml(no) {
  var h = (ext[no] && ext[no].hist) || [];
  return '<div class="cp-slot"><b>History</b>' + (h.length ? h.slice(-8).reverse().map(function (x) {
    return '<div class="cp-info">' + new Date(x.t).toLocaleString('id-ID') + ' &ndash; ' + esc(x.u) + ': ' + esc(x.a) + '</div>';
  }).join('') : '<div class="cp-info">Belum ada perubahan.</div>') + '</div>';
}

/* ---- Export Excel: daftar yang sedang difilter ---- */
function exp() {
  var L, wb, hd = ['Plant', 'Order', 'Machine', 'Description', 'Planned Start', 'Planned Finish', 'Planned Days', 'Actual Start', 'Actual Finish', 'Actual Days', 'Delay (hari)', 'Status', 'Remark'];
  if (!window.XLSX) { alert('Pustaka Excel belum termuat (perlu internet).'); return; }
  L = window.McApp.filtered().map(function (o) {
    var n = window.mcKey(o.equipmentNo), c = cur(o), dl = delay(o);
    return [PLANT[o.plant] || o.plant, o.order, window.Dummy.machineLabel(n, o.machineName || (window.Dummy.mc[n] || [])[0]), o.description || '',
      o.plannedStart, o.finish || '', days(o.plannedStart, o.finish || o.plannedStart), o.actStart || '', o.actFinish || '', o.actStart && o.actFinish ? days(o.actStart, o.actFinish) : '',
      dl == null ? '' : dl, status(o), (window.OrderExtra && window.OrderExtra.get(o.order).remark) || o.remark || ''];
  });
  wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet([hd].concat(L)), 'Maintenance');
  window.XLSX.writeFile(wb, 'Maintenance Calendar - ' + today() + '.xlsx');
}

function init() { if ($('mo-exp')) $('mo-exp').onclick = exp; }

window.McExt = { hasEdit: function (no) { var e = ext[no]; return !!e && Object.keys(e).some(function (k) { return k !== 'hist' && k !== 'rs' && k !== 'pend'; }); }, pend: pend, settle: settle, status: status, rank: RANK, delay: delay, apply: apply, can: can, canEdit: canEdit, form: form, cancel: cancel, log: log, flush: flush, infoHtml: infoHtml, histHtml: histHtml, descHtml: descHtml, descBind: descBind, descVal: descVal, drop: drop, resched: function (o) { if (o.origStart) return o.origStart !== o.plannedStart ? 1 : 0; return (ext[o.order] || {}).rs > 0 ? 1 : 0; } };
init();
})();