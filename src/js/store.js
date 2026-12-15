/* ==========================================================================
   記不註 (JiBuZhu) — 狀態管理與本機持久化 Store
   ========================================================================== */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'jibuzhu_app_state_v1';

  function formatDateISO(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatTimeHM(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function shiftDays(baseDate, offsetDays) {
    const d = new Date(baseDate.getTime());
    d.setDate(d.getDate() + offsetDays);
    return d;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // 預設預載一組真實感範例帳本，讓老師一打開就能立刻測試「這個月搭幾次計程車？」「昨天衣服退貨」與圖表！
  function buildSeedState() {
    const now = new Date();
    const todayStr = formatDateISO(now);
    const yesterdayStr = formatDateISO(shiftDays(now, -1));
    const twoDaysAgoStr = formatDateISO(shiftDays(now, -2));
    const threeDaysAgoStr = formatDateISO(shiftDays(now, -3));
    const fiveDaysAgoStr = formatDateISO(shiftDays(now, -5));
    const sevenDaysAgoStr = formatDateISO(shiftDays(now, -7));

    return {
      settings: {
        aiMode: 'local', // 'local' | 'gemini'
        geminiApiKey: '',
        geminiModel: 'gemini-3.5-flash-lite',
        persona: 'gentle', // 'gentle' | 'sarcastic' | 'rational'
        monthlyBudget: 15000,
        budgetWarnPercent: 80,
        simulatedTime: 'real',
        theme: 'light', // 'light' | 'dark'
        accentColor: '#8c6d56' // 預設奶茶拿鐵，可自由挑色
      },
      transactions: [
        {
          id: 'tx_seed_1',
          type: 'expense',
          item: '秋冬針織外套（衣服）',
          category: '治裝費',
          mealTag: null,
          amount: 1200,
          paymentMethod: '刷卡',
          date: yesterdayStr,
          time: '19:20',
          note: '門市購入',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_2',
          type: 'expense',
          item: '搭計程車回宿舍',
          category: '交通',
          mealTag: null,
          amount: 215,
          paymentMethod: '行動支付',
          date: twoDaysAgoStr,
          time: '22:40',
          note: '下雨天叫車',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_3',
          type: 'expense',
          item: '搭計程車去高鐵站',
          category: '交通',
          mealTag: null,
          amount: 280,
          paymentMethod: '刷卡',
          date: fiveDaysAgoStr,
          time: '08:15',
          note: '趕車',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_4',
          type: 'expense',
          item: '珍珠奶茶微糖去冰',
          category: '飲食',
          mealTag: '下午茶',
          amount: 65,
          paymentMethod: '行動支付',
          date: yesterdayStr,
          time: '15:10',
          note: '',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_5',
          type: 'expense',
          item: '招牌排骨便當',
          category: '飲食',
          mealTag: '午餐',
          amount: 115,
          paymentMethod: '現金',
          date: twoDaysAgoStr,
          time: '12:25',
          note: '',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_6',
          type: 'expense',
          item: '手沖美式咖啡',
          category: '飲食',
          mealTag: '早餐',
          amount: 85,
          paymentMethod: '行動支付',
          date: threeDaysAgoStr,
          time: '09:05',
          note: '',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_7',
          type: 'expense',
          item: '威秀看電影',
          qty: 1,
          category: '娛樂',
          tag: null,
          mealTag: null,
          amount: 340,
          paymentMethod: '刷卡',
          date: fiveDaysAgoStr,
          time: '20:00',
          note: '週末場',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_topic1',
          type: 'expense',
          item: '演唱會官方應援手燈',
          qty: 1,
          category: '娛樂',
          tag: '追星',
          mealTag: null,
          amount: 1450,
          paymentMethod: '刷卡',
          date: fiveDaysAgoStr,
          time: '21:15',
          note: '周邊預購',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_topic2',
          type: 'expense',
          item: '專輯限定版預購',
          qty: 1,
          category: '娛樂',
          tag: '追星',
          mealTag: null,
          amount: 680,
          paymentMethod: '刷卡',
          date: twoDaysAgoStr,
          time: '23:10',
          note: '附小卡',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_8',
          type: 'expense',
          item: 'Spotify 學生方案',
          category: '訂閱',
          mealTag: null,
          amount: 75,
          paymentMethod: '刷卡',
          date: sevenDaysAgoStr,
          time: '10:00',
          note: '每月自動扣款',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_9',
          type: 'expense',
          item: '鹽酥雞加甜不辣',
          category: '飲食',
          mealTag: '消夜',
          amount: 160,
          paymentMethod: '現金',
          date: threeDaysAgoStr,
          time: '00:45',
          note: '跨日消夜計入前一日',
          fx: null,
          overnightAdjusted: true,
          needsConfirm: false,
          refunded: false
        },
        {
          id: 'tx_seed_10',
          type: 'income',
          item: '設計接案／打工薪水',
          category: '收入',
          mealTag: null,
          amount: 12000,
          paymentMethod: '轉帳',
          date: sevenDaysAgoStr,
          time: '10:30',
          note: '本月入帳',
          fx: null,
          overnightAdjusted: false,
          needsConfirm: false,
          refunded: false
        }
      ],
      subscriptions: [
        {
          id: 'sub_seed_1',
          name: 'Spotify 學生方案',
          amount: 75,
          category: '訂閱',
          billingDay: 10,
          active: true,
          createdAt: sevenDaysAgoStr
        },
        {
          id: 'sub_seed_2',
          name: 'iCloud 50GB 雲端',
          amount: 30,
          category: '訂閱',
          billingDay: 18,
          active: true,
          createdAt: sevenDaysAgoStr
        }
      ],
      aaReceivables: [
        {
          id: 'aa_seed_1',
          title: '唱歌 KTV 包廂代墊',
          debtor: '阿豪',
          amount: 450,
          totalBill: 1350,
          date: threeDaysAgoStr,
          settled: false
        }
      ],
      customTags: [
        {
          id: 'tag_seed_1',
          name: '追星',
          keywords: ['追星', '手燈', '專輯', '應援', '演唱會', '小卡', '周邊'],
          createdAt: sevenDaysAgoStr
        }
      ],
      messages: [
        {
          id: 'msg_welcome',
          sender: 'ai',
          text: global.JBZ_CONSTANTS.PERSONAS.gentle.greeting + '\n\n💡 直接在下方輸入框記帳或查帳就行（例如「吃滷肉飯 40 元」或「我哪一天吃了便當吃了多少錢？」）；想先無負擔試玩各種情境，可點左側「🧪 展示試玩區」（不會寫入正式帳本）。',
          time: formatTimeHM(now),
          date: todayStr,
          source: 'local',
          cards: [],
          quickReplies: [],
          insight: null,
          queryStat: null
        }
      ]
    };
  }

  let state = null;
  const listeners = new Set();

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.transactions) && parsed.settings) {
          if (!Array.isArray(parsed.customTags)) parsed.customTags = [];
          state = parsed;
          return state;
        }
      }
    } catch (e) {
      // 部分瀏覽器 file:// 隱私模式可能停用 localStorage，安全降級為記憶體儲存
    }
    state = buildSeedState();
    saveState();
    return state;
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // 忽略配額或隱私模式限制
    }
    listeners.forEach((fn) => fn(state));
  }

  function getState() {
    if (!state) loadState();
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getEffectiveNow() {
    const now = new Date();
    const sim = getState().settings.simulatedTime;
    if (sim && sim !== 'real') {
      const slot = global.JBZ_CONSTANTS.SIMULATED_TIMES.find((s) => s.id === sim);
      if (slot && slot.hour !== null) {
        const simulated = new Date(now.getTime());
        simulated.setHours(slot.hour, slot.minute, 0, 0);
        return simulated;
      }
    }
    return now;
  }

  function addTransaction(txData) {
    const tx = Object.assign(
      {
        id: uid('tx'),
        type: 'expense',
        item: '未命名消費',
        qty: 1,
        category: '其他',
        tag: null,
        mealTag: null,
        amount: 0,
        paymentMethod: '現金',
        date: formatDateISO(getEffectiveNow()),
        time: formatTimeHM(getEffectiveNow()),
        note: '',
        fx: null,
        overnightAdjusted: false,
        needsConfirm: false,
        refunded: false
      },
      txData
    );
    getState().transactions.unshift(tx);
    saveState();
    return tx;
  }

  function updateTransaction(txId, patch) {
    const list = getState().transactions;
    const idx = list.findIndex((t) => t.id === txId);
    if (idx === -1) return null;
    list[idx] = Object.assign({}, list[idx], patch);
    saveState();
    return list[idx];
  }

  function deleteTransaction(txId) {
    const list = getState().transactions;
    const idx = list.findIndex((t) => t.id === txId);
    if (idx === -1) return false;
    list.splice(idx, 1);
    saveState();
    return true;
  }

  function replaceTransactionWithSplit(originalTxId, splitItems) {
    const orig = getState().transactions.find((t) => t.id === originalTxId);
    if (!orig) return [];
    deleteTransaction(originalTxId);
    const created = splitItems.map((s) =>
      addTransaction({
        type: 'expense',
        item: s.item || orig.item,
        category: s.category || '其他',
        mealTag: orig.mealTag,
        amount: Number(s.amount) || 0,
        paymentMethod: orig.paymentMethod,
        date: orig.date,
        time: orig.time,
        note: `拆分自「${orig.item}」`,
        fx: null,
        overnightAdjusted: orig.overnightAdjusted,
        needsConfirm: false
      })
    );
    return created;
  }

  function addSubscription(subData) {
    const existing = getState().subscriptions.find(
      (s) => s.name.toLowerCase() === String(subData.name || '').toLowerCase() && s.active
    );
    if (existing) {
      existing.amount = Number(subData.amount) || existing.amount;
      saveState();
      return existing;
    }
    const sub = Object.assign(
      {
        id: uid('sub'),
        name: '固定訂閱',
        amount: 0,
        category: '訂閱',
        billingDay: getEffectiveNow().getDate(),
        active: true,
        createdAt: formatDateISO(getEffectiveNow())
      },
      subData
    );
    getState().subscriptions.unshift(sub);
    saveState();
    return sub;
  }

  function toggleSubscription(subId) {
    const sub = getState().subscriptions.find((s) => s.id === subId);
    if (!sub) return;
    sub.active = !sub.active;
    saveState();
  }

  function deleteSubscription(subId) {
    getState().subscriptions = getState().subscriptions.filter((s) => s.id !== subId);
    saveState();
  }

  function addAAReceivable(recData) {
    const rec = Object.assign(
      {
        id: uid('aa'),
        title: '代墊款項',
        debtor: '朋友',
        amount: 0,
        totalBill: 0,
        date: formatDateISO(getEffectiveNow()),
        settled: false
      },
      recData
    );
    getState().aaReceivables.unshift(rec);
    saveState();
    return rec;
  }

  function settleAAReceivable(recId) {
    const rec = getState().aaReceivables.find((r) => r.id === recId);
    if (!rec || rec.settled) return null;
    rec.settled = true;
    rec.settledAt = formatDateISO(getEffectiveNow());
    saveState();
    return rec;
  }

  function deleteAAReceivable(recId) {
    getState().aaReceivables = getState().aaReceivables.filter((r) => r.id !== recId);
    saveState();
  }

  function addMessage(msgData) {
    const now = getEffectiveNow();
    const msg = Object.assign(
      {
        id: uid('msg'),
        sender: 'ai',
        text: '',
        time: formatTimeHM(now),
        date: formatDateISO(now),
        source: 'local',
        cards: [],
        quickReplies: [],
        insight: null,
        queryStat: null,
        imagePreview: null
      },
      msgData
    );
    getState().messages.push(msg);
    saveState();
    return msg;
  }

  function markMessageQuickRepliesUsed(msgId, selectedIdx) {
    const msg = getState().messages.find((m) => m.id === msgId);
    if (!msg || !msg.quickReplies) return;
    msg.quickReplies = msg.quickReplies.map((qr, i) =>
      Object.assign({}, qr, { used: true, selected: i === selectedIdx })
    );
    saveState();
  }

  function updateSettings(patch) {
    getState().settings = Object.assign({}, getState().settings, patch);
    saveState();
  }

  function resetToSeed() {
    state = buildSeedState();
    saveState();
  }

  function clearAllData() {
    const currentSettings = Object.assign({}, getState().settings);
    const now = new Date();
    state = {
      settings: currentSettings,
      transactions: [],
      subscriptions: [],
      aaReceivables: [],
      customTags: [],
      messages: [
        {
          id: uid('msg'),
          sender: 'ai',
          text: '帳本已清空！隨時對我說出你的第一筆花費吧 ✨',
          time: formatTimeHM(now),
          date: formatDateISO(now),
          source: 'local',
          cards: [],
          quickReplies: [],
          insight: null,
          queryStat: null
        }
      ]
    };
    saveState();
  }

  function restoreSnapshotSilently(snapshotJson) {
    state = JSON.parse(snapshotJson);
    try {
      global.localStorage.setItem(STORAGE_KEY, snapshotJson);
    } catch (e) {
      // ignore
    }
  }

  function importFullState(jsonObj) {
    if (!jsonObj || !Array.isArray(jsonObj.transactions)) {
      throw new Error('JSON 格式不正確，缺少 transactions 欄位');
    }
    state = Object.assign(buildSeedState(), jsonObj, {
      settings: Object.assign({}, getState().settings, jsonObj.settings || {})
    });
    saveState();
  }

  function getMonthlySummary(yearMonth) {
    const ym = yearMonth || formatDateISO(getEffectiveNow()).slice(0, 7);
    const txs = getState().transactions.filter((t) => (t.date || '').startsWith(ym));
    let totalExpense = 0;
    let totalIncome = 0;
    let totalRefund = 0;
    const byCategory = {};

    txs.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'expense') {
        totalExpense += amt;
        byCategory[t.category] = (byCategory[t.category] || 0) + amt;
      } else if (t.type === 'refund') {
        totalRefund += amt;
        totalExpense = Math.max(0, totalExpense - amt);
        if (byCategory[t.category]) {
          byCategory[t.category] = Math.max(0, byCategory[t.category] - amt);
        }
      } else if (t.type === 'income') {
        totalIncome += amt;
      }
    });

    const budget = Number(getState().settings.monthlyBudget) || 15000;
    const budgetPercent = budget > 0 ? Math.round((totalExpense / budget) * 100) : 0;
    const remainingBudget = budget - totalExpense;
    const unpaidAA = getState().aaReceivables
      .filter((r) => !r.settled)
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const activeSubsTotal = getState().subscriptions
      .filter((s) => s.active)
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);

    return {
      yearMonth: ym,
      txCount: txs.length,
      totalExpense,
      totalIncome,
      totalRefund,
      netBalance: totalIncome - totalExpense,
      budget,
      budgetPercent,
      remainingBudget,
      byCategory,
      unpaidAA,
      activeSubsTotal
    };
  }

  function normalizeTagKey(str) {
    return String(str || '').toLowerCase().replace(/\s+/g, '');
  }

  function addCustomTag({ name, keywords, retroApply }) {
    const cleanName = String(name || '').trim().replace(/^#/, '').slice(0, 20);
    if (!cleanName) return { tag: null, matchedCount: 0 };

    const st = getState();
    if (!Array.isArray(st.customTags)) st.customTags = [];

    const kwList = Array.isArray(keywords)
      ? keywords
      : String(keywords || '')
          .split(/[,，、\s]+/)
          .map((k) => k.trim().replace(/^#/, ''))
          .filter(Boolean);
    if (!kwList.some((k) => normalizeTagKey(k) === normalizeTagKey(cleanName))) {
      kwList.unshift(cleanName);
    }

    let tagObj = st.customTags.find((t) => normalizeTagKey(t.name) === normalizeTagKey(cleanName));
    if (tagObj) {
      const merged = [...tagObj.keywords];
      kwList.forEach((k) => {
        if (!merged.some((m) => normalizeTagKey(m) === normalizeTagKey(k))) merged.push(k);
      });
      tagObj.keywords = merged;
    } else {
      tagObj = {
        id: uid('tag'),
        name: cleanName,
        keywords: kwList,
        createdAt: formatDateISO(getEffectiveNow())
      };
      st.customTags.unshift(tagObj);
    }

    let matchedCount = 0;
    if (retroApply !== false) {
      const normKws = tagObj.keywords.map(normalizeTagKey).filter(Boolean);
      st.transactions.forEach((tx) => {
        if (tx.tag) return;
        const hay = normalizeTagKey(`${tx.item || ''} ${tx.note || ''}`);
        if (normKws.some((kw) => hay.includes(kw))) {
          tx.tag = tagObj.name;
          matchedCount += 1;
        }
      });
    }

    saveState();
    return { tag: tagObj, matchedCount };
  }

  function updateCustomTag(tagName, newKeywords) {
    const st = getState();
    if (!Array.isArray(st.customTags)) st.customTags = [];
    const kwList = String(newKeywords || '')
      .split(/[,，、\s]+/)
      .map((k) => k.trim().replace(/^#/, ''))
      .filter(Boolean);
    if (!kwList.some((k) => normalizeTagKey(k) === normalizeTagKey(tagName))) {
      kwList.unshift(tagName);
    }
    let tagObj = st.customTags.find((t) => t.name === tagName);
    if (tagObj) {
      tagObj.keywords = kwList;
    } else {
      tagObj = {
        id: uid('tag'),
        name: tagName,
        keywords: kwList,
        createdAt: formatDateISO(getEffectiveNow())
      };
      st.customTags.unshift(tagObj);
    }
    saveState();
    return tagObj;
  }

  function retroApplyTag(tagName) {
    const st = getState();
    const tagObj = (st.customTags || []).find((t) => t.name === tagName);
    const kws = (tagObj ? tagObj.keywords : [tagName]).map(normalizeTagKey).filter(Boolean);
    let matchedCount = 0;
    st.transactions.forEach((tx) => {
      if (tx.tag === tagName) return;
      const hay = normalizeTagKey(`${tx.item || ''} ${tx.note || ''}`);
      if (kws.some((kw) => hay.includes(kw))) {
        tx.tag = tagName;
        matchedCount += 1;
      }
    });
    if (matchedCount > 0) saveState();
    return matchedCount;
  }

  function deleteCustomTag(tagName, clearFromTransactions) {
    const st = getState();
    st.customTags = (st.customTags || []).filter((t) => t.name !== tagName);
    if (clearFromTransactions) {
      st.transactions.forEach((tx) => {
        if (tx.tag === tagName) tx.tag = null;
      });
    }
    saveState();
  }

  function getTagSummaries() {
    const st = getState();
    const map = {};

    // 先納入所有使用者自訂的主題標籤（即使目前 0 筆也會顯示，方便追蹤與點擊查看）
    (st.customTags || []).forEach((ct) => {
      map[ct.name] = {
        id: ct.id,
        tag: ct.name,
        keywords: Array.isArray(ct.keywords) && ct.keywords.length > 0 ? ct.keywords : [ct.name],
        isCustom: true,
        totalExpense: 0,
        count: 0,
        lastDate: '',
        items: []
      };
    });

    st.transactions.forEach((t) => {
      const tagName = (t.tag || '').trim();
      if (!tagName) return;
      if (!map[tagName]) {
        map[tagName] = {
          id: null,
          tag: tagName,
          keywords: [tagName],
          isCustom: false,
          totalExpense: 0,
          count: 0,
          lastDate: '',
          items: []
        };
      }
      const entry = map[tagName];
      if (t.type === 'expense') {
        entry.totalExpense += Number(t.amount) || 0;
        entry.count += 1;
        entry.items.push(t);
      } else if (t.type === 'refund') {
        entry.totalExpense = Math.max(0, entry.totalExpense - (Number(t.amount) || 0));
        entry.items.push(t);
      }
      if ((t.date || '') > entry.lastDate) entry.lastDate = t.date;
    });

    return Object.values(map).sort((a, b) => {
      if (b.totalExpense !== a.totalExpense) return b.totalExpense - a.totalExpense;
      return b.count - a.count;
    });
  }

  global.JBZ_STORE = {
    loadState,
    getState,
    saveState,
    subscribe,
    getEffectiveNow,
    formatDateISO,
    formatTimeHM,
    shiftDays,
    uid,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    replaceTransactionWithSplit,
    addSubscription,
    toggleSubscription,
    deleteSubscription,
    addAAReceivable,
    settleAAReceivable,
    deleteAAReceivable,
    addCustomTag,
    updateCustomTag,
    retroApplyTag,
    deleteCustomTag,
    addMessage,
    markMessageQuickRepliesUsed,
    updateSettings,
    resetToSeed,
    clearAllData,
    restoreSnapshotSilently,
    importFullState,
    getMonthlySummary,
    getTagSummaries
  };
})(window);
