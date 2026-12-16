/* =====================================================================
   mcmat.js - Menu 02 Maintenance Calendar: material yang dipakai per order (pop-up Detail).
     - Daftar material milik order: dicari dari data Inventory (Min_Max_Stok) sesuai Plant order,
       diisi Qty, bisa ditambah / dihapus. Disimpan di localStorage (key pm.mcMat.v1), demo.
     - Kalau order belum punya daftar sendiri, ditampilkan material Inventory yang terkait mesin itu
       (kolom Machine_No) sebagai acuan sementara. Hanya terisi kalau Google Sheet berhasil dibaca.
     - Usulan untuk B2E: ganti dengan komponen / reservasi material order dari SAP (perlu konfirmasi IT).
   Dihubungkan oleh calphoto.js lewat window.McMat.html(o). Perubahan masuk ke History order.
   ===================================================================== */
(function () {
var KM = 'pm.mcMat.v1', store = rd();

function $(i) { return document.getElementById(i); }
function rd() { try { return JSON.parse(localStorage.getItem(KM)) || {}; } catch (e) { return {}; } }
function wr() { try { localStorage.setItem(KM, JSON.stringify(store)); return true; } catch (e) { return false; } }
function esc(s) { return window.Dummy.e(s == null ? '' : String(s)); }
function inv() { return window.DemoData.materials || []; }
function find(plant, code) { var m = inv(), i; for (i = 0; i < m.length; i++) if (m[i].plant === plant && m[i].material === code) return m[i]; return null; }
function related(o) {
  var n = String(o.equipmentNo).slice(-5);
  return inv().filter(function (m) { return m.plant === o.plant && m.machine && String(m.machine).slice(-5) === n; });
}
function row(code, desc, qty, m, x) {
  var low = m && qty !== '-' && m.actual < qty;
  return '<tr><td>' + esc(code) + '</td><td>' + esc(desc || '-') + '</td><td>' + qty + '</td><td' + (low ? ' style="color:#c62828"' : '') + '>' +
    (m ? m.actual + (low ? ' (kurang)' : '') : '-') + '</td><td>' + x + '</td></tr>';
}

function html(o) {
  var mine = store[o.order] || [], rel = mine.length ? [] : related(o), no = esc(o.order),
    ok = window.McExt.can('edit') && window.McExt.status(o) !== 'Cancelled', body, h;
  body = mine.map(function (x, i) {
    var m = find(o.plant, x.m);
    return row(x.m, m ? m.description : x.d, x.q, m, ok ? '<b class="mm-x" data-mm-del="' + no + '" data-i="' + i + '" title="Hapus">&times;</b>' : '');
  }).join('') + rel.map(function (m) { return row(m.material, m.description, '-', m, ''); }).join('');
  h = '<div class="cp-slot"><b>Material maintenance</b>';
  h += body ? '<table class="dt"><tr><th>Material</th><th>Description</th><th>Qty</th><th>Stok plant</th><th></th></tr>' + body + '</table>'
            : '<div class="cp-info">Belum ada material untuk order ini.</div>';
  if (rel.length) h += '<div class="cp-info">Material terkait mesin ini dari data Inventory (acuan sementara). Tambahkan material di bawah untuk membuat daftar milik order ini.</div>';
  if (ok) h += '<div class="mm-add"><input data-mm-q="' + no + '" data-plant="' + esc(o.plant) + '" autocomplete="off" placeholder="Cari kode / deskripsi material">' +
    '<input class="mm-qty" type="number" min="1" step="1" value="1"><button type="button" class="rp-b blue" data-mm-add="' + no + '">Tambah</button>' +
    '<div class="mm-r"></div><div class="cp-info mm-m"></div></div>';
  return h + '</div>';
}

document.addEventListener('input', function (ev) {
  var t = ev.target, q = t.getAttribute && t.getAttribute('data-mm-q'), tk, out = [], m, i, r;
  if (q == null) return;
  t.removeAttribute('data-code');
  tk = t.value.toLowerCase().split(/\s+/).filter(Boolean);
  m = inv();
  for (i = 0; tk.length && i < m.length && out.length < 8; i++) {
    if (m[i].plant !== t.getAttribute('data-plant')) continue;
    r = (m[i].material + ' ' + m[i].description).toLowerCase();
    if (tk.every(function (w) { return r.indexOf(w) >= 0; })) out.push(m[i]);
  }
  t.parentNode.querySelector('.mm-r').innerHTML = out.map(function (x) { return '<button type="button" data-mm-pick="' + esc(x.material) + '">' + esc(x.material + ' - ' + x.description) + '</button>'; }).join('');
});

document.addEventListener('click', function (ev) {
  var t = ev.target, g = function (a) { return t.getAttribute && t.getAttribute(a); }, no, inp, code, q, list, hit, msg, box;
  if (g('data-mm-pick')) {
    box = t.closest('.mm-add'); inp = box.querySelector('[data-mm-q]'); inp.value = g('data-mm-pick'); inp.setAttribute('data-code', g('data-mm-pick')); box.querySelector('.mm-r').innerHTML = '';
  } else if (g('data-mm-add')) {
    box = t.closest('.mm-add'); no = g('data-mm-add'); inp = box.querySelector('[data-mm-q]'); msg = box.querySelector('.mm-m');
    code = inp.getAttribute('data-code'); q = Number(box.querySelector('.mm-qty').value);
    hit = code && find(inp.getAttribute('data-plant'), code);
    if (!hit) { msg.textContent = 'Pilih material dari daftar hasil pencarian.'; return; }
    if (!(q > 0) || q !== Math.floor(q)) { msg.textContent = 'Qty harus bilangan bulat lebih dari 0.'; return; }
    list = store[no] || (store[no] = []);
    list.some(function (x) { if (x.m === code) { x.q += q; return true; } }) || list.push({ m: code, d: hit.description, q: q });
    wr(); window.McExt.log(no, 'Material ditambah: ' + code + ' x ' + q); window.McExt.flush();
    window.CalDetailRefresh();
  } else if (g('data-mm-del')) {
    no = g('data-mm-del'); list = store[no] || []; hit = list.splice(+g('data-i'), 1)[0];
    if (hit) { wr(); window.McExt.log(no, 'Material dihapus: ' + hit.m); window.McExt.flush(); }
    window.CalDetailRefresh();
  }
});

function drop(no) { if (store[no]) { delete store[no]; wr(); } }

/* Dipakai halaman sparepart (mcflow.js): daftar material order + stok Inventory-nya */
function rows(o) {
  var mine = store[o.order] || [], rel = mine.length ? [] : related(o), ok = window.McExt.can('edit') && window.McExt.status(o) !== 'Cancelled';
  return { ok: ok, own: !!mine.length, rel: rel.length > 0, items: mine.map(function (x, i) {
    var m = find(o.plant, x.m); return { code: x.m, desc: m ? m.description : x.d, qty: x.q, inv: m, i: i };
  }).concat(rel.map(function (m) { return { code: m.material, desc: m.description, qty: null, inv: m, i: -1 }; })) };
}
function addHtml(o) {
  var no = esc(o.order);
  return '<div class="mm-add"><input data-mm-q="' + no + '" data-plant="' + esc(o.plant) + '" autocomplete="off" placeholder="Cari kode / deskripsi material">' +
    '<input class="mm-qty" type="number" min="1" step="1" value="1"><button type="button" class="rp-b blue" data-mm-add="' + no + '">Tambah sparepart</button>' +
    '<div class="mm-r"></div><div class="cp-info mm-m"></div></div>';
}

window.McMat = { html: html, drop: drop, rows: rows, addHtml: addHtml };
})();
