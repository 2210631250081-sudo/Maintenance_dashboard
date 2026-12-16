/* =====================================================================
   mcflow.js - Menu 02 Maintenance Calendar: halaman Penggunaan Sparepart.
     Klik tanggal (ui.js) -> pop-up order hari itu (calphoto.js) -> tombol Sparepart
     -> halaman ini: sparepart yang dipakai untuk maintenance mesin tersebut,
        dibandingkan dengan stok Inventory Monitoring (DemoData.materials, sama dengan menu 03).
   Daftar sparepart per order dan form tambah / hapus ada di mcmat.js.
   Bergantung pada: DemoData, Calc, Dummy, McApp, McOrders, McMat, OrderStatus.
   ===================================================================== */
(function () {
var X = window.Dummy, cur = null, pick = null;
var STK = { 'Out of Stock': '#c62828', 'Below Minimum': '#c96a0a', 'Normal': '#2e7d32', 'Above Maximum': '#4a5560' };
var ST = { Completed: '#2e7d32', Planned: '#1f6fb2', 'In Progress': '#ef6c00', Overdue: '#c62828', Cancelled: '#757575' };

function $(i) { return document.getElementById(i); }
function esc(s) { return X.e(s == null ? '' : String(s)); }
function fd(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }
function pill(t, c) { return '<span class="pill" style="background:' + c + '">' + esc(t) + '</span>'; }

/* order milik mesin ini pada tanggal itu (dicari ulang tiap kali, supaya tetap benar setelah Edit) */
function orders() {
  return (window.DemoData.orders || []).filter(function (o) { return o.plannedStart === cur.date && String(o.equipmentNo).slice(-5) === cur.no; });
}
/* dipanggil dari pop-up order per tanggal (calphoto.js) dengan nomor order */
function show(orderNo) {
  var o = window.McOrders.find(orderNo);
  if (!o) return;
  cur = { no: String(o.equipmentNo).slice(-5), date: o.plannedStart }; pick = o.order;
  if ($('cp-b')) $('cp-b').innerHTML = '';   /* kosongkan pop-up Detail lama, supaya form material tidak dobel */
  $('mcx-cal').hidden = true; $('mcx-sp').hidden = false; draw();
  document.querySelector('#tab-mc .content').scrollTop = 0;
}
function back() { cur = null; $('mcx-sp').hidden = true; $('mcx-cal').hidden = false; window.McApp.render(); }

function spare(o) {
  var r = window.McMat.rows(o), low = 0, body;
  body = r.items.map(function (x) {
    var inv = x.inv ? window.Calc.inv(x.inv) : null, short = inv && x.qty != null && inv.actual < x.qty, c;
    if (short) low++;
    c = inv ? pill(inv.status, STK[inv.status] || '#9e9e9e') : '-';
    return '<tr><td>' + esc(x.code) + '</td><td>' + esc(x.desc || '-') + '</td><td>' + (x.qty == null ? '-' : x.qty) + '</td>' +
      '<td>' + (inv ? inv.actual : '-') + '</td><td>' + (inv && inv.min > 0 ? inv.min : '-') + '</td><td>' + (inv && inv.max > 0 ? inv.max : '-') + '</td>' +
      '<td>' + c + '</td><td>' + (x.qty == null || !inv ? '-' : short ? '<b style="color:#c62828">Kurang ' + (x.qty - inv.actual) + '</b>' : 'Cukup') + '</td>' +
      '<td>' + (r.ok && x.i >= 0 ? '<b class="mm-x" data-mm-del="' + esc(o.order) + '" data-i="' + x.i + '" title="Hapus">&times;</b>' : '') + '</td></tr>';
  }).join('');
  return '<div class="mcx-sum2"><div><b>' + r.items.length + '</b><span>Sparepart</span></div><div class="' + (low ? 'r' : 'g') + '"><b>' + low + '</b><span>Stok kurang</span></div></div>' +
    (r.items.length
      ? '<div class="scroll"><table class="dt"><tr><th>Material</th><th>Deskripsi</th><th>Qty dipakai</th><th>Stok plant</th><th>Min</th><th>Max</th><th>Status stok</th><th>Kecukupan</th><th></th></tr>' + body + '</table></div>'
      : '<div class="empty">Belum ada sparepart untuk order ini.</div>') +
    (!r.own && r.rel ? '<p class="note">Daftar di atas adalah material terkait mesin ini dari data Inventory (acuan sementara, Qty belum diisi). Tambahkan sparepart di bawah untuk membuat daftar milik order ini.</p>' : '') +
    (r.ok ? '<h4 class="mcx-h4">Tambah sparepart</h4>' + window.McMat.addHtml(o) : '');
}
function draw() {
  var os = orders(), el = $('mcx-sp'), o, name, h;
  if (!os.length) { back(); return; }
  o = os.filter(function (x) { return x.order === pick; })[0] || os[0]; pick = o.order;
  name = X.machineLabel(cur.no, o.machineName || (X.mc[cur.no] || [])[0]);
  h = '<div class="mcx-head"><div><div class="mcx-bc"><a href="#" data-back="1">PM Calendar</a> / ' + fd(cur.date) + ' / ' + esc(name) + '</div>' +
    '<h1 class="mcx-t">' + esc(name) + '</h1><div class="mcx-bc">Order ' + esc(o.order) + ' ' + pill(window.OrderStatus(o), ST[window.OrderStatus(o)]) + (o.description ? ' &middot; ' + esc(o.description) : '') + '</div></div>' +
    '<div class="mcx-act"><button type="button" class="mcx-b" data-back="1">&larr; Kembali ke kalender</button></div></div>';
  if (os.length > 1) h += '<div class="mcx-tabs">' + os.map(function (x) { return '<button type="button" class="' + (x.order === pick ? 'on' : '') + '" data-pick="' + esc(x.order) + '">Order ' + esc(x.order) + '</button>'; }).join('') + '</div>';
  el.innerHTML = h + '<div class="mcx-card"><h3>Penggunaan Sparepart</h3>' + spare(o) + '</div>';
}

$('mcx-sp').addEventListener('click', function (ev) {
  var t = ev.target, g = function (a) { var n = t.closest('[' + a + ']'); return n && n.getAttribute(a); }, v;
  if (g('data-back')) { ev.preventDefault(); back(); }
  else if ((v = g('data-pick'))) { pick = v; draw(); }
});
/* McMat dan McExt memanggil ini setelah tambah / hapus sparepart atau simpan perubahan */
var old = window.CalDetailRefresh;
window.CalDetailRefresh = function () { if (old) old(); if (cur && !$('mcx-sp').hidden) draw(); };
window.McFlow = { show: show };
})();
