/* ==========================================================================
   記不註 (JiBuZhu) — 本地高精準中文自然語言記帳解析引擎
   支援：單筆/多筆記帳、跨日時段餐別、模糊追問、外幣匯率、退貨扣回、
        週期性訂閱偵測、自然語言查帳統計、AA分帳與還款核銷、消費洞察
   ========================================================================== */
(function (global) {
  'use strict';

  const C = global.JBZ_CONSTANTS;
  const Store = global.JBZ_STORE;

  // ---------- 輔助工具 ----------

  function normalizeNumberText(text) {
    // 將全形數字轉半形，並統一常見繁體異體字（甚麼→什麼、啥時→什麼時候、氪金→課金）
    let out = String(text || '')
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/甚麼/g, '什麼')
      .replace(/啥時/g, '什麼時候')
      .replace(/氪金/g, '課金')
      .replace(/＃/g, '#');
    return out.trim();
  }

  // 自動偵測主題標籤（優先比對：1. 明確 #標籤 → 2. 使用者自訂主題標籤關鍵字 → 3. 常見興趣/遊戲關鍵詞）
  function detectTopicTag(segment) {
    const clean = normalizeNumberText(segment);
    const normClean = clean.toLowerCase().replace(/\s+/g, '');

    // 1. 明確 #標籤（支援任何主題，如 #夜幕之下、#追星、#日本旅遊）
    const hashMatch = clean.match(/#([^\s,，、。！？!?]+)/);
    if (hashMatch && hashMatch[1]) {
      return {
        tag: hashMatch[1].slice(0, 20),
        rawTagToken: hashMatch[0],
        isGame: false,
        fromHash: true
      };
    }

    // 2. 優先比對使用者在「🏷️ 主題標籤」自訂的標籤與關鍵字！
    const customTags = (Store.getState().customTags || []);
    for (const ct of customTags) {
      const kws = Array.isArray(ct.keywords) && ct.keywords.length > 0 ? ct.keywords : [ct.name];
      for (const kw of kws) {
        const normKw = String(kw || '').toLowerCase().replace(/\s+/g, '');
        if (normKw && normClean.includes(normKw)) {
          return { tag: ct.name, rawTagToken: '', isGame: false, fromCustom: true };
        }
      }
    }

    // 3. 常見遊戲名稱備援
    const lower = clean.toLowerCase();
    for (const g of C.KNOWN_GAME_TAGS || []) {
      for (const alias of g.aliases) {
        if (lower.includes(alias.toLowerCase())) {
          return { tag: g.tag, rawTagToken: '', isGame: true };
        }
      }
    }

    // 4. 通用課金／儲值句式備援
    const genericGameMatch = clean.match(
      /(?:在|玩|給|幫)?([^\s\d,，、。]{2,12}?)(?:上|裡|裡面)?(?:課金|儲值|抽卡|買月卡|月卡|通行證|禮包|點數|買造型)/
    );
    if (genericGameMatch && genericGameMatch[1]) {
      const candidate = genericGameMatch[1]
        .replace(/^(今天|昨天|剛剛|剛才|昨晚|今晚|這個月|本月|我|去|又)+/, '')
        .trim();
      if (candidate.length >= 2 && !/^(遊戲|手遊|網遊|課金|儲值)$/.test(candidate)) {
        return { tag: candidate.slice(0, 18), rawTagToken: '', isGame: true };
      }
    }

    return { tag: null, rawTagToken: '', isGame: false };
  }

  function detectCurrencyAndAmount(segment) {
    const clean = normalizeNumberText(segment);
    // 先檢查外幣
    for (const [code, info] of Object.entries(C.FX_RATES)) {
      for (const alias of info.aliases) {
        const reAfter = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${alias}`, 'i');
        const reBefore = new RegExp(`${alias}\\s*(\\d+(?:\\.\\d+)?)`, 'i');
        const m1 = clean.match(reAfter);
        const m2 = clean.match(reBefore);
        const m = m1 || m2;
        if (m) {
          const foreignAmount = parseFloat(m[1]);
          const twdAmount = Math.round(foreignAmount * info.rate);
          return {
            amount: twdAmount,
            rawMatched: m[0],
            fx: {
              currency: code,
              currencyName: info.name,
              flag: info.flag,
              foreignAmount,
              rate: info.rate
            }
          };
        }
      }
    }

    // 台幣金額（排除日期如 12/10、3個人、4人 等數字）
    // 先移除明確非金額片語的複製本以精準抓取金額
    const stripped = clean
      .replace(/\d{1,2}\s*[/月]\s*\d{1,2}\s*日?/g, ' ')
      .replace(/\d{1,2}\s*[:點時]\s*\d{0,2}\s*分?/g, ' ')
      .replace(/\d+\s*(?:個?人|位|份|次|杯|碗|顆|包|盒|天|個月|週)/g, ' ');

    const mUnit = stripped.match(/(?:NT\$?|NTD|\$)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:元|塊|蚊|台幣|新台幣|NTD|TWD)/i);
    if (mUnit) {
      const val = parseFloat(mUnit[1] || mUnit[2]);
      return { amount: Math.round(val), rawMatched: mUnit[0], fx: null };
    }

    // 若無單位，找最後一個合理的獨立數字（常見口語：「蛋餅45」、「便當 115」）
    const allNums = [...stripped.matchAll(/(?:^|[^\d.])(\d+(?:\.\d+)?)(?!\d)/g)];
    if (allNums.length > 0) {
      const last = allNums[allNums.length - 1];
      return { amount: Math.round(parseFloat(last[1])), rawMatched: last[1], fx: null };
    }
    return null;
  }

  function detectDateAndTime(segment, effectiveNow) {
    const now = effectiveNow || Store.getEffectiveNow();
    let dateObj = new Date(now.getTime());
    let explicitMeal = null;
    let timeStr = Store.formatTimeHM(now);
    let overnightAdjusted = false;
    let dateSpecified = false;

    if (/前天/.test(segment)) {
      dateObj = Store.shiftDays(now, -2);
      dateSpecified = true;
    } else if (/昨天|昨晚|昨早|昨午/.test(segment)) {
      dateObj = Store.shiftDays(now, -1);
      dateSpecified = true;
    } else {
      const dm = segment.match(/(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?/);
      if (dm) {
        const month = parseInt(dm[1], 10);
        const day = parseInt(dm[2], 10);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          dateObj = new Date(now.getFullYear(), month - 1, day);
          dateSpecified = true;
        }
      }
    }

    if (/早餐|早上|今早|昨早|早晨|清晨/.test(segment)) explicitMeal = '早餐';
    else if (/午餐|中午|今午|昨午/.test(segment)) explicitMeal = '午餐';
    else if (/下午茶|下午|午後/.test(segment)) explicitMeal = '下午茶';
    else if (/晚餐|今晚|晚上|昨晚|傍晚/.test(segment)) explicitMeal = '晚餐';
    else if (/消夜|宵夜|半夜|深夜|凌晨/.test(segment)) explicitMeal = '消夜';

    // 若未指定餐別時段，依 PDF 第 4 頁時間規則自動判斷
    const hour = now.getHours();
    const autoSlot = C.getMealSlotByHour(hour);

    // 跨日消夜處理：若目前時間在 00:00-04:59 且使用者未明確指定日期，消夜跨日計入前一天
    if (!dateSpecified && !explicitMeal && hour >= 0 && hour <= 4) {
      overnightAdjusted = true;
    } else if (!dateSpecified && explicitMeal === '消夜' && hour >= 0 && hour <= 4) {
      overnightAdjusted = true;
    }

    return {
      dateObj,
      dateStr: Store.formatDateISO(dateObj),
      timeStr,
      explicitMeal,
      autoSlot,
      overnightAdjusted
    };
  }

  function detectCategory(segment, isIncome) {
    if (isIncome) return '收入';
    const lower = segment.toLowerCase();

    // 訂閱優先判斷
    for (const sub of C.SUBSCRIPTION_CATALOG) {
      if (sub.keyword.test(lower)) return '訂閱';
    }

    for (const cat of C.CATEGORIES) {
      if (cat.id === '收入' || cat.id === '其他') continue;
      for (const kw of cat.keywords) {
        if (lower.includes(kw.toLowerCase())) {
          return cat.id;
        }
      }
    }
    return '其他';
  }

  function detectPaymentMethod(segment) {
    if (/刷卡|信用卡|簽帳/.test(segment)) return '刷卡';
    if (/line\s*pay|街口|apple\s*pay|行動支付|全支付|悠遊付/i.test(segment)) return '行動支付';
    if (/轉帳|匯款|網銀/.test(segment)) return '轉帳';
    if (/報帳|專案|公費|公司/.test(segment)) return '專案報帳';
    if (/現金|付現/.test(segment)) return '現金';
    return '現金';
  }

  function cleanItemName(segment, rawAmountStr) {
    let name = segment;
    if (rawAmountStr) {
      name = name.replace(rawAmountStr, ' ');
    }
    name = name
      .replace(/^(今天|今日|剛剛|剛才|剛|昨天|昨日|昨晚|前天|今晚|今早|中午|早上|下午|晚上|半夜|凌晨|我在|我去|我|幫|跟朋友)+/g, '')
      .replace(/(花了|花費|消費了|消費|付了|刷了|扣款|扣了|買了|吃了|喝了|搭了|去|共|總共|大概|大約|左右|台幣|新台幣|元|塊錢|塊)/g, ' ')
      .replace(/(用現金|刷卡|行動支付|轉帳|專案報帳)/g, ' ')
      .replace(/[，,。！？!?.：:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!name || name.length < 1) {
      return '日常消費';
    }
    return name.slice(0, 28);
  }

  function detectAmbiguousRule(segment) {
    for (const rule of C.AMBIGUOUS_RULES) {
      if (rule.pattern.test(segment)) {
        return rule;
      }
    }
    return null;
  }

  function detectSubscriptionMatch(segment) {
    for (const sub of C.SUBSCRIPTION_CATALOG) {
      if (sub.keyword.test(segment)) {
        return sub;
      }
    }
    return null;
  }

  // ---------- 消費洞察與人設回饋產生器 ----------

  function generateInsight(recentTxs) {
    const state = Store.getState();
    const persona = C.PERSONAS[state.settings.persona] || C.PERSONAS.gentle;
    const summary = Store.getMonthlySummary();
    const warnPct = Number(state.settings.budgetWarnPercent) || 80;

    // 1. 優先檢查預算超支或預警
    if (summary.totalExpense > summary.budget) {
      return persona.budgetOver(summary.totalExpense - summary.budget);
    }
    if (summary.budgetPercent >= warnPct) {
      return persona.budgetWarn(summary.budgetPercent, summary.remainingBudget);
    }

    // 2. 檢查近 7 天飲料高頻消費
    const now = Store.getEffectiveNow();
    const sevenDaysAgo = Store.formatDateISO(Store.shiftDays(now, -7));
    const recent7 = state.transactions.filter(
      (t) => t.type === 'expense' && t.date >= sevenDaysAgo
    );

    const hasNewDrink = recentTxs.some((t) =>
      /珍奶|奶茶|手搖|飲料|咖啡|拿鐵|星巴克|五十嵐|迷客夏|麻古|茶/.test(t.item)
    );
    if (hasNewDrink) {
      const drinkCount = recent7.filter((t) =>
        /珍奶|奶茶|手搖|飲料|咖啡|拿鐵|星巴克|五十嵐|迷客夏|麻古|茶/.test(t.item)
      ).length;
      if (drinkCount >= 2) {
        return persona.drinkAlert(drinkCount);
      }
    }

    // 3. 檢查近 7 天消夜次數
    const hasNewNight = recentTxs.some((t) => t.mealTag === '消夜');
    if (hasNewNight) {
      const nightCount = recent7.filter((t) => t.mealTag === '消夜').length;
      if (nightCount >= 2) {
        return persona.nightAlert(nightCount);
      }
    }

    // 4. 檢查大額消費
    const maxSingle = Math.max(...recentTxs.map((t) => Number(t.amount) || 0), 0);
    if (maxSingle >= 2000) {
      return persona.highSpend(maxSingle);
    }

    return null;
  }

  // ---------- 意圖處理 1：自然語言查帳與統計 ----------

  function normalizeForSearch(str) {
    // 移除所有空白與標點，解決 OCR 偶發中文字間空白導致關鍵字搜不到的問題
    return String(str || '')
      .toLowerCase()
      .replace(/[\s\-_.,，。！？!?:：;；、()（）[\]【】「」『』'"/\\]+/g, '');
  }

  function isQueryIntent(text) {
    const hasQueryCue =
      /[？?]$/.test(text) ||
      /^#[^\s]+$/.test(text) ||
      /(哪一天|哪天|哪次|上次|最近一次|什麼時候|何時|幾點|幾號|幾月幾|幾次|幾筆|幾杯|多少錢|花多少|花了多少|吃了多少|買了多少|課了多少|儲值多少|儲了多少|投了多少|總共花|總支出|總計|合計|累積|累計|統整|加起來|查詢|查一下|查|找一下|搜尋|統計|列出|看看|明細|剩多少|預算|還欠|誰欠我|有沒有吃|有沒有買|有沒有花|有沒有課|吃過|買過|課過|吃了什麼|買了什麼|花了什麼)/.test(
        text
      );
    if (!hasQueryCue) return false;
    const hasExplicitSearchWord = /(哪一天|哪天|哪次|上次|最近一次|什麼時候|何時|幾點|幾次|幾筆|幾杯|多少錢|花多少|花了多少|吃了多少|買了多少|課了多少|儲值多少|儲了多少|投了多少|總計|合計|累積|累計|統整|加起來|查詢|查一下|找一下|搜尋|統計|列出|明細|剩多少|預算|誰欠我|吃了什麼|買了什麼|花了什麼|有沒有吃|有沒有買|有沒有課|吃過|買過|課過)/.test(
      text
    );
    if (hasExplicitSearchWord) return true;
    const hasAmount = detectCurrencyAndAmount(text);
    return !hasAmount;
  }

  function searchTransactions({ keyword, category, mealTag, tag, startDate, endDate, includeAllTypes }) {
    const state = Store.getState();
    const rawKw = String(keyword || '').trim().replace(/^#/, '');
    const normRaw = normalizeForSearch(rawKw);
    const normClean = normRaw.replace(/^(吃|喝|買|搭|坐|看|去|付|花|訂|玩|課|儲值)+/, '') || normRaw;
    const normTag = normalizeForSearch(tag || '');

    return state.transactions.filter((t) => {
      if (!includeAllTypes && t.type !== 'expense') return false;
      if (startDate && t.date < startDate) return false;
      if (endDate && t.date > endDate) return false;
      if (mealTag && t.mealTag !== mealTag) return false;
      if (normTag) {
        const txTag = normalizeForSearch(t.tag || '');
        const txItem = normalizeForSearch(t.item || '');
        if (!txTag.includes(normTag) && !txItem.includes(normTag)) return false;
      }
      if (category && !normClean && !normTag) return t.category === category;
      if (normClean) {
        const hay = normalizeForSearch(
          `${t.item} ${t.tag || ''} ${t.category} ${t.mealTag || ''} ${t.note || ''} ${t.paymentMethod || ''} ${t.date}`
        );
        if (hay.includes(normRaw) || hay.includes(normClean)) return true;
        if (category && t.category === category) return true;
        const tokens = rawKw
          .split(/\s+/)
          .map((w) => normalizeForSearch(w))
          .filter((w) => w.length >= 2);
        if (tokens.length > 0 && tokens.every((tk) => hay.includes(tk))) return true;
        return false;
      }
      return true;
    });
  }

  function handleQuery(text) {
    const state = Store.getState();
    const now = Store.getEffectiveNow();
    const todayStr = Store.formatDateISO(now);
    const ym = todayStr.slice(0, 7);

    // 問待收款 / AA
    if (/誰欠我|代墊|待收|還欠/.test(text)) {
      const unpaid = state.aaReceivables.filter((r) => !r.settled);
      const total = unpaid.reduce((s, r) => s + r.amount, 0);
      if (unpaid.length === 0) {
        return {
          text: '目前沒有尚未結清的 AA 代墊款項喔！大家都很準時還錢 👍',
          cards: [],
          quickReplies: [],
          queryStat: null
        };
      }
      return {
        text: `目前共有 ${unpaid.length} 筆尚未結清的代墊款，合計 NT$${total.toLocaleString()}：`,
        cards: [],
        quickReplies: unpaid.slice(0, 3).map((u) => ({
          label: `✅ 核銷 ${u.debtor} ($${u.amount})`,
          action: 'settleAA',
          aaId: u.id
        })),
        queryStat: {
          title: '待收代墊清單',
          count: unpaid.length,
          total,
          items: unpaid.map((u) => ({
            date: u.date,
            label: `${u.debtor}（${u.title}）`,
            amount: u.amount
          }))
        }
      };
    }

    // 問預算剩餘
    if (/預算|剩多少/.test(text)) {
      const s = Store.getMonthlySummary(ym);
      return {
        text: `📊 本月（${ym}）預算使用報告：\n• 本月預算：NT$${s.budget.toLocaleString()}\n• 累計淨支出：NT$${s.totalExpense.toLocaleString()}（${s.budgetPercent}%）\n• 剩餘可用額度：NT$${s.remainingBudget.toLocaleString()}`,
        cards: [],
        quickReplies: [],
        queryStat: null
      };
    }

    // 決定時間範圍（支援明確日期如 12/15、12月15日、昨天、今天、這週、本月、上個月）
    let rangeLabel = '全部紀錄';
    let startDate = '0000-00-00';
    let endDate = '9999-12-31';
    let textWithoutDate = text;

    const explicitDateMatch = text.match(/(?:(\d{4})[-/年])?(\d{1,2})\s*[/月-]\s*(\d{1,2})\s*[日號]?/);
    if (explicitDateMatch) {
      const year = explicitDateMatch[1] ? parseInt(explicitDateMatch[1], 10) : now.getFullYear();
      const month = parseInt(explicitDateMatch[2], 10);
      const day = parseInt(explicitDateMatch[3], 10);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const target = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        rangeLabel = target;
        startDate = target;
        endDate = target;
        textWithoutDate = text.replace(explicitDateMatch[0], ' ');
      }
    } else if (/前天/.test(text)) {
      const d = Store.formatDateISO(Store.shiftDays(now, -2));
      rangeLabel = `前天 (${d})`;
      startDate = d;
      endDate = d;
    } else if (/今天|今日/.test(text)) {
      rangeLabel = `今天 (${todayStr})`;
      startDate = todayStr;
      endDate = todayStr;
    } else if (/昨天|昨日/.test(text)) {
      const y = Store.formatDateISO(Store.shiftDays(now, -1));
      rangeLabel = `昨天 (${y})`;
      startDate = y;
      endDate = y;
    } else if (/這週|本週|這周|本周|這禮拜|本禮拜|近七天|最近一週/.test(text)) {
      rangeLabel = '近 7 天';
      startDate = Store.formatDateISO(Store.shiftDays(now, -6));
      endDate = todayStr;
    } else if (/上週|上周|上禮拜/.test(text)) {
      rangeLabel = '上週';
      startDate = Store.formatDateISO(Store.shiftDays(now, -13));
      endDate = Store.formatDateISO(Store.shiftDays(now, -7));
    } else if (/上個?月/.test(text)) {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevYM = Store.formatDateISO(prev).slice(0, 7);
      rangeLabel = `上個月 (${prevYM})`;
      startDate = `${prevYM}-01`;
      endDate = `${prevYM}-31`;
    } else if (/這個?月|本月/.test(text)) {
      rangeLabel = `本月 (${ym})`;
      startDate = `${ym}-01`;
      endDate = `${ym}-31`;
    }

    // 先檢查是否正在查詢特定 #主題標籤 或已知遊戲（例：「我在原神上花了多少錢」、「統整傳說對決課金」）
    const topicHit = detectTopicTag(textWithoutDate);
    let matchedTag = topicHit.tag;
    if (!matchedTag) {
      // 也比對帳本中所有使用者曾經建立過的自訂主題標籤
      const existingTags = Store.getTagSummaries().map((s) => s.tag);
      const normText = normalizeForSearch(textWithoutDate);
      for (const tg of existingTags) {
        if (tg && normText.includes(normalizeForSearch(tg))) {
          matchedTag = tg;
          break;
        }
      }
    }

    // 抽取查詢關鍵詞（完整過濾疑問詞、時間詞、口語虛詞）
    let keyword = textWithoutDate
      .replace(topicHit.rawTagToken || '', ' ')
      .replace(
        /(請問|幫我|可以|我想知道|我想要|想知道|查一下|查詢|找一下|搜尋|看一下|看看|列出|統計|統整一下|統整|加起來|累積|累計|總計|合計|這個?月|本月|上個?月|這週|本週|這周|本周|上週|上周|這禮拜|本禮拜|上禮拜|近七天|最近一週|今天|今日|昨天|昨日|前天|最近一次|最近|上次|哪一天|哪天|哪次|什麼時候|何時|幾點|幾號|幾月幾日|幾月幾號|有沒有|是不是|總共|一共|搭過|搭了|吃過|吃了|喝過|喝了|買過|買了|花過|花了|花費|消費|課金|課了|課過|儲值了|儲值|儲了|投了|多少錢|多少|幾次|幾筆|幾杯|什麼東西|什麼|明細|紀錄|記錄|帳目|在這個|這個遊戲|這款遊戲|這遊戲|上面|上|裡|裡面|我|在|吃|喝|買|搭|玩|的|了|呢|嗎|啊|喔|呀|吧|[？?，,。！!#])/g,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

    // 檢查是否對應到分類名稱或餐別
    let matchedCategory = null;
    let matchedMeal = null;
    for (const c of C.CATEGORIES) {
      if (keyword && c.id === keyword) {
        matchedCategory = c.id;
        keyword = '';
        break;
      }
    }
    if (/^(吃飯|食物|飲食|餐飲)$/.test(keyword)) {
      matchedCategory = '飲食';
      keyword = '';
    }
    for (const slot of C.MEAL_TIME_SLOTS) {
      if (keyword === slot.id || (text.includes(slot.id) && !keyword)) {
        matchedMeal = slot.id;
        if (keyword === slot.id) keyword = '';
      }
    }

    const filtered = searchTransactions({
      keyword: matchedTag ? '' : keyword,
      tag: matchedTag,
      category: matchedCategory,
      mealTag: matchedMeal,
      startDate,
      endDate,
      includeAllTypes: false
    });

    const total = filtered.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const avg = filtered.length > 0 ? Math.round(total / filtered.length) : 0;
    const topicLabel = matchedTag ? `#${matchedTag}` : matchedMeal || keyword || matchedCategory || '所有支出';

    if (filtered.length === 0) {
      return {
        text: `🔍 在「${rangeLabel}」中，目前沒有找到符合「${topicLabel}」的支出紀錄喔！`,
        cards: [],
        quickReplies: [],
        queryStat: null
      };
    }

    const previewLines = filtered
      .slice(0, 6)
      .map((t) => {
        const qtyTag = t.qty && t.qty > 1 ? ` ×${t.qty}` : '';
        const tagBadge = t.tag ? ` #${t.tag}` : '';
        return `• ${t.date} ${t.time || ''} — ${t.item}${qtyTag}：NT$${Number(t.amount).toLocaleString()} [${t.mealTag || t.category}${tagBadge}]`;
      })
      .join('\n');
    const moreHint = filtered.length > 6 ? `\n（還有 ${filtered.length - 6} 筆，詳見下方明細卡）` : '';

    const headerLine = matchedTag
      ? `🏷️ 主題標籤「#${matchedTag}」花費統整（${rangeLabel}）：共 ${filtered.length} 筆，累積總花費 NT$${total.toLocaleString()}（平均每筆 NT$${avg.toLocaleString()}）：`
      : `🔍 找到了！在「${rangeLabel}」裡，關於「${topicLabel}」共有 ${filtered.length} 筆紀錄，總計 NT$${total.toLocaleString()}（平均 NT$${avg.toLocaleString()}）：`;

    return {
      text: `${headerLine}\n${previewLines}${moreHint}`,
      cards: [],
      quickReplies: [],
      queryStat: {
        title: `${rangeLabel}・${topicLabel}`,
        count: filtered.length,
        total,
        avg,
        items: filtered.slice(0, 10).map((t) => ({
          date: `${t.date} ${t.time || ''}`.trim(),
          category: t.category,
          label: `${t.item}${t.qty && t.qty > 1 ? ` ×${t.qty}` : ''}`,
          amount: t.amount
        }))
      }
    };
  }

  // ---------- 意圖處理 2：退貨 / 退款 / 沖銷 ----------

  function isRefundIntent(text) {
    return /退貨|退款|退費|取消訂單|刷退|退回/.test(text);
  }

  function handleRefund(text) {
    const state = Store.getState();
    const dt = detectDateAndTime(text);
    const amtInfo = detectCurrencyAndAmount(text);
    const targetAmount = amtInfo ? amtInfo.amount : null;

    // 清除退貨與時間詞，取得品項關鍵詞
    let kw = text
      .replace(/(昨天|昨日|前天|今天|剛剛|上週|買的|買了|的|退貨了|退貨|退款了|退款|退費|刷退|取消訂單|了)/g, ' ')
      .replace(amtInfo ? amtInfo.rawMatched : '', ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // 在歷史支出中搜尋最匹配紀錄
    const expenses = state.transactions.filter((t) => t.type === 'expense' && !t.refunded);
    const scored = expenses
      .map((tx) => {
        let score = 0;
        if (targetAmount && tx.amount === targetAmount) score += 50;
        if (kw && (tx.item.includes(kw) || kw.includes(tx.item) || tx.category.includes(kw))) score += 40;
        if (/昨天|昨日/.test(text) && tx.date === dt.dateStr) score += 25;
        if (kw) {
          for (const ch of kw) {
            if (ch.trim() && tx.item.includes(ch)) score += 3;
          }
        }
        return { tx, score };
      })
      .filter((s) => s.score >= 30)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const best = scored[0].tx;
      const refundAmt = targetAmount || best.amount;
      Store.updateTransaction(best.id, { refunded: true, note: `${best.note ? best.note + '｜' : ''}已退貨沖銷` });
      const refundTx = Store.addTransaction({
        type: 'refund',
        item: `${best.item}（退貨）`,
        category: best.category,
        amount: refundAmt,
        paymentMethod: best.paymentMethod,
        date: Store.formatDateISO(Store.getEffectiveNow()),
        time: Store.formatTimeHM(Store.getEffectiveNow()),
        note: `退回 ${best.date} 消費`
      });
      return {
        text: `收到！已為你退回 [${best.item}] ${refundAmt.toLocaleString()} 元，並扣除 [${best.category}] 額度。`,
        cards: [refundTx],
        quickReplies: [],
        insight: null
      };
    }

    // 找不到舊筆也直接補記一筆退款
    const fallbackAmt = targetAmount || 0;
    const fallbackCat = detectCategory(text, false);
    const fallbackItem = kw || '退貨款項';
    if (fallbackAmt > 0) {
      const refundTx = Store.addTransaction({
        type: 'refund',
        item: `${fallbackItem}（退貨）`,
        category: fallbackCat,
        amount: fallbackAmt,
        paymentMethod: detectPaymentMethod(text),
        note: '手動退貨紀錄'
      });
      return {
        text: `已為你新增退款紀錄 [${fallbackItem}] NT$${fallbackAmt.toLocaleString()}，並從 [${fallbackCat}] 額度扣除！↩️`,
        cards: [refundTx],
        quickReplies: [],
        insight: null
      };
    }

    return {
      text: '你想辦理退貨扣回，但我還不知道金額或哪一筆消費～可以跟我說例如「昨天買的衣服 1200 元退貨了」喔！',
      cards: [],
      quickReplies: [],
      insight: null
    };
  }

  // ---------- 意圖處理 3：AA 還款核銷 & AA 分帳代墊 ----------

  function isAASettleIntent(text) {
    return /(還我|還錢|轉給我|轉帳給我|給了我|結清)/.test(text) && !/先付|代墊|平分|AA/i.test(text);
  }

  function handleAASettle(text) {
    const unpaid = Store.getState().aaReceivables.filter((r) => !r.settled);
    if (unpaid.length === 0) {
      return {
        text: '目前沒有尚未結清的代墊款項喔！如果你是收到其他收入，可以說「收到零用錢 500 元」來記錄收入。',
        cards: [],
        quickReplies: []
      };
    }

    const amtInfo = detectCurrencyAndAmount(text);
    const byName = unpaid.filter((r) => r.debtor && text.includes(r.debtor));
    let pool = byName.length > 0 ? byName : unpaid;

    const matched = pool.filter((r) => {
      const nameHit = r.debtor && text.includes(r.debtor);
      const titleHit = r.title && r.title.split(/\s+/).some((w) => w.length >= 2 && text.includes(w));
      const amtHit = amtInfo && amtInfo.amount === r.amount;
      if (byName.length > 1) {
        return titleHit || amtHit;
      }
      return nameHit || titleHit || amtHit;
    });

    const finalHits = matched.length > 0 ? matched : byName;

    if (finalHits.length === 1) {
      const settled = Store.settleAAReceivable(finalHits[0].id);
      const remainTotal = Store.getState().aaReceivables
        .filter((r) => !r.settled)
        .reduce((s, r) => s + r.amount, 0);
      return {
        text: `✅ 已核銷！${settled.debtor} 歸還「${settled.title}」NT$${settled.amount.toLocaleString()}。\n目前剩餘待收代墊總額：NT$${remainTotal.toLocaleString()}。`,
        cards: [],
        quickReplies: []
      };
    }

    const candidates = finalHits.length > 1 ? finalHits : unpaid.slice(0, 4);
    return {
      text: '請問你要核銷哪一筆待收代墊款呢？點擊下方按鈕即可立即結清：',
      cards: [],
      quickReplies: candidates.map((c) => ({
        label: `✅ ${c.debtor}・${c.title} ($${c.amount})`,
        action: 'settleAA',
        aaId: c.id
      }))
    };
  }

  function isAASplitIntent(text) {
    return /(先付|代墊|幫大家付|平分|AA|分帳)/i.test(text);
  }

  function handleAASplit(text) {
    const amtInfo = detectCurrencyAndAmount(text);
    if (!amtInfo || amtInfo.amount <= 0) {
      return {
        text: '請告訴我這筆代墊的總金額與人數，例如：「剛幫大家先付火鍋 2400 元，4個人平分，小明小美阿傑」',
        cards: [],
        quickReplies: []
      };
    }

    const total = amtInfo.amount;
    const peopleMatch = text.match(/(\d+)\s*(?:個?人|位)/);
    let peopleCount = peopleMatch ? parseInt(peopleMatch[1], 10) : 2;

    // 嘗試解析朋友名字（常見 2~3 字中文人名列表，位於「平分、幫、有、是」後面）
    let names = [];
    const nameTailMatch = text.match(/(?:平分|代墊|分帳|對象|包含|有)[，,、\s:：]+(.+)$/);
    if (nameTailMatch) {
      const rawNames = nameTailMatch[1]
        .replace(/(元|塊|一起|等人|的錢|錢)/g, '')
        .trim();
      if (/[、，,\s和跟與]/.test(rawNames)) {
        names = rawNames.split(/[、，,\s和跟與]+/).filter((n) => n.length >= 1 && n.length <= 5);
      } else if (rawNames.length >= 2 && rawNames.length <= 12 && rawNames.length % 2 === 0) {
        // 如「小明小美阿傑」自動 2 字切分
        for (let i = 0; i < rawNames.length; i += 2) {
          names.push(rawNames.slice(i, i + 2));
        }
      } else if (rawNames.length >= 1 && rawNames.length <= 4) {
        names = [rawNames];
      }
    }

    if (!peopleMatch && names.length > 0) {
      peopleCount = names.length + 1;
    }
    peopleCount = Math.max(2, Math.min(20, peopleCount));

    const myShare = Math.round(total / peopleCount);
    const othersCount = peopleCount - 1;
    const category = detectCategory(text, false);
    const dt = detectDateAndTime(text);

    // 抓出品項名
    let title = text
      .replace(amtInfo.rawMatched, '')
      .replace(/(\d+\s*(?:個?人|位).*$)/, '')
      .replace(/(剛剛|剛才|剛|今天|昨天|幫大家|幫朋友|先付了?|代墊了?|平分|AA|分帳)/gi, '')
      .replace(/[，,、。]/g, ' ')
      .trim();
    if (!title) title = '聚餐代墊';

    // 1. 記自己的份額為支出
    const myTx = Store.addTransaction({
      type: 'expense',
      item: `${title}（AA 自己份額）`,
      category,
      mealTag: category === '飲食' ? (dt.explicitMeal || dt.autoSlot.id) : null,
      amount: myShare,
      paymentMethod: detectPaymentMethod(text),
      date: dt.dateStr,
      time: dt.timeStr,
      note: `總額 NT$${total}，共 ${peopleCount} 人平分`
    });

    // 2. 建立他人的待收款
    const createdReceivables = [];
    for (let i = 0; i < othersCount; i++) {
      const debtor = names[i] || `朋友 ${i + 1}`;
      createdReceivables.push(
        Store.addAAReceivable({
          title,
          debtor,
          amount: myShare,
          totalBill: total,
          date: dt.dateStr
        })
      );
    }

    const totalReceivable = createdReceivables.reduce((s, r) => s + r.amount, 0);
    const listSummary = createdReceivables.map((r) => `${r.debtor} $${r.amount}`).join('、');

    return {
      text: `🤝 已幫你拆好 AA 帳囉！\n• 總金額 NT$${total.toLocaleString()}（${peopleCount} 人平分）\n• 你的個人支出已入帳：NT$${myShare.toLocaleString()}\n• 已建立 ${othersCount} 筆待收代墊（共 NT$${totalReceivable.toLocaleString()}）：${listSummary}\n之後只要說「${createdReceivables[0].debtor}還我${title}錢了」就能直接核銷！`,
      cards: [myTx],
      quickReplies: [],
      insight: generateInsight([myTx])
    };
  }

  // ---------- 意圖處理 4：一般單筆／多筆記帳（含時間分類、模糊追問、外幣、訂閱） ----------

  function splitIntoSegments(text) {
    // 只有在多段都包含數字時才拆分成多筆
    const normalized = normalizeNumberText(text);
    const rawParts = normalized
      .split(/[\n、，,;；]|(?:還有|然後|以及|加上)/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (rawParts.length <= 1) return [normalized];

    // 合併沒有數字的碎片到鄰近段（例如「去全聯，買了1200塊」不應拆開）
    const merged = [];
    for (const part of rawParts) {
      const hasDigit = /\d/.test(part);
      if (!hasDigit && merged.length > 0) {
        merged[merged.length - 1] += ' ' + part;
      } else if (!hasDigit && merged.length === 0) {
        merged.push(part);
      } else if (merged.length > 0 && !/\d/.test(merged[merged.length - 1])) {
        merged[merged.length - 1] += ' ' + part;
      } else {
        merged.push(part);
      }
    }
    return merged;
  }

  function handleAccounting(text) {
    const state = Store.getState();
    const persona = C.PERSONAS[state.settings.persona] || C.PERSONAS.gentle;
    const segments = splitIntoSegments(text);
    const createdTxs = [];
    let quickReplies = [];
    let specialMessages = [];

    const effectiveNow = Store.getEffectiveNow();

    for (const seg of segments) {
      const amtInfo = detectCurrencyAndAmount(seg);
      if (!amtInfo || amtInfo.amount <= 0) continue;

      const isIncome = /(薪水|打工|獎學金|零用錢|家教|獎金|入帳|賺了|收到.*紅包)/.test(seg);
      const dt = detectDateAndTime(seg, effectiveNow);
      const topicInfo = !isIncome ? detectTopicTag(seg) : { tag: null, rawTagToken: '', isGame: false };
      let category = topicInfo.isGame ? '娛樂' : detectCategory(seg, isIncome);
      const paymentMethod = detectPaymentMethod(seg);
      let item = cleanItemName(
        topicInfo.rawTagToken ? seg.replace(topicInfo.rawTagToken, ' ') : seg,
        amtInfo.rawMatched
      );

      // 餐別自動判斷（當屬飲食類或包含餐別關鍵字時）
      let mealTag = null;
      let finalDateStr = dt.dateStr;
      let overnightAdjusted = false;
      if (!isIncome && (category === '飲食' || dt.explicitMeal)) {
        if (category === '其他' && dt.explicitMeal) category = '飲食';
        mealTag = dt.explicitMeal || dt.autoSlot.id;
        if (dt.overnightAdjusted && mealTag === '消夜') {
          finalDateStr = Store.formatDateISO(Store.shiftDays(dt.dateObj, -1));
          overnightAdjusted = true;
        }
      }

      // 檢查模糊消費
      const ambRule = !isIncome && !amtInfo.fx ? detectAmbiguousRule(seg) : null;
      // 檢查訂閱
      const subMatch = !isIncome ? detectSubscriptionMatch(seg) : null;

      if (ambRule) {
        category = ambRule.defaultCategory;
      }

      // 若使用者透過 #標籤 記帳，自動登錄到主題標籤清單方便後續追蹤
      if (topicInfo.fromHash && topicInfo.tag) {
        Store.addCustomTag({ name: topicInfo.tag, keywords: [topicInfo.tag], retroApply: false });
      }

      const tx = Store.addTransaction({
        type: isIncome ? 'income' : 'expense',
        item,
        qty: 1,
        category,
        tag: topicInfo.tag,
        mealTag,
        amount: amtInfo.amount,
        paymentMethod,
        date: finalDateStr,
        time: dt.timeStr,
        note: overnightAdjusted
          ? '跨日消夜（自動歸屬前一日，可於卡片切換）'
          : amtInfo.fx
          ? `原幣 ${amtInfo.fx.foreignAmount} ${amtInfo.fx.currencyName}（匯率 ${amtInfo.fx.rate}）`
          : '',
        fx: amtInfo.fx,
        overnightAdjusted,
        needsConfirm: Boolean(ambRule)
      });

      createdTxs.push(tx);

      // 外幣回覆與付款方式追問（PDF 第 5 頁）
      if (amtInfo.fx) {
        specialMessages.push(
          `已為你記錄！依照今日匯率 ${amtInfo.fx.rate}，${amtInfo.fx.foreignAmount.toLocaleString()} ${amtInfo.fx.currencyName} 折合台幣約 ${amtInfo.amount.toLocaleString()} 元 [${category}/${amtInfo.fx.currencyName}]。`
        );
        quickReplies = [
          { label: '刷卡', iconKey: 'creditCard', action: 'setPayment', txId: tx.id, paymentMethod: '刷卡' },
          { label: '現金', iconKey: 'wallet', action: 'setPayment', txId: tx.id, paymentMethod: '現金' },
          { label: '專案報帳', iconKey: 'cat_bill', action: 'setPayment', txId: tx.id, paymentMethod: '專案報帳' }
        ];
      } else if (ambRule) {
        // 模糊消費追問（PDF 第 5–6 頁）
        specialMessages.push(ambRule.prompt(item, amtInfo.amount.toLocaleString()));
        quickReplies = ambRule.options.map((opt) =>
          Object.assign({}, opt, { txId: tx.id })
        );
      } else if (subMatch) {
        // 週期性訂閱偵測（PDF 第 6 頁）
        specialMessages.push(
          `已記錄「${item}」NT$${amtInfo.amount.toLocaleString()}！偵測到這是週期性固定支出（${subMatch.name}），要設定為每月自動記帳與提醒嗎？`
        );
        quickReplies = [
          {
            label: `設為每月自動記帳（$${amtInfo.amount}）`,
            iconKey: 'subs',
            action: 'confirmSubscription',
            subName: subMatch.name,
            amount: amtInfo.amount
          },
          { label: '這次單筆紀錄就好', iconKey: 'check', action: 'dismiss' }
        ];
      }
    }

    if (createdTxs.length === 0) {
      // 零漏接保底搜尋：如果使用者沒寫金額，先自動查查看是不是在問帳本裡某個品項或主題！
      const fallbackQuery = handleQuery(text);
      if (fallbackQuery && fallbackQuery.queryStat && fallbackQuery.queryStat.count > 0) {
        return fallbackQuery;
      }
      return {
        text: '我沒抓到這句話裡的金額，帳本裡目前也沒有相符的紀錄喔 😅\n你可以記帳（例：「吃滷肉飯 40 元」、「原神課金 1690 元」）或直接查帳（例：「我甚麼時候吃便當」、「我在原神花了多少錢？」）！',
        cards: [],
        quickReplies: [],
        insight: null
      };
    }

    let replyText = '';
    if (specialMessages.length > 0 && createdTxs.length === 1) {
      replyText = specialMessages[0];
    } else if (createdTxs.length === 1) {
      const tx = createdTxs[0];
      const tagText = tx.mealTag ? `[${tx.mealTag}]` : `[${tx.category}]`;
      const topicHint = tx.tag
        ? (() => {
            const summary = Store.getTagSummaries().find((s) => s.tag === tx.tag);
            const cum = summary ? summary.totalExpense : tx.amount;
            return `\n🏷️ 已自動歸入主題標籤「#${tx.tag}」（目前累積花費：NT$${cum.toLocaleString()}，共 ${summary ? summary.count : 1} 筆）`;
          })()
        : '';
      const overnightHint = tx.overnightAdjusted
        ? `\n偵測到現在是凌晨時段（${tx.time}），已依跨日消夜規則自動歸入 ${tx.date}，如需改計今日可在卡片一鍵切換！`
        : '';
      replyText = `${persona.recordedPrefix}\n${tagText} ${tx.item} NT$${tx.amount.toLocaleString()}${topicHint}${overnightHint}`;
    } else {
      const totalAmt = createdTxs.reduce((s, t) => s + t.amount, 0);
      replyText = `${persona.recordedPrefix} 一次幫你拆解並記錄了 ${createdTxs.length} 筆（合計 NT$${totalAmt.toLocaleString()}）！每筆都能在下方卡片直接微調或撤銷。`;
    }

    return {
      text: replyText,
      cards: createdTxs,
      quickReplies,
      insight: generateInsight(createdTxs)
    };
  }

  // ---------- 主入口 ----------

  function processUserText(rawText) {
    const text = normalizeNumberText(rawText);
    if (!text) return null;

    if (isQueryIntent(text)) {
      return Object.assign({ source: 'local' }, handleQuery(text));
    }
    if (isRefundIntent(text)) {
      return Object.assign({ source: 'local' }, handleRefund(text));
    }
    if (isAASettleIntent(text)) {
      return Object.assign({ source: 'local' }, handleAASettle(text));
    }
    if (isAASplitIntent(text)) {
      return Object.assign({ source: 'local' }, handleAASplit(text));
    }
    return Object.assign({ source: 'local' }, handleAccounting(text));
  }

  // ---------- 沙盒預覽解析（不寫入正式帳本！） ----------

  function previewUserText(rawText) {
    // 透過快照回滾確保 100% 不會修改使用者的正式帳本與狀態
    const snapshot = JSON.stringify(Store.getState());
    try {
      const result = processUserText(rawText);
      // 深拷貝回傳卡片資料，避免回滾後參考失效
      return JSON.parse(JSON.stringify(result));
    } finally {
      Store.restoreSnapshotSilently(snapshot);
    }
  }

  global.JBZ_LOCAL_ENGINE = {
    processUserText,
    previewUserText,
    searchTransactions,
    generateInsight
  };
})(window);
