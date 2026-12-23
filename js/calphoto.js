/* =====================================================================
   calphoto.js - Menu 02 Maintenance Calendar:
     1. Pop-up order per tanggal (klik tanggal di kalender). Klik satu order -> halaman Detail Order (mcflow.js).
     2. Isi halaman Detail Order: foto Before / Progress / After, Remark, info, sparepart, history.
   Foto dan Remark disimpan di localStorage (key pm.orderExtra.v1) per nomor order,
   jadi tidak hilang saat halaman di-refresh. (Hanya di browser ini.)
   Bergantung pada: Dummy.ph.shrink, Dummy.e (dummy.js), OrderStatus (ui.js), McFlow (mcflow.js)
   ===================================================================== */
(function () {
var X = window.Dummy, KEY = 'pm.orderExtra.v1', MAX_PHOTO = 3, data = load();

function $(i) { return document.getElementById(i); }
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } }
function rec(no) { var r = data[no] || (data[no] = { before: [], after: [], remark: '' }); if (!r.progress) r.progress = []; return r; }
function fd(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }
function days(o) { var n = Math.round((Date.parse(o.finish || o.plannedStart) - Date.parse(o.plannedStart)) / 864e5) + 1; return n > 0 ? n + ' hari' : ''; }

/* dibaca ui.js untuk kolom Remark di tabel */
window.OrderExtra = {
  get: function (no) { return data[no] || { before: [], after: [], remark: '' }; },
  drop: function (no) { if (data[no]) { delete data[no]; save(); } },
  /* dipanggil sheetspost.js setelah membaca Google Sheets: foto dan remark dari Sheets digabung ke data di browser ini */
  merge: function (j) {
    var before = JSON.stringify(data), ae = document.activeElement, typing = ae && ae.getAttribute ? ae.getAttribute('data-remark') : null, by = {};
    (j.photos || []).forEach(function (p) {
      var e = by[p.order] || (by[p.order] = { before: [], progress: [], after: [] });
      if (e[p.slot]) e[p.slot].push(p.url);
    });
    Object.keys(data).concat(Object.keys(by)).forEach(function (no) {
      var r = rec(no), e = by[no] || { before: [], progress: [], after: [] };
      ['before', 'progress', 'after'].forEach(function (s) {
        var mine = r[s].filter(function (u) { return !/^https?:/.test(u); });   /* foto yang baru ada di browser ini (belum di Drive) tetap dipertahankan */
        r[s].length = 0; Array.prototype.push.apply(r[s], e[s].concat(mine));
      });
    });
    Object.keys(j.remarks || {}).forEach(function (no) {
      var r = rec(no);
      if (!r.rd && typing !== no) r.remark = j.remarks[no];   /* remark yang belum terkirim (rd) atau sedang diketik tidak ditimpa */
    });
    Object.keys(data).forEach(function (no) { if (data[no].rd) queueRemark(no); });   /* coba kirim ulang remark yang tertunda */
    if (JSON.stringify(data) === before) return;
    save();
    if (typing == null) { if (window.McApp) window.McApp.render(); if (window.CalDetailRefresh) window.CalDetailRefresh(); }
  }
};
/* ---------- Halaman Detail Order ---------- */
/* satu bagian foto: s = 'before' (Start), 'progress', atau 'after' (Finish) */
function slot(o, s, label, date) {
  var r = rec(o.order), no = X.e(o.order);
  return '<div class="cp-slot ' + s + '"><b>' + label + (s === 'progress' ? '' : ' &ndash; ' + (s === 'before' ? 'Start ' : 'Finish ') + fd(date)) + '</b><div class="cp-ph">' +
    r[s].map(function (u, i) { return '<span><img src="' + u + '" alt="Foto ' + label + '"><b data-del="' + s + '" data-i="' + i + '" data-no="' + no + '">&times;</b></span>'; }).join('') +
    '</div><label class="cp-add">+ Foto ' + label + '<input type="file" accept="image/*" multiple hidden data-up="' + s + '" data-no="' + no + '"></label></div>';
}
function block(o) {
  var r = rec(o.order), st = window.OrderStatus(o), n = window.mcKey(o.equipmentNo), m = X.mc[n] || [], rm = r.remark || o.remark || '';
  return '<div class="cp-blk"><h4>Order ' + X.e(o.order) + ' <span class="pill pill-' + st.replace(' ', '') + '">' + st + '</span></h4>' +
    '<div class="cp-info">Machine: ' + X.e(X.machineLabel(n, o.machineName || m[0])) + '</div>' +
    window.McOrders.deleteHtml(o) + window.McExt.infoHtml(o) +
    '<div class="cp-range"><span>&#9654; MULAI<br><b>' + fd(o.plannedStart) + '</b></span><i></i><span>&#9873; SELESAI<br><b>' + fd(o.finish || o.plannedStart) + '</b></span><em>' + days(o) + '</em></div>' +
    '<div class="cp-info">' + X.e(o.description || '') + '</div>' +
    window.McFlow.spare(o) +
    slot(o, 'before', 'Maintenance (sebelum)', o.actStart || o.plannedStart) + slot(o, 'progress', 'Progress', null) + slot(o, 'after', 'Completion', o.actFinish || o.finish) + window.McExt.histHtml(o.order) +
    '<div class="cp-slot"><b>Remark</b><textarea data-remark="' + X.e(o.order) + '" placeholder="Tulis remark...">' + X.e(rm) + '</textarea></div></div>';
}
/* tambah foto satu per satu (diperkecil dulu oleh Dummy.ph.shrink); done(pesan) dipanggil setelah selesai */
/* ---------- Kirim ke Google Sheets / Drive (lewat js/sheetspost.js; kalau belum diisi alamatnya, semua tetap di browser) ---------- */
function sp() { return window.SheetPost && window.SheetPost.enabled() ? window.SheetPost : null; }
function note(t) { var m = $('od-m'); if (m) m.textContent = t; }
var timers = {};
function sendRemark(no) {
  var t = rec(no).remark || '';
  note('Menyimpan remark ke Google Sheets...');
  sp().remark(no, t, function (err) {
    if (err) { note('Remark tersimpan di browser, tetapi gagal dikirim ke Google Sheets: ' + err.message + ' (akan dicoba lagi)'); return; }
    if ((rec(no).remark || '') === t) { rec(no).rd = 0; save(); }   /* rd = 1 selama remark belum sampai ke Sheets */
    note('Remark tersimpan ke Google Sheets.');
  });
}
function queueRemark(no) {   /* kirim 1,2 detik setelah berhenti mengetik, bukan tiap huruf */
  if (!sp()) return;
  clearTimeout(timers[no]); timers[no] = setTimeout(function () { sendRemark(no); }, 1200);
}
function dropPhoto(no, s, i, redraw) {
  var u = rec(no)[s].splice(i, 1)[0];
  save(); redraw();
  if (u && /^https?:/.test(u) && sp()) sp().removePhoto(no, u, function (err) {
    if (err) note('Foto dihapus di layar ini, tetapi gagal dihapus di Google Drive: ' + err.message + ' (foto bisa muncul lagi saat sinkron berikutnya)');
  });
}
/* tambah foto satu per satu (diperkecil dulu oleh Dummy.ph.shrink); done(pesan) dipanggil setelah selesai */
function addFiles(no, s, files, done) {
  var fs = Array.prototype.slice.call(files), a = rec(no)[s], msg = '';
  (function next() {
    if (!fs.length) { done(msg); return; }
    if (a.length >= MAX_PHOTO) { msg = 'Maksimal ' + MAX_PHOTO + ' foto per bagian.'; fs = []; return next(); }
    X.ph.shrink(fs.shift(), function (u) {
      if (!u) { next(); return; }
      if (sp()) {   /* kirim ke Google Drive; di browser hanya disimpan link-nya */
        note('Mengirim foto ke Google Drive...');
        sp().photo(no, s, u, function (err, url) {
          if (err) { msg = 'Foto gagal dikirim ke Google Drive: ' + err.message; fs = []; } else { a.push(url); save(); }
          next();
        });
        return;
      }
      a.push(u); if (!save()) { a.pop(); msg = 'Penyimpanan browser penuh. Hapus foto dulu.'; fs = []; }
      next();
    });
  })();
}
window.CalDetail = {
  html: block,
  /* pasang aksi (hapus foto, upload foto, remark, Edit, Hapus order) ke wadah halaman detail */
  bind: function (root, redraw, gone) {
    root.onclick = function (ev) {
      var t = ev.target, g = function (a) { return t.getAttribute && t.getAttribute(a); }, v, s = g('data-del');
      if ((v = g('data-edit'))) { window.McExt.form(window.McOrders.find(v)); return; }
      if ((v = g('data-delo'))) { if (confirm('Hapus order ' + v + '?')) { window.McOrders.remove(v); gone(); } return; }
      if (s) { dropPhoto(g('data-no'), s, +g('data-i'), redraw); }    };
    root.onchange = function (ev) {
      var t = ev.target, s = t.getAttribute('data-up');
      if (s) addFiles(t.getAttribute('data-no'), s, t.files, redraw);
    };
    root.oninput = function (ev) { var no = ev.target.getAttribute('data-remark'); if (no != null) { rec(no).remark = ev.target.value; rec(no).rd = 1; save(); queueRemark(no); } };  }
};

/* ---------- Pop-up order per tanggal ---------- */
var STATUS_COLOR = { Completed: '#2e7d32', Planned: '#1f6fb2', 'In Progress': '#ef6c00', Overdue: '#c62828', Cancelled: '#757575' };
var DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], dayKey = null;
function buildDay() {
  var d = document.createElement('div');
  d.id = 'cd-pop'; d.className = 'cp-pop'; d.hidden = true;
  d.innerHTML = '<div><div class="cp-h"><b id="cd-t"></b><button id="cd-x" aria-label="Tutup">&times;</button></div><div id="cd-b"></div></div>';
  document.body.appendChild(d);
  d.onclick = function (ev) {
    var t = ev.target, r = t.closest && t.closest('[data-open]');
    if (t === d || t.id === 'cd-x') { d.hidden = true; return; }
    if (r) { d.hidden = true; window.McFlow.show(r.getAttribute('data-open')); }   /* klik order -> halaman Detail Order */
  };
}
function dayDraw() {
  var os = (X.covering && dayKey) ? X.covering(dayKey) : [], dt = new Date(dayKey + 'T00:00:00Z');
  $('cd-t').textContent = DAY_NAMES[dt.getUTCDay()] + ', ' + fd(dayKey) + ' - ' + os.length + ' order';
  $('cd-b').innerHTML = os.length ? os.map(function (o) {
    var st = window.OrderStatus(o), n = window.mcKey(o.equipmentNo), no = X.e(o.order);
    return '<div class="cd-r" data-open="' + no + '"><div><b>' + X.e(X.machineLabel(n, o.machineName || (X.mc[n] || [])[0])) + '</b>' +
      '<span>Order ' + no + ' <span class="pill" style="background:' + STATUS_COLOR[st] + '">' + st + '</span>' + (window.McExt.resched(o) ? '<span class="tag-rs">↻ Reschedule</span>' : '') + '</span>' +
      (o.description ? '<span>' + X.e(o.description) + '</span>' : '') + '</div>' +
      '<div class="cd-a"><button type="button" class="rp-b blue" data-open="' + no + '">Buka detail</button></div></div>';
  }).join('') : '<p class="cp-info">Tidak ada maintenance pada tanggal ini.</p>';
}
window.CalDayPop = function (k) {
  if (!$('cd-pop')) buildDay();
  dayKey = k; dayDraw(); $('cd-pop').hidden = false;
};
window.CalDetailRefresh = function () { if ($('cd-pop') && !$('cd-pop').hidden) dayDraw(); };

/* tombol "Detail" di tabel daftar order -> halaman Detail Order */
$('mc-table').addEventListener('click', function (ev) {
  var no = ev.target.getAttribute && ev.target.getAttribute('data-detail');
  if (no) window.McFlow.show(no);
});
})();