/* ==========================================================================
   記不註 (JiBuZhu) — 主介面控制器
   ========================================================================== */
(function (global) {
  'use strict';

  const C = global.JBZ_CONSTANTS;
  const Icons = global.JBZ_ICONS;
  const Store = global.JBZ_STORE;
  const LocalEngine = global.JBZ_LOCAL_ENGINE;
  const Gemini = global.JBZ_GEMINI;
  const Voice = global.JBZ_VOICE;
  const Receipt = global.JBZ_RECEIPT;
  const Charts = global.JBZ_CHARTS;

  let currentView = 'chat';
  let currentSplitTxId = null;
  let currentReceiptData = null;
  let currentDetailTagName = null;

  function hydrateStaticIcons() {
    if (!Icons) return;
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.dataset.icon;
      const size = Number(el.dataset.size) || 16;
      el.innerHTML = Icons.svg(name, size);
    });
  }

  const ACCENT_PRESETS = [
    { name: '奶茶拿鐵', hex: '#8c6d56' },
    { name: '靜謐霧灰', hex: '#6c737d' },
    { name: '燕麥焦糖', hex: '#a67d54' },
    { name: '莫蘭迪藍', hex: '#5b7691' },
    { name: '乾燥玫瑰', hex: '#a66f76' },
    { name: '煙燻薰衣草', hex: '#7c6c94' },
    { name: '深焙黑曜', hex: '#44403c' }
  ];

  function hexToRgb(hex) {
    const clean = String(hex || '#8c6d56').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return { r: 140, g: 109, b: 86 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }

  function hslToHex(h, s, l) {
    const sn = Math.max(0, Math.min(100, s)) / 100;
    const ln = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function applyAccentColor(hex, themeMode) {
    const validHex = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex).toLowerCase() : '#8c6d56';
    const root = document.documentElement;
    const isDark = themeMode === 'dark';
    const rgb = hexToRgb(validHex);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

    // 自動計算高可讀性主色、深淺色與柔霧玻璃環境光暈
    const lightPrimary = hslToHex(hsl.h, Math.min(hsl.s, 72), Math.min(Math.max(hsl.l, 26), 54));
    const lightDark = hslToHex(hsl.h, Math.min(hsl.s, 75), Math.max(16, Math.min(hsl.l, 52) - 13));
    const lightAccent = hslToHex(hsl.h, Math.min(hsl.s, 65), Math.min(72, Math.max(hsl.l, 32) + 14));
    const lightBubbleTop = hslToHex(hsl.h, Math.min(hsl.s, 70), Math.min(58, Math.max(30, hsl.l + 5)));
    const lightBubbleBot = hslToHex(hsl.h, Math.min(hsl.s, 72), Math.max(22, Math.min(48, hsl.l - 7)));

    const darkPrimary = hslToHex(hsl.h, Math.min(hsl.s, 62), Math.max(62, Math.min(76, hsl.l + 20)));
    const darkBright = hslToHex(hsl.h, Math.min(hsl.s, 58), Math.max(72, Math.min(84, hsl.l + 28)));
    const darkBubbleTop = hslToHex(hsl.h, Math.min(hsl.s, 58), Math.min(46, Math.max(32, hsl.l)));
    const darkBubbleBot = hslToHex(hsl.h, Math.min(hsl.s, 60), Math.min(36, Math.max(24, hsl.l - 9)));

    const primaryRgb = hexToRgb(isDark ? darkPrimary : lightPrimary);
    const glowRgb = hexToRgb(hslToHex(hsl.h, Math.min(hsl.s, 55), isDark ? 48 : 74));

    if (isDark) {
      root.style.setProperty('--brand-primary', darkPrimary);
      root.style.setProperty('--brand-primary-dark', darkBright);
      root.style.setProperty('--brand-accent', darkBright);
      root.style.setProperty('--brand-primary-light', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.16)`);
      root.style.setProperty('--brand-primary-border', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.36)`);
      root.style.setProperty('--brand-accent-soft', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.16)`);
      root.style.setProperty('--bubble-user-bg', `linear-gradient(135deg, ${darkBubbleTop} 0%, ${darkBubbleBot} 100%)`);
      root.style.setProperty(
        '--bg-page-gradient',
        `radial-gradient(ellipse 65% 55% at 12% 14%, rgba(${glowRgb.r}, ${glowRgb.g}, ${glowRgb.b}, 0.22), transparent 65%), radial-gradient(ellipse 58% 52% at 88% 18%, rgba(118, 126, 140, 0.16), transparent 65%), radial-gradient(ellipse 55% 50% at 72% 90%, rgba(${glowRgb.r}, ${glowRgb.g}, ${glowRgb.b}, 0.16), transparent 65%), linear-gradient(150deg, #121110 0%, #171515 52%, #141417 100%)`
      );
    } else {
      root.style.setProperty('--brand-primary', lightPrimary);
      root.style.setProperty('--brand-primary-dark', lightDark);
      root.style.setProperty('--brand-accent', lightAccent);
      root.style.setProperty('--brand-primary-light', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.12)`);
      root.style.setProperty('--brand-primary-border', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.28)`);
      root.style.setProperty('--brand-accent-soft', `rgba(${primaryRgb.r}, ${primaryRgb.g}, ${primaryRgb.b}, 0.15)`);
      root.style.setProperty('--bubble-user-bg', `linear-gradient(135deg, ${lightBubbleTop} 0%, ${lightBubbleBot} 100%)`);
      root.style.setProperty(
        '--bg-page-gradient',
        `radial-gradient(ellipse 68% 58% at 10% 10%, rgba(${glowRgb.r}, ${glowRgb.g}, ${glowRgb.b}, 0.44), transparent 65%), radial-gradient(ellipse 60% 55% at 92% 16%, rgba(206, 211, 220, 0.42), transparent 65%), radial-gradient(ellipse 56% 52% at 74% 92%, rgba(${glowRgb.r}, ${glowRgb.g}, ${glowRgb.b}, 0.36), transparent 65%), linear-gradient(150deg, #f5f3f0 0%, #f1efec 52%, #eceae7 100%)`
      );
    }

    // 同步 UI 顯示
    const popInput = document.getElementById('popover-color-input');
    const popHex = document.getElementById('popover-color-hex');
    const setInput = document.getElementById('set-accent-color');
    if (popInput) popInput.value = validHex;
    if (popHex) popHex.textContent = validHex.toUpperCase();
    if (setInput) setInput.value = validHex;

    document.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.accentHex || '').toLowerCase() === validHex);
    });
  }

  function renderColorSwatches() {
    const html = ACCENT_PRESETS.map(
      (p) =>
        `<button class="color-swatch" data-accent-hex="${p.hex}" style="background:${p.hex};" title="${esc(p.name)} (${p.hex})" aria-label="${esc(p.name)}"></button>`
    ).join('');
    const popWrap = document.getElementById('popover-color-swatches');
    const setWrap = document.getElementById('settings-color-swatches');
    if (popWrap) popWrap.innerHTML = html;
    if (setWrap) setWrap.innerHTML = html;
  }

  function applyTheme(theme) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    const iconHolder = document.getElementById('theme-toggle-icon');
    if (iconHolder && Icons) {
      iconHolder.innerHTML = Icons.svg(mode === 'dark' ? 'sun' : 'moon', 16);
    }
    const setThemeEl = document.getElementById('set-theme');
    if (setThemeEl) setThemeEl.value = mode;
    const accent = (Store.getState().settings && Store.getState().settings.accentColor) || '#8c6d56';
    applyAccentColor(accent, mode);
  }

  // ---------- 工具函式 ----------

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (id === 'modal-receipt') resetReceiptModalState();
  }

  function categoryOptionsHtml(selected) {
    return C.CATEGORIES.map(
      (c) => `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(c.id)}</option>`
    ).join('');
  }

  // ---------- 檢視切換 ----------

  function switchView(viewName) {
    currentView = viewName;
    document.querySelectorAll('.view-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    const titles = {
      chat: 'AI 記帳小助手・24H',
      ledger: '帳本總覽與視覺化報表',
      subs: '週期性訂閱與 AA 代墊追蹤',
      sandbox: '互動展示試玩區（沙盒不入帳）',
      settings: 'AI 雙模式與系統設定'
    };
    document.getElementById('topbar-title').textContent = titles[viewName] || '記不註';
    renderAll();
  }

  // ---------- 側邊欄摘要與頂部控制同步 ----------

  function renderChrome() {
    const state = Store.getState();
    const summary = Store.getMonthlySummary();

    document.getElementById('nav-tx-count').textContent = state.transactions.length;
    const unpaidCount = state.aaReceivables.filter((r) => !r.settled).length;
    document.getElementById('nav-aa-count').textContent = unpaidCount;

    document.getElementById('sb-budget-pct').textContent = `${summary.budgetPercent}%`;
    const bar = document.getElementById('sb-budget-bar');
    bar.style.width = `${Math.min(100, summary.budgetPercent)}%`;
    bar.className = 'mini-progress-bar';
    if (summary.budgetPercent >= 100) bar.classList.add('danger');
    else if (summary.budgetPercent >= (state.settings.budgetWarnPercent || 80)) bar.classList.add('warn');

    document.getElementById('sb-expense').textContent = `NT$${summary.totalExpense.toLocaleString()}`;
    document.getElementById('sb-unpaid-aa').textContent = `NT$${summary.unpaidAA.toLocaleString()}`;

    const pill = document.getElementById('sb-engine-pill');
    const isGeminiActive = state.settings.aiMode === 'gemini' && state.settings.geminiApiKey.trim();
    pill.innerHTML = isGeminiActive
      ? `${Icons.svg('sandbox', 13)} Gemini (${esc(state.settings.geminiModel)})`
      : `${Icons.svg('cpu', 13)} 本地智慧引擎`;
    pill.className = isGeminiActive ? 'engine-pill gemini' : 'engine-pill';

    applyTheme(state.settings.theme || 'light');
    document.getElementById('quick-persona-select').value = state.settings.persona;
    document.getElementById('quick-time-select').value = state.settings.simulatedTime || 'real';
  }

  // ---------- 檢視 1：對話渲染 ----------

  function renderTxCardHtml(cardRef) {
    const liveTx = Store.getState().transactions.find((t) => t.id === cardRef.id);
    const tx = liveTx || cardRef;
    const isDeleted = !liveTx;
    const catInfo = C.getCategoryInfo(tx.category);

    const cardClasses = ['tx-card'];
    if (tx.type === 'refund') cardClasses.push('refund');
    else if (tx.type === 'income') cardClasses.push('income');
    else if (tx.needsConfirm) cardClasses.push('pending');
    if (isDeleted) cardClasses.push('undone');

    const sign = tx.type === 'income' || tx.type === 'refund' ? '+' : '-';
    const amtClass = tx.type === 'income' || tx.type === 'refund' ? 'tx-card-amount refund' : 'tx-card-amount';

    const catIconSvg = Icons.categorySvg(tx.category, 17);
    const tags = [];
    tags.push(`<span class="tag-pill">${Icons.categorySvg(tx.category, 12)} ${esc(tx.category)}</span>`);
    if (tx.tag) {
      tags.push(`<span class="tag-pill topic">${Icons.svg('tag', 11)} #${esc(tx.tag)}</span>`);
    }
    if (tx.qty && Number(tx.qty) >= 1 && (Number(tx.qty) > 1 || (tx.note || '').includes('收據辨識'))) {
      tags.push(`<span class="tag-pill">數量 ×${Number(tx.qty)}</span>`);
    }
    if (tx.mealTag) {
      tags.push(`<span class="tag-pill meal">${esc(tx.mealTag)}</span>`);
    }
    if (tx.fx) {
      tags.push(
        `<span class="tag-pill fx">${Icons.svg('globe', 11)} ${tx.fx.foreignAmount.toLocaleString()} ${esc(tx.fx.currencyName)} × ${tx.fx.rate}</span>`
      );
    }
    if (tx.paymentMethod) {
      tags.push(`<span class="tag-pill">${Icons.svg('creditCard', 11)} ${esc(tx.paymentMethod)}</span>`);
    }
    if (tx.overnightAdjusted) {
      tags.push(`<span class="tag-pill meal">${Icons.svg('moon', 11)} 跨日計入 ${esc(tx.date)}</span>`);
    } else {
      tags.push(`<span class="tag-pill">${Icons.svg('calendar', 11)} ${esc(tx.date)} ${esc(tx.time || '')}</span>`);
    }
    if (tx.needsConfirm && !isDeleted) {
      tags.push(`<span class="tag-pill warn">待確認分類</span>`);
    }

    let actionsHtml = '';
    if (isDeleted) {
      actionsHtml = `<div class="tx-card-actions"><span style="font-size:11.5px;color:var(--text-muted);">此筆紀錄已撤銷或拆分為子項目</span></div>`;
    } else {
      const overnightBtn =
        tx.mealTag === '消夜'
          ? `<button class="tx-mini-btn" data-action="toggle-overnight" data-tx-id="${esc(tx.id)}">${Icons.svg('clock', 12)} ${tx.overnightAdjusted ? '改計今日' : '改計昨日消夜'}</button>`
          : '';
      const splitBtn =
        tx.type === 'expense'
          ? `<button class="tx-mini-btn" data-action="split-tx" data-tx-id="${esc(tx.id)}">${Icons.svg('split', 12)} 拆帳</button>`
          : '';
      actionsHtml = `
        <div class="tx-card-actions">
          <button class="tx-mini-btn" data-action="edit-tx" data-tx-id="${esc(tx.id)}">${Icons.svg('edit', 12)} 編輯</button>
          ${splitBtn}
          ${overnightBtn}
          <button class="tx-mini-btn danger" data-action="undo-tx" data-tx-id="${esc(tx.id)}">${Icons.svg('trash', 12)} 撤銷</button>
        </div>
      `;
    }

    return `
      <div class="${cardClasses.join(' ')}">
        <div class="tx-card-top">
          <div class="tx-card-title-wrap">
            <span class="cat-icon-circle" style="background:${catInfo.color}1f;color:${catInfo.color};">${catIconSvg}</span>
            <div class="tx-card-title">${esc(tx.item)}</div>
          </div>
          <div class="${amtClass}">${sign}NT$${Number(tx.amount).toLocaleString()}</div>
        </div>
        <div class="tx-card-tags">${tags.join('')}</div>
        ${tx.note ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:6px;">備註：${esc(tx.note)}</div>` : ''}
        ${actionsHtml}
      </div>
    `;
  }

  function renderQueryStatHtml(stat) {
    if (!stat) return '';
    const rows = (stat.items || [])
      .map(
        (it) => `
        <div class="query-item-row">
          <span style="display:flex;align-items:center;gap:6px;">
            <span style="color:var(--text-muted);">${esc(it.date)}</span>
            ${it.category ? Icons.categorySvg(it.category, 13) : ''}
            <span>${esc(it.label)}</span>
          </span>
          <strong style="font-family:var(--font-mono);">NT$${Number(it.amount).toLocaleString()}</strong>
        </div>
      `
      )
      .join('');
    return `
      <div class="query-stat-card">
        <div class="query-stat-header">
          <div>
            <div style="font-size:12px;color:var(--text-secondary);font-weight:700;">${esc(stat.title)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);">共 ${stat.count} 筆${stat.avg ? `・平均 NT$${stat.avg.toLocaleString()}` : ''}</div>
          </div>
          <div class="query-stat-total">NT$${Number(stat.total).toLocaleString()}</div>
        </div>
        ${rows}
      </div>
    `;
  }

  function renderChat() {
    const container = document.getElementById('chat-messages');
    const messages = Store.getState().messages;

    container.innerHTML = messages
      .map((m) => {
        const isUser = m.sender === 'user';
        const avatar = isUser ? '我' : 'AI';
        const sourceTag =
          !isUser && m.source
            ? `<span class="msg-source-tag ${m.source === 'gemini' ? 'gemini' : ''}">${Icons.svg(m.source === 'gemini' ? 'sandbox' : 'cpu', 11)} ${m.source === 'gemini' ? 'Gemini AI' : '本地引擎'}</span>`
            : '';

        const bubbleClass = m.imagePreview ? 'msg-bubble has-image' : 'msg-bubble';
        const bubbleContent = m.imagePreview
          ? `<img src="${m.imagePreview}" alt="上傳收據" class="msg-receipt-thumb" /><div class="msg-image-caption">${esc(m.text)}</div>`
          : esc(m.text);

        const cardsHtml =
          Array.isArray(m.cards) && m.cards.length > 0
            ? `<div class="tx-card-list">${m.cards.map(renderTxCardHtml).join('')}</div>`
            : '';

        const statHtml = m.queryStat ? renderQueryStatHtml(m.queryStat) : '';

        const insightHtml = m.insight
          ? `<div class="insight-banner">${esc(m.insight)}</div>`
          : '';

        const qrHtml =
          Array.isArray(m.quickReplies) && m.quickReplies.length > 0
            ? `<div class="quick-replies">${m.quickReplies
                .map((qr, idx) => {
                  const cls = qr.selected
                    ? 'quick-chip selected'
                    : qr.used
                    ? 'quick-chip used'
                    : 'quick-chip';
                  const qrIcon = qr.iconKey ? Icons.svg(qr.iconKey, 13) : '';
                  return `<button class="${cls}" ${qr.used ? 'disabled' : ''} data-qr-msg="${esc(m.id)}" data-qr-idx="${idx}">${qrIcon}<span>${esc(qr.label)}</span></button>`;
                })
                .join('')}</div>`
            : '';

        return `
          <div class="msg-row ${isUser ? 'user' : 'ai'}">
            <div class="msg-avatar">${avatar}</div>
            <div class="msg-body">
              <div class="msg-meta">
                <span>${isUser ? '使用者' : '記不註小助手'}</span>
                <span>${esc(m.time || '')}</span>
                ${sourceTag}
              </div>
              <div class="${bubbleClass}">${bubbleContent}</div>
              ${cardsHtml}
              ${statHtml}
              ${insightHtml}
              ${qrHtml}
            </div>
          </div>
        `;
      })
      .join('');

    container.scrollTop = container.scrollHeight;
  }

  // ---------- 處理使用者送出訊息 ----------

  async function handleSendMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;

    const inputEl = document.getElementById('chat-input');
    inputEl.value = '';

    Store.addMessage({ sender: 'user', text });
    renderAll();

    const state = Store.getState();
    const useGemini = state.settings.aiMode === 'gemini' && state.settings.geminiApiKey.trim();

    let result;
    if (useGemini) {
      showToast('✨ Gemini AI 正在解析中...');
      result = await Gemini.processTextWithGemini(text);
    } else {
      result = LocalEngine.processUserText(text);
    }

    if (result) {
      Store.addMessage({
        sender: 'ai',
        text: result.text,
        source: result.source || 'local',
        cards: result.cards || [],
        quickReplies: result.quickReplies || [],
        insight: result.insight || null,
        queryStat: result.queryStat || null
      });
    }
    renderAll();
  }

  // ---------- 快捷追問點擊 ----------

  function handleQuickReplyClick(msgId, idx) {
    const msg = Store.getState().messages.find((m) => m.id === msgId);
    if (!msg || !msg.quickReplies || !msg.quickReplies[idx]) return;
    const qr = msg.quickReplies[idx];

    if (qr.action === 'openSplit') {
      openSplitModal(qr.txId, msgId, idx);
      return;
    }

    Store.markMessageQuickRepliesUsed(msgId, idx);

    if (qr.action === 'setCategory') {
      const updated = Store.updateTransaction(qr.txId, {
        category: qr.category,
        needsConfirm: false
      });
      if (updated) {
        const icon = C.getCategoryInfo(qr.category).icon;
        Store.addMessage({
          sender: 'ai',
          text: `已更新！這筆「${updated.item}」NT$${updated.amount.toLocaleString()} 已歸類到 [${qr.category}] ${icon}。`,
          source: 'local'
        });
      }
    } else if (qr.action === 'setPayment') {
      const updated = Store.updateTransaction(qr.txId, { paymentMethod: qr.paymentMethod });
      if (updated) {
        Store.addMessage({
          sender: 'ai',
          text: `收到！已將「${updated.item}」標記為「${qr.paymentMethod}」付款。`,
          source: 'local'
        });
      }
    } else if (qr.action === 'confirmSubscription') {
      const sub = Store.addSubscription({
        name: qr.subName,
        amount: qr.amount
      });
      Store.addMessage({
        sender: 'ai',
        text: `🔁 已建立每月固定訂閱「${sub.name}」（NT$${sub.amount.toLocaleString()}／每月 ${sub.billingDay} 日）！你可以隨時到「訂閱與 AA 分帳」頁面管理或一鍵入帳。`,
        source: 'local'
      });
    } else if (qr.action === 'settleAA') {
      const settled = Store.settleAAReceivable(qr.aaId);
      if (settled) {
        Store.addMessage({
          sender: 'ai',
          text: `✅ 已核銷 ${settled.debtor} 歸還的「${settled.title}」NT$${settled.amount.toLocaleString()}！`,
          source: 'local'
        });
      }
    } else if (qr.action === 'dismiss') {
      Store.addMessage({
        sender: 'ai',
        text: '好的沒問題，這次先當作單筆紀錄喔！👍',
        source: 'local'
      });
    }
    renderAll();
  }

  // ---------- 拆分記帳 Modal ----------

  let pendingSplitQrRef = null;

  function openSplitModal(txId, qrMsgId, qrIdx) {
    const tx = Store.getState().transactions.find((t) => t.id === txId);
    if (!tx) {
      showToast('找不到該筆紀錄');
      return;
    }
    currentSplitTxId = txId;
    pendingSplitQrRef = qrMsgId ? { msgId: qrMsgId, idx: qrIdx } : null;

    document.getElementById('split-origin-summary').innerHTML = `
      原始消費：<strong>${esc(tx.item)}</strong>・總金額 <strong>NT$${tx.amount.toLocaleString()}</strong>（${esc(tx.date)}）
    `;

    const half1 = Math.round(tx.amount * 0.6);
    const half2 = tx.amount - half1;

    const rowsEl = document.getElementById('split-rows');
    rowsEl.innerHTML = '';
    addSplitRow({ item: '三餐食材', category: '三餐食材', amount: half1 });
    addSplitRow({ item: '生活日用品', category: '日用品', amount: half2 });
    updateSplitBalance();
    openModal('modal-split-tx');
  }

  function addSplitRow(prefill) {
    const rowsEl = document.getElementById('split-rows');
    const row = document.createElement('div');
    row.className = 'split-row';
    row.innerHTML = `
      <select class="form-select split-cat">${categoryOptionsHtml((prefill && prefill.category) || '三餐食材')}</select>
      <input type="text" class="form-input split-item" placeholder="子品項名稱" value="${esc((prefill && prefill.item) || '')}" />
      <input type="number" class="form-input split-amt" min="1" placeholder="金額" value="${(prefill && prefill.amount) || ''}" />
      <button class="tx-mini-btn danger split-del" title="移除">✕</button>
    `;
    row.querySelector('.split-amt').addEventListener('input', updateSplitBalance);
    row.querySelector('.split-del').addEventListener('click', () => {
      row.remove();
      updateSplitBalance();
    });
    rowsEl.appendChild(row);
  }

  function updateSplitBalance() {
    const tx = Store.getState().transactions.find((t) => t.id === currentSplitTxId);
    if (!tx) return;
    const amts = [...document.querySelectorAll('#split-rows .split-amt')].map((el) => Number(el.value) || 0);
    const sum = amts.reduce((a, b) => a + b, 0);
    const diff = tx.amount - sum;
    const info = document.getElementById('split-balance-info');
    if (diff === 0) {
      info.style.color = 'var(--color-success)';
      info.textContent = `✅ 已分配 NT$${sum.toLocaleString()} / NT$${tx.amount.toLocaleString()}（金額完全吻合）`;
    } else if (diff > 0) {
      info.style.color = 'var(--color-warning)';
      info.textContent = `⚠️ 已分配 NT$${sum.toLocaleString()} / NT$${tx.amount.toLocaleString()}（尚餘 NT$${diff.toLocaleString()} 未分配）`;
    } else {
      info.style.color = 'var(--color-danger)';
      info.textContent = `🚨 已分配 NT$${sum.toLocaleString()}，超出原金額 NT$${Math.abs(diff).toLocaleString()}`;
    }
  }

  function confirmSplit() {
    const rows = [...document.querySelectorAll('#split-rows .split-row')];
    const items = rows
      .map((r) => ({
        category: r.querySelector('.split-cat').value,
        item: r.querySelector('.split-item').value.trim(),
        amount: Math.round(Number(r.querySelector('.split-amt').value) || 0)
      }))
      .filter((it) => it.amount > 0);

    if (items.length < 2) {
      showToast('請至少填寫 2 筆有效金額來拆分喔！');
      return;
    }

    const created = Store.replaceTransactionWithSplit(currentSplitTxId, items);
    if (pendingSplitQrRef) {
      Store.markMessageQuickRepliesUsed(pendingSplitQrRef.msgId, pendingSplitQrRef.idx);
      pendingSplitQrRef = null;
    }
    closeModal('modal-split-tx');

    Store.addMessage({
      sender: 'ai',
      text: `✂️ 拆分完成！已將該筆消費拆成 ${created.length} 筆明細入帳：`,
      source: 'local',
      cards: created
    });
    showToast('已成功拆分記帳');
    renderAll();
  }

  // ---------- 編輯 / 手動新增帳目 Modal ----------

  function openEditTxModal(txId) {
    const catSelect = document.getElementById('edit-tx-category');
    const paySelect = document.getElementById('edit-tx-payment');
    catSelect.innerHTML = categoryOptionsHtml('飲食');
    paySelect.innerHTML = C.PAYMENT_METHODS.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('');

    if (txId) {
      const tx = Store.getState().transactions.find((t) => t.id === txId);
      if (!tx) return;
      document.getElementById('modal-tx-title').textContent = '編輯記帳明細';
      document.getElementById('edit-tx-id').value = tx.id;
      document.getElementById('edit-tx-type').value = tx.type;
      document.getElementById('edit-tx-item').value = tx.item;
      document.getElementById('edit-tx-qty').value = tx.qty || 1;
      document.getElementById('edit-tx-amount').value = tx.amount;
      catSelect.value = tx.category;
      document.getElementById('edit-tx-meal').value = tx.mealTag || '';
      paySelect.value = tx.paymentMethod || '現金';
      document.getElementById('edit-tx-date').value = tx.date;
      document.getElementById('edit-tx-time').value = tx.time || '12:00';
      document.getElementById('edit-tx-tag').value = tx.tag || '';
      document.getElementById('edit-tx-note').value = tx.note || '';
    } else {
      const now = Store.getEffectiveNow();
      document.getElementById('modal-tx-title').textContent = '手動新增記帳';
      document.getElementById('edit-tx-id').value = '';
      document.getElementById('edit-tx-type').value = 'expense';
      document.getElementById('edit-tx-item').value = '';
      document.getElementById('edit-tx-qty').value = 1;
      document.getElementById('edit-tx-amount').value = '';
      catSelect.value = '飲食';
      document.getElementById('edit-tx-meal').value = '';
      paySelect.value = '現金';
      document.getElementById('edit-tx-date').value = Store.formatDateISO(now);
      document.getElementById('edit-tx-time').value = Store.formatTimeHM(now);
      document.getElementById('edit-tx-tag').value = '';
      document.getElementById('edit-tx-note').value = '';
    }
    openModal('modal-edit-tx');
  }

  function saveEditTxModal() {
    const id = document.getElementById('edit-tx-id').value;
    const item = document.getElementById('edit-tx-item').value.trim();
    const amount = Math.round(Number(document.getElementById('edit-tx-amount').value) || 0);
    if (!item || amount <= 0) {
      showToast('請輸入品項名稱與大於 0 的金額');
      return;
    }

    const payload = {
      type: document.getElementById('edit-tx-type').value,
      item,
      qty: Math.max(1, Math.round(Number(document.getElementById('edit-tx-qty').value) || 1)),
      amount,
      category: document.getElementById('edit-tx-category').value,
      mealTag: document.getElementById('edit-tx-meal').value || null,
      paymentMethod: document.getElementById('edit-tx-payment').value,
      date: document.getElementById('edit-tx-date').value,
      time: document.getElementById('edit-tx-time').value,
      tag: document.getElementById('edit-tx-tag').value.trim().replace(/^#/, '') || null,
      note: document.getElementById('edit-tx-note').value.trim(),
      needsConfirm: false
    };

    if (id) {
      Store.updateTransaction(id, payload);
      showToast('已更新帳目');
    } else {
      Store.addTransaction(payload);
      showToast('已新增帳目');
    }
    closeModal('modal-edit-tx');
    renderAll();
    if (currentDetailTagName && document.getElementById('modal-tag-detail').classList.contains('open')) {
      renderTagDetailModal(currentDetailTagName);
    }
  }

  // ---------- 收據／發票辨識 Modal（每次開啟與重傳皆完全重置舊圖） ----------

  function resetReceiptModalState() {
    currentReceiptData = null;
    const fileInput = document.getElementById('input-receipt-file');
    if (fileInput) fileInput.value = '';
    const img = document.getElementById('receipt-preview-img');
    if (img) img.removeAttribute('src');
    document.getElementById('receipt-merchant').textContent = '';
    document.getElementById('receipt-meta').textContent = '';
    document.getElementById('receipt-items-editor').innerHTML = '';
    const notice = document.getElementById('receipt-local-notice');
    notice.style.display = 'none';
    notice.textContent = '';
    const rawDetails = document.getElementById('receipt-raw-details');
    rawDetails.style.display = 'none';
    rawDetails.open = false;
    document.getElementById('receipt-raw-text').textContent = '';
    document.getElementById('receipt-result-area').style.display = 'none';
    document.getElementById('receipt-progress-box').style.display = 'none';
    document.getElementById('receipt-progress-bar').style.width = '0%';
    document.getElementById('btn-confirm-receipt').disabled = true;
  }

  function openReceiptModal() {
    resetReceiptModalState();
    openModal('modal-receipt');
  }

  function syncReceiptRowsFromDom() {
    if (!currentReceiptData) return;
    const rows = [...document.querySelectorAll('#receipt-items-editor .receipt-row')];
    if (rows.length === 0) return;
    currentReceiptData.items = rows.map((r) => ({
      category: r.querySelector('.rec-cat').value,
      item: Receipt.compactCjkSpaces(r.querySelector('.rec-item').value.trim()),
      qty: Math.max(1, Math.round(Number(r.querySelector('.rec-qty').value) || 1)),
      amount: Math.round(Number(r.querySelector('.rec-amt').value) || 0),
      checked: r.querySelector('.rec-check').checked
    }));
  }

  function renderReceiptItemsEditor() {
    const editor = document.getElementById('receipt-items-editor');
    const items = (currentReceiptData && currentReceiptData.items) || [];
    if (items.length === 0) {
      editor.innerHTML =
        '<div style="font-size:12.5px;color:var(--text-muted);padding:6px 0;">尚未偵測到明確品項，請點下方「＋ 補加一筆品項」手動補上。</div>';
    } else {
      editor.innerHTML = items
        .map(
          (it, i) => `
          <div class="receipt-row" data-rec-idx="${i}">
            <select class="form-select rec-cat">${categoryOptionsHtml(it.category)}</select>
            <input type="text" class="form-input rec-item" value="${esc(it.item)}" placeholder="品項名稱" />
            <input type="number" class="form-input rec-qty" value="${Math.max(1, Number(it.qty) || 1)}" min="1" title="數量" />
            <input type="number" class="form-input rec-amt" value="${it.amount || ''}" min="1" placeholder="金額" title="金額" />
            <div style="display:flex;align-items:center;gap:6px;">
              <label style="display:flex;align-items:center;gap:3px;font-size:12px;white-space:nowrap;">
                <input type="checkbox" class="rec-check" ${it.checked !== false ? 'checked' : ''} /> 入帳
              </label>
              <button class="tx-mini-btn danger rec-del" data-rec-del="${i}" title="移除此列">✕</button>
            </div>
          </div>
        `
        )
        .join('');
    }
    document.getElementById('btn-confirm-receipt').disabled = items.length === 0;
  }

  function renderReceiptEditor(data) {
    currentReceiptData = data;
    document.getElementById('receipt-progress-box').style.display = 'none';
    const area = document.getElementById('receipt-result-area');
    area.style.display = 'flex';
    document.getElementById('receipt-preview-img').src = data.imageDataUrl;
    document.getElementById('receipt-merchant').textContent = `🏪 ${data.merchant}`;

    const sourceLabel =
      data.source === 'gemini'
        ? '✨ Gemini Vision 多模態辨識'
        : data.source === 'ocr'
        ? '🔍 本地繁中 OCR 影像辨識'
        : '✏️ 手動核對模式';
    document.getElementById('receipt-meta').textContent = `辨識日期：${data.date}・來源：${sourceLabel}`;

    const notice = document.getElementById('receipt-local-notice');
    if (data.notice) {
      notice.style.display = 'block';
      notice.textContent = data.notice;
    } else {
      notice.style.display = 'none';
    }

    const rawDetails = document.getElementById('receipt-raw-details');
    if (data.rawText && data.rawText.trim()) {
      rawDetails.style.display = 'block';
      document.getElementById('receipt-raw-text').textContent = data.rawText;
    } else {
      rawDetails.style.display = 'none';
    }

    renderReceiptItemsEditor();
  }

  function confirmReceiptBatchInsert() {
    if (!currentReceiptData) return;
    syncReceiptRowsFromDom();
    const selected = (currentReceiptData.items || []).filter((x) => x.checked && x.item && x.amount > 0);

    if (selected.length === 0) {
      showToast('請至少勾選一筆含有效品名與金額的明細');
      return;
    }

    const created = selected.map((it) =>
      Store.addTransaction({
        type: 'expense',
        item: it.item,
        qty: it.qty || 1,
        category: it.category,
        amount: it.amount,
        date: currentReceiptData.date,
        note: `收據辨識：${currentReceiptData.merchant}`
      })
    );
    const total = created.reduce((s, t) => s + t.amount, 0);
    const merchant = currentReceiptData.merchant;
    const imgUrl = currentReceiptData.imageDataUrl;
    const src = currentReceiptData.source === 'gemini' ? 'gemini' : 'local';

    Store.addMessage({
      sender: 'user',
      text: `📷 上傳了「${merchant}」收據進行辨識`,
      imagePreview: imgUrl
    });
    Store.addMessage({
      sender: 'ai',
      text: `📷 收據辨識完成！已將「${merchant}」的 ${created.length} 筆明細批次入帳，合計 NT$${total.toLocaleString()}：`,
      source: src,
      cards: created,
      insight: LocalEngine.generateInsight(created)
    });

    resetReceiptModalState();
    closeModal('modal-receipt');
    switchView('chat');
    showToast(`已批次入帳 ${created.length} 筆收據明細`);
  }

  // ---------- 檢視 2：帳本與視覺化報表 ----------

  function renderLedger() {
    const state = Store.getState();
    const summary = Store.getMonthlySummary();

    document.getElementById('ledger-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${Icons.svg('wallet', 15)} 本月淨支出 (${esc(summary.yearMonth)})</div>
        <div class="kpi-value" style="color:var(--brand-primary-dark);">NT$${summary.totalExpense.toLocaleString()}</div>
        <div class="kpi-sub">預算使用率 ${summary.budgetPercent}%（退貨扣除 $${summary.totalRefund.toLocaleString()}）</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${Icons.svg('trendingUp', 15)} 本月總收入</div>
        <div class="kpi-value" style="color:var(--color-success);">NT$${summary.totalIncome.toLocaleString()}</div>
        <div class="kpi-sub">本月結餘：NT$${summary.netBalance.toLocaleString()}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${Icons.svg('piggyBank', 15)} 本月剩餘預算</div>
        <div class="kpi-value" style="color:${summary.remainingBudget < 0 ? 'var(--color-danger)' : 'var(--text-primary)'};">NT$${summary.remainingBudget.toLocaleString()}</div>
        <div class="kpi-sub">預算上限：NT$${summary.budget.toLocaleString()}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${Icons.svg('users', 15)} AA 待收代墊款</div>
        <div class="kpi-value" style="color:var(--color-info);">NT$${summary.unpaidAA.toLocaleString()}</div>
        <div class="kpi-sub">每月固定訂閱：NT$${summary.activeSubsTotal.toLocaleString()}</div>
      </div>
    `;

    document.getElementById('donut-ym-label').textContent = summary.yearMonth;
    document.getElementById('chart-donut').innerHTML = Charts.renderCategoryDonut(
      summary.byCategory,
      summary.totalExpense
    );
    document.getElementById('chart-daily-bar').innerHTML = Charts.renderDailyBarChart(
      state.transactions,
      7
    );

    // 主題標籤累積追蹤區塊
    const tagSummaries = Store.getTagSummaries();
    const tagSelect = document.getElementById('filter-tag');
    const prevSelectedTag = tagSelect.value || 'all';
    tagSelect.innerHTML =
      '<option value="all">全部主題標籤</option>' +
      tagSummaries.map((s) => `<option value="${esc(s.tag)}">#${esc(s.tag)} (NT$${s.totalExpense.toLocaleString()})</option>`).join('');
    if ([...tagSelect.options].some((o) => o.value === prevSelectedTag)) {
      tagSelect.value = prevSelectedTag;
    } else {
      tagSelect.value = 'all';
    }

    const activeTag = tagSelect.value;
    document.getElementById('btn-clear-tag-filter').style.display = activeTag !== 'all' ? 'inline-flex' : 'none';

    const topicGrid = document.getElementById('topic-tracker-grid');
    if (tagSummaries.length === 0) {
      topicGrid.innerHTML =
        '<div style="color:var(--text-muted);font-size:13px;padding:8px 0;">尚無主題標籤。點擊右上方「＋ 新增主題標籤」建立關鍵字（例：夜幕之下、追星、日本旅遊），之後記帳即自動歸類！</div>';
    } else {
      topicGrid.innerHTML = tagSummaries
        .map((s) => {
          const avg = s.count > 0 ? Math.round(s.totalExpense / s.count) : 0;
          const isAct = activeTag === s.tag;
          const kwPreview = (s.keywords || [s.tag]).slice(0, 3).join('、');
          return `
            <button class="topic-card ${isAct ? 'active' : ''}" data-topic-open="${esc(s.tag)}">
              <div class="topic-card-name">${Icons.svg('tag', 14)} #${esc(s.tag)}</div>
              <div class="topic-card-total">NT$${s.totalExpense.toLocaleString()}</div>
              <div class="topic-card-meta">共 ${s.count} 筆${s.count > 0 ? `・平均 $${avg.toLocaleString()}` : '・尚未有消費'}</div>
              <div class="topic-card-meta" style="margin-top:3px;color:var(--text-muted);">關鍵字：${esc(kwPreview)}・點擊查看細項 →</div>
            </button>
          `;
        })
        .join('');
    }

    // 篩選明細表
    const kw = (document.getElementById('filter-search').value || '').trim().toLowerCase();
    const cat = document.getElementById('filter-category').value || 'all';
    const type = document.getElementById('filter-type').value || 'all';

    const filtered = state.transactions.filter((t) => {
      if (cat !== 'all' && t.category !== cat) return false;
      if (activeTag !== 'all' && t.tag !== activeTag) return false;
      if (type !== 'all' && t.type !== type) return false;
      if (kw) {
        const hay = `${t.item} ${t.tag || ''} ${t.category} ${t.note || ''} ${t.mealTag || ''}`.toLowerCase().replace(/\s+/g, '');
        if (!hay.includes(kw.replace(/\s+/g, ''))) return false;
      }
      return true;
    });

    const tbody = document.getElementById('ledger-tbody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">目前沒有符合條件的帳目</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((t) => {
        const info = C.getCategoryInfo(t.category);
        const sign = t.type === 'expense' ? '-' : '+';
        const color = t.type === 'expense' ? 'var(--text-primary)' : 'var(--color-success)';
        return `
          <tr>
            <td style="white-space:nowrap;">${esc(t.date)}<br/><span style="font-size:11px;color:var(--text-muted);">${esc(t.time || '')}</span></td>
            <td>
              <span class="tag-pill" style="background:${info.color}1c;border-color:${info.color}36;color:${info.color};">${Icons.categorySvg(t.category, 12)} ${esc(t.category)}</span>
              ${t.tag ? `<span class="tag-pill topic" style="margin-left:3px;">${Icons.svg('tag', 11)} #${esc(t.tag)}</span>` : ''}
              ${t.mealTag ? `<span class="tag-pill meal" style="margin-left:3px;">${esc(t.mealTag)}</span>` : ''}
            </td>
            <td>
              <strong>${esc(t.item)}</strong>${t.qty && Number(t.qty) > 1 ? ` <span class="tag-pill">×${Number(t.qty)}</span>` : ''}
              ${t.note ? `<div style="font-size:11.5px;color:var(--text-muted);">${esc(t.note)}</div>` : ''}
            </td>
            <td>${esc(t.paymentMethod || '現金')}</td>
            <td class="amount-col" style="color:${color};">${sign}NT$${Number(t.amount).toLocaleString()}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button class="tx-mini-btn" data-action="edit-tx" data-tx-id="${esc(t.id)}">編輯</button>
              <button class="tx-mini-btn danger" data-action="delete-tx" data-tx-id="${esc(t.id)}">刪除</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  // ---------- 主題標籤消費細項 Modal ----------

  function renderTagDetailModal(tagName) {
    currentDetailTagName = tagName;
    const summary = Store.getTagSummaries().find((s) => s.tag === tagName);
    if (!summary) {
      closeModal('modal-tag-detail');
      return;
    }

    const avg = summary.count > 0 ? Math.round(summary.totalExpense / summary.count) : 0;
    document.getElementById('tag-detail-title').innerHTML = `${Icons.svg('tag', 16)} #${esc(summary.tag)} — 消費細項`;
    document.getElementById('tag-detail-summary').innerHTML = `
      <div class="kpi-card" style="padding:10px 12px;">
        <div class="kpi-label">累積總花費</div>
        <div class="kpi-value" style="font-size:18px;color:var(--brand-primary-dark);">NT$${summary.totalExpense.toLocaleString()}</div>
      </div>
      <div class="kpi-card" style="padding:10px 12px;">
        <div class="kpi-label">消費筆數</div>
        <div class="kpi-value" style="font-size:18px;">${summary.count} 筆</div>
      </div>
      <div class="kpi-card" style="padding:10px 12px;">
        <div class="kpi-label">平均每筆</div>
        <div class="kpi-value" style="font-size:18px;">NT$${avg.toLocaleString()}</div>
      </div>
    `;
    document.getElementById('tag-detail-keywords').value = (summary.keywords || [summary.tag]).join(', ');

    const itemsBox = document.getElementById('tag-detail-items');
    if (summary.items.length === 0) {
      itemsBox.innerHTML =
        `<div style="color:var(--text-muted);font-size:13px;padding:16px;text-align:center;background:var(--bg-surface-subtle);border-radius:var(--radius-sm);">這個主題標籤目前還沒有消費紀錄。<br/>到對話輸入「${esc(summary.tag)} 買東西 300 元」就會自動歸類進來囉！</div>`;
    } else {
      itemsBox.innerHTML = summary.items
        .map((t) => {
          const info = C.getCategoryInfo(t.category);
          const sign = t.type === 'refund' ? '+' : '-';
          return `
            <div class="list-item-card" style="margin-bottom:0;">
              <div>
                <div style="font-weight:800;font-size:13.5px;display:flex;align-items:center;gap:6px;">
                  <span style="color:${info.color};display:inline-flex;">${Icons.categorySvg(t.category, 14)}</span>
                  <span>${esc(t.item)}</span>${t.qty && Number(t.qty) > 1 ? ` <span class="tag-pill">×${Number(t.qty)}</span>` : ''}
                </div>
                <div style="font-size:12px;color:var(--text-secondary);">
                  ${esc(t.date)} ${esc(t.time || '')}・${esc(t.category)}・${esc(t.paymentMethod || '現金')}${t.note ? `・${esc(t.note)}` : ''}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <strong style="font-family:var(--font-mono);font-size:14.5px;color:${t.type === 'refund' ? 'var(--color-success)' : 'var(--text-primary)'};">${sign}NT$${Number(t.amount).toLocaleString()}</strong>
                <button class="tx-mini-btn" data-tag-edit-tx="${esc(t.id)}">編輯</button>
                <button class="tx-mini-btn danger" data-tag-detach-tx="${esc(t.id)}" title="將此筆移出本主題標籤（不刪除帳目）">移出</button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function openTagDetailModal(tagName) {
    renderTagDetailModal(tagName);
    openModal('modal-tag-detail');
  }

  // ---------- 檢視 3：訂閱與 AA 分帳 ----------

  function renderSubsAndAA() {
    const state = Store.getState();

    const activeSubsTotal = state.subscriptions
      .filter((s) => s.active)
      .reduce((sum, s) => sum + Number(s.amount || 0), 0);
    document.getElementById('subs-total-label').textContent = `每月固定訂閱支出：NT$${activeSubsTotal.toLocaleString()}`;

    const subsList = document.getElementById('subs-list');
    if (state.subscriptions.length === 0) {
      subsList.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:16px 0;">尚無訂閱項目。在對話輸入「Netflix 扣款 390 元」就會自動偵測並建立喔！</div>';
    } else {
      subsList.innerHTML = state.subscriptions
        .map(
          (s) => `
          <div class="list-item-card ${s.active ? '' : 'settled'}">
            <div>
              <div style="font-weight:800;font-size:14px;display:flex;align-items:center;gap:6px;">${Icons.svg('subs', 14)} ${esc(s.name)}</div>
              <div style="font-size:12px;color:var(--text-secondary);">每月 ${s.billingDay} 日提醒・${s.active ? '自動追蹤中' : '已暫停'}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-family:var(--font-mono);font-size:15px;">NT$${Number(s.amount).toLocaleString()}/月</strong>
              <button class="tx-mini-btn" data-sub-record="${esc(s.id)}">立即記一筆</button>
              <button class="tx-mini-btn" data-sub-toggle="${esc(s.id)}">${s.active ? '暫停' : '啟用'}</button>
              <button class="tx-mini-btn danger" data-sub-del="${esc(s.id)}">刪除</button>
            </div>
          </div>
        `
        )
        .join('');
    }

    const unpaidTotal = state.aaReceivables
      .filter((r) => !r.settled)
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    document.getElementById('aa-total-label').textContent = `尚未結清待收款：NT$${unpaidTotal.toLocaleString()}`;

    const aaList = document.getElementById('aa-list');
    if (state.aaReceivables.length === 0) {
      aaList.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:16px 0;">尚無代墊拆帳紀錄。試著輸入「剛幫大家先付火鍋 2400，4個人平分」！</div>';
    } else {
      aaList.innerHTML = state.aaReceivables
        .map(
          (r) => `
          <div class="list-item-card ${r.settled ? 'settled' : ''}">
            <div>
              <div style="font-weight:800;font-size:14px;display:flex;align-items:center;gap:6px;">${Icons.svg(r.settled ? 'check' : 'clock', 14)} ${esc(r.debtor)} — ${esc(r.title)}</div>
              <div style="font-size:12px;color:var(--text-secondary);">代墊日期：${esc(r.date)}${r.settled ? `・已於 ${esc(r.settledAt || '')} 結清` : '・待歸還'}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-family:var(--font-mono);font-size:15px;">NT$${Number(r.amount).toLocaleString()}</strong>
              ${!r.settled ? `<button class="tx-mini-btn" data-aa-settle="${esc(r.id)}">${Icons.svg('check', 12)} 核銷已還</button>` : ''}
              <button class="tx-mini-btn danger" data-aa-del="${esc(r.id)}">刪除</button>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  // ---------- 檢視 3.5：極簡展示試玩沙盒區（不污染正式帳本） ----------

  let activeSandboxIdx = null;

  function renderSandboxPills() {
    const list = document.getElementById('sandbox-pill-list');
    if (!list) return;
    list.innerHTML = C.DEMO_PROMPTS.map(
      (p, idx) =>
        `<button class="sandbox-pill ${activeSandboxIdx === idx ? 'active' : ''}" data-sandbox-preview="${idx}" title="${esc(p.text)}">${p.iconKey ? Icons.svg(p.iconKey, 14) : ''}<span>${esc(p.label)}</span></button>`
    ).join('');
  }

  function runSandboxPreview(promptText, idx) {
    const text = String(promptText || '').trim();
    if (!text) {
      showToast('請先輸入要測試的句子');
      return;
    }
    activeSandboxIdx = typeof idx === 'number' ? idx : null;
    renderSandboxPills();

    const res = LocalEngine.previewUserText(text);
    const box = document.getElementById('sandbox-preview-container');

    const previewCardsHtml =
      res && Array.isArray(res.cards) && res.cards.length > 0
        ? `<div class="tx-card-list" style="margin-top:10px;">${res.cards
            .map((tx) => {
              const catInfo = C.getCategoryInfo(tx.category);
              const sign = tx.type === 'income' || tx.type === 'refund' ? '+' : '-';
              return `
                <div class="tx-card ${tx.type === 'refund' ? 'refund' : tx.needsConfirm ? 'pending' : ''}">
                  <div class="tx-card-top">
                    <div class="tx-card-title-wrap">
                      <span class="cat-icon-circle" style="background:${catInfo.color}1f;color:${catInfo.color};">${Icons.categorySvg(tx.category, 16)}</span>
                      <div class="tx-card-title">${esc(tx.item)}</div>
                    </div>
                    <div class="tx-card-amount">${sign}NT$${Number(tx.amount).toLocaleString()}</div>
                  </div>
                  <div class="tx-card-tags">
                    <span class="tag-pill">${Icons.categorySvg(tx.category, 12)} ${esc(tx.category)}</span>
                    ${tx.tag ? `<span class="tag-pill topic">${Icons.svg('tag', 11)} #${esc(tx.tag)}</span>` : ''}
                    ${tx.mealTag ? `<span class="tag-pill meal">${esc(tx.mealTag)}</span>` : ''}
                    ${tx.fx ? `<span class="tag-pill fx">${Icons.svg('globe', 11)} ${tx.fx.foreignAmount} ${esc(tx.fx.currencyName)} × ${tx.fx.rate}</span>` : ''}
                    <span class="tag-pill">${Icons.svg('calendar', 11)} ${esc(tx.date)} ${esc(tx.time || '')}</span>
                  </div>
                </div>
              `;
            })
            .join('')}</div>`
        : '';

    const qrPreviewHtml =
      res && Array.isArray(res.quickReplies) && res.quickReplies.length > 0
        ? `<div class="quick-replies" style="margin-top:10px;">${res.quickReplies
            .map((q) => `<span class="quick-chip used">${esc(q.label)}</span>`)
            .join('')}</div>`
        : '';

    const statPreviewHtml = res && res.queryStat ? `<div style="margin-top:10px;">${renderQueryStatHtml(res.queryStat)}</div>` : '';
    const insightPreviewHtml = res && res.insight ? `<div class="insight-banner" style="margin-top:10px;">${esc(res.insight)}</div>` : '';

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="font-size:13px;">測試輸入：<strong>「${esc(text)}」</strong></div>
        <button class="icon-btn" id="btn-sandbox-copy-to-chat">📋 帶入對話框</button>
      </div>
      <div class="msg-bubble" style="background:var(--bg-surface);border:1px solid var(--border-color);">${esc((res && res.text) || '')}</div>
      ${previewCardsHtml}
      ${statPreviewHtml}
      ${insightPreviewHtml}
      ${qrPreviewHtml}
    `;

    document.getElementById('btn-sandbox-copy-to-chat').addEventListener('click', () => {
      fillChatInputOnly(text);
    });
  }

  function fillChatInputOnly(text) {
    switchView('chat');
    const input = document.getElementById('chat-input');
    input.value = text;
    input.focus();
    showToast('已帶入對話框（尚未送出）');
  }

  // ---------- 檢視 4：設定頁同步 ----------

  function renderSettings() {
    const s = Store.getState().settings;
    document.getElementById('set-ai-mode').value = s.aiMode || 'local';
    document.getElementById('set-api-key').value = s.geminiApiKey || '';
    document.getElementById('set-gemini-model').value = s.geminiModel || 'gemini-3.5-flash-lite';
    document.getElementById('set-theme').value = s.theme || 'light';
    document.getElementById('set-persona').value = s.persona || 'gentle';
    document.getElementById('set-budget').value = s.monthlyBudget || 15000;
    document.getElementById('set-budget-warn').value = s.budgetWarnPercent || 80;
    document.getElementById('set-sim-time').value = s.simulatedTime || 'real';
  }

  function renderAll() {
    renderChrome();
    if (currentView === 'chat') renderChat();
    if (currentView === 'ledger') renderLedger();
    if (currentView === 'subs') renderSubsAndAA();
    if (currentView === 'sandbox') renderSandboxPills();
    if (currentView === 'settings') renderSettings();
  }

  // ---------- 匯出 CSV / JSON ----------

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const rows = [['日期', '時間', '類型', '分類', '專項標籤', '餐別', '品項', '數量', '金額(TWD)', '付款方式', '備註']];
    Store.getState().transactions.forEach((t) => {
      rows.push([
        t.date,
        t.time || '',
        t.type,
        t.category,
        t.tag || '',
        t.mealTag || '',
        t.item,
        t.qty || 1,
        t.amount,
        t.paymentMethod || '',
        t.note || ''
      ]);
    });
    const csv =
      '\uFEFF' +
      rows
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    downloadBlob(csv, `記不註帳本_${Store.formatDateISO(new Date())}.csv`, 'text/csv;charset=utf-8;');
    showToast('已匯出 CSV 帳本（Excel 可直接開啟）');
  }

  function exportJSON() {
    const payload = JSON.stringify(Store.getState(), null, 2);
    downloadBlob(payload, `記不註備份_${Store.formatDateISO(new Date())}.json`, 'application/json');
    showToast('已下載 JSON 完整備份檔');
  }

  // ---------- 初始化事件綁定 ----------

  function initStaticControls() {
    // 模擬時間選單（頂部＋設定頁）
    const timeOptions = C.SIMULATED_TIMES.map(
      (t) => `<option value="${esc(t.id)}">${esc(t.label)}</option>`
    ).join('');
    document.getElementById('quick-time-select').innerHTML = timeOptions;
    document.getElementById('set-sim-time').innerHTML = timeOptions;

    // 報表分類篩選選單
    document.getElementById('filter-category').innerHTML =
      '<option value="all">全部分類</option>' +
      C.CATEGORIES.map((c) => `<option value="${esc(c.id)}">${esc(c.id)}</option>`).join('');

    // 注入所有靜態線性 SVG 圖示與主題色票
    hydrateStaticIcons();
    renderColorSwatches();

    // 初始化極簡展示試玩沙盒標籤
    renderSandboxPills();
  }

  function bindEvents() {
    // 導覽切換
    document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.getElementById('sb-engine-pill').addEventListener('click', () => switchView('settings'));

    // 送出訊息
    document.getElementById('btn-send').addEventListener('click', () => {
      handleSendMessage(document.getElementById('chat-input').value);
    });
    document.getElementById('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        handleSendMessage(e.target.value);
      }
    });

    // 自訂主題色選擇器（頂部調色盤 Popover ＋ 設定頁同步）
    const colorPopover = document.getElementById('color-popover');
    const setAccent = (hex, silent) => {
      const mode = Store.getState().settings.theme || 'light';
      Store.updateSettings({ accentColor: hex });
      applyAccentColor(hex, mode);
      if (!silent) showToast(`已套用專屬主題色 ${hex.toUpperCase()}`);
    };
    document.getElementById('btn-color-popover').addEventListener('click', (e) => {
      e.stopPropagation();
      colorPopover.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.color-picker-anchor')) {
        colorPopover.classList.remove('open');
      }
    });
    ['popover-color-swatches', 'settings-color-swatches'].forEach((id) => {
      document.getElementById(id).addEventListener('click', (e) => {
        const sw = e.target.closest('[data-accent-hex]');
        if (!sw) return;
        setAccent(sw.dataset.accentHex, false);
      });
    });
    document.getElementById('popover-color-input').addEventListener('input', (e) => {
      setAccent(e.target.value, true);
    });
    document.getElementById('set-accent-color').addEventListener('input', (e) => {
      setAccent(e.target.value, true);
    });
    document.getElementById('btn-reset-accent').addEventListener('click', () => {
      setAccent('#8c6d56', false);
    });

    // 淺色／深色玻璃模式一鍵切換（頂部按鈕＋設定頁同步）
    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      const current = Store.getState().settings.theme || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      Store.updateSettings({ theme: next });
      applyTheme(next);
      showToast(next === 'dark' ? '已切換為深色夜覽玻璃模式' : '已切換為淺色灰白奶茶玻璃模式');
    });
    document.getElementById('set-theme').addEventListener('change', (e) => {
      const next = e.target.value === 'dark' ? 'dark' : 'light';
      Store.updateSettings({ theme: next });
      applyTheme(next);
      showToast(next === 'dark' ? '已切換為深色夜覽玻璃模式' : '已切換為淺色灰白奶茶玻璃模式');
    });

    // 頂部快速切換人設與模擬時間
    document.getElementById('quick-persona-select').addEventListener('change', (e) => {
      Store.updateSettings({ persona: e.target.value });
      const p = C.PERSONAS[e.target.value];
      showToast(`已切換人設為「${p.emoji} ${p.name}」`);
      renderAll();
    });
    document.getElementById('quick-time-select').addEventListener('change', (e) => {
      Store.updateSettings({ simulatedTime: e.target.value });
      const slot = C.SIMULATED_TIMES.find((s) => s.id === e.target.value);
      showToast(`時間模式：${slot ? slot.label : e.target.value}`);
      renderAll();
    });

    // 語音輸入
    const voiceBtn = document.getElementById('btn-voice');
    const voiceBar = document.getElementById('voice-status-bar');
    const voiceText = document.getElementById('voice-status-text');
    const chatInput = document.getElementById('chat-input');

    voiceBtn.addEventListener('click', () => {
      if (Voice.getIsRecording()) {
        Voice.stopVoiceCapture();
        return;
      }
      const started = Voice.startVoiceCapture({
        onStart: () => {
          voiceBtn.classList.add('recording');
          voiceBar.classList.add('active');
          voiceText.textContent = '🎙️ 正在聆聽語音輸入（請直接說出消費內容）...';
        },
        onInterim: (text) => {
          chatInput.value = text;
          voiceText.textContent = `🎙️ 辨識中：「${text}」`;
        },
        onFinal: (text) => {
          chatInput.value = text;
          showToast('🎙️ 語音辨識完成，已自動送出');
          handleSendMessage(text);
        },
        onEnd: () => {
          voiceBtn.classList.remove('recording');
          voiceBar.classList.remove('active');
        },
        onError: (msg) => {
          voiceBtn.classList.remove('recording');
          voiceBar.classList.remove('active');
          showToast(msg);
          // 友善提供模擬語音示範按鈕
          Store.addMessage({
            sender: 'ai',
            text: `🎙️ ${msg}\n如果目前環境沒有麥克風，也可以點擊下方按鈕體驗語音即時聽寫記帳流程：`,
            source: 'local',
            quickReplies: [{ label: '🎙️ 啟動模擬語音聽寫示範', action: 'simulateVoice' }]
          });
          renderAll();
        }
      });
      if (!started && !Voice.isSupported()) {
        Voice.simulateVoiceDictation({
          onStart: () => {
            voiceBtn.classList.add('recording');
            voiceBar.classList.add('active');
            voiceText.textContent = '🎙️ 模擬語音聽寫示範中...';
          },
          onInterim: (t) => { chatInput.value = t; },
          onFinal: (t) => handleSendMessage(t),
          onEnd: () => {
            voiceBtn.classList.remove('recording');
            voiceBar.classList.remove('active');
          }
        });
      }
    });

    document.getElementById('btn-stop-voice').addEventListener('click', () => Voice.stopVoiceCapture());

    // 對話區事件委派（記帳卡片按鈕＋快捷追問）
    document.getElementById('chat-messages').addEventListener('click', (e) => {
      const qrBtn = e.target.closest('[data-qr-msg]');
      if (qrBtn) {
        const msgId = qrBtn.dataset.qrMsg;
        const idx = Number(qrBtn.dataset.qrIdx);
        const msg = Store.getState().messages.find((m) => m.id === msgId);
        if (msg && msg.quickReplies[idx] && msg.quickReplies[idx].action === 'simulateVoice') {
          Store.markMessageQuickRepliesUsed(msgId, idx);
          renderAll();
          Voice.simulateVoiceDictation({
            onStart: () => {
              voiceBtn.classList.add('recording');
              voiceBar.classList.add('active');
              voiceText.textContent = '🎙️ 模擬語音聽寫示範中...';
            },
            onInterim: (t) => { chatInput.value = t; },
            onFinal: (t) => handleSendMessage(t),
            onEnd: () => {
              voiceBtn.classList.remove('recording');
              voiceBar.classList.remove('active');
            }
          });
          return;
        }
        handleQuickReplyClick(msgId, idx);
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      const txId = actionBtn.dataset.txId;

      if (action === 'edit-tx') {
        openEditTxModal(txId);
      } else if (action === 'split-tx') {
        openSplitModal(txId);
      } else if (action === 'undo-tx') {
        Store.deleteTransaction(txId);
        showToast('🗑️ 已撤銷該筆記帳');
        renderAll();
      } else if (action === 'toggle-overnight') {
        const tx = Store.getState().transactions.find((t) => t.id === txId);
        if (!tx) return;
        const curDate = new Date(tx.date + 'T00:00:00');
        const nextAdjusted = !tx.overnightAdjusted;
        const newDate = Store.formatDateISO(Store.shiftDays(curDate, nextAdjusted ? -1 : 1));
        Store.updateTransaction(txId, {
          date: newDate,
          overnightAdjusted: nextAdjusted,
          note: nextAdjusted ? '跨日消夜（歸屬前一日）' : '已切換為當日消夜'
        });
        showToast(`已切換歸屬日期為 ${newDate}`);
        renderAll();
      }
    });

    // 獨立展示試玩沙盒區事件
    document.getElementById('sandbox-pill-list').addEventListener('click', (e) => {
      const prevBtn = e.target.closest('[data-sandbox-preview]');
      if (!prevBtn) return;
      const idx = Number(prevBtn.dataset.sandboxPreview);
      const p = C.DEMO_PROMPTS[idx];
      if (p) runSandboxPreview(p.text, idx);
    });
    document.getElementById('btn-sandbox-run-custom').addEventListener('click', () => {
      runSandboxPreview(document.getElementById('sandbox-custom-input').value);
    });
    document.getElementById('sandbox-custom-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        runSandboxPreview(e.target.value);
      }
    });

    // 收據辨識按鈕與 Modal
    document.getElementById('btn-receipt').addEventListener('click', openReceiptModal);
    document.getElementById('btn-open-receipt-top').addEventListener('click', openReceiptModal);
    document.getElementById('btn-choose-receipt-file').addEventListener('click', () => {
      const fi = document.getElementById('input-receipt-file');
      fi.value = '';
      fi.click();
    });
    document.getElementById('input-receipt-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      // 上傳新圖片時先立即清空上一張發票的預覽與明細，避免殘留！
      resetReceiptModalState();
      const progBox = document.getElementById('receipt-progress-box');
      const progText = document.getElementById('receipt-progress-text');
      const progBar = document.getElementById('receipt-progress-bar');
      progBox.style.display = 'block';
      progText.textContent = '⏳ 正在讀取並辨識圖片...';
      progBar.style.width = '10%';

      try {
        const data = await Receipt.analyzeUploadedFile(file, (pct, msg) => {
          progBar.style.width = `${Math.min(100, Math.max(5, pct))}%`;
          progText.textContent = `⏳ ${msg} (${pct}%)`;
        });
        renderReceiptEditor(data);
      } catch (err) {
        progBox.style.display = 'none';
        showToast('圖片解析失敗：' + err.message);
      }
    });
    document.getElementById('receipt-items-editor').addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-rec-del]');
      if (!delBtn || !currentReceiptData) return;
      syncReceiptRowsFromDom();
      currentReceiptData.items.splice(Number(delBtn.dataset.recDel), 1);
      renderReceiptItemsEditor();
    });
    document.getElementById('btn-add-receipt-item').addEventListener('click', () => {
      if (!currentReceiptData) return;
      syncReceiptRowsFromDom();
      currentReceiptData.items.push({ item: '', qty: 1, category: '飲食', amount: 0, checked: true });
      renderReceiptItemsEditor();
    });
    document.getElementById('btn-confirm-receipt').addEventListener('click', confirmReceiptBatchInsert);

    // 帳本篩選與表格操作
    ['filter-search', 'filter-category', 'filter-tag', 'filter-type'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderLedger);
      document.getElementById(id).addEventListener('change', renderLedger);
    });
    document.getElementById('topic-tracker-grid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-topic-open]');
      if (!card) return;
      openTagDetailModal(card.dataset.topicOpen);
    });
    document.getElementById('btn-clear-tag-filter').addEventListener('click', () => {
      document.getElementById('filter-tag').value = 'all';
      renderLedger();
    });

    // 新增主題標籤 Modal
    document.getElementById('btn-open-add-tag').addEventListener('click', () => {
      document.getElementById('new-tag-name').value = '';
      document.getElementById('new-tag-keywords').value = '';
      document.getElementById('new-tag-retro').checked = true;
      openModal('modal-add-tag');
      setTimeout(() => document.getElementById('new-tag-name').focus(), 50);
    });
    document.getElementById('btn-save-new-tag').addEventListener('click', () => {
      const name = document.getElementById('new-tag-name').value.trim();
      const keywords = document.getElementById('new-tag-keywords').value.trim();
      const retroApply = document.getElementById('new-tag-retro').checked;
      if (!name) {
        showToast('請輸入主題標籤名稱');
        return;
      }
      const res = Store.addCustomTag({ name, keywords, retroApply });
      closeModal('modal-add-tag');
      renderAll();
      if (res.matchedCount > 0) {
        showToast(`✅ 已建立「#${res.tag.name}」，並自動歸入 ${res.matchedCount} 筆既有消費！`);
      } else {
        showToast(`✅ 已建立主題標籤「#${res.tag.name}」，之後記帳提到關鍵字就會自動歸類！`);
      }
    });

    // 主題標籤消費細項 Modal 事件
    document.getElementById('btn-tag-save-kw').addEventListener('click', () => {
      if (!currentDetailTagName) return;
      Store.updateCustomTag(currentDetailTagName, document.getElementById('tag-detail-keywords').value);
      showToast('已更新自動追蹤關鍵字');
      renderAll();
      renderTagDetailModal(currentDetailTagName);
    });
    document.getElementById('btn-tag-retro-scan').addEventListener('click', () => {
      if (!currentDetailTagName) return;
      Store.updateCustomTag(currentDetailTagName, document.getElementById('tag-detail-keywords').value);
      const count = Store.retroApplyTag(currentDetailTagName);
      showToast(count > 0 ? `🔄 已掃描並補貼 ${count} 筆消費到「#${currentDetailTagName}」` : '目前沒有其他符合關鍵字的未標記消費');
      renderAll();
      renderTagDetailModal(currentDetailTagName);
    });
    document.getElementById('tag-detail-items').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-tag-edit-tx]');
      if (editBtn) {
        openEditTxModal(editBtn.dataset.tagEditTx);
        return;
      }
      const detachBtn = e.target.closest('[data-tag-detach-tx]');
      if (detachBtn) {
        Store.updateTransaction(detachBtn.dataset.tagDetachTx, { tag: null });
        showToast('已將該筆消費移出此主題標籤');
        renderAll();
        renderTagDetailModal(currentDetailTagName);
      }
    });
    document.getElementById('btn-tag-apply-filter').addEventListener('click', () => {
      if (!currentDetailTagName) return;
      document.getElementById('filter-tag').value = currentDetailTagName;
      closeModal('modal-tag-detail');
      renderLedger();
      showToast(`已篩選顯示「#${currentDetailTagName}」明細`);
    });
    document.getElementById('btn-tag-delete').addEventListener('click', () => {
      if (!currentDetailTagName) return;
      if (global.confirm(`確定要刪除主題標籤「#${currentDetailTagName}」嗎？（不會刪除你原本的記帳紀錄，只移除此標籤）`)) {
        Store.deleteCustomTag(currentDetailTagName, true);
        currentDetailTagName = null;
        closeModal('modal-tag-detail');
        renderAll();
        showToast('已刪除主題標籤');
      }
    });
    document.getElementById('btn-add-manual-tx').addEventListener('click', () => openEditTxModal(null));
    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-export-json').addEventListener('click', exportJSON);
    document.getElementById('btn-import-json').addEventListener('click', () => {
      document.getElementById('input-import-json').click();
    });
    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Store.importFullState(JSON.parse(reader.result));
          showToast('✅ 已成功匯入帳本備份');
          renderAll();
        } catch (err) {
          showToast('匯入失敗：' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    document.getElementById('ledger-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'edit-tx') openEditTxModal(btn.dataset.txId);
      if (btn.dataset.action === 'delete-tx') {
        Store.deleteTransaction(btn.dataset.txId);
        showToast('已刪除該筆帳目');
        renderAll();
      }
    });

    // 訂閱與 AA 頁面事件
    document.getElementById('btn-add-sub').addEventListener('click', () => openModal('modal-add-sub'));
    document.getElementById('btn-save-sub').addEventListener('click', () => {
      const name = document.getElementById('sub-name').value.trim();
      const amount = Math.round(Number(document.getElementById('sub-amount').value) || 0);
      const billingDay = Math.min(28, Math.max(1, Number(document.getElementById('sub-day').value) || 15));
      if (!name || amount <= 0) {
        showToast('請輸入訂閱名稱與有效金額');
        return;
      }
      Store.addSubscription({ name, amount, billingDay });
      document.getElementById('sub-name').value = '';
      document.getElementById('sub-amount').value = '';
      closeModal('modal-add-sub');
      showToast(`已新增固定訂閱「${name}」`);
      renderAll();
    });
    document.getElementById('subs-list').addEventListener('click', (e) => {
      const recBtn = e.target.closest('[data-sub-record]');
      if (recBtn) {
        const sub = Store.getState().subscriptions.find((s) => s.id === recBtn.dataset.subRecord);
        if (sub) {
          Store.addTransaction({
            type: 'expense',
            item: sub.name,
            category: '訂閱',
            amount: sub.amount,
            paymentMethod: '刷卡',
            note: '週期訂閱手動入帳'
          });
          showToast(`⚡ 已立即記錄「${sub.name}」NT$${sub.amount}`);
          renderAll();
        }
        return;
      }
      const togBtn = e.target.closest('[data-sub-toggle]');
      if (togBtn) {
        Store.toggleSubscription(togBtn.dataset.subToggle);
        renderAll();
        return;
      }
      const delBtn = e.target.closest('[data-sub-del]');
      if (delBtn) {
        Store.deleteSubscription(delBtn.dataset.subDel);
        showToast('已刪除訂閱');
        renderAll();
      }
    });
    document.getElementById('aa-list').addEventListener('click', (e) => {
      const settleBtn = e.target.closest('[data-aa-settle]');
      if (settleBtn) {
        const r = Store.settleAAReceivable(settleBtn.dataset.aaSettle);
        if (r) showToast(`✅ 已核銷 ${r.debtor} NT$${r.amount}`);
        renderAll();
        return;
      }
      const delBtn = e.target.closest('[data-aa-del]');
      if (delBtn) {
        Store.deleteAAReceivable(delBtn.dataset.aaDel);
        renderAll();
      }
    });
    document.getElementById('btn-try-aa-chat').addEventListener('click', () => {
      switchView('chat');
      document.getElementById('chat-input').value = '剛幫大家先付火鍋 2400 元，4個人平分，小明小美阿傑';
      document.getElementById('chat-input').focus();
    });

    // 設定頁事件
    document.getElementById('set-ai-mode').addEventListener('change', (e) => {
      Store.updateSettings({ aiMode: e.target.value });
      showToast(e.target.value === 'gemini' ? '已切換為 Gemini 雲端 AI 模式' : '已切換為本地智慧引擎');
      renderAll();
    });
    document.getElementById('set-api-key').addEventListener('input', (e) => {
      Store.updateSettings({ geminiApiKey: e.target.value.trim() });
      renderChrome();
    });
    document.getElementById('btn-toggle-key').addEventListener('click', (e) => {
      const input = document.getElementById('set-api-key');
      const isPwd = input.type === 'password';
      input.type = isPwd ? 'text' : 'password';
      e.target.textContent = isPwd ? '隱藏' : '顯示';
    });
    document.getElementById('set-gemini-model').addEventListener('change', (e) => {
      Store.updateSettings({ geminiModel: e.target.value });
      renderChrome();
    });
    document.getElementById('btn-test-gemini').addEventListener('click', async () => {
      const key = document.getElementById('set-api-key').value.trim();
      const model = document.getElementById('set-gemini-model').value;
      showToast('⏳ 正在測試 Gemini API 連線...');
      try {
        const reply = await Gemini.testConnection(key, model);
        Store.updateSettings({ aiMode: 'gemini', geminiApiKey: key, geminiModel: model });
        renderAll();
        showToast(`✅ 連線成功！模型回覆：${reply.slice(0, 24)}`);
      } catch (err) {
        showToast(`❌ 連線失敗：${err.message}`);
      }
    });
    document.getElementById('set-persona').addEventListener('change', (e) => {
      Store.updateSettings({ persona: e.target.value });
      renderAll();
    });
    document.getElementById('set-budget').addEventListener('change', (e) => {
      Store.updateSettings({ monthlyBudget: Math.max(1000, Number(e.target.value) || 15000) });
      renderAll();
    });
    document.getElementById('set-budget-warn').addEventListener('change', (e) => {
      Store.updateSettings({ budgetWarnPercent: Math.min(100, Math.max(10, Number(e.target.value) || 80)) });
      renderAll();
    });
    document.getElementById('set-sim-time').addEventListener('change', (e) => {
      Store.updateSettings({ simulatedTime: e.target.value });
      renderAll();
    });
    document.getElementById('btn-reset-seed').addEventListener('click', () => {
      Store.resetToSeed();
      showToast('🔄 已還原預設展示範例帳本');
      renderAll();
    });
    document.getElementById('btn-clear-all').addEventListener('click', () => {
      if (global.confirm('確定要清空所有記帳與對話紀錄嗎？')) {
        Store.clearAllData();
        showToast('🗑️ 已清空全部紀錄');
        renderAll();
      }
    });

    // Modal 通用關閉與表單儲存
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.remove('open');
      });
    });
    document.getElementById('btn-save-tx').addEventListener('click', saveEditTxModal);
    document.getElementById('btn-add-split-row').addEventListener('click', () => {
      addSplitRow({ item: '', category: '其他', amount: '' });
      updateSplitBalance();
    });
    document.getElementById('btn-confirm-split').addEventListener('click', confirmSplit);
  }

  // ---------- 啟動 ----------

  function init() {
    Store.loadState();
    initStaticControls();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
