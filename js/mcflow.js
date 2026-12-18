/* =====================================================================
   mcflow.js - Menu 02 Maintenance Calendar: halaman Detail Order.
     Klik order di pop-up tanggal (calphoto.js) atau tombol Detail di tabel daftar order
     (ui.js) -> McFlow.show(nomorOrder) membuka halaman ini. Isinya: info order, Edit / Hapus,
     sparepart yang dipakai (dibandingkan dengan stok Inventory Monitoring), foto Before / Progress /
     After, history, dan Remark. Foto dan Remark digambar oleh calphoto.js (CalDetail).
   Daftar sparepart per order dan form tambah / hapus ada di mcmat.js.
   Bergantung pada: DemoData, Calc, Dummy, McApp, McOrders, McMat, OrderStatus, CalDetail.
   ===================================================================== */
(function () {
var X = window.Dummy, cur = null;
var STK = { 'Out of Stock': '#c62828', 'Below Minimum': '#c96a0a', 'Normal': '#2e7d32', 'Above Maximum': '#4a5560' };
var ST = { Completed: '#2e7d32', Planned: '#1f6fb2', 'In Progress': '#ef6c00', Overdue: '#c62828', Cancelled: '#757575' };

function $(i) { return document.getElementById(i); }
function esc(s) { return X.e(s == null ? '' : String(s)); }
function fd(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }
function pill(t, c) { return '<span class="pill" style="background:' + c + '">' + esc(t) + '</span>'; }

function show(orderNo) {
  if (!window.McOrders.find(orderNo)) return;
  cur = String(orderNo);
  $('mcx-cal').hidden = true; $('mcx-sp').hidden = false; draw();
  document.querySelector('#tab-mc .content').scrollTop = 0;
}
function back() { cur = null; $('mcx-sp').hidden = true; $('mcx-cal').hidden = false; window.McApp.render(); }

/* sparepart order ini + stok Inventory Monitoring */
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
  return '<h4 class="mcx-h4">Penggunaan Sparepart</h4><div class="mcx-sum2"><div><b>' + r.items.length + '</b><span>Sparepart</span></div><div class="' + (low ? 'r' : 'g') + '"><b>' + low + '</b><span>Stok kurang</span></div></div>' +
    (r.items.length
      ? '<div class="scroll"><table class="dt"><tr><th>Material</th><th>Deskripsi</th><th>Qty dipakai</th><th>Stok plant</th><th>Min</th><th>Max</th><th>Status stok</th><th>Kecukupan</th><th></th></tr>' + body + '</table></div>'
      : '<div class="empty">Belum ada sparepart untuk order ini.</div>') +
    (!r.own && r.rel ? '<p class="note">Daftar di atas adalah material terkait mesin ini dari data Inventory (acuan sementara, Qty belum diisi). Tambahkan sparepart di bawah untuk membuat daftar milik order ini.</p>' : '') +
    (r.ok ? '<h4 class="mcx-h4">Tambah sparepart</h4>' + window.McMat.addHtml(o) : '');
}

function draw(msg) {
  var o = window.McOrders.find(cur), n, name;
  if (!o) { back(); return; }
  n = String(o.equipmentNo).slice(-5);
  name = X.machineLabel(n, o.machineName || (X.mc[n] || [])[0]);
  $('mcx-sp').innerHTML =
    '<div class="mcx-head"><div><div class="mcx-bc"><a href="#" data-back="1">PM Calendar</a> / Detail Order ' + esc(o.order) + '</div>' +
    '<h1 class="mcx-t">' + esc(name) + '</h1>' +
    '<div class="mcx-bc">Order ' + esc(o.order) + ' ' + pill(window.OrderStatus(o), ST[window.OrderStatus(o)]) + ' &middot; ' + fd(o.plannedStart) + '</div></div>' +
    '<div class="mcx-act"><button type="button" class="mcx-b" data-back="1">&larr; Kembali ke kalender</button></div></div>' +
    '<div class="mcx-card" id="od-b">' + window.CalDetail.html(o) + '</div><p id="od-m">' + esc(typeof msg === 'string' ? msg : '') + '</p>';
  window.CalDetail.bind($('od-b'), draw, back);
}

$('mcx-sp').addEventListener('click', function (ev) {
  if (ev.target.closest && ev.target.closest('[data-back]')) { ev.preventDefault(); back(); }
});
/* McMat dan McExt memanggil ini setelah tambah / hapus sparepart atau simpan perubahan */
var old = window.CalDetailRefresh;
window.CalDetailRefresh = function () { if (old) old(); if (cur && !$('mcx-sp').hidden) draw(); };
window.McFlow = { show: show, spare: spare };
})();