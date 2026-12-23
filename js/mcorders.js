/* =====================================================================
   mcorders.js - Menu 02 Maintenance Calendar: transaksi order.
   - Add Order (satu per satu) dan Import Excel / CSV (massal), khusus maintenance preventif
   - Nomor order dibuat otomatis berurutan (PM-00001, PM-00002, ...) supaya tidak pernah ganda
   - Status SAP per order: Created / Release / TECO (diubah di pop-up Detail)
   - Tersinkronisasi dengan Google Sheets (tab Order_Baru) lewat window.SheetPost
   Disimpan juga di localStorage browser ini sebagai cache.
   Order dari Google Sheets tidak diubah: order input digabung lewat DemoData.orders.
   Bergantung pada: DemoData (data.js), Calc (calc.js), Dummy (dummy.js). Dimuat sebelum sheets.js dan ui.js.
   ===================================================================== */
(function () {
var D = window.DemoData, X = window.Dummy, KO = 'pm.mcOrders.v1';
var PLANTS = { '6410': 'Cikarang', '6420': 'Karawang' };
var base = D.orders || [], local = read(KO, []), cache = null;

function $(i) { return document.getElementById(i); }
function esc(s) { return X.e(s == null ? '' : String(s)); }
function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

/* ---- DemoData.orders = order dari Sheets + order input, dengan status SAP yang diubah ---- */
function merged() {
  if (cache) return cache;
  cache = base.concat(local).map(function (o) {
    var c = {}, k;
    for (k in o) c[k] = o[k];
    return window.McExt.apply(c);
  });
  return cache;
}
Object.defineProperty(D, 'orders', {
  configurable: true, enumerable: true, get: merged,
  set: function (v) { base = v || []; cache = null; }   /* ui.js mengisi ulang dari Sheets */
});

/* ---- validasi dan pembuatan order ---- */
function validIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s; }
function iso(v) {
  var s, m;
  if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  s = String(v == null ? '' : v).trim();
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (m) s = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return validIso(s) ? s : '';
}
function plantCode(v) { var k; v = String(v == null ? '' : v).trim().toLowerCase(); for (k in PLANTS) if (k === v || PLANTS[k].toLowerCase() === v) return k; return ''; }
/* Status dashboard dari teks (import): Planned / In Progress / Completed / Cancelled, kosong atau lainnya = Planned */
function parseStatus(v) {
  v = String(v == null ? '' : v).trim().toLowerCase();
  if (/^(complete|completed|teco)$/.test(v)) return 'Completed';
  if (/^in[ _-]?progress$/.test(v)) return 'In Progress';
  if (/^cancel/.test(v)) return 'Cancelled';
  return 'Planned';
}
/* nomor mesin dari teks: '74050', '74050 BILLET HEATER', 'AC 16', 'P1-1/F2 WATER SUPPLY'. Yang paling panjang menang; huruf besar/kecil tidak dibedakan. */
function pickMachine(v) {
  var s = String(v == null ? '' : v).trim(), m = /^(\d{5})(\s|$)/.exec(s), l = s.toLowerCase(), best = '', k;
  if (m) return X.mc[m[1]] ? m[1] : '';
  for (k in X.mc) if (k.length > best.length && (l === k.toLowerCase() || l.indexOf(k.toLowerCase() + ' ') === 0)) best = k;
  return best;
}
/* Semua order di sini preventif. Kolom type di data tetap terisi: tipe yang paling banyak dipakai di data. */
function mainType() {
  var c = {}, best = '', n = 0;
  base.forEach(function (o) { c[o.type] = (c[o.type] || 0) + 1; if (c[o.type] > n) { n = c[o.type]; best = o.type; } });
  return best;
}
/* Nomor order otomatis: PM-00001, PM-00002, ... (lanjut dari nomor PM terbesar yang ada) */
/* Buang sisa data lama (status, History, material, foto, remark) yang masih memakai nomor order ini */
function forget(no) {
  window.McExt.drop(no); window.McMat.drop(no);
  if (window.OrderExtra) window.OrderExtra.drop(no);
}
function lastSeq() { var max = 0; merged().forEach(function (o) { var m = /^PM-(\d+)$/.exec(String(o.order)); if (m && +m[1] > max) max = +m[1]; }); return max; }
function fmtNo(n) { return 'PM-' + ('0000' + n).slice(-5); }
/* Pilihan Description standar (sama dengan mcext.js). Teks lain = pekerjaan lain (tampil sebagai Other). */
var STD = ['Annual Check Machine', 'Calibration', 'Penggantian Meshbelt', 'Penggantian Filter Dust Collector'];
function descOf(v) {
  var t = String(v == null ? '' : v).trim(), i;
  for (i = 0; i < STD.length; i++) if (STD[i].toLowerCase() === t.toLowerCase()) return STD[i];
  return /^other$/i.test(t) ? '' : t;
}
function filled(v) { return v !== '' && v != null; }
function mk(r, remote) {   /* remote = order dari Sheets: status Cancelled boleh, alasan batal ikut dibaca */
  var eq = pickMachine(r.equipment_no) || window.mcKey(r.equipment_no);
  var st = iso(r.planned_start), fi = filled(r.finish) ? iso(r.finish) : '', as = filled(r.actual_start) ? iso(r.actual_start) : '', af = filled(r.actual_finish) ? iso(r.actual_finish) : '';
  var plant = plantCode(r.plant), mc = X.mc[eq], name = mc ? mc[0] : String(r.machine_name || '').trim(), s = parseStatus(r.status), ds = descOf(r.description);
  if (!eq) return { err: 'kolom Machine kosong' };
  if (!name) return { err: 'mesin ' + eq + ' tidak dikenal, cek kolom Machine (atau isi kolom machine_name)' };
  if (!plant) return { err: 'Plant harus Cikarang / Karawang (atau 6410 / 6420)' };
  if (!ds) return { err: 'Description kosong (untuk pekerjaan lain, tulis deskripsinya, bukan kata Other)' };
  if (!st) return { err: 'Planned Start kosong atau tidak valid' };
  if (filled(r.finish) && !fi) return { err: 'Planned Finish tidak valid' };
  if (fi && fi < st) return { err: 'Planned Finish lebih awal dari Planned Start' };
  if (filled(r.actual_start) && !as) return { err: 'Actual Start tidak valid' };
  if (filled(r.actual_finish) && !af) return { err: 'Actual Finish tidak valid' };
  if (af && !as) return { err: 'Actual Finish diisi tetapi Actual Start kosong' };
  if (af && af < as) return { err: 'Actual Finish lebih awal dari Actual Start' };
  if (s === 'Cancelled' && !remote) return { err: 'status Cancelled tidak bisa diimpor, pakai Cancel order di pop-up Detail (perlu alasan)' };
  if (s === 'In Progress' && !as) return { err: 'status In Progress memerlukan Actual Start' };
  if (s === 'Completed' && !(as && af)) return { err: 'status Completed memerlukan Actual Start dan Actual Finish' };
  return { o: {
    order: String(r.order == null ? '' : r.order).trim(), equipmentNo: eq, type: mainType(),
    description: ds, plannedStart: st, plant: plant, finish: fi || null, actStart: as, actFinish: af,
    range: String(r.range || '').trim() || null, status: s === 'Completed' ? 'Complete' : 'Overdue / Not Complete', mstatus: s, machineName: name,
    factory: mc ? mc[1] : null, line: mc ? mc[2] : null, section: null, local: true,
    cancelReason: remote && s === 'Cancelled' ? String(r.cancel_reason || '').trim() : '',
    origStart: filled(r.original_start) ? iso(r.original_start) : ''
  } };
}
function key(o) { return window.mcKey(o.equipmentNo) + '|' + o.plannedStart + '|' + String(o.description || '').toLowerCase(); }

/* ---- kirim order ke Google Sheets lewat SheetPost (batch 25 order) ---- */
function toPayload(o) {
  return {
    order: o.order,
    plant: o.plant,
    equipment_no: window.mcKey(o.equipmentNo),
    machine_name: o.machineName || '',
    description: o.description || '',
    range: o.range || '',
    original_start: o.origStart || '',
    planned_start: o.plannedStart || '',
    finish: o.finish || '',
    actual_start: o.actStart || '',
    actual_finish: o.actFinish || '',
    status: o.mstatus || 'Planned',
    cancel_reason: o.cancelReason || ''
  };
}

/* ---- kirim hasil Edit / Cancel satu order ke tab Order_Baru. Gagal = ditandai belum terkirim, dicoba lagi tiap pull ---- */
function pushEdit(no, quiet) {
  var o = merged().filter(function (x) { return String(x.order) === String(no); })[0], P = window.SheetPost;
  if (!o || !o.local || !P || !P.enabled()) return;
  window.McExt.pend(no, 1);
  function fail(err) {
    if (window.console) console.warn('SheetPost.updateOrder gagal: ' + err.message);
    if (!quiet) alert('Perubahan order ' + no + ' tersimpan di browser ini, tetapi belum terkirim ke Google Sheets: ' + err.message + '\nAkan dicoba lagi otomatis.');
  }
  P.updateOrder(no, { planned_start: o.plannedStart || '', finish: o.finish || '', actual_start: o.actStart || '', actual_finish: o.actFinish || '', status: o.mstatus || 'Planned', description: o.description || '', cancel_reason: o.cancelReason || '' }, function (err, res) {
    if (err) return fail(err);
    if (res && res.found === false) {   /* belum ada di Sheets: kirim sebagai order baru */
      return P.orders([toPayload(o)], function (e2, r2) {
        if (e2) return fail(e2);
        if (r2 && r2.failed && r2.failed.length) return fail(new Error(r2.failed[0].error));
        window.McExt.pend(no, 0);
      });
    }
    window.McExt.pend(no, 0);
  });
}

function pushOrders(orders) {
  if (!window.SheetPost || !window.SheetPost.enabled() || !orders.length) return;
  var batch = 25, i = 0;
  function next() {
    var chunk = orders.slice(i, i + batch).map(toPayload);
    if (!chunk.length) return;
    i += batch;
    window.SheetPost.orders(chunk, function (err, res) {
      if (err) {
        if (window.console) console.warn('SheetPost.orders gagal: ' + err.message);
        return;
      }
      if (res && res.failed && res.failed.length && window.console) {
        console.warn('Sebagian order ditolak Sheets:', res.failed);
      }
      next();
    });
  }
  next();
}

/* rows = daftar objek berkunci nama kolom. Nomor order kosong = dibuat otomatis berurutan. */
function addMany(rows) {
  var have = {}, seen = {}, backup = local.slice(), seq = lastSeq(), addedObjs = [], res = { added: 0, dup: 0, bad: [], nos: [] };
  merged().forEach(function (o) { have[String(o.order)] = 1; seen[key(o)] = 1; });
  rows.forEach(function (r, i) {
    var m = mk(r), o;
    if (m.err) { res.bad.push('Baris ' + (i + 2) + ': ' + m.err); return; }
    o = m.o;
    if (o.order && have[o.order]) { res.dup++; return; }
    if (seen[key(o)]) { res.dup++; return; }
    if (!o.order) { do { seq++; o.order = fmtNo(seq); } while (have[o.order]); }
    have[o.order] = 1; seen[key(o)] = 1; local.push(o); addedObjs.push(o); res.nos.push(o.order); res.added++; forget(o.order); window.McExt.log(o.order, 'Order dibuat');
  });
  if (res.added) window.McExt.flush();
  if (res.added && !write(KO, local)) {
    local = backup; res.added = 0; res.nos = []; addedObjs = [];
    res.bad.push('Penyimpanan browser penuh, tidak ada order yang tersimpan.');
  }
  cache = null;
  if (addedObjs.length) pushOrders(addedObjs);
  return res;
}

/* ---- baca file CSV / Excel ---- */
function csv(t) {
  var rows = [], r = [], f = '', q = false, i, c, first = t.split('\n')[0], d = first.split(';').length > first.split(',').length ? ';' : ',';
  t = t.replace(/^\uFEFF/, '');
  for (i = 0; i < t.length; i++) {
    c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === d) { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; rows.push(r); r = []; }
    else f += c;
  }
  if (f !== '' || r.length) { r.push(f); rows.push(r); }
  return rows;
}
var ALIAS = { machine: 'equipment_no', equipment: 'equipment_no', machine_no: 'equipment_no', no_mesin: 'equipment_no', start: 'planned_start', planned_finish: 'finish' };
function objs(rows) {
  var h = (rows.shift() || []).map(function (x) { var k = String(x).toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); return ALIAS[k] || k; });
  return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); }).map(function (r) {
    var o = {}; h.forEach(function (k, i) { o[k] = r[i]; }); return o;
  });
}

/* ---- pop-up (memakai gaya .cp-pop yang sama dengan pop-up Detail) ---- */
function close() { $('mo-pop').hidden = true; if (window.McApp) window.McApp.render(); }
function modal(title, html) {
  var d = $('mo-pop');
  if (!d) {
    d = document.createElement('div'); d.id = 'mo-pop'; d.className = 'cp-pop'; d.hidden = true;
    d.innerHTML = '<div><div class="cp-h"><b id="mo-t"></b><button id="mo-x" aria-label="Tutup">&times;</button></div><div id="mo-b"></div></div>';
    document.body.appendChild(d);
    d.onclick = function (ev) { if (ev.target === d || ev.target.id === 'mo-x') close(); };
  }
  $('mo-t').textContent = title; $('mo-b').innerHTML = html; d.hidden = false;
}
function msg(text, bad) { var m = $('mo-m'); m.className = 'mo-m ' + (bad ? 'bad' : 'ok'); m.innerHTML = text; }
function report(res) {
  var t = (res.nos.length === 1 ? 'Order ' + res.nos[0] + ' ditambahkan' : res.added + ' order ditambahkan') + (res.dup ? ', ' + res.dup + ' dilewati (sudah ada)' : '') + (res.bad.length ? ', ' + res.bad.length + ' ditolak' : '') + '.';
  if (res.bad.length) t += '<br>' + res.bad.slice(0, 6).map(esc).join('<br>') + (res.bad.length > 6 ? '<br>dan ' + (res.bad.length - 6) + ' lainnya.' : '');
  msg(t, !res.added && (res.bad.length || res.dup));
}

function addForm() {
  var list = Object.keys(X.mc).sort().map(function (n) { return '<option value="' + esc(X.mc[n] ? n + ' ' + X.mc[n][0] : n) + '">'; }).join('');
  var opt = function (a) { return a.map(function (v) { return '<option value="' + v[0] + '">' + v[1] + '</option>'; }).join(''); };
  modal('Add order',
    '<div class="mo-f">' +
    '<label>Nomor Order<input id="mo-order" readonly></label>' +
    '<label>Plant<select id="mo-plant">' + opt(Object.keys(PLANTS).map(function (k) { return [k, PLANTS[k]]; })) + '</select></label>' +
    '<label class="w">Machine<input id="mo-mc" list="mo-mcl" autocomplete="off" placeholder="Ketik nomor atau nama mesin, lalu pilih dari daftar"><datalist id="mo-mcl">' + list + '</datalist></label>' +
    '<label>Range<input id="mo-range"></label>' +
    '<label>Planned start<input id="mo-start" type="date"></label>' +
    '<label>Planned finish<input id="mo-fin" type="date"></label>' +
    window.McExt.descHtml('mo', 'Annual Check Machine') + '</div>' +
    '<div class="mo-m" id="mo-m"></div><button type="button" class="rp-b blue" id="mo-save">Simpan order</button>');
  var nextNo = function () { $('mo-order').value = fmtNo(lastSeq() + 1); };
  nextNo();
  window.McExt.descBind('mo');
  $('mo-mc').oninput = function () {   /* Range ikut mesin: isi otomatis dari order lain mesin yang sama */
    var n = pickMachine(this.value), f = merged().filter(function (o) { return window.mcKey(o.equipmentNo) === n && o.range; })[0];
    if (n) $('mo-range').value = f ? f.range : (X.mc[n] && X.mc[n][5]) || '';
  };
  $('mo-save').onclick = function () {
    var res;
    if (!pickMachine($('mo-mc').value)) { msg('Pilih mesin dari daftar: ketik nomor atau nama mesin, lalu pilih salah satu.', 1); return; }
    if (!window.McExt.descVal('mo')) { msg('Isi deskripsi pekerjaan untuk pilihan Other.', 1); return; }
    res = addMany([{
      equipment_no: $('mo-mc').value, plant: $('mo-plant').value, description: window.McExt.descVal('mo'),
      planned_start: $('mo-start').value, finish: $('mo-fin').value, range: $('mo-range').value
    }]);
    if (res.added) {   /* tersimpan: tutup form, kalender pindah ke bulan dan tanggal Start order */
      $('mo-pop').hidden = true; window.McApp.goTo($('mo-start').value, res.nos[0]);
    }
    else if (res.bad.length) msg(esc(res.bad[0].replace(/^Baris \d+: /, '')), 1);
    else msg('Order untuk mesin, tanggal Start, dan description yang sama sudah ada.', 1);
  };
}

function template() {   /* judul kolom = judul kolom tabel; contoh memakai mesin yang ada di daftar */
  var n = Object.keys(X.mc).sort()[0], m = '"' + n + ' ' + X.mc[n][0].replace(/"/g, '""') + '"', a = document.createElement('a');
  var t = 'Plant,Order,Machine,Description,Range,Planned Start,Planned Finish,Actual Start,Actual Finish,Status\n' +
    'Cikarang,,' + m + ',Annual Check Machine,A,2026-12-20,2026-12-22,,,Planned\n' +
    'Karawang,,' + m + ',Calibration,,2026-11-10,2026-11-11,2026-11-10,2026-11-12,Completed\n';
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + t], { type: 'text/csv' })); a.download = 'template-order-maintenance.csv'; a.click();
}
function onFile(f) {
  var rd = new FileReader(), isX = /\.xlsx?$/i.test(f.name);
  rd.onload = function () {
    var rows, wb;
    try {
      if (isX) {
        if (!window.XLSX) throw new Error('Pustaka Excel belum termuat (perlu internet). Simpan file sebagai CSV lalu coba lagi.');
        wb = window.XLSX.read(rd.result, { type: 'array', cellDates: true });
        rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      } else rows = csv(rd.result);
    } catch (e) { msg(esc(e.message), 1); return; }
    report(addMany(objs(rows)));
  };
  if (isX) rd.readAsArrayBuffer(f); else rd.readAsText(f);
}
function importForm() {
  modal('Import orders (Excel / CSV)',
    '<p class="cp-info">Satu baris = satu order preventif. Judul kolom sama dengan tabel: Plant, Order, Machine, Description, Range, Planned Start, Planned Finish, Actual Start, Actual Finish, Status. ' +
    'Wajib: Plant, Machine, Description, Planned Start. Order boleh kosong (nomor dibuat otomatis berurutan). ' +
    'Machine: nomor atau nomor + nama (12194 atau 12194 CNC LATHE; mesin utility memakai tag, mis. P1-1/F2 atau AC 16). Description: Annual Check Machine / Calibration / Penggantian Meshbelt / Penggantian Filter Dust Collector, atau tulis sendiri pekerjaannya (menjadi Other). ' +
    'Status: Planned (kosong), In Progress (perlu Actual Start), atau Completed (perlu Actual Start dan Actual Finish); Cancelled lewat Cancel order di pop-up Detail. ' +
    'Tanggal boleh 2026-12-20 atau 20/12/2026. Order yang sudah ada (nomor sama, atau mesin + Planned Start + Description sama) dilewati.</p>' +
    '<p><button type="button" class="rp-b blue" id="mo-tpl">Unduh template CSV</button></p>' +
    '<p><input type="file" id="mo-file" accept=".xlsx,.xls,.csv"></p><div class="mo-m" id="mo-m"></div>');
  $('mo-tpl').onclick = template;
  $('mo-file').onchange = function () { if (this.files[0]) onFile(this.files[0]); this.value = ''; };
}

/* ---- dipakai calphoto.js (pop-up Detail) & sheetspost.js (pull) ---- */
window.McOrders = {
  refresh: function () { cache = null; },
  find: function (no) { return merged().filter(function (o) { return String(o.order) === String(no); })[0]; },
  remove: function (no) {
    local = local.filter(function (o) { return o.order !== no; });
    write(KO, local); forget(no); window.McExt.flush(); cache = null;
    if (window.SheetPost && window.SheetPost.enabled()) {
      window.SheetPost.removeOrder(no, function (err) {
        if (err && window.console) console.warn('SheetPost.removeOrder gagal: ' + err.message);
      });
    }
  },
  pushEdit: pushEdit,
  mergeRemote: function (remoteOrders) {
    if (!Array.isArray(remoteOrders) || !remoteOrders.length) return;
    var at = {}, changed = false, retry = [], KEYS = ['plannedStart', 'finish', 'actStart', 'actFinish', 'mstatus', 'status', 'description', 'cancelReason', 'origStart'];
    local.forEach(function (o, i) { at[String(o.order)] = i; });
    remoteOrders.forEach(function (r) {
      if (!r || !r.order) return;
      var no = String(r.order), i = at[no], m = mk(r, 1), o;
      if (m.err || !m.o) return;
      if (i == null) {   /* order baru dari Sheets */
        local.push(m.o); at[no] = local.length - 1; changed = true;
        return;
      }
      if (window.McExt.pend(no)) { retry.push(no); return; }   /* perubahan lokal belum terkirim: jangan ditimpa */
      o = local[i];
      if (KEYS.every(function (k) { return String(o[k] == null ? '' : o[k]) === String(m.o[k] == null ? '' : m.o[k]); }) && !window.McExt.hasEdit(no)) return;
      KEYS.forEach(function (k) { o[k] = m.o[k]; });
      window.McExt.settle(no);
      changed = true;
    });
    if (changed) {
      write(KO, local);
      cache = null;
      if (window.McApp && window.McApp.render) window.McApp.render();
      if (window.CalDetailRefresh) window.CalDetailRefresh();
    }
    retry.forEach(function (no) { pushEdit(no, true); });
  },
  deleteHtml: function (o) {
    return o.local && window.McExt.can('add') ? '<div class="cp-info"><button type="button" class="rp-b" data-delo="' + esc(o.order) + '">Hapus order</button></div>' : '';
  }
};

if ($('mo-add')) { $('mo-add').onclick = addForm; $('mo-imp').onclick = importForm; }
})();