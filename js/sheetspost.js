/* =====================================================================
   sheetspost.js - Menu 02 Maintenance Calendar: kirim Order baru, Remark (teks), dan Foto ke Google Sheets + Google Drive
   lewat Google Apps Script (Web App, kodenya Code.gs di Extensions > Apps Script), dan ambil kembali (GET).
   Bersama js/sheets.js, ini satu-satunya file yang bicara ke jaringan. Di B2E, ganti isi window.SheetPost
   dengan panggilan ke backend C# milik IT; calphoto.js dan mcorders.js tidak perlu diubah.
   CFG.url kosong = fitur mati: order, foto, dan remark tetap disimpan di browser saja, seperti sebelumnya.
   ===================================================================== */
(function () {
var CFG = {
url: 'https://script.google.com/macros/s/AKfycbx13PXjgBvzyS3_me7ppg9DZrJ4sxXOb1a4e0aEOKZN_WX9hl3IKjWmzoTek6rj9iwy/exec',
  token: 'MAPIN',    // harus SAMA dengan TOKEN di Code.gs
  timeoutSeconds: 60,
  pullMinutes: 5     // ambil ulang order, remark, dan foto dari Sheets tiap N menit; 0 = hanya saat halaman dibuka
};
var busy = false;

function fail(e) {
  return new Error(e && e.name === 'AbortError' ? 'Apps Script tidak menjawab dalam ' + CFG.timeoutSeconds + ' detik' :
    e && e.message === 'Failed to fetch' ? 'tidak bisa menghubungi Apps Script (internet putus, alamat /exec salah, atau akses Web App belum "Anyone")' :
    (e && e.message) || String(e));
}
/* GET: parameter ada di alamat. POST: isi JSON dikirim sebagai teks biasa. JANGAN tambah header Content-Type: application/json,
   karena browser lalu minta izin dulu (preflight) dan Apps Script tidak bisa menjawabnya. */
function call(method, p, done) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null, url = CFG.url, opt = { signal: ctl ? ctl.signal : undefined }, timer;
  if (typeof fetch !== 'function') return done(new Error('browser ini tidak mendukung fetch'));
  timer = ctl ? setTimeout(function () { ctl.abort(); }, CFG.timeoutSeconds * 1000) : 0;
  if (method === 'GET') url += '?token=' + encodeURIComponent(CFG.token) + '&action=' + encodeURIComponent(p.action);
  else { p.token = CFG.token; opt.method = 'POST'; opt.body = JSON.stringify(p); }
  fetch(url, opt).then(function (r) {
    if (!r.ok) throw new Error('Apps Script menjawab HTTP ' + r.status);
    return r.text();
  }).then(function (t) {
    var j;
    try { j = JSON.parse(t); } catch (e) { throw new Error('jawaban Apps Script bukan JSON (cek alamat /exec dan akses "Anyone")'); }
    if (!j.ok) throw new Error(j.error || 'ditolak Apps Script');
    return j;
  }).then(function (j) { clearTimeout(timer); done(null, j); }, function (e) { clearTimeout(timer); done(fail(e)); });
}
function idOf(u) { var m = /[?&]id=([\w-]+)/.exec(String(u)); return m ? m[1] : ''; }

/* ambil order + remark + foto dari Sheets, lalu gabungkan ke data di browser
   (OrderExtra.merge di calphoto.js untuk remark dan foto, McOrders.mergeRemote di mcorders.js untuk order) */
function pull() {
  if (!CFG.url || busy || !window.OrderExtra || !window.OrderExtra.merge) return;
  busy = true;
  call('GET', { action: 'extras' }, function (e, j) {
    busy = false;
    if (e) { if (window.console) console.warn('SheetPost: ' + e.message); return; }
    window.OrderExtra.merge(j);
    try {
      if (window.McOrders && window.McOrders.mergeRemote) window.McOrders.mergeRemote(j.orders);
    } catch (err) { if (window.console) console.warn('SheetPost: order dari Sheets gagal digabung: ' + err.message); }
  });
}

window.SheetPost = {
  config: CFG,
  enabled: function () { return !!CFG.url; },
  /* kirim beberapa order sekaligus (maksimal 50; mcorders.js mengirim 25 sekali). done(error, { saved: n, failed: [{ order, error }] }) */
  orders: function (list, done) {
    call('POST', { action: 'orders', orders: list }, function (e, j) { done(e, j); });
  },
  /* hapus satu order di Sheets, berikut remark dan fotonya. done(error) */
  removeOrder: function (order, done) {
    call('POST', { action: 'deleteOrder', order: String(order) }, function (e) { done(e); });
  },
  /* ubah satu order di tab Order_Baru. fields: planned_start, finish, actual_start, actual_finish, status, description, cancel_reason. done(error, { found }) */
  updateOrder: function (order, fields, done) {
    call('POST', { action: 'updateOrder', order: String(order), fields: fields }, function (e, j) { done(e, j); });
  },
  /* simpan teks remark satu order. done(error) */
  remark: function (order, text, done) {
    call('POST', { action: 'remark', order: String(order), text: text }, function (e) { done(e); });
  },
  /* kirim satu foto (data URL hasil perkecilan). slot: before / progress / after. done(error, linkFoto) */
  photo: function (order, slot, dataUrl, done) {
    var i = String(dataUrl).indexOf(';base64,'), mime = i > 5 ? dataUrl.slice(5, i).toLowerCase() : '';
    if (dataUrl.slice(0, 5) !== 'data:' || mime.indexOf('image/') !== 0) return done(new Error('format gambar tidak dikenal'));
    call('POST', { action: 'photo', order: String(order), slot: slot, mime: mime, data: dataUrl.slice(i + 8) }, function (e, j) { done(e, j && j.url); });
  },
  /* hapus satu foto di Drive (dikenali dari link-nya). done(error) */
  removePhoto: function (order, url, done) {
    var id = idOf(url);
    if (!id) return done(null);
    call('POST', { action: 'deletePhoto', order: String(order), id: id }, function (e) { done(e); });
  },
  pull: pull
};

window.addEventListener('load', pull);
if (CFG.pullMinutes > 0) setInterval(pull, CFG.pullMinutes * 60000);
})();