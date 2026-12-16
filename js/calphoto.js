/* =====================================================================
   calphoto.js - Menu 02 Maintenance Calendar: pop-up detail order.
   Dibuka dari pop-up order per tanggal (tombol Foto & Remark):
     - tanggal Start + foto BEFORE
     - tanggal Finish + foto AFTER
     - Remark yang bisa diedit
   Semua disimpan di localStorage (key pm.orderExtra.v1) per nomor order,
   jadi tidak hilang saat halaman di-refresh. (Hanya di browser ini.)
   Bergantung pada: Dummy.ph.shrink, Dummy.e (dummy.js), OrderStatus (ui.js)
   ===================================================================== */
(function () {
var X = window.Dummy, KEY = 'pm.orderExtra.v1', MAX_PHOTO = 3, data = load(), list = [], title = '';

function $(i) { return document.getElementById(i); }
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } }
function rec(no) { var r = data[no] || (data[no] = { before: [], after: [], remark: '' }); if (!r.progress) r.progress = []; return r; }
function fd(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }

/* dibaca ui.js untuk kolom Remark di tabel */
window.OrderExtra = { get: function (no) { return data[no] || { before: [], after: [], remark: '' }; }, drop: function (no) { if (data[no]) { delete data[no]; save(); } } };

/* satu bagian foto: s = 'before' (Start) atau 'after' (Finish) */
function slot(o, s, label, date) {
  var r = rec(o.order), no = X.e(o.order);
  return '<div class="cp-slot ' + s + '"><b>' + label + (s === 'progress' ? '' : ' &ndash; ' + (s === 'before' ? 'Start ' : 'Finish ') + fd(date)) + '</b><div class="cp-ph">' +
    r[s].map(function (u, i) { return '<span><img src="' + u + '" alt="Foto ' + label + '"><b data-del="' + s + '" data-i="' + i + '" data-no="' + no + '">&times;</b></span>'; }).join('') +
    '</div><label class="cp-add">+ Foto ' + label + '<input type="file" accept="image/*" multiple hidden data-up="' + s + '" data-no="' + no + '"></label></div>';
}
/* satu blok per order */
function block(o) {
  var r = rec(o.order), st = window.OrderStatus(o), n = String(o.equipmentNo).slice(-5), m = X.mc[n] || [], rm = r.remark || o.remark || '';
  return '<div class="cp-blk"><h4>Order ' + X.e(o.order) + ' <span class="pill pill-' + st.replace(' ', '') + '">' + st + '</span></h4>' +
    '<div class="cp-info">Machine: ' + X.e(X.machineLabel(n, o.machineName || m[0])) + '</div>' +
    window.McOrders.deleteHtml(o) + window.McExt.infoHtml(o) + window.McMat.html(o) +
    '<div class="cp-range"><span>&#9654; MULAI<br><b>' + fd(o.plannedStart) + '</b></span><i></i><span>&#9873; SELESAI<br><b>' + fd(o.finish || o.plannedStart) + '</b></span><em>' + days(o) + '</em></div>' +
    '<div class="cp-info">' + X.e(o.description || '') + '</div>' +
    slot(o, 'before', 'Maintenance (sebelum)', o.actStart || o.plannedStart) + slot(o, 'progress', 'Progress', null) + slot(o, 'after', 'Completion', o.actFinish || o.finish) + window.McExt.histHtml(o.order) +
    '<div class="cp-slot"><b>Remark</b><textarea data-remark="' + X.e(o.order) + '" placeholder="Tulis remark...">' + X.e(rm) + '</textarea></div></div>';
}
function days(o) { var n = Math.round((Date.parse(o.finish || o.plannedStart) - Date.parse(o.plannedStart)) / 864e5) + 1; return n > 0 ? n + ' hari' : ''; }
function draw() {
  $('cp-t').textContent = title;
  $('cp-b').innerHTML = list.length ? list.map(block).join('') : '<p class="cp-info">Tidak ada aktivitas pada tanggal ini.</p>';
}
function open(t, orders) {
  title = t; list = orders;
  if (!$('cp-pop')) build();
  draw(); $('cp-m').textContent = ''; $('cp-pop').hidden = false;
}
/* tambah foto satu per satu (diperkecil dulu oleh Dummy.ph.shrink) */
function addFiles(no, s, files) {
  var fs = Array.prototype.slice.call(files), a = rec(no)[s], msg = '';
  (function next() {
    if (!fs.length) { draw(); $('cp-m').textContent = msg; return; }
    if (a.length >= MAX_PHOTO) { msg = 'Maksimal ' + MAX_PHOTO + ' foto per bagian.'; fs = []; return next(); }
    X.ph.shrink(fs.shift(), function (u) {
      if (u) { a.push(u); if (!save()) { a.pop(); msg = 'Penyimpanan browser penuh. Hapus foto dulu.'; fs = []; } }
      next();
    });
  })();
}
/* buat kerangka pop-up sekali saja */
function build() {
  var d = document.createElement('div');
  d.id = 'cp-pop'; d.className = 'cp-pop'; d.hidden = true;
  d.innerHTML = '<div><div class="cp-h"><b id="cp-t"></b><button id="cp-x" aria-label="Tutup">&times;</button></div><div id="cp-b"></div><span id="cp-m"></span></div>';
  document.body.appendChild(d);
  d.onclick = function (ev) {
    var t = ev.target, s = t.getAttribute('data-del');
    if (t.getAttribute('data-edit')) { window.McExt.form(window.McOrders.find(t.getAttribute('data-edit'))); return; }
    if (t.getAttribute('data-cancel')) { window.McExt.cancel(window.McOrders.find(t.getAttribute('data-cancel'))); return; }
    if (t === d || t.id === 'cp-x') { d.hidden = true; if (window.McApp) window.McApp.render(); return; }   /* tutup, lalu segarkan tabel */
    if (t.getAttribute('data-delo')) {   /* hapus order yang diinput lewat Add / Import */
      var dl = t.getAttribute('data-delo');
      if (confirm('Hapus order ' + dl + '?')) { window.McOrders.remove(dl); d.hidden = true; if (window.McApp) window.McApp.render(); }
      return;
    }
    if (s) { rec(t.getAttribute('data-no'))[s].splice(+t.getAttribute('data-i'), 1); save(); draw(); }
  };
  d.onchange = function (ev) {
    var t = ev.target, s = t.getAttribute('data-up');
    if (s) addFiles(t.getAttribute('data-no'), s, t.files);
  };
  d.oninput = function (ev) { var no = ev.target.getAttribute('data-remark'); if (no != null) { rec(no).remark = ev.target.value; save(); } };
}

/* Klik tanggal di kalender -> pop-up order pada tanggal itu. Pengaturan order (Sparepart, Edit, Foto & Remark, Hapus) ada di pop-up ini. */
var STATUS_COLOR = { Completed: '#2e7d32', Planned: '#1f6fb2', 'In Progress': '#ef6c00', Overdue: '#c62828', Cancelled: '#757575' };
var DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], dayKey = null;
function buildDay() {
  var d = document.createElement('div');
  d.id = 'cd-pop'; d.className = 'cp-pop'; d.hidden = true;
  d.innerHTML = '<div><div class="cp-h"><b id="cd-t"></b><button id="cd-x" aria-label="Tutup">&times;</button></div><div id="cd-b"></div></div>';
  document.body.appendChild(d);
  d.onclick = function (ev) {
    var t = ev.target.closest ? ev.target.closest('button') || ev.target : ev.target, g = function (a) { return t.getAttribute && t.getAttribute(a); }, v;
    if (ev.target === d || t.id === 'cd-x') { d.hidden = true; return; }
    if ((v = g('data-sp'))) { d.hidden = true; window.McFlow.show(v); }
    else if ((v = g('data-ed'))) window.McExt.form(window.McOrders.find(v));
    else if ((v = g('data-ph'))) window.CalDetailOpen(v);
    else if ((v = g('data-delo'))) { if (confirm('Hapus order ' + v + '?')) { window.McOrders.remove(v); dayDraw(); if (window.McApp) window.McApp.render(); } }
  };
}
function dayDraw() {
  var os = (X.covering && dayKey) ? X.covering(dayKey) : [], dt = new Date(dayKey + 'T00:00:00Z');
  $('cd-t').textContent = DAY_NAMES[dt.getUTCDay()] + ', ' + fd(dayKey) + ' - ' + os.length + ' order';
  $('cd-b').innerHTML = os.length ? os.map(function (o) {
    var st = window.OrderStatus(o), n = String(o.equipmentNo).slice(-5), no = X.e(o.order);
    return '<div class="cd-r"><div><b>' + X.e(X.machineLabel(n, o.machineName || (X.mc[n] || [])[0])) + '</b>' +
      '<span>Order ' + no + ' <span class="pill" style="background:' + STATUS_COLOR[st] + '">' + st + '</span></span>' +
      (o.description ? '<span>' + X.e(o.description) + '</span>' : '') + '</div>' +
      '<div class="cd-a"><button type="button" class="rp-b blue" data-sp="' + no + '">Sparepart</button>' +
      '<button type="button" class="rp-b" data-ed="' + no + '">Edit</button>' +
      '<button type="button" class="rp-b" data-ph="' + no + '">Foto &amp; Remark</button>' +
      (o.local && window.McExt.can('add') ? '<button type="button" class="rp-b" data-delo="' + no + '">Hapus</button>' : '') + '</div></div>';
  }).join('') : '<p class="cp-info">Tidak ada maintenance pada tanggal ini.</p>';
}
window.CalDayPop = function (k) {
  if (!$('cd-pop')) buildDay();
  dayKey = k; dayDraw(); $('cd-pop').hidden = false;
};
window.CalDetailOpen = function (no) { open('Detail order ' + no, (window.DemoData.orders || []).filter(function (o) { return String(o.order) === String(no); })); };
window.CalDetailRefresh = function () { if ($('cd-pop') && !$('cd-pop').hidden) dayDraw(); if (!$('cp-pop') || $('cp-pop').hidden) return; list = list.map(function (o) { return window.McOrders.find(o.order) || o; }); draw(); };
/* tombol "Detail / Remark" di tabel daftar order */
$('mc-table').addEventListener('click', function (ev) {
  var no = ev.target.getAttribute && ev.target.getAttribute('data-detail');
  if (no) window.CalDetailOpen(no);
});
})();