/* ==========================================================================
   記不註 (JiBuZhu) — 零相依極簡 SVG 視覺化圖表（搭配簡約線性分類 Icon）
   ========================================================================== */
(function (global) {
  'use strict';

  const C = global.JBZ_CONSTANTS;
  const Store = global.JBZ_STORE;
  const Icons = global.JBZ_ICONS;

  function renderCategoryDonut(byCategory, totalExpense) {
    const entries = Object.entries(byCategory || {})
      .filter(([, amt]) => amt > 0)
      .sort((a, b) => b[1] - a[1]);

    if (entries.length === 0 || totalExpense <= 0) {
      return '<div style="padding:28px;text-align:center;color:var(--text-muted);font-size:13px;">本月尚無支出資料可繪製圖表</div>';
    }

    const size = 176;
    const cx = size / 2;
    const cy = size / 2;
    const r = 64;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const circles = entries
      .map(([cat, amt]) => {
        const pct = amt / totalExpense;
        const dash = Math.max(0, pct * circumference - 2);
        const color = C.getCategoryInfo(cat).color;
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="${color}" stroke-width="22" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${cat}：NT$${amt.toLocaleString()} (${Math.round(pct * 100)}%)</title></circle>`;
        offset += pct * circumference;
        return seg;
      })
      .join('');

    const legend = entries
      .map(([cat, amt]) => {
        const info = C.getCategoryInfo(cat);
        const pct = Math.round((amt / totalExpense) * 100);
        const iconSvg = Icons ? Icons.categorySvg(cat, 14) : '';
        return `
        <div class="legend-item">
          <span class="legend-icon" style="background:${info.color}22;color:${info.color};">${iconSvg}</span>
          <span style="font-weight:600;">${cat}</span>
          <span style="color:var(--text-muted);font-size:12px;">${pct}%</span>
          <span class="legend-val">NT$${amt.toLocaleString()}</span>
        </div>
      `;
      })
      .join('');

    return `
      <div class="donut-wrap">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="分類支出圓餅圖">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="var(--glass-hairline)" stroke-width="22"></circle>
          ${circles}
          <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="11" fill="var(--text-muted)" font-weight="600">總計</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="15" fill="var(--text-primary)" font-weight="800" font-family="var(--font-mono)">NT$${totalExpense.toLocaleString()}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  function renderDailyBarChart(transactions, daysCount) {
    const count = daysCount || 7;
    const now = Store.getEffectiveNow();
    const buckets = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = Store.shiftDays(now, -i);
      const iso = Store.formatDateISO(d);
      buckets.push({
        iso,
        label: `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`,
        total: 0
      });
    }

    (transactions || []).forEach((tx) => {
      if (tx.type !== 'expense') return;
      const b = buckets.find((x) => x.iso === tx.date);
      if (b) b.total += Number(tx.amount) || 0;
    });

    const maxVal = Math.max(...buckets.map((b) => b.total), 100);
    const width = 360;
    const height = 172;
    const padTop = 26;
    const padBottom = 26;
    const chartH = height - padTop - padBottom;
    const slotW = width / buckets.length;
    const barW = Math.min(24, slotW * 0.48);

    // 細緻極簡水平參考線
    const gridLines = [0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = (padTop + chartH * (1 - ratio)).toFixed(1);
        return `<line x1="8" y1="${y}" x2="${width - 8}" y2="${y}" stroke="var(--glass-hairline)" stroke-width="1"></line>`;
      })
      .join('');

    const bars = buckets
      .map((b, idx) => {
        const h = Math.max(b.total > 0 ? 5 : 0, Math.round((b.total / maxVal) * chartH));
        const x = idx * slotW + (slotW - barW) / 2;
        const y = padTop + (chartH - h);
        const valText = b.total > 0 ? `$${b.total}` : '';
        return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h}" rx="6" fill="var(--brand-primary)" opacity="0.86">
            <title>${b.iso}：NT$${b.total.toLocaleString()}</title>
          </rect>
          ${valText ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--text-secondary)" font-weight="600" font-family="var(--font-mono)">${valText}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${b.label}</text>
        </g>
      `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;max-height:192px;display:block;" aria-label="近七日支出長條圖">
        ${gridLines}
        <line x1="8" y1="${padTop + chartH}" x2="${width - 8}" y2="${padTop + chartH}" stroke="var(--glass-hairline)" stroke-width="1"></line>
        ${bars}
      </svg>
    `;
  }

  global.JBZ_CHARTS = {
    renderCategoryDonut,
    renderDailyBarChart
  };
})(window);
