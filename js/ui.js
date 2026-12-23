/* =====================================================================
   ui.js - Tampilan dan interaksi event untuk semua halaman SAP PM Dashboard.
   Perhitungan angka berada di Calc (calc.js) & DemoData (data.js).
   
   Struktur File:
   1. Konstanta, State & Helper Umum
   2. Komponen Tabel, Pagination & Chart
   3. Modul 01: Reliability & Cost
   4. Modul 02: Maintenance Calendar
   5. Modul 03: Inventory Monitoring
   6. Sistem Tab, Routing & Filter Lipat
   7. Sinkronisasi Google Sheets
   8. Inisialisasi Aplikasi (init)
   ===================================================================== */
(function () {
  'use strict';

  var DemoData = window.DemoData;
  var Calc = window.Calc;

  /* ===================================================================
     1. KONSTANTA, STATE & HELPER UMUM
     =================================================================== */
  var PLANT_NAMES = {
    '6410': 'Cikarang',
    '6420': 'Karawang'
  };

  var COLORS = {
    brand: '#1f4e79',
    accent: '#e07a1f',
    neutral: '#9e9e9e'
  };

  var ORDER_STATUS_COLORS = {
    Completed: '#2e7d32',
    Planned: '#1f6fb2',
    'In Progress': '#ef6c00',
    Overdue: '#c62828',
    Cancelled: '#757575'
  };

  var INVENTORY_STATUS_COLORS = {
    'Out of Stock': '#c62828',
    'Below Minimum': '#c96a0a',
    'Normal': '#2e7d32',
    'Above Maximum': '#4a5560'
  };

  var INVENTORY_CATEGORY_COLORS = {
    'Main Component': '#1f7a7a',
    'Accessories': '#3d6f99'
  };

  /* Category material dari kolom Material Group di Excel / Google Sheet (isi dari SAP: MARA-EXTWG).
     Kode 1 = Main Component, kode 2 = Accessories. Nama teksnya dan ejaan lama "Aksesoris" juga dikenali.
     Kosong = belum dikategorikan (tampil "-"). */
  function categoryOf(row) {
    var raw = row.group == null ? '' : String(row.group).trim();
    var g = raw.toLowerCase();
    var n = /^\d+(\.0+)?$/.test(raw) ? +raw : NaN;
    if (n === 1 || g === 'main component') return 'Main Component';
    if (n === 2 || g === 'accessories' || g === 'accessory' || g === 'aksesoris') return 'Accessories';
    return raw;
  }
  window.InvCategory = categoryOf;   /* dipakai juga oleh summary.js */

  var MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  var FISCAL_MONTHS = ['04', '05', '06', '07', '08', '09', '10', '11', '12', '01', '02', '03'];

  var ROUTES = {
    rc: 'reliability-cost',
    mc: 'maintenance-calendar',
    iv: 'inventory',
    rp: 'request-pr',
    sm: 'summary'
  };

  var ALL_TABS = ['rc', 'mc', 'iv', 'rp', 'sm'];
  var PAGE_SIZE = 10;
  var CALENDAR_MAX_LANES = 3;
  var MS_PER_DAY = 86400000;

  var ICON_CLOSE = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var TILE_ICONS = {
    calendar: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
    warning: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.01"/></svg>',
    ring: function (progress) {
      var arc = progress == null
        ? ''
        : '<circle cx="18" cy="18" r="14" stroke-dasharray="' + (Math.max(0, Math.min(1, progress)) * 87.96).toFixed(2) + ' 87.96"/>';
      return '<svg viewBox="0 0 36 36" style="transform:rotate(-90deg)"><circle class="trk" cx="18" cy="18" r="14"/>' + arc + '</svg>';
    }
  };

  /* State Aplikasi */
  var state = {
    charts: {},
    tableSorts: {},
    tablePages: {},
    inventoryFilterSig: '',
    calendarFilterSig: '',
    calendar: {
      ym: Calc.orderMonths()[0] || new Date().toISOString().slice(0, 7),
      selectedDate: null
    },
    activeTab: 'rc',
    openedTabs: ['rc'],
    scrollPositions: {},
    sheetsBusy: false,
    lastGoodSync: ''
  };

  /* --- DOM & Formatting Helpers --- */
  function $(id) {
    return document.getElementById(id);
  }

  function formatNumber(num, decimals) {
    if (num == null) return 'Unavailable';
    var digits = decimals || 0;
    return num.toLocaleString('id-ID', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function formatDate(isoStr) {
    if (!isoStr) return '-';
    return isoStr.slice(8, 10) + '/' + isoStr.slice(5, 7) + '/' + isoStr.slice(0, 4);
  }

  function formatShortDate(isoStr) {
    return isoStr.slice(8, 10) + '/' + isoStr.slice(5, 7);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTodayIso() {
    var now = new Date();
    var year = now.getFullYear();
    var month = ('0' + (now.getMonth() + 1)).slice(-2);
    var day = ('0' + now.getDate()).slice(-2);
    return year + '-' + month + '-' + day;
  }

  function formatTimeHHMM(date) {
    return ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
  }

  function getUniqueSorted(items) {
    return items
      .filter(function (val, idx, arr) { return arr.indexOf(val) === idx; })
      .sort();
  }

  function closestByAttr(element, attrName, boundary) {
    var el = element;
    while (el && el !== boundary) {
      if (el.getAttribute && el.getAttribute(attrName) != null) return el;
      el = el.parentNode;
    }
    return null;
  }

  function renderPill(label) {
    var bg = ORDER_STATUS_COLORS[label] ||
             INVENTORY_STATUS_COLORS[label] ||
             INVENTORY_CATEGORY_COLORS[label] ||
             COLORS.neutral;
    return '<span class="pill" style="background:' + bg + '">' + label + '</span>';
  }

  function populateSelect(selectEl, items, allLabel) {
    var prefix = allLabel ? '<option value="">' + allLabel + '</option>' : '';
    var optionsHtml = items.map(function (item) {
      return '<option value="' + item[0] + '">' + item[1] + '</option>';
    }).join('');
    selectEl.innerHTML = prefix + optionsHtml;
  }

  function populateSelectPreserve(selectEl, items, allLabel) {
    var prevValue = selectEl.value;
    populateSelect(selectEl, items, allLabel);
    var stillExists = Array.prototype.some.call(selectEl.options, function (opt) {
      return opt.value === prevValue;
    });
    if (prevValue && stillExists) {
      selectEl.value = prevValue;
    }
  }

  function renderKpiCard(label, value, delta, note) {
    return (
      '<div class="kpi">' +
        '<div class="kl">' + label + '</div>' +
        '<div class="kv">' + value + '</div>' +
        '<div class="kd ' + (delta ? delta.cls : '') + '">' + (delta ? delta.text : '') + '</div>' +
        '<div class="kn">' + (note || '') + '</div>' +
      '</div>'
    );
  }

  function calculateDelta(current, previous, lowerIsBetter, isPercentagePoint) {
    if (current == null || previous == null || (!isPercentagePoint && previous === 0)) {
      return { text: 'vs previous: n/a', cls: '' };
    }
    var diff = isPercentagePoint ? (current - previous) : ((current - previous) / previous) * 100;
    var sign = diff > 0 ? '+' : '';
    var unit = isPercentagePoint ? ' pp' : '%';
    var cls = diff === 0 ? '' : ((diff < 0) === !!lowerIsBetter ? 'good' : 'bad');

    return {
      text: sign + formatNumber(diff, 1) + unit + ' vs previous',
      cls: cls
    };
  }

  /* Exposed globally: dipakai juga oleh calphoto.js */
  window.OrderStatus = function (order) {
    return window.McExt.status(order);   /* aturan status ada di js/mcext.js */
  };


  /* ===================================================================
     2. KOMPONEN TABEL, PAGINATION & CHART
     =================================================================== */
  function renderChart(canvasId, config) {
    if (typeof Chart === 'undefined') {
      $('app-warn').hidden = false;
      return;
    }

    Chart.defaults.global.defaultFontFamily = '"Segoe UI", Arial, sans-serif';
    Chart.defaults.global.defaultFontColor = '#222';
    Chart.defaults.global.defaultFontSize = 13;
    Chart.defaults.scale.gridLines.color = 'rgba(0,0,0,.12)';

    if (state.charts[canvasId]) {
      state.charts[canvasId].destroy();
    }

    config.options = config.options || {};
    config.options.maintainAspectRatio = false;
    state.charts[canvasId] = new Chart($(canvasId).getContext('2d'), config);
  }

  function buildPageNumbers(currentPage, totalPages) {
    var pages = [];
    var lastAdded = 0;

    for (var i = 0; i < totalPages; i++) {
      var isEdge = (i === 0 || i === totalPages - 1);
      var isNearCurrent = Math.abs(i - currentPage) <= 1;
      var isNearStart = (currentPage <= 2 && i <= 3);
      var isNearEnd = (currentPage >= totalPages - 3 && i >= totalPages - 4);

      if (isEdge || isNearCurrent || isNearStart || isNearEnd) {
        if (i - lastAdded > 1) pages.push('...');
        pages.push(i);
        lastAdded = i;
      }
    }
    return pages;
  }

  /* HTML pager memakai atribut data-pg="nomor halaman", dipakai juga oleh summary.js */
  function buildPagerHtml(currentPage, totalPages, totalItems, pageSize) {
    var from = totalItems ? currentPage * pageSize + 1 : 0;
    var to = Math.min(totalItems, (currentPage + 1) * pageSize);

    var pageButtons = buildPageNumbers(currentPage, totalPages).map(function (page) {
      if (page === '...') return '<span class="dots">...</span>';
      var activeAttr = page === currentPage ? ' class="on" aria-current="page"' : '';
      return '<button type="button" data-pg="' + page + '"' + activeAttr + '>' + (page + 1) + '</button>';
    }).join('');

    return (
      '<div class="pager">' +
        '<span class="pg-info">Menampilkan ' + formatNumber(from) + '-' + formatNumber(to) + ' dari ' + formatNumber(totalItems) + ' data</span>' +
        '<div class="pg-btns">' +
          '<button type="button" data-pg="' + (currentPage - 1) + '"' + (currentPage === 0 ? ' disabled' : '') + ' aria-label="Halaman sebelumnya">&lsaquo;</button>' +
          pageButtons +
          '<button type="button" data-pg="' + (currentPage + 1) + '"' + (currentPage >= totalPages - 1 ? ' disabled' : '') + ' aria-label="Halaman berikutnya">&rsaquo;</button>' +
        '</div>' +
      '</div>'
    );
  }

  window.Pager = {
    size: PAGE_SIZE,
    html: buildPagerHtml
  };

  function renderTable(containerId, columns, rows, onRerender, emptyMessage) {
    var container = $(containerId);
    var activeSort = state.tableSorts[containerId];
    var totalRows = rows.length;
    var totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));

    var sortedRows = !activeSort ? rows : rows.slice().sort(function (a, b) {
      var valA = a[activeSort.key];
      var valB = b[activeSort.key];
      if (valA == null) return 1;
      if (valB == null) return -1;
      var cmp = valA < valB ? -1 : (valA > valB ? 1 : 0);
      return cmp * activeSort.dir;
    });

    var currentPage = Math.min(state.tablePages[containerId] || 0, totalPages - 1);
    state.tablePages[containerId] = currentPage;
    var pagedRows = sortedRows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    container.onclick = function (e) {
      var target = e.target;
      var pageAttr = target.getAttribute && target.getAttribute('data-pg');
      if (pageAttr != null) {
        state.tablePages[containerId] = +pageAttr;
        return onRerender();
      }

      var sortKey = target.getAttribute && target.getAttribute('data-k');
      if (!sortKey) return;

      var prevSort = state.tableSorts[containerId];
      state.tableSorts[containerId] = {
        key: sortKey,
        dir: (prevSort && prevSort.key === sortKey) ? -prevSort.dir : 1
      };
      state.tablePages[containerId] = 0;
      onRerender();
    };

    var theadHtml = columns.map(function (col) {
      var isSorted = activeSort && activeSort.key === col.k;
      var sortArrow = isSorted ? (activeSort.dir > 0 ? ' &#9650;' : ' &#9660;') : '';
      return '<th data-k="' + col.k + '"' + (col.n ? ' class="num"' : '') + '>' + col.l + sortArrow + '</th>';
    }).join('');

    var tbodyHtml = pagedRows.length
      ? pagedRows.map(function (row) {
          var cells = columns.map(function (col) {
            var val = col.f ? col.f(row) : (row[col.k] == null ? '-' : row[col.k]);
            return '<td' + (col.n ? ' class="num"' : '') + '>' + val + '</td>';
          }).join('');
          return '<tr>' + cells + '</tr>';
        }).join('')
      : '<tr><td colspan="' + columns.length + '" class="empty">' + emptyMessage + '</td></tr>';

    container.innerHTML =
      '<table class="dt">' +
        '<thead><tr>' + theadHtml + '</tr></thead>' +
        '<tbody>' + tbodyHtml + '</tbody>' +
      '</table>' +
      (totalRows > PAGE_SIZE ? buildPagerHtml(currentPage, totalPages, totalRows, PAGE_SIZE) : '');
  }


  /* ===================================================================
     3. MODUL 01: RELIABILITY & COST
     =================================================================== */
  var RELIABILITY_COLUMNS = [
    { k: 'id', l: 'Section' },
    { k: 'group', l: 'Group' },
    { k: 'site', l: 'Site' },
    { k: 'loadH', l: 'Loading time (h)', n: 1, f: function (r) { return formatNumber(r.loadH, 0); } },
    { k: 'troubleH', l: 'Breakdown time (h)', n: 1, f: function (r) { return formatNumber(r.troubleH, 0); } },
    { k: 'freq', l: 'Frequency', n: 1, f: function (r) { return formatNumber(r.freq); } },
    { k: 'ir', l: 'IR (%)', n: 1, f: function (r) { return formatNumber(r.ir, 2); } },
    { k: 'mttr', l: 'MTTR (h)', n: 1, f: function (r) { return formatNumber(r.mttr, 2); } },
    { k: 'mtbf', l: 'MTBF (h)', n: 1, f: function (r) { return formatNumber(r.mtbf, 1); } }
  ];

  function getReliabilityFilters() {
    return {
      from: $('rc-from').value,
      to: $('rc-to').value,
      site: $('rc-site').value,
      section: $('rc-sec').value
    };
  }

  function renderReliabilityKpis(current, previous) {
    $('rc-kpis').innerHTML =
      renderKpiCard(
        'Incident Rate (IR)',
        current.ir == null ? 'Unavailable' : formatNumber(current.ir, 2) + '%',
        calculateDelta(current.ir, previous && previous.ir, true, true),
        'breakdown ' + formatNumber(current.troubleH, 0) + ' h of loading ' + formatNumber(current.loadH, 0) + ' h'
      ) +
      renderKpiCard(
        'MTTR',
        current.mttr == null ? 'Unavailable' : formatNumber(current.mttr, 2) + ' h',
        calculateDelta(current.mttr, previous && previous.mttr, true, false),
        'breakdown time / breakdown frequency'
      ) +
      renderKpiCard(
        'MTBF',
        current.mtbf == null ? 'Unavailable' : formatNumber(current.mtbf, 1) + ' h',
        calculateDelta(current.mtbf, previous && previous.mtbf, false, false),
        'loading time / breakdown frequency'
      ) +
      renderKpiCard(
        'Breakdown frequency',
        formatNumber(current.freq),
        calculateDelta(current.freq, previous && previous.freq, true, false),
        'machine-stop troubles in the period'
      ) +
      renderKpiCard(
        'Total Maintenance Cost',
        'Unavailable',
        null,
        'no cost field in Call System 2026'
      );
  }

  function renderReliabilityCharts(filters, sectionsData) {
    var series = Calc.series(filters);
    var metric = $('rc-metric').value;
    var metricLabel = $('rc-metric').options[$('rc-metric').selectedIndex].text;

    renderChart('rc-c1', {
      type: metric === 'ir' ? 'bar' : 'line',
      data: {
        labels: series.labels,
        datasets: [{
          label: metricLabel,
          data: series[metric],
          backgroundColor: COLORS.brand,
          borderColor: COLORS.brand,
          fill: false
        }]
      },
      options: {
        legend: { display: false },
        scales: { yAxes: [{ ticks: { beginAtZero: true } }] }
      }
    });

    renderChart('rc-c2', {
      type: 'bar',
      data: {
        labels: sectionsData.map(function (s) { return s.id; }),
        datasets: [{
          label: 'IR (%)',
          data: sectionsData.map(function (s) { return s.ir == null ? null : Math.round(s.ir * 100) / 100; }),
          backgroundColor: COLORS.accent
        }]
      },
      options: {
        legend: { display: false },
        scales: { yAxes: [{ ticks: { beginAtZero: true } }] }
      }
    });
  }

  function renderReliabilityPage() {
    var filters = getReliabilityFilters();
    var kpiContainer = $('rc-kpis');

    if (filters.from > filters.to) {
      kpiContainer.innerHTML = '<div class="empty">The start month is after the end month. Change the period.</div>';
      return;
    }

    var current = Calc.reliability(filters);
    var prevPeriod = Calc.prev(filters);
    var previous = prevPeriod && Calc.reliability({
      from: prevPeriod.from,
      to: prevPeriod.to,
      site: filters.site,
      section: filters.section
    });

    $('rc-note').textContent = 'Period ' + filters.from + ' to ' + filters.to +
      (prevPeriod ? ', compared with ' + prevPeriod.from + ' to ' + prevPeriod.to : ', no previous period in the data');

    renderReliabilityKpis(current, previous);

    var sectionsData = Calc.bySection(filters);
    renderReliabilityCharts(filters, sectionsData);
    renderTable('rc-table', RELIABILITY_COLUMNS, sectionsData, renderReliabilityPage, 'No data for the selected filters.');
  }

  function updateReliabilitySectionOptions() {
    var selectedSite = $('rc-site').value;
    var filteredSections = DemoData.rel.sections
      .filter(function (s) { return !selectedSite || s.site === selectedSite; })
      .map(function (s) {
        var label = s.group === s.id ? s.id : s.id + ' (' + s.group + ')';
        return [s.id, label];
      });
    populateSelect($('rc-sec'), filteredSections, 'All sections');
  }

  function refreshReliabilityFilters() {
    var prevFrom = $('rc-from').value;
    var prevTo = $('rc-to').value;
    var monthOptions = DemoData.rel.months.map(function (m) { return [m, m]; });
    var hasMonth = function (val) {
      return monthOptions.some(function (opt) { return opt[0] === val; });
    };

    populateSelect($('rc-from'), monthOptions);
    populateSelect($('rc-to'), monthOptions);
    $('rc-from').value = hasMonth(prevFrom) ? prevFrom : monthOptions[0][0];
    $('rc-to').value = hasMonth(prevTo) ? prevTo : monthOptions[monthOptions.length - 1][0];
    updateReliabilitySectionOptions();
  }


  /* ===================================================================
     4. MODUL 02: MAINTENANCE CALENDAR
     =================================================================== */
  var ORDER_COLUMNS = [
    { k: 'plant', l: 'Plant', f: function (r) { return PLANT_NAMES[r.plant] || r.plant; } },
    { k: 'order', l: 'Order' },
    { k: 'equipmentNo', l: 'Machine', f: function (r) {
        var no = window.mcKey(r.equipmentNo);
        return escapeHtml(Dummy.machineLabel(no, r.machineName || (Dummy.mc[no] || [])[0]));
    } },
    { k: 'description', l: 'Description', f: function (r) { return r.description ? escapeHtml(r.description) : '-'; } },
    { k: 'range', l: 'Range', f: function (r) { return r.range ? escapeHtml(r.range) : '-'; } },
    { k: 'plannedStart', l: 'Planned Start', f: function (r) { return formatDate(r.plannedStart); } },
    { k: 'finish', l: 'Planned Finish', f: function (r) { return formatDate(r.finish); } },
    { k: 'actStart', l: 'Actual Start', f: function (r) { return r.actStart ? formatDate(r.actStart) : '-'; } },
    { k: 'actFinish', l: 'Actual Finish', f: function (r) { return r.actFinish ? formatDate(r.actFinish) : '-'; } },
    { k: 'delay', l: 'Delay', f: function (r) { var d = window.McExt.delay(r); return d == null ? '-' : (d > 0 ? '+' : '') + d + ' hari'; } },
            { k: 'status', l: 'Status', f: function (r) { return renderPill(window.OrderStatus(r)) + (window.McExt.resched(r) ? ' <span class="tag-rs">↻ Reschedule</span>' : ''); } },
     {
      k: 'remark',
      l: 'Remark',
      f: function (r) {
        var remark = (window.OrderExtra && window.OrderExtra.get(r.order).remark) || r.remark || '';
        return remark ? escapeHtml(remark.slice(0, 40)) : '-';
      }
    },
    {
      k: 'detail',
      l: 'Detail',
      f: function (r) {
        return '<button type="button" class="rp-b blue" data-detail="' + escapeHtml(r.order) + '">Detail</button>';
      }
    }
  ];

  /* Filter bertingkat: Plant -> Section -> Mesin (tanpa tombol filter; kalender langsung menyesuaikan).
     Section = kolom Section dari Google Sheet; kalau kosong (salinan offline) dipakai Line mesin. */
  function mcf() { return state.mcf || (state.mcf = { plant: '', line: '', mach: '' }); }
  function machNo(o) { return window.mcKey(o.equipmentNo); }
  var SEC_FORGING = 'M/ME1 FORGING HT', SEC_F12 = 'M/ME1 FACTORY 1 & 2', SEC_F3 = 'M/ME1 FACTORY 3', SEC_KRW = 'M/ME2 Karawang';
  var PLANT_SECTIONS = { '6410': [SEC_FORGING, SEC_F12, SEC_F3], '6420': [SEC_KRW] };   /* daftar tetap Plant -> Section */
  /* Section: dari kolom Section (Google Sheet) kalau ada; kalau kosong (salinan offline) ditentukan dari plant, pabrik dan line mesin */
  function sectionOf(o) {
    var m = Dummy.mc[machNo(o)] || [], raw = String(o.section || m[4] || '').toUpperCase().replace(/\s+/g, ' ');
    if (raw.indexOf('KARAWANG') >= 0) return SEC_KRW;
    if (raw.indexOf('FORGING') >= 0) return SEC_FORGING;
    if (raw.indexOf('FACTORY 3') >= 0) return SEC_F3;
    if (raw.indexOf('FACTORY 1') >= 0) return SEC_F12;
    if (o.plant === '6420') return SEC_KRW;
    if (/FORGING|FURNASE|SHOTBLAST|HEAT TREAT|TEMPERING|HOT PRESS|PIERCING|NITRO|HT DIE/.test(String(m[2] || '').toUpperCase())) return SEC_FORGING;
    return m[1] === 'F3' ? SEC_F3 : SEC_F12;
  }
  function mcMachines(plant, line) {
    var seen = {}, out = [];
    DemoData.orders.forEach(function (o) {
      var n = machNo(o);
      if (o.plant !== plant || sectionOf(o) !== line || seen[n]) return;
      seen[n] = 1;
      out.push([n, Dummy.machineLabel(n, o.machineName || (Dummy.mc[n] || [])[0])]);
    });
    return out.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  }
  function mcMachLabel() {
    var f = mcf(), hit = f.mach ? mcMachines(f.plant, f.line).filter(function (m) { return m[0] === f.mach; })[0] : null;
    return hit ? hit[1] : '';
  }

  function getFilteredOrders() {
    var f = mcf();
    return DemoData.orders.filter(function (order) {
      return (!f.plant || order.plant === f.plant) &&
             (!f.line || sectionOf(order) === f.line) &&
             (!f.mach || machNo(order) === f.mach);
    });
  }

  function renderMcFilters() {
    var f = mcf(), mq = $('mc-mq');
    var item = function (kind, v, label, on) {
      return '<button type="button" class="mcx-it' + (on ? ' on' : '') + '" data-mcf="' + kind + '" data-v="' + escapeHtml(v) + '">' + escapeHtml(label) + '</button>';
    };
    $('mc-lp').innerHTML = Object.keys(PLANT_SECTIONS).map(function (p) {
      return item('plant', p, PLANT_NAMES[p] || p, f.plant === p);
    }).join('');
    $('mc-ls').innerHTML = !f.plant ? '<p class="mcx-hint">Pilih plant dulu</p>' :
      PLANT_SECTIONS[f.plant].map(function (s) {
        return item('line', s, s, f.line === s);
      }).join('');
    mq.disabled = !f.line;
    mq.placeholder = f.line ? 'Ketik no mesin atau nama' : 'Pilih section dulu';
    if (document.activeElement !== mq) mq.value = mcMachLabel();
    $('mc-scope').textContent = [f.plant ? (PLANT_NAMES[f.plant] || f.plant) : 'Semua plant', f.line, mcMachLabel()].filter(Boolean).join(' / ');
  }

  /* Dropdown mesin dengan kolom ketik: cari berdasarkan nomor atau nama mesin */
  function renderMcMachineList(query) {
    var f = mcf(), ul = $('mc-ml');
    if (!f.line) { ul.hidden = true; return; }
    var words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    var items = mcMachines(f.plant, f.line).filter(function (m) {
      return words.every(function (w) { return m[1].toLowerCase().indexOf(w) >= 0; });
    });
    ul.innerHTML = '<li><button type="button" data-m="">Semua mesin di section ini</button></li>' +
      items.slice(0, 50).map(function (m) { return '<li><button type="button" data-m="' + escapeHtml(m[0]) + '">' + escapeHtml(m[1]) + '</button></li>'; }).join('') +
      (items.length > 50 ? '<li class="mcx-hint">Ketik lebih banyak untuk mempersempit</li>' : '') +
      (items.length ? '' : '<li class="mcx-hint">Mesin tidak ditemukan</li>');
    ul.hidden = false;
    $('mc-mq').setAttribute('aria-expanded', 'true');
  }

  function bindMcFilters() {
    var mq = $('mc-mq'), ul = $('mc-ml');
    var pickMachine = function (no) {
      mcf().mach = no; ul.hidden = true; mq.setAttribute('aria-expanded', 'false');
      state.calendar.selectedDate = null; mq.blur(); renderCalendarPage();
    };
    var onPick = function (e) {
      var btn = closestByAttr(e.target, 'data-mcf', this);
      if (!btn) return;
      var f = mcf(), kind = btn.getAttribute('data-mcf'), v = btn.getAttribute('data-v');
      if (kind === 'plant') { f.plant = f.plant === v ? '' : v; f.line = ''; f.mach = ''; }
      else { f.line = f.line === v ? '' : v; f.mach = ''; }
      state.calendar.selectedDate = null;
      renderCalendarPage();
    };
    $('mc-lp').onclick = onPick;
    $('mc-ls').onclick = onPick;
    mq.onfocus = function () { mq.select(); renderMcMachineList(''); };
    mq.oninput = function () { renderMcMachineList(mq.value); };
    mq.onblur = function () { ul.hidden = true; mq.setAttribute('aria-expanded', 'false'); mq.value = mcMachLabel(); };
    mq.onkeydown = function (e) {
      if (e.key === 'Escape') mq.blur();
      if (e.key === 'Enter') { var first = ul.querySelector('[data-m]:not([data-m=""])'); if (first) pickMachine(first.getAttribute('data-m')); }
    };
    ul.onmousedown = function (e) { e.preventDefault(); };   /* jaga fokus supaya klik item tidak menutup daftar lebih dulu */
    ul.onclick = function (e) {
      var b = closestByAttr(e.target, 'data-m', this);
      if (b) pickMachine(b.getAttribute('data-m'));
    };
  }

  function renderCalendarTile(cls, icon, label, value, unit) {
    return (
      '<div class="tile ' + cls + '">' +
        '<div class="ti">' + icon + '</div>' +
        '<div class="tb">' +
          '<div class="tl">' + label + '</div>' +
          '<div class="tv' + (value == null ? ' na' : '') + '">' + (value == null ? 'Unavailable' : value) + '</div>' +
          '<div class="tu">' + unit + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /* Fiscal year = April s/d Maret, dinamai tahun awalnya (FY2026 = Apr 2026 - Mar 2027) */
  function getFiscalYear(ym) {
    var year = +ym.slice(0, 4);
    var month = +ym.slice(5);
    return month >= 4 ? year : year - 1;
  }

  function updateFiscalYearOptions() {
    var years = getUniqueSorted(
      Calc.orderMonths().map(getFiscalYear).concat(getFiscalYear(state.calendar.ym))
    );
    populateSelect($('mc-year'), years.map(function (y) { return [String(y), 'FY' + y]; }));
  }

  function syncCalendarSelectors() {
    var fy = String(getFiscalYear(state.calendar.ym));
    var hasFy = Array.prototype.some.call($('mc-year').options, function (opt) { return opt.value === fy; });
    if (!hasFy) updateFiscalYearOptions();

    $('mc-year').value = fy;
    $('mc-month').value = state.calendar.ym.slice(5);
  }

  function getOrderEndDate(order) {
    return (order.finish && order.finish >= order.plannedStart) ? order.finish : order.plannedStart;
  }

  function orderCoversDate(order, isoDate) {
    return order.plannedStart === isoDate;   /* satu order hanya tampil di tanggal Start-nya, tidak diulang sampai Finish */
  }

  function utcMsToIso(utcMs) {
    return new Date(utcMs).toISOString().slice(0, 10);
  }

  /* Kalender biasa: satu baris = 7 kotak tanggal.
     Tiap kotak berisi angka tanggal, total mesin, 5 nama mesin pertama, lalu "+N lainnya". */
  var CALENDAR_MAX_NAMES = 2;

  /* Kelompokkan order per mesin (satu mesin bisa punya beberapa order di tanggal yang sama). */
  function groupMachines(list) {
    var byNo = {};
    var out = [];

    list.forEach(function (order) {
      var no = window.mcKey(order.equipmentNo);
      var g = byNo[no];

      if (!g) {
        g = byNo[no] = {
          no: no,
          name: order.machineName || (Dummy.mc[no] || [])[0] || '',
          orders: [],
          status: null
        };
        out.push(g);
      }

      g.orders.push(order);
      var st = window.OrderStatus(order);
      if (!g.status || window.McExt.rank[st] > window.McExt.rank[g.status]) g.status = st;
    });

    out.sort(function (a, b) { return a.no < b.no ? -1 : (a.no > b.no ? 1 : 0); });
    return out;
  }
  Dummy.groupMachines = groupMachines;
  /* Format tampilan mesin: 12194 CNC LATHE (nomor lalu nama). Dipakai di tabel, kalender, dan pop-up. */
  Dummy.machineLabel = function (no, name) { return name ? no + ' ' + name : String(no); };   /* dipakai juga oleh calphoto.js (pop-up tanggal) */

  function buildCalendarWeekHtml(weekDates, orders, todayIso, currentMonthYm) {
    var cells = weekDates.map(function (dateStr) {
      var machines = groupMachines(orders.filter(function (order) { return orderCoversDate(order, dateStr); }));
      var classes = 'cd' +
        (dateStr.slice(0, 7) !== currentMonthYm ? ' out' : '') +
        (dateStr === todayIso ? ' today' : '') +
        (dateStr === state.calendar.selectedDate ? ' sel' : '');

      var namesHtml = machines.slice(0, CALENDAR_MAX_NAMES).map(function (m) {
        var label = (m.orders.some(window.McExt.resched) ? '↻ ' : '') + escapeHtml(Dummy.machineLabel(m.no, m.name));
                return '<div class="cd-m st-' + m.status.replace(' ', '') + (m.orders.some(window.McExt.resched) ? ' rs' : '') + '" title="' + label + ' | ' + m.status + '">' + label + '</div>';
      }).join('');

      var moreHtml = machines.length > CALENDAR_MAX_NAMES
        ? '<div class="cd-more">+' + (machines.length - CALENDAR_MAX_NAMES) + ' mesin lagi</div>'
        : '';

      return (
        '<div class="' + classes + '" data-d="' + dateStr + '">' +
          '<div class="cd-top"><span class="gc-n">' + (+dateStr.slice(8)) + '</span></div>' +
          namesHtml + moreHtml +
        '</div>'
      );
    }).join('');

    return '<div class="cw">' + cells + '</div>';
  }

  /* Empat card: Total maintenance, Complete (+ plant attainment), Overdue, Reschedule */
  function renderCalendarKpis(monthSummary) {
    var completed = 0, overdue = 0, resched = 0, total = monthSummary.total;
    monthSummary.orders.forEach(function (order) {
      var status = window.OrderStatus(order);
      if (status === 'Completed') completed++;
      else if (status === 'Overdue') overdue++;
      if (window.McExt.resched(order)) resched++;
    });
    var attainment = total ? Math.round(completed / total * 100) : 0;
    function card(cls, label, value, note) {
      return '<div class="mcx-kc ' + cls + '"><span>' + label + '</span><b>' + value + '</b><em>' + note + '</em></div>';
    }
    $('mc-kpis').innerHTML =
      card('', 'Total maintenance', formatNumber(total), 'order bulan ini') +
      card('g', 'Complete', formatNumber(completed) + ' / ' + formatNumber(total), attainment + '% plant attainment') +
      card('r', 'Overdue', formatNumber(overdue), 'lewat planned finish') +
      card('a', 'Reschedule', formatNumber(resched), 'tanggal planned diubah');
  }

  function renderCalendarPage() {
    renderMcFilters();
    var filteredOrders = getFilteredOrders();
    var ym = state.calendar.ym;
    var year = +ym.slice(0, 4);
    var monthIdx = +ym.slice(5) - 1;
    var todayIso = getTodayIso();

    var f0 = mcf(), filterSig = [ym, f0.plant, f0.line, f0.mach].join('|');
    if (filterSig !== state.calendarFilterSig) {
      state.calendarFilterSig = filterSig;
      state.tablePages['mc-table'] = 0;
    }

    /* Exposed on Dummy: dipakai oleh calphoto.js */
    Dummy.covering = function (isoDate) {
      return filteredOrders.filter(function (order) { return orderCoversDate(order, isoDate); });
    };

    $('mc-title').textContent = MONTH_NAMES[monthIdx] + ' ' + year;
    syncCalendarSelectors();

    var firstDayUtc = Date.UTC(year, monthIdx, 1);
    var lastDayUtc = Date.UTC(year, monthIdx + 1, 0);
    var mondayOffset = (new Date(firstDayUtc).getUTCDay() + 6) % 7;
    var gridStartUtc = firstDayUtc - mondayOffset * MS_PER_DAY;

    var calendarHtml = '<div class="gc-head">' +
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (day) { return '<div>' + day + '</div>'; }).join('') +
    '</div>';

    for (var weekStart = gridStartUtc; weekStart <= lastDayUtc; weekStart += 7 * MS_PER_DAY) {
      var weekDates = [];
      for (var d = 0; d < 7; d++) {
        weekDates.push(utcMsToIso(weekStart + d * MS_PER_DAY));
      }
      calendarHtml += buildCalendarWeekHtml(weekDates, filteredOrders, todayIso, ym);
    }
    $('mc-grid').innerHTML = calendarHtml;

    var monthSummary = Calc.monthOrders(ym, filteredOrders);
    renderCalendarKpis(monthSummary);

    $('mc-ttitle').textContent = 'Daftar order maintenance - ' + MONTH_NAMES[monthIdx] + ' ' + year;
    renderTable('mc-table', ORDER_COLUMNS, monthSummary.orders, renderCalendarPage, 'Tidak ada order maintenance yang dimulai pada bulan ini.');


    /* Plan vs actual: 12 bulan tahun fiskal April - Maret (FY = tahun April mulai; FY2026 = Apr 2026 - Mar 2027).
       Plan = order yang Start-nya di bulan itu. Actual = dari order itu, yang berstatus Completed. */
    var fy = monthIdx >= 3 ? year : year - 1;
    var planned = [], actual = [], monthLabels = [];
    FISCAL_MONTHS.forEach(function (fm) {
      var cy = +fm >= 4 ? fy : fy + 1;
      var mm = Calc.monthOrders(cy + '-' + fm, filteredOrders);
      planned.push(mm.total);
      actual.push(mm.orders.filter(function (o) { return window.OrderStatus(o) === 'Completed'; }).length);
      monthLabels.push(MONTH_NAMES[+fm - 1].slice(0, 3) + ' ' + cy);
    });
    $('mc-c1t').textContent = 'Plan vs actual by planned start month - FY' + fy + ' (Apr ' + fy + ' - Mar ' + (fy + 1) + ')';
    renderChart('mc-c1', {
      type: 'bar',
      data: {
        labels: monthLabels,
        datasets: [
          { label: 'Plan', backgroundColor: COLORS.brand, data: planned },
          { label: 'Actual', backgroundColor: '#2e7d32', data: actual }
        ]
      },
      options: {
        legend: { display: true },
        scales: { yAxes: [{ ticks: { beginAtZero: true } }] }
      }
    });
  }

  /* Exposed globally: dipanggil calphoto.js setelah pop-up ditutup */
  /* Pindah ke bulan dan tanggal tertentu. Kalau order yang baru dibuat tersembunyi oleh filter, filter dikosongkan. */
  function goToDate(iso, orderNo) {
    state.calendar.ym = iso.slice(0, 7);
    state.calendar.selectedDate = iso;
    if (orderNo && !getFilteredOrders().some(function (o) { return o.order === orderNo; })) {
      state.mcf = { plant: '', line: '', mach: '' };
    }
    renderCalendarPage();
  }
  window.McApp = { render: renderCalendarPage, filtered: getFilteredOrders, goTo: goToDate };


  /* ===================================================================
     5. MODUL 03: INVENTORY MONITORING
     =================================================================== */
  var INVENTORY_COLUMNS = [
    { k: 'plant', l: 'Plant', f: function (r) { return PLANT_NAMES[r.plant] || r.plant; } },
    { k: 'material', l: 'Material' },
    { k: 'description', l: 'Description' },
    { k: 'min', l: 'Minimum Stock', n: 1, f: function (r) { return formatNumber(r.min); } },
    { k: 'max', l: 'Maximum Stock', n: 1, f: function (r) { return formatNumber(r.max); } },
    { k: 'actual', l: 'Actual Stock', n: 1, f: function (r) { return formatNumber(r.actual); } },
    {
      k: 'gap',
      l: 'Gap',
      n: 1,
      f: function (r) {
        if (r.gap == null) return 'Unavailable';
        return (r.gap > 0 ? '+' : '') + formatNumber(r.gap);
      }
    },
    { k: 'status', l: 'Status', f: function (r) { return renderPill(r.status); } },
    { k: 'group', l: 'Category', f: function (r) { var c = categoryOf(r); return c ? renderPill(c) : '-'; } }
  ];

  function renderInventoryKpiCard(modifierClass, label, count, totalValue) {
    return (
      '<div class="kpi k-' + modifierClass + '">' +
        '<div class="kl">' + label + '</div>' +
        '<div class="kv">' + formatNumber(count) + '</div>' +
        '<div class="kn">' + Dummy.rp(totalValue || 0) + '</div>' +
      '</div>'
    );
  }

  function renderInventoryPage() {
    var plant = $('iv-plant').value;
    var status = $('iv-status').value;
    var group = $('iv-grp').value;
    var section = $('iv-line').value;
    var machine = $('iv-mc').value;
    var query = $('iv-search').value.toLowerCase();

    var rows = DemoData.materials.map(Calc.inv).filter(function (row) {
      var searchable = (row.material + ' ' + row.description).toLowerCase();
      return (!plant || row.plant === plant) &&
             (!status || row.status === status) &&
             (!group || categoryOf(row) === group) &&
             (!section || row.section === section) &&
             (!machine || row.machine === machine) &&
             (!query || searchable.indexOf(query) >= 0);
    });

    var counts = {};
    var values = { all: 0 };
    rows.forEach(function (row) {
      var itemVal = row.value || 0;
      counts[row.status] = (counts[row.status] || 0) + 1;
      counts[categoryOf(row)] = (counts[categoryOf(row)] || 0) + 1;
      values.all += itemVal;
      values[row.status] = (values[row.status] || 0) + itemVal;
      values[categoryOf(row)] = (values[categoryOf(row)] || 0) + itemVal;
    });

    var filterSig = [plant, status, group, section, machine, query].join('|');
    if (filterSig !== state.inventoryFilterSig) {
      state.inventoryFilterSig = filterSig;
      state.tablePages['iv-table'] = 0;
    }

    $('iv-count').textContent = formatNumber(rows.length) + ' data found.';
    $('iv-kpis').innerHTML =
      renderInventoryKpiCard('total', 'Total material master', rows.length, values.all) +
      renderInventoryKpiCard('out', 'Out of stock', counts['Out of Stock'] || 0, values['Out of Stock']) +
      renderInventoryKpiCard('below', 'Below minimum', counts['Below Minimum'] || 0, values['Below Minimum']) +
      renderInventoryKpiCard('normal', 'Normal', counts.Normal || 0, values.Normal) +
      renderInventoryKpiCard('above', 'Above maximum', counts['Above Maximum'] || 0, values['Above Maximum']) +
      renderInventoryKpiCard('main', 'Main Component', counts['Main Component'] || 0, values['Main Component']) +
      renderInventoryKpiCard('acc', 'Accessories', counts['Accessories'] || 0, values['Accessories']);

    renderTable('iv-table', INVENTORY_COLUMNS, rows, renderInventoryPage, 'No materials match the selected filters.');
  }


  /* ===================================================================
     6. SISTEM TAB, ROUTING & FILTER LIPAT
     =================================================================== */
  var PAGE_RENDERERS = {
    rc: renderReliabilityPage,
    mc: renderCalendarPage,
    iv: renderInventoryPage,
    rp: function () { if (window.RequestPR) window.RequestPR.render(); },
    sm: function () { if (window.Summary) window.Summary.render(); }
  };

  function getMenuMeta(tabId) {
    var btn = document.querySelector('nav button[data-tab="' + tabId + '"]');
    return {
      no: btn.getAttribute('data-no'),
      name: btn.getAttribute('data-name'),
      icon: btn.innerHTML
    };
  }

  function getTabContentEl(tabId) {
    return $('tab-' + tabId).querySelector('.content');
  }

  function getTabFromHash() {
    var slug = location.hash.replace(/^#\/?/, '');
    for (var key in ROUTES) {
      if (ROUTES[key] === slug) return key;
    }
    return 'rc';
  }

  function renderTopTabs() {
    $('app-tabs').innerHTML = state.openedTabs.map(function (tabId, idx) {
      var meta = getMenuMeta(tabId);
      var closeBtn = state.openedTabs.length > 1
        ? '<button type="button" class="tab-x" data-close="' + tabId + '" title="Close" aria-label="Close ' + escapeHtml(meta.name) + '">' + ICON_CLOSE + '</button>'
        : '';

      if (idx === 0) {
        return '<div class="tab on"><h1 id="app-title"><span class="no">' + escapeHtml(meta.no) + '</span> ' + escapeHtml(meta.name) + '</h1>' + closeBtn + '</div>';
      }
      return '<div class="tab"><button type="button" class="tab-open" data-open="' + tabId + '" title="Open ' + escapeHtml(meta.name) + '">' + meta.icon + '<span>' + escapeHtml(meta.no) + ' ' + escapeHtml(meta.name) + '</span></button>' + closeBtn + '</div>';
    }).join('');
  }

  function switchTab(tabId) {
    var meta = getMenuMeta(tabId);
    var targetHash = '#/' + ROUTES[tabId];

    if (!$('tab-' + state.activeTab).hidden) {
      state.scrollPositions[state.activeTab] = getTabContentEl(state.activeTab).scrollTop;
    }

    state.activeTab = tabId;

    var existingIdx = state.openedTabs.indexOf(tabId);
    if (existingIdx >= 0) state.openedTabs.splice(existingIdx, 1);
    state.openedTabs.unshift(tabId);

    if (location.hash !== targetHash) location.hash = targetHash;
    document.title = meta.name + ' | SAP PM Dashboard';

    ALL_TABS.forEach(function (id) {
      $('tab-' + id).hidden = (id !== tabId);
    });

    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (btn) {
      btn.className = btn.getAttribute('data-tab') === tabId ? 'on' : '';
    });

    $('app-crumb').innerHTML = 'Transaction &#9656; ' + escapeHtml(meta.no) + ' ' + escapeHtml(meta.name);
    renderTopTabs();
    PAGE_RENDERERS[tabId]();
    getTabContentEl(tabId).scrollTop = state.scrollPositions[tabId] || 0;
  }

  function closeTab(tabId) {
    if (state.openedTabs.length < 2) return;
    state.openedTabs.splice(state.openedTabs.indexOf(tabId), 1);

    if (tabId === state.activeTab) {
      switchTab(state.openedTabs[0]);
    } else {
      renderTopTabs();
    }
  }

  function initFilterFoldButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('.pane .filters'), function (asideEl) {
      var paneEl = asideEl.parentNode;
      var storageKey = 'pm.fold.' + paneEl.id;
      var btn = document.createElement('button');

      btn.type = 'button';
      btn.className = 'fold-btn';
      btn.title = 'Sembunyikan / tampilkan filter';
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
      asideEl.insertBefore(btn, asideEl.firstChild);

      try {
        if (localStorage.getItem(storageKey)) paneEl.classList.add('fold');
      } catch (e) {}

      btn.onclick = function () {
        var isFolded = paneEl.classList.toggle('fold');
        try {
          localStorage.setItem(storageKey, isFolded ? '1' : '');
        } catch (e) {}
        setTimeout(function () {
          window.dispatchEvent(new Event('resize'));
        }, 220);
      };
    });
  }

  function refreshDynamicDataFilters() {
    var materialPlants = getUniqueSorted(DemoData.materials.map(function (m) { return m.plant; }))
      .map(function (p) { return [p, PLANT_NAMES[p] || p]; });
    populateSelectPreserve($('iv-plant'), materialPlants, 'All plants');

    var orderPlants = getUniqueSorted(DemoData.orders.map(function (o) { return o.plant; }))
      .map(function (p) { return [p, PLANT_NAMES[p] || p]; });

    updateFiscalYearOptions();
  }


  /* ===================================================================
     7. SINKRONISASI GOOGLE SHEETS
     =================================================================== */
  function setSourceStatus(text, isError) {
    var statusEl = $('app-src');
    statusEl.textContent = text;
    statusEl.title = text;
    statusEl.className = 'src' + (isError ? ' bad' : '');
  }

  function getMachineOptions() {
    return Object.keys(Dummy.mc).sort().map(function (key) {
      return [key, key + ' ' + Dummy.mc[key][0]];
    });
  }

  function syncExtraSheets() {
    var SheetData = window.SheetData;
    if (!SheetData.loadExtra) return;

    SheetData.loadExtra(function (extraErr, extraChanged) {
      var statusEl = $('app-src');
      var suffix = extraErr
        ? ' | Reliability and Summary tabs: copy from js/data.js and js/dummy.js (' + extraErr.message + ')'
        : ' | Reliability and Summary tabs: Google Sheets';

      statusEl.textContent += suffix;
      statusEl.title = statusEl.textContent;
      if (extraErr) statusEl.className = 'src bad';

      if (extraChanged) {
        refreshReliabilityFilters();
        populateSelectPreserve($('iv-mc'), getMachineOptions(), 'All machines');
        refreshDynamicDataFilters();
        if (window.Summary) window.Summary.reset();
        PAGE_RENDERERS[state.activeTab]();
      }
    });
  }

  function syncGoogleSheets() {
    var SheetData = window.SheetData;
    if (!SheetData || state.sheetsBusy) return;

    state.sheetsBusy = true;
    SheetData.load(function (err, res) {
      state.sheetsBusy = false;

      if (err) {
        var prefix = state.lastGoodSync
          ? 'last good read ' + state.lastGoodSync + ', refresh failed: '
          : 'copy from js/data.js, Google Sheets problem: ';
        setSourceStatus('Calendar and Inventory: ' + prefix + err.message, true);
        syncExtraSheets();   /* daftar mesin tetap dibaca walaupun order / inventory gagal */
        return;
      }

      state.lastGoodSync = formatTimeHHMM(res.at);

      if (res.changed) {
        DemoData.orders = res.orders;
        DemoData.materials = res.materials;

        if (Calc.orderMonths().indexOf(state.calendar.ym) < 0) {
          state.calendar.ym = Calc.orderMonths()[0] || new Date().toISOString().slice(0, 7);
          state.calendar.selectedDate = null;
        }

        refreshDynamicDataFilters();
        if (state.activeTab !== 'rc') {
          PAGE_RENDERERS[state.activeTab]();
        }
      }

      var ignoredTotal = res.skipped.orders + res.skipped.materials;
      var statusMsg =
        'Calendar and Inventory: Google Sheets, ' +
        formatNumber(res.orders.length) + ' orders and ' +
        formatNumber(res.materials.length) + ' materials, read at ' + state.lastGoodSync +
        (ignoredTotal ? ', ' + formatNumber(ignoredTotal) + ' invalid rows ignored (' + res.skipped.orders + ' orders, ' + res.skipped.materials + ' materials)' : '') +
        (res.byTitle.orders && res.byTitle.materials ? '' : ', columns read by position');

      setSourceStatus(statusMsg, ignoredTotal > 0);

      syncExtraSheets();
    });
  }


  /* ===================================================================
     8. INISIALISASI APLIKASI (INIT)
     =================================================================== */
  function bindReliabilityEvents() {
    var months = DemoData.rel.months.map(function (m) { return [m, m]; });
    var sites = getUniqueSorted(DemoData.rel.sections.map(function (s) { return s.site; }));

    populateSelect($('rc-from'), months);
    populateSelect($('rc-to'), months);
    $('rc-from').value = '2026-02';
    $('rc-to').value = DemoData.rel.months[DemoData.rel.months.length - 1];

    populateSelect($('rc-site'), sites.map(function (s) { return [s, s]; }), 'All sites');
    updateReliabilitySectionOptions();

    ['rc-from', 'rc-to', 'rc-sec', 'rc-metric'].forEach(function (id) {
      $(id).onchange = renderReliabilityPage;
    });
    $('rc-site').onchange = function () {
      updateReliabilitySectionOptions();
      renderReliabilityPage();
    };
  }

  function bindInventoryEvents() {
    populateSelect($('iv-status'), Object.keys(INVENTORY_STATUS_COLORS).map(function (s) { return [s, s]; }), 'All statuses');
    populateSelect($('iv-grp'), [['Main Component', 'Main Component'], ['Accessories', 'Accessories']], 'All categories');
    populateSelect($('iv-line'), Dummy.sections.map(function (s) { return [s, s]; }), 'All sections');
    populateSelect($('iv-mc'), getMachineOptions(), 'All machines');

    ['iv-plant', 'iv-status', 'iv-grp', 'iv-line', 'iv-mc'].forEach(function (id) {
      $(id).onchange = renderInventoryPage;
    });
    $('iv-search').oninput = renderInventoryPage;
  }

  function bindCalendarEvents() {
    populateSelect($('mc-month'), FISCAL_MONTHS.map(function (mm) { return [mm, MONTH_NAMES[+mm - 1]]; }));
    bindMcFilters();

    $('mc-month').onchange = $('mc-year').onchange = function () {
      var monthVal = $('mc-month').value;
      var fiscalYear = +$('mc-year').value;
      var calYear = (+monthVal >= 4) ? fiscalYear : (fiscalYear + 1);

      state.calendar.ym = calYear + '-' + monthVal;
      state.calendar.selectedDate = null;
      renderCalendarPage();
    };

    $('mc-prev').onclick = function () {
      state.calendar.ym = Calc.mAdd(state.calendar.ym, -1);
      state.calendar.selectedDate = null;
      renderCalendarPage();
    };

    $('mc-next').onclick = function () {
      state.calendar.ym = Calc.mAdd(state.calendar.ym, 1);
      state.calendar.selectedDate = null;
      renderCalendarPage();
    };

    $('mc-grid').onclick = function (e) {
      var dayCell = closestByAttr(e.target, 'data-d', this);
      if (!dayCell) return;
      state.calendar.selectedDate = dayCell.getAttribute('data-d');
      renderCalendarPage();
      window.CalDayPop(state.calendar.selectedDate);
    };
  }

  function bindGlobalNavigationEvents() {
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (btn) {
      btn.onclick = function () {
        switchTab(btn.getAttribute('data-tab'));
      };
    });

    $('app-tabs').onclick = function (e) {
      var closeTarget = closestByAttr(e.target, 'data-close', this);
      if (closeTarget) return closeTab(closeTarget.getAttribute('data-close'));

      var openTarget = closestByAttr(e.target, 'data-open', this);
      if (openTarget) return switchTab(openTarget.getAttribute('data-open'));
    };

    $('app-refresh').onclick = function () {
      syncGoogleSheets();
      PAGE_RENDERERS[state.activeTab]();
    };

    Array.prototype.forEach.call(document.querySelectorAll('[data-apply]'), function (btn) {
      btn.onclick = function () {
        PAGE_RENDERERS[state.activeTab]();
      };
    });

    window.addEventListener('hashchange', function () {
      var tabId = getTabFromHash();
      if (tabId !== state.activeTab) switchTab(tabId);
    });
  }

  function init() {
    bindReliabilityEvents();
    bindInventoryEvents();
    bindCalendarEvents();
    refreshDynamicDataFilters();

    bindGlobalNavigationEvents();
    initFilterFoldButtons();

    switchTab(getTabFromHash());

    var SheetData = window.SheetData;
    setSourceStatus('Calendar and Inventory: ' + (SheetData ? 'copy from js/data.js, reading Google Sheets...' : 'copy from js/data.js (js/sheets.js not loaded)'));
    syncGoogleSheets();

    if (SheetData && SheetData.config.refreshMinutes > 0) {
      setInterval(function () {
        if (!document.hidden) syncGoogleSheets();
      }, SheetData.config.refreshMinutes * 60000);
    }
  }

  init();
})();