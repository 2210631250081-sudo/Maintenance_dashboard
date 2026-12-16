/* Summary (menu 05): satu halaman penuh tanpa scroll. Kanvas setinggi 900 px dan selebar menyesuaikan bentuk layar,
   lalu diskala supaya pas di area yang tersedia (lebar dan tinggi sekaligus).
   Reliability & Cost di kiri; jadwal maintenance dan inventory consumable di kanan.
   Memakai fungsi Calc yang sama dengan menu lain. Klik tanggal di jadwal membuka pop-up nomor dan nama mesin pada tanggal itu. */
(function () {
var D = window.DemoData, C = window.Calc, X = window.Dummy, ch = {}, ym = null, sel = null, dm = {}, pg = 0;   /* pg = halaman tabel Maintenance Performance Detail */
var STAGE_H = 900, MIN_W = 1600, MAX_W = 2400;   /* tinggi kanvas logis tetap; lebarnya mengikuti bentuk layar (antara MIN_W dan MAX_W) */
function $(i) { return document.getElementById(i); }
function e(s) { return X.e(s); }
function nf(n, d) { return n == null || isNaN(n) ? '-' : n.toLocaleString('id-ID', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function tile(c, l, v, u) { return '<div class="sm-t sm-' + c + '"><b>' + v + '</b><span>' + l + (u ? ' <i>' + u + '</i>' : '') + '</span></div>'; }
function draw(id, cfg) {
  if (!window.Chart) return;
  Chart.defaults.global.defaultFontSize = 13; Chart.defaults.global.defaultFontStyle = 'bold'; Chart.defaults.global.defaultFontColor = '#222';
  if (ch[id]) ch[id].destroy();
  ch[id] = new Chart($(id), cfg);
}
function opt(t) { var a = { ticks: { fontSize: 11 } }; return { responsive: true, maintainAspectRatio: false, title: { display: true, text: t, fontSize: 13, padding: 6 }, legend: { display: false }, scales: { xAxes: [a], yAxes: [a] } }; }
function mno(o) { return String(o.equipmentNo).slice(-5); }
function mach() {
  var f = $('sm-fac').value, l = $('sm-line').value, n = $('sm-no').value;
  return Object.keys(X.perf).filter(function (k) { var m = X.mc[k]; return m && (!f || X.plantOf(k) == f) && (!l || m[4] == l) && (!n || k == n); });
}
function mm(k) {   /* perf = [Jam Kerja h, Stop Planning h, Breakdown min, Frequency, Consumable Cost Rp]; rumus slide KALKULASI */
  var p = X.perf[k], lt = p[0] - p[1], bd = p[2] / 60;
  return { k: k, m: X.mc[k], lt: lt, bd: bd, fr: p[3], ir: bd / lt * 100, mttr: bd / p[3], mtbf: lt / p[3], cost: p[4] };
}
function cal(list) {
  var y = +ym.slice(0, 4), m = +ym.slice(5) - 1, off = new Date(Date.UTC(y, m, 1)).getUTCDay(), dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), by = {}, d, k, i,
    h = '<table><tr>' + ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr><tr>';
  list.forEach(function (o) { (by[o.plannedStart] = by[o.plannedStart] || []).push(o); });
  dm = by;
  for (i = 0; i < off; i++) h += '<td></td>';
  for (d = 1; d <= dim; d++) {
    k = ym + '-' + ('0' + d).slice(-2);
    h += '<td' + (by[k] ? ' class="has" data-d="' + k + '"' : '') + '><div class="d">' + d + '</div>' + (by[k] ? '<i class="sm-dot"></i>' : '') + '</td>';
    if ((off + d) % 7 === 0 && d < dim) h += '</tr><tr>';
  }
  return h + '</tr></table>';
}
function build(root) {
  var ks = Object.keys(X.perf);
  function fill(id, a, v) { $(id).innerHTML = '<option value="">All</option>' + a.map(function (x) { return '<option value="' + e(x) + '">' + e(x) + '</option>'; }).join(''); $(id).value = v || ''; }
  function refill() { var f = $('sm-fac').value, l = $('sm-line').value, n = $('sm-no').value, mk, sc = X.sections.filter(function (s) { return !f || (f == 'Karawang') == (s == 'M/ME2 Karawang'); }); if (sc.indexOf(l) < 0) l = ''; fill('sm-line', sc, l); mk = ks.filter(function (k) { return (!f || X.plantOf(k) == f) && (!l || X.mc[k][4] == l); }).sort(); fill('sm-no', mk, mk.indexOf(n) < 0 ? '' : n); }
  function cv(id) { return '<div class="sm-cv"><canvas id="' + id + '"></canvas></div>'; }
  root.innerHTML = '<div class="sm-st" id="sm-stage"><div class="sm-top"><div class="sm-ttl"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>MAINTENANCE CALENDAR &amp; PERFORMANCE DASHBOARD</div>' +
    '<div class="sm-bar"><div class="sm-today">Today<br><b id="sm-today"></b></div><label>Date from<input type="date" id="sm-d1"></label><label>to<input type="date" id="sm-d2"></label><label>Plant<select id="sm-fac"></select></label><label>Section<select id="sm-line"></select></label><label>Machine No.<select id="sm-no"></select></label></div></div>' +
    '<div class="sm-L"><div class="sm-h">Reliability &amp; Cost</div><div class="sm-row" id="sm-k1"></div>' +
    '<div class="sm-mid"><div class="sm-charts">' + cv('sm-c1') + cv('sm-c2') + cv('sm-c3') + '</div><div class="sm-side"><div class="sm-box"><div class="sm-bt">Worst Machine</div><div id="sm-w"></div></div><div class="sm-box"><div class="sm-bt">Detail Masalah</div><div id="sm-d"></div></div></div></div>' +
    '<div class="sm-box sm-grow"><div class="sm-bt">Maintenance Performance Detail</div><div id="sm-tb"></div></div></div>' +
    '<div class="sm-R"><div class="sm-row" id="sm-k2"></div><div class="sm-box"><div class="sm-bt"><button id="sm-prev">&lsaquo;</button> Maintenance Schedule &ndash; <span id="sm-ct"></span> <button id="sm-next">&rsaquo;</button><span class="sm-lg"><i class="sm-dot"></i> PM Plan</span></div><div class="sm-cal" id="sm-cal"></div></div>' +
    '<div class="sm-h">Consumable Inventory Spare Part</div><div class="sm-row" id="sm-k3"></div><div class="sm-row sm-2">' + cv('sm-c4') + cv('sm-c5') + '</div>' +
    '<div class="sm-box sm-stk"><div class="sm-bt">Stock Status</div><div class="sm-sb" id="sm-sb"></div></div>' +
    '<div class="sm-bot"><div class="sm-box"><div class="sm-bt">Top 10 Low Stock &amp; Out of Stock</div><div id="sm-top"></div></div><div class="sm-col" id="sm-k4"></div></div></div>' +
    '<div class="sm-pop" id="sm-pop" hidden><div><div class="sm-bt"><span id="sm-pt"></span><button id="sm-px">&times;</button></div><table><tr><th>Machine No.</th><th>Machine Name</th><th>Line</th></tr><tbody id="sm-pb"></tbody></table><div class="cp-ph" id="sm-pp"></div></div></div></div>';
  fill('sm-fac', ['Cikarang', 'Karawang']); refill();
  $('sm-fac').onchange = $('sm-line').onchange = function () { refill(); pg = 0; render(); }; $('sm-no').onchange = $('sm-d2').onchange = function () { pg = 0; render(); };
  $('sm-tb').onclick = function (ev) { var g = ev.target.getAttribute && ev.target.getAttribute('data-pg'); if (g != null) { pg = +g; render(); } };
  $('sm-d1').onchange = function () { if (this.value) ym = this.value.slice(0, 7); pg = 0; render(); };
  $('sm-prev').onclick = function () { ym = C.mAdd(ym, -1); render(); };
  $('sm-next').onclick = function () { ym = C.mAdd(ym, 1); render(); };
  $('sm-w').onclick = function (ev) { var el = ev.target; while (el && el !== this && !el.getAttribute('data-w')) el = el.parentNode; if (el && el !== this) { sel = el.getAttribute('data-w'); render(); } };
  $('sm-cal').onclick = function (ev) {
    var el = ev.target, k, s = {}, h = '';
    while (el && el !== this && !el.getAttribute('data-d')) el = el.parentNode;
    if (!el || el === this) return;
    k = el.getAttribute('data-d');
    (dm[k] || []).forEach(function (o) { var n = mno(o); if (s[n]) return; s[n] = 1; h += '<tr><td>' + n + '</td><td>' + e(o.machineName || (X.mc[n] ? X.mc[n][0] : '')) + '</td><td>' + e(o.line || (X.mc[n] ? X.mc[n][2] : '')) + '</td></tr>'; });
    $('sm-pt').textContent = k + ' - ' + Object.keys(s).length + ' machines'; $('sm-pb').innerHTML = h; $('sm-pp').innerHTML = X.ph.get(k).map(function (u) { return '<span><img src="' + u + '"></span>'; }).join(''); $('sm-pop').hidden = false;
  };
  $('sm-pop').onclick = function (ev) { if (ev.target === this || ev.target.id === 'sm-px') this.hidden = true; };
}
/* Satu layar penuh: tinggi kanvas tetap (STAGE_H), lebarnya mengikuti bentuk layar, lalu seluruh kanvas diskala agar muat
   di lebar DAN tinggi area yang tersedia, jadi tidak ada scroll. */
function fit() {
  var r = $('sm-root'), s = $('sm-stage'), w, h, W, k;
  if (!r || !s || !r.clientWidth) return;
  w = r.clientWidth;
  h = Math.max(300, window.innerHeight - r.getBoundingClientRect().top - 4);
  r.style.height = h + 'px';
  W = Math.round(Math.min(MAX_W, Math.max(MIN_W, STAGE_H * w / h)));
  k = Math.min(w / W, h / STAGE_H);
  s.style.width = W + 'px'; s.style.height = STAGE_H + 'px';
  s.style.transform = 'translate(' + Math.round((w - W * k) / 2) + 'px,' + Math.round((h - STAGE_H * k) / 2) + 'px) scale(' + k + ')';
  Object.keys(ch).forEach(function (id) {   /* grafik menyesuaikan ukuran kotaknya */
    try { if (ch[id] && ch[id].canvas && ch[id].canvas.parentNode && ch[id].resize) ch[id].resize(); } catch (err) {}
  });
}
function rng() { var mo = D.rel.months, a = mo[0], b = mo[mo.length - 1], d1 = $('sm-d1').value.slice(0, 7), d2 = $('sm-d2').value.slice(0, 7), f = { from: d1 > a ? d1 : a, to: d2 && d2 < b ? d2 : b }; return f.from > f.to ? { from: a, to: b } : f; }
function tot(all, d1, d2) {
  var om = C.orderMonths().filter(function (m) { return (!d1 || m >= d1.slice(0, 7)) && (!d2 || m <= d2.slice(0, 7)); }), t = { total: 0, done: 0, overdue: 0, hasStatus: false };
  om.forEach(function (m) { var x = C.monthOrders(m, all); t.total += x.total; t.done += x.done || 0; t.overdue += x.overdue || 0; t.hasStatus = t.hasStatus || x.hasStatus; });
  t.attain = t.total ? t.done / t.total : null; return t;
}
function render() {
  var root = $('sm-root'); if (!root) return;
  if (!$('sm-fac')) build(root);
  fit();
  if (!ym) { var om = C.orderMonths(); ym = om.length ? om.sort(function (a, b) { return C.monthOrders(b).total - C.monthOrders(a).total; })[0] : new Date().toISOString().slice(0, 7); }
  var ks = mach(), set = {}, ms = ks.map(mm), cost = 0, T = X.tg, f = rng(), rel = C.reliability(f), sr = C.series(f);
  ks.forEach(function (k) { set[k] = 1; }); ms.forEach(function (x) { cost += x.cost; });
  $('sm-today').textContent = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  /* Reliability & Cost: IR, MTTR, MTBF dari Call System KPI (semua section); cost, worst machine, dan tabel mengikuti filter mesin */
  $('sm-k1').innerHTML = tile('blue', 'IR', nf(rel.ir, 1) + ' %', 'Target &le; ' + T.ir + ' %') + tile('green', 'MTTR', nf(rel.mttr, 1) + ' h', 'Target &le; ' + T.mttr + ' h') +
    tile('purple', 'MTBF', nf(rel.mtbf, 0) + ' h', 'Target &ge; ' + T.mtbf + ' h') + tile('orange', 'Consumable Cost', X.rp(cost), 'Plan ' + X.rp(cost * T.costPlan));
  [['sm-c1', 'ir', 'IR (%)', T.ir, '#1f6fb2'], ['sm-c2', 'mttr', 'MTTR (h)', T.mttr, '#2e7d32'], ['sm-c3', 'mtbf', 'MTBF (h)', T.mtbf, '#5b6b7a']].forEach(function (c) {
    draw(c[0], { type: 'line', data: { labels: sr.labels, datasets: [{ label: 'Actual', data: sr[c[1]], borderColor: c[4], backgroundColor: c[4], fill: false, lineTension: 0 },
      { label: 'Plan', data: sr.labels.map(function () { return c[3]; }), borderColor: '#c62828', borderDash: [5, 4], pointRadius: 0, fill: false }] }, options: opt(c[2]) });
  });
  var any = $('sm-fac').value || $('sm-line').value || $('sm-no').value , s,
    w = (X.worst || []).filter(function (r) { return !any || set[r.mc]; }).sort(function (a, b) { return b.down - a.down; }).slice(0, 5).map(function (r) { return { k: r.mc, m: [r.type, '', r.line, r.maker], bd: r.down, fr: r.freq, mttr: r.freq ? r.down / r.freq : null, u: '' }; });
  if (!X.worst || !X.worst.length) w = ms.slice().sort(function (a, b) { return b.bd - a.bd; }).slice(0, 5);
  s = w.filter(function (x) { return x.k == sel; })[0] || w[0];
  $('sm-w').innerHTML = w.map(function (x, i) { return '<div class="sm-w' + (s && x.k == s.k ? ' on' : '') + '" data-w="' + x.k + '"><b>' + (i + 1) + '. ' + x.k + '</b> ' + e(x.m[0]) + '<span>' + nf(x.bd, 1) + (x.u == null ? ' h' : x.u) + ' &middot; ' + x.fr + 'x</span></div>'; }).join('') || '<div>No machine.</div>';
  $('sm-d').innerHTML = s ? '<b>' + s.k + ' ' + e(s.m[0]) + '</b> (' + e(s.m[2]) + ', ' + e(s.m[3]) + ')<br>Down time ' + nf(s.bd, 1) + (s.u == null ? ' h' : s.u) + ', ' + s.fr + ' times, per trouble ' + nf(s.mttr, 1) + (s.u == null ? ' h' : s.u) + '<ul>' +
    [0, 1, 2].map(function (i) { return '<li>' + X.iss[(+s.k + i) % X.iss.length] + '</li>'; }).join('') + '</ul>' : '';
  var pl = {}, ac = {}, t = { p: 0, a: 0, bd: 0, lt: 0, fr: 0, c: 0 };
  D.orders.forEach(function (o) { var k = mno(o); pl[k] = (pl[k] || 0) + 1; if (o.status === 'Complete') ac[k] = (ac[k] || 0) + 1; });
  ms.forEach(function (x) { t.p += pl[x.k] || 0; t.a += ac[x.k] || 0; t.bd += x.bd; t.lt += x.lt; t.fr += x.fr; t.c += x.cost; });
  function row(c, tot) { return '<tr' + (tot ? ' class="tot"' : '') + '>' + c.map(function (v, i) { return '<td' + (i > 3 ? ' class="num"' : '') + '>' + v + '</td>'; }).join('') + '</tr>'; }
  var sorted = ms.slice().sort(function (a, b) { return b.ir - a.ir; }), size = window.Pager ? window.Pager.size : 10, pages = Math.max(1, Math.ceil(sorted.length / size));
  if (pg >= pages) pg = pages - 1;
  $('sm-tb').innerHTML = '<table class="fx"><tr>' + ['Factory', 'Line', 'Machine No.', 'Machine Name', 'Plan (Year)', 'Actual (Year)', 'Plan Att. %', 'IR %', 'MTTR (h)', 'MTBF (h)', 'Consumable Cost'].map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' +
    sorted.slice(pg * size, (pg + 1) * size).map(function (x) { var p = pl[x.k] || 0, a = ac[x.k] || 0;
      return row([e(x.m[1]), e(x.m[2]), x.k, e(x.m[0]), p, a, p ? nf(a / p * 100, 1) + '%' : '-', nf(x.ir, 1) + '%', nf(x.mttr, 1), nf(x.mtbf, 0), X.rp(x.cost)]); }).join('') +
    row(['Total', '', '', ms.length + ' machines', t.p, t.a, t.p ? nf(t.a / t.p * 100, 1) + '%' : '-', t.lt ? nf(t.bd / t.lt * 100, 1) + '%' : '-', t.fr ? nf(t.bd / t.fr, 1) : '-', t.fr ? nf(t.lt / t.fr, 0) : '-', X.rp(t.c)], 1) + '</table>' +
    (window.Pager ? window.Pager.html(pg, pages, sorted.length, size) : '');
  /* Jadwal maintenance: order preventive dari mesin terpilih, per bulan */
  var d1 = $('sm-d1').value, d2 = $('sm-d2').value, all = D.orders.filter(function (o) { return set[mno(o)] && (!d1 || o.plannedStart >= d1) && (!d2 || o.plannedStart <= d2); }), p = C.monthOrders(ym, all);
  if (d1 || d2) p = Object.assign({}, p, tot(all, d1, d2));
  $('sm-ct').textContent = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('sm-k2').innerHTML = tile('blue', 'Planned Maintenance', nf(p.total), 'jobs') + tile('green', 'Completed (Actual)', p.hasStatus ? nf(p.done) : '-', 'jobs') +
    tile('red', 'Overdue / Not Completed', p.hasStatus ? nf(p.overdue) : '-', 'jobs') + tile('teal', 'Plan Attainment', p.attain == null ? '-' : nf(p.attain * 100, 1) + ' %', p.hasStatus ? p.done + ' / ' + p.total : '');
  $('sm-cal').innerHTML = cal(p.orders);
  /* Inventory consumable (semua plant) */
  var iv = D.materials.map(C.inv), n = { 'Out of Stock': 0, 'Below Minimum': 0, Normal: 0, 'Above Maximum': 0 }, g = {}, tv = 0, gk;
  iv.forEach(function (r) { n[r.status]++; if (r.value) { var cg = (window.InvCategory ? window.InvCategory(r) : r.group) || 'Uncategorized'; tv += r.value; g[cg] = (g[cg] || 0) + r.value; } });
  gk = Object.keys(g);
  $('sm-k3').innerHTML = tile('blue', 'Total Item', nf(iv.length)) + tile('green', 'Total Value', X.rp(tv)) + tile('orange', 'Low Stock', nf(n['Below Minimum']), 'item') + tile('red', 'Out of Stock', nf(n['Out of Stock']), 'item');
  draw('sm-c4', { type: 'doughnut', data: { labels: gk, datasets: [{ data: gk.map(function (k) { return Math.round(g[k] / 1e6); }), backgroundColor: gk.map(function (k, j) { return X.gc[j % X.gc.length]; }) }] },
    options: { responsive: true, maintainAspectRatio: false, title: { display: true, text: 'Inventory Value by Category (Rp million)', fontSize: 13, padding: 6 }, legend: { position: 'right', labels: { fontSize: 12, boxWidth: 12 } } } });
  draw('sm-c5', { type: 'line', data: { labels: X.tm, datasets: [{ label: 'Rp million', data: (X.tv || X.tf.map(function (v) { return tv * v; })).map(function (v) { return Math.round(v / 1e6); }), borderColor: '#1f6fb2', backgroundColor: '#1f6fb2', fill: false, lineTension: 0 }] }, options: opt('Inventory Value Trend (Rp million)') });
  $('sm-sb').innerHTML = [['Normal', n.Normal, '#2e7d32'], ['Above Max', n['Above Maximum'], '#4a5560'], ['Low', n['Below Minimum'], '#c96a0a'], ['Out', n['Out of Stock'], '#c62828']].map(function (c) {
    return '<div style="flex:' + c[1] + ';background:' + c[2] + '" title="' + c[0] + ': ' + nf(c[1]) + '">' + nf(c[1] / iv.length * 100) + '%</div>'; }).join('');
  $('sm-k4').innerHTML = tile('blue', 'Inventory Turnover (YTD)', T.turn[0] + 'x', 'Target &ge; ' + T.turn[1] + 'x') + tile('green', 'Inventory Accuracy', T.acc + ' %');
  $('sm-top').innerHTML = '<table class="fx"><tr><th>Part Number</th><th>Description</th><th>On Hand</th><th>Min Stock</th><th>Status</th></tr>' +
    iv.filter(function (r) { return r.status == 'Out of Stock' || r.status == 'Below Minimum'; }).sort(function (a, b) { return (a.status == b.status ? 0 : a.status == 'Out of Stock' ? -1 : 1) || (b.min - a.min); }).slice(0, 10).map(function (r) {
      return '<tr><td>' + e(r.material) + '</td><td>' + e(r.description) + '</td><td class="num">' + nf(r.actual) + '</td><td class="num">' + nf(r.min) + '</td><td>' + r.status + '</td></tr>'; }).join('') + '</table>';
  fit();
}
window.addEventListener('resize', fit);
window.Summary = { render: render, reset: function () { var r = $('sm-root'); if (r) r.innerHTML = ''; } };
})();