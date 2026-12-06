/*
 * ui.js — Shared multi-page navigation, theme toggle, dropzones, table preview, and downloads.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const NAV_ITEMS = [
    { key: 'home', label: 'Hub', path: '' },
    { key: 'compare', label: 'Compare', path: 'compare/' },
    { key: 'atr', label: 'Build ATR', path: 'atr/' },
    { key: 'diff', label: 'ATR Diff', path: 'diff/' },
    { key: 'ward-filter', label: 'Ward Filter', path: 'ward-filter/' },
    { key: 'hq', label: 'HQ & Non-Filers', path: 'hq/' },
    { key: 'clean', label: 'Clean & Check', path: 'clean/' },
    { key: 'reports', label: 'Reports', path: 'reports/' },
    { key: 'calculator', label: 'Tax Calculator', path: 'calculator/' },
    { key: 'notices', label: 'Notices', path: 'notices/' },
    { key: 'ptr', label: 'PTR & Msg', path: 'ptr/' },
    { key: 'pipeline', label: 'Daily Pipeline', path: 'pipeline/' },
  ];

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const fmtInr = (n) => {
    const v = Number(n) || 0;
    return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  function applyTheme(theme) {
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('tax_theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.removeItem('tax_theme');
    }
  }

  function initShell(activeKey, depth) {
    const saved = localStorage.getItem('tax_theme');
    if (saved) applyTheme(saved);
    const base = depth === 0 ? './' : '../';
    const header = document.querySelector('header.topbar');
    if (header) {
      const links = NAV_ITEMS.map((item) => {
        const href = item.path ? (base + item.path) : base;
        const cur = item.key === activeKey ? ' aria-current="page"' : '';
        return `<a href="${href}"${cur}>${esc(item.label)}</a>`;
      }).join('');
      header.innerHTML = `
        <div class="topbar-in">
          <a class="brand" href="${base}"><span class="brand-dot" aria-hidden="true"></span>Property Tax Toolkit</a>
          <button type="button" class="nav-toggle" id="navToggle" aria-expanded="false">Menu</button>
          <nav aria-label="Tools" id="mainNav">${links}</nav>
          <div class="topbar-actions">
            <span class="byline">Sudeep Kumar</span>
            <button type="button" class="theme-btn" id="themeBtn" title="Toggle light/dark theme">Theme</button>
          </div>
        </div>`;
      const tgl = header.querySelector('#navToggle');
      const nav = header.querySelector('#mainNav');
      if (tgl && nav) {
        tgl.addEventListener('click', () => {
          const open = nav.classList.toggle('open');
          tgl.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
      }
      const themeBtn = header.querySelector('#themeBtn');
      const syncBtn = () => {
        const cur = document.documentElement.getAttribute('data-theme') ||
          (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        themeBtn.textContent = cur === 'dark' ? 'Light' : 'Dark';
      };
      syncBtn();
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') ||
          (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        applyTheme(cur === 'dark' ? 'light' : 'dark');
        syncBtn();
      });
    }
  }

  function wireDropzone(zoneEl, inputEl, onFiles) {
    if (!zoneEl || !inputEl) return;
    inputEl.addEventListener('change', () => {
      if (inputEl.files && inputEl.files.length) onFiles(Array.from(inputEl.files));
    });
    ['dragenter', 'dragover'].forEach((ev) => zoneEl.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation(); zoneEl.classList.add('drag');
    }));
    ['dragleave', 'drop'].forEach((ev) => zoneEl.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation(); zoneEl.classList.remove('drag');
    }));
    zoneEl.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      if (files.length) onFiles(files);
    });
  }

  async function readFileAoa(XLSX, file, sheetIndexOrName) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const wb = root.AtrCore.readWorkbook(XLSX, buf);
    const sName = sheetIndexOrName != null ? (typeof sheetIndexOrName === 'number' ? wb.sheetNames[sheetIndexOrName] : sheetIndexOrName) : wb.sheetNames[0];
    return { wb, aoa: wb.aoa(sName), name: file.name, ext: file.name.split('.').pop().toLowerCase(), buf };
  }

  function renderTablePreview(container, table, opts) {
    opts = opts || {};
    if (!container) return;
    if (!table || !table.cols || !table.cols.length) {
      container.innerHTML = '<p class="more">No columns to display.</p>';
      return;
    }
    const maxRows = opts.maxRows || 200;
    const cols = table.cols;
    const hl = opts.highlights || null;
    const query = (opts.filter || '').trim().toLowerCase();
    const filtered = query
      ? table.rows.filter((r) => cols.some((c) => String(r[c] == null ? '' : r[c]).toLowerCase().includes(query)))
      : table.rows;
    const shown = filtered.slice(0, maxRows);

    const head = '<tr>' + cols.map((c) => `<th>${esc(c)}</th>`).join('') + '</tr>';
    const body = shown.map((r, idx) => {
      const rIdx = idx + 2;
      const rowHl = hl ? (hl.get(`${rIdx}|UPIC No.`) || '') : '';
      return '<tr>' + cols.map((c) => {
        let v = r[c];
        if (v && typeof v === 'object' && 'fmt' in v) v = v.fmt('iso');
        const cellHl = hl ? (hl.get(`${rIdx}|${c}`) || (rowHl === 'Green' || rowHl === 'Red' ? rowHl : '')) : '';
        const cls = cellHl ? ` class="hl-${cellHl}"` : '';
        return `<td${cls}>${esc(v == null ? '' : v)}</td>`;
      }).join('') + '</tr>';
    }).join('');

    container.innerHTML = `
      <p class="more">Showing <b>${shown.length}</b> of <b>${filtered.length}</b> rows (${cols.length} columns)${filtered.length > maxRows ? ` — download Excel for all ${filtered.length} rows` : ''}.</p>
      <div class="tablewrap"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }

  function downloadBytes(bytesOrBlob, filename, mime) {
    const blob = bytesOrBlob instanceof Blob
      ? bytesOrBlob
      : new Blob([bytesOrBlob], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function parseWardsInput(val) {
    return String(val || '').split(',').map((s) => s.trim()).filter(Boolean);
  }

  const api = { initShell, applyTheme, wireDropzone, readFileAoa, renderTablePreview, downloadBytes, parseWardsInput, esc, fmtInr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TaxUI = api;
})(typeof self !== 'undefined' ? self : this);
