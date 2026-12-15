/* ==========================================================================
   記不註 (JiBuZhu) — Gemini API 雲端 AI 客戶端（雙模式核心）
   採用 Google Gemini Interactions REST API（支援結構化 JSON 輸出與多模態收據圖片辨識）
   ========================================================================== */
(function (global) {
  'use strict';

  const C = global.JBZ_CONSTANTS;
  const Store = global.JBZ_STORE;
  const LocalEngine = global.JBZ_LOCAL_ENGINE;

  const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const API_REVISION = '2026-05-20';

  function extractOutputText(apiResponse) {
    if (!apiResponse) return '';
    if (typeof apiResponse.output_text === 'string' && apiResponse.output_text) {
      return apiResponse.output_text;
    }
    if (Array.isArray(apiResponse.outputs)) {
      const texts = apiResponse.outputs
        .filter((o) => o && (o.type === 'text' || typeof o.text === 'string'))
        .map((o) => o.text || '');
      if (texts.length > 0) return texts.join('\n');
    }
    if (Array.isArray(apiResponse.steps)) {
      for (let i = apiResponse.steps.length - 1; i >= 0; i--) {
        const step = apiResponse.steps[i];
        if (step && Array.isArray(step.content)) {
          const t = step.content
            .filter((p) => p && typeof p.text === 'string')
            .map((p) => p.text)
            .join('\n');
          if (t) return t;
        }
      }
    }
    return '';
  }

  async function callGeminiInteractions({ apiKey, model, systemInstruction, input, schema }) {
    const body = {
      model: model || 'gemini-3.5-flash-lite',
      input
    };
    if (systemInstruction) {
      body.system_instruction = systemInstruction;
    }
    if (schema) {
      body.response_format = {
        type: 'text',
        mime_type: 'application/json',
        schema
      };
    }

    try {
      const res = await fetch(INTERACTIONS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': API_REVISION
        },
        body: JSON.stringify(body)
      });

      if (res.ok) {
        const data = await res.json();
        return extractOutputText(data);
      }
    } catch (e) {
      // 若瀏覽器 CORS 或金鑰版本不支援 Interactions，自動嘗試標準 generateContent 端點
    }

    // 相容端點備援（避免部分瀏覽器環境對自訂標頭或較舊模型發生 CORS 阻擋）
    const parts = [];
    if (typeof input === 'string') {
      parts.push({ text: input });
    } else if (Array.isArray(input)) {
      input.forEach((item) => {
        if (item.type === 'text') parts.push({ text: item.text });
        else if (item.type === 'image') {
          parts.push({ inline_data: { mime_type: item.mime_type || 'image/jpeg', data: item.data } });
        }
      });
    }

    const fallbackModel = model || 'gemini-2.5-flash';
    const gcBody = {
      contents: [{ role: 'user', parts }]
    };
    if (systemInstruction) {
      gcBody.system_instruction = { parts: [{ text: systemInstruction }] };
    }
    if (schema) {
      gcBody.generationConfig = { responseMimeType: 'application/json' };
    }

    const gcUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(fallbackModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gcRes = await fetch(gcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(gcBody)
    });
    if (!gcRes.ok) {
      const errBody = await gcRes.text().catch(() => '');
      throw new Error(`Gemini API HTTP ${gcRes.status}: ${errBody.slice(0, 160)}`);
    }
    const gcData = await gcRes.json();
    return (
      (gcData.candidates &&
        gcData.candidates[0] &&
        gcData.candidates[0].content &&
        gcData.candidates[0].content.parts &&
        gcData.candidates[0].content.parts.map((p) => p.text || '').join('\n')) ||
      ''
    );
  }

  async function testConnection(apiKey, model) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('請先輸入 Gemini API Key');
    }
    const text = await callGeminiInteractions({
      apiKey: apiKey.trim(),
      model: model || 'gemini-3.5-flash-lite',
      input: '請用繁體中文簡短回覆「連線成功」四個字。'
    });
    return text || '連線成功';
  }

  // ---------- 文字對話記帳（Gemini 模式） ----------

  async function processTextWithGemini(userText) {
    const state = Store.getState();
    const { geminiApiKey, geminiModel, persona } = state.settings;
    if (!geminiApiKey || !geminiApiKey.trim()) {
      return LocalEngine.processUserText(userText);
    }

    const now = Store.getEffectiveNow();
    const personaObj = C.PERSONAS[persona] || C.PERSONAS.gentle;
    const recentTxs = state.transactions.slice(0, 20).map((t) => ({
      id: t.id,
      date: t.date,
      item: t.item,
      category: t.category,
      amount: t.amount,
      type: t.type
    }));

    const schema = {
      type: 'object',
      properties: {
        intent: {
          type: 'string',
          enum: ['expense', 'income', 'refund', 'query', 'subscription', 'aa_split', 'aa_settle', 'chat']
        },
        reply: { type: 'string', description: '符合指定人設語氣的繁體中文自然回覆' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['expense', 'income', 'refund'] },
              item: { type: 'string' },
              category: { type: 'string' },
              tag: { type: 'string', description: '專屬主題或遊戲名稱標籤（例如 原神、傳說對決、日本旅遊，無則留空）' },
              mealTag: { type: 'string' },
              amount: { type: 'number' },
              paymentMethod: { type: 'string' },
              date: { type: 'string' },
              isAmbiguous: { type: 'boolean' },
              suggestedCategories: { type: 'array', items: { type: 'string' } },
              isSubscription: { type: 'boolean' },
              subscriptionName: { type: 'string' },
              fxCurrency: { type: 'string' },
              fxAmount: { type: 'number' },
              fxRate: { type: 'number' }
            },
            required: ['item', 'category', 'amount']
          }
        }
      },
      required: ['intent', 'reply']
    };

    const systemInstruction = `你是智慧對話記帳機器人「記不註」。
目前時間：${Store.formatDateISO(now)} ${Store.formatTimeHM(now)}。
語氣人設：${personaObj.name}。
可用分類：${C.CATEGORIES.map((c) => c.id).join('、')}。
餐別時段規則：05:00-10:59 早餐、11:00-13:59 午餐、14:00-16:59 下午茶、17:00-20:59 晚餐、21:00-04:59 消夜（00:00-04:59 跨日計入昨日）。
近期帳本（供查詢或退貨參考）：${JSON.stringify(recentTxs)}。
請分析使用者句子並輸出嚴格符合 JSON Schema 的結構化資料。`;

    try {
      const rawJson = await callGeminiInteractions({
        apiKey: geminiApiKey.trim(),
        model: geminiModel || 'gemini-3.5-flash-lite',
        systemInstruction,
        input: userText,
        schema
      });

      const parsed = JSON.parse(rawJson);

      // 若為查詢、退貨或 AA，優先結合本地精準執行引擎確保帳本狀態同步一致，再融合 Gemini 語氣回覆
      if (['query', 'refund', 'aa_split', 'aa_settle'].includes(parsed.intent)) {
        const localRes = LocalEngine.processUserText(userText);
        return Object.assign({}, localRes, {
          text: parsed.reply || localRes.text,
          source: 'gemini'
        });
      }

      const createdCards = [];
      let quickReplies = [];
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        for (const it of parsed.items) {
          if (!it.amount || it.amount <= 0) continue;
          const validCat = C.CATEGORIES.some((c) => c.id === it.category) ? it.category : '其他';
          const tx = Store.addTransaction({
            type: it.type || 'expense',
            item: it.item,
            category: validCat,
            tag: it.tag ? String(it.tag).replace(/^#/, '').trim() : null,
            mealTag: it.mealTag || null,
            amount: Math.round(Number(it.amount)),
            paymentMethod: it.paymentMethod || '現金',
            date: it.date && /^\d{4}-\d{2}-\d{2}$/.test(it.date) ? it.date : Store.formatDateISO(now),
            time: Store.formatTimeHM(now),
            fx: it.fxCurrency && it.fxAmount
              ? {
                  currency: it.fxCurrency,
                  currencyName: it.fxCurrency,
                  flag: '🌐',
                  foreignAmount: it.fxAmount,
                  rate: it.fxRate || 1
                }
              : null,
            needsConfirm: Boolean(it.isAmbiguous)
          });
          createdCards.push(tx);

          if (it.isAmbiguous && Array.isArray(it.suggestedCategories) && it.suggestedCategories.length > 0) {
            quickReplies = it.suggestedCategories.map((cat) => ({
              label: `${C.getCategoryInfo(cat).icon} ${cat}`,
              action: 'setCategory',
              txId: tx.id,
              category: cat
            }));
            quickReplies.push({ label: '➕ 拆分記帳', action: 'openSplit', txId: tx.id });
          } else if (it.isSubscription) {
            quickReplies = [
              {
                label: `✅ 設為每月自動記帳（$${tx.amount}）`,
                action: 'confirmSubscription',
                subName: it.subscriptionName || tx.item,
                amount: tx.amount
              },
              { label: '👌 這次單筆紀錄就好', action: 'dismiss' }
            ];
          }
        }
      }

      return {
        source: 'gemini',
        text: parsed.reply || '已為你處理完成！',
        cards: createdCards,
        quickReplies,
        insight: createdCards.length > 0 ? LocalEngine.generateInsight(createdCards) : null
      };
    } catch (err) {
      // 透明安全降級：連線或配額失敗時自動切換本地智慧引擎，絕不讓 Demo 當機
      const fallback = LocalEngine.processUserText(userText);
      fallback.text = `（⚠️ Gemini 暫時無法連線，已自動切換本地智慧引擎）\n${fallback.text}`;
      fallback.source = 'local';
      return fallback;
    }
  }

  // ---------- 多模態收據 / 發票圖片辨識（Gemini Vision） ----------

  async function parseReceiptImageWithGemini(base64Data, mimeType) {
    const { geminiApiKey, geminiModel } = Store.getState().settings;
    if (!geminiApiKey || !geminiApiKey.trim()) {
      return null;
    }

    const schema = {
      type: 'object',
      properties: {
        merchant: { type: 'string', description: '商家名稱' },
        date: { type: 'string', description: '消費日期 YYYY-MM-DD' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              item: { type: 'string', description: '純淨品項名稱（不可包含多餘空格或數量數字）' },
              qty: { type: 'integer', description: '購買數量，預設為 1' },
              category: { type: 'string' },
              amount: { type: 'number', description: '該品項小計總金額（台幣）' }
            },
            required: ['item', 'qty', 'category', 'amount']
          }
        }
      },
      required: ['merchant', 'items']
    };

    const rawJson = await callGeminiInteractions({
      apiKey: geminiApiKey.trim(),
      model: geminiModel || 'gemini-3.6-flash',
      input: [
        {
          type: 'text',
          text: `請辨識這張發票或收據上的商家名稱、日期與所有消費品項、購買數量(qty)與台幣金額(amount)。品項名稱(item)請保持乾淨的繁體中文，絕不可夾雜多餘空白或把數量「1」放進品名裡；分類請從以下選擇：${C.CATEGORIES.map((c) => c.id).join('、')}。請輸出嚴格 JSON。`
        },
        {
          type: 'image',
          data: base64Data,
          mime_type: mimeType || 'image/jpeg'
        }
      ],
      schema
    });

    const parsed = JSON.parse(rawJson);
    return Object.assign({ source: 'gemini' }, parsed);
  }

  global.JBZ_GEMINI = {
    testConnection,
    processTextWithGemini,
    parseReceiptImageWithGemini
  };
})(window);
