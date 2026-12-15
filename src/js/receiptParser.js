/* ==========================================================================
   記不註 (JiBuZhu) — 多模態收據／發票真實影像辨識模組
   1. 雲端模式（有 Gemini API Key）：呼叫 Gemini Vision 精準辨識（含獨立數量欄位）
   2. 本地模式（免 Key）：瀏覽器端 Tesseract.js (chi_tra+eng) 真實 OCR，
      內建自動色階前處理、中文字多餘空白清理、與獨立「數量 (qty)」拆解！
   ========================================================================== */
(function (global) {
  'use strict';

  const C = global.JBZ_CONSTANTS;
  const Store = global.JBZ_STORE;
  const Gemini = global.JBZ_GEMINI;

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  let tesseractLoadPromise = null;

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('圖片讀取失敗'));
      reader.readAsDataURL(file);
    });
  }

  // 自動色階拉伸＋灰階強化，提升台灣熱感紙發票與手機翻拍文字清晰度
  function preprocessReceiptImage(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const targetW = Math.min(2000, Math.max(1300, img.naturalWidth));
        const scale = targetW / (img.naturalWidth || targetW);
        const w = Math.round((img.naturalWidth || 1000) * scale);
        const h = Math.round((img.naturalHeight || 1000) * scale);

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        try {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          let minL = 255;
          let maxL = 0;
          const lum = new Uint8Array(w * h);

          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            lum[p] = g;
            if (g < minL) minL = g;
            if (g > maxL) maxL = g;
          }

          const range = Math.max(20, maxL - minL);
          const contrast = 1.35;
          for (let i = 0, p = 0; i < d.length; i += 4, p++) {
            const stretched = ((lum[p] - minL) / range) * 255;
            let adj = (stretched - 128) * contrast + 128;
            if (adj < 0) adj = 0;
            if (adj > 255) adj = 255;
            d[i] = d[i + 1] = d[i + 2] = adj;
          }
          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (e) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function loadTesseractScript() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;

    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN;
      script.async = true;
      script.onload = () => {
        if (global.Tesseract) resolve(global.Tesseract);
        else reject(new Error('OCR 引擎載入失敗'));
      };
      script.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('無法連線下載本地 OCR 引擎（離線狀態）'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  // 清除 OCR 在中文字之間產生的多餘空白（保留英文單字間的單一空白）
  function compactCjkSpaces(str) {
    let s = String(str || '')
      .replace(/[｜|~_^•·—`'"「」【】]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    let prev;
    do {
      prev = s;
      // 中文字與中文字、全形標點之間去除空白
      s = s.replace(
        /([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])\s+([\u4e00-\u9fff\u3000-\u303f\uff00-\uffef])/g,
        '$1$2'
      );
    } while (s !== prev);

    // 中文字與英文字母/數字之間的零碎單空白也整理乾淨（例如「御飯糰 鮪魚」已合併，「原萃 580ml」維持簡潔）
    s = s.replace(/([\u4e00-\u9fff])\s+(\d+(?:ml|g|kg|l|入|包|抽|oz|cc))/gi, '$1$2');
    s = s.replace(/\s{2,}/g, ' ').trim();
    return s;
  }

  // 從品名尾端抽離被黏進去的數量（例如「滷肉飯 1」、「御飯糰 x2」、「珍奶 *1」、「茶葉蛋 2顆」）
  function extractItemAndQty(rawName, existingQty) {
    let qty = existingQty && existingQty >= 1 ? existingQty : 1;
    let name = String(rawName || '')
      .replace(/^[\d.)、\-\s*#]+/, '')
      .trim();

    // 1. 先抓明確乘號形式（x2、*1、×3、X 2）
    const mulMatch = name.match(/[\s]*[xX×*]\s*(\d{1,2})\s*$/);
    if (mulMatch) {
      const q = parseInt(mulMatch[1], 10);
      if (q >= 1 && q <= 99) {
        qty = q;
        name = name.slice(0, mulMatch.index).trim();
      }
    }

    // 2. 再抓尾端「空白 + 數量(+量詞)」形式（例如「原萃綠茶 1」、「大杯拿鐵 2杯」、「滷肉飯 1碗」）
    const unitQtyMatch = name.match(/\s+(\d{1,2})\s*(個|份|杯|碗|瓶|罐|盒|支|條|顆|件|張|組|盤|客|串)?\s*$/);
    if (unitQtyMatch) {
      const q = parseInt(unitQtyMatch[1], 10);
      if (q >= 1 && q <= 30) {
        qty = q;
        name = name.slice(0, unitQtyMatch.index).trim();
      }
    }

    // 3. 若尾端緊貼獨立數量 1（如 OCR 少打空格「滷肉飯1」、「御飯糰1」，排除「50嵐」「7-11」「3C」）
    const stuckOneMatch = name.match(/^([\u4e00-\u9fff]{2,})([1-9])\s*$/);
    if (stuckOneMatch && !/^[0-9]/.test(stuckOneMatch[1])) {
      qty = parseInt(stuckOneMatch[2], 10);
      name = stuckOneMatch[1].trim();
    }

    name = compactCjkSpaces(name)
      .replace(/[xX×*]+$/, '')
      .replace(/[\-\s]+$/, '')
      .trim();

    return {
      item: name.slice(0, 28),
      qty: Math.max(1, qty)
    };
  }

  function guessCategoryFromName(name) {
    const lower = compactCjkSpaces(name).toLowerCase();
    for (const cat of C.CATEGORIES) {
      if (cat.id === '收入' || cat.id === '其他') continue;
      for (const kw of cat.keywords) {
        if (lower.includes(kw.toLowerCase())) return cat.id;
      }
    }
    return '飲食';
  }

  // 解析台灣電子發票／超商收據／餐飲帳單 OCR 文字
  function parseReceiptOcrText(rawText) {
    const rawLines = String(rawText || '')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((l) => l.replace(/[｜|]/g, ' ').replace(/\s+/g, ' ').trim())
      .filter((l) => l.length > 0);

    // 保留每一行整理過的文字（中文不再有多餘空格）
    const cleanLines = rawLines.map((l) => compactCjkSpaces(l));

    const todayStr = Store.formatDateISO(Store.getEffectiveNow());
    let detectedDate = todayStr;
    let merchant = '';
    let detectedTotal = 0;

    // 1. 偵測日期（西元 YYYY-MM-DD / YYYY/MM/DD 或民國 115年12月15日 / 115-12-15）
    const fullText = cleanLines.join('\n');
    const adMatch = fullText.match(/(20\d{2})\s*[-/年.]\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})/);
    const rocMatch = fullText.match(/(1\d{2})\s*[-/年.]\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})/);
    if (adMatch) {
      detectedDate = `${adMatch[1]}-${String(adMatch[2]).padStart(2, '0')}-${String(adMatch[3]).padStart(2, '0')}`;
    } else if (rocMatch) {
      const yr = parseInt(rocMatch[1], 10) + 1911;
      detectedDate = `${yr}-${String(rocMatch[2]).padStart(2, '0')}-${String(rocMatch[3]).padStart(2, '0')}`;
    }

    // 2. 偵測商家名稱
    const brandPatterns = [
      { re: /7-?eleven|統一超商|7-?11/i, name: '7-ELEVEN 統一超商' },
      { re: /全家|family\s*mart/i, name: '全家便利商店' },
      { re: /萊爾富|hi-?life/i, name: '萊爾富' },
      { re: /全聯|px\s*mart/i, name: '全聯福利中心' },
      { re: /家樂福|carrefour/i, name: '家樂福' },
      { re: /好市多|costco/i, name: 'Costco 好市多' },
      { re: /屈臣氏|watsons/i, name: '屈臣氏' },
      { re: /康是美|cosmed/i, name: '康是美' },
      { re: /寶雅|poya/i, name: '寶雅 POYA' },
      { re: /麥當勞|mcdonald/i, name: '麥當勞' },
      { re: /摩斯|mos\s*burger/i, name: '摩斯漢堡' },
      { re: /星巴克|starbucks/i, name: '星巴克' },
      { re: /五十嵐|50嵐/i, name: '50嵐' },
      { re: /迷客夏|milksha/i, name: '迷客夏' }
    ];
    for (const bp of brandPatterns) {
      if (bp.re.test(fullText)) {
        merchant = bp.name;
        break;
      }
    }
    if (!merchant) {
      for (const l of cleanLines.slice(0, 6)) {
        if (
          l.length >= 2 &&
          l.length <= 24 &&
          !/電子發票|證明聯|交易明細|銷貨明細|統編|隨機碼|^\d+[-/]\d+/.test(l)
        ) {
          merchant = l;
          break;
        }
      }
    }
    if (!merchant) merchant = '收據／發票辨識結果';

    // 3. 解析品項、數量與金額
    const noiseRe =
      /(電子發票|證明聯|交易明細|銷貨明細|統一編號|統編|隨機碼|發票號碼|賣方|買方|銷售額|應稅|免稅|稅額|總計|合計|小計|應付|實付|現金|找零|刷卡|信用卡|授權碼|卡號|載具|條碼|手機條碼|地址|電話|TEL|FAX|門市|店號|機台|序號|收銀|時間|日期|謝謝惠顧|歡迎光臨|共\s*\d+\s*項|頁次|發票|退換貨|會員|點數|折抵|折扣|優惠|品名|單價|數量|金額)/i;
    const totalRe = /(總計|合計|應付|實付|總金額|TOTAL|消費金額|共計)/i;

    const items = [];
    let pendingName = null;

    for (let i = 0; i < rawLines.length; i++) {
      // 用整理好中文空白的行來做解析，但保留空白分隔品名、數量、價格
      const line = compactCjkSpaces(rawLines[i]);

      if (totalRe.test(line)) {
        const tm = line.match(/(?:NT\$?|\$)?\s*([\d,]{1,7})\s*(?:元|TX)?$/i);
        if (tm) {
          const val = parseInt(tm[1].replace(/,/g, ''), 10);
          if (val > 0 && val < 500000) detectedTotal = val;
        }
        pendingName = null;
        continue;
      }

      if (noiseRe.test(line)) {
        pendingName = null;
        continue;
      }

      if (/^[A-Z]{2}[-\s]?\d{8}$/i.test(line) || /^\d{6,}$/.test(line.replace(/\s+/g, ''))) {
        continue;
      }

      // 情況 B（優先檢查）：兩行式熱感紙明細（上一行是品名，這一行是純數量與金額：「1 x 55  55TX」、「2 * 39 78」、「1  55」）
      if (pendingName) {
        const twoLineQtyPrice = line.match(
          /^(?:(\d{1,2})\s*[xX×*]\s*(?:NT\$?|\$)?[\d,]+\s+|(?:NT\$?|\$)?[\d,]+\s*[xX×*]\s*(\d{1,2})\s+|(\d{1,2})\s+)?(?:NT\$?|\$)?\s*([\d,]{1,6})\s*(?:TX|元|\*)?$/i
        );
        if (twoLineQtyPrice) {
          const detectedQ = parseInt(twoLineQtyPrice[1] || twoLineQtyPrice[2] || twoLineQtyPrice[3] || '1', 10);
          const amt = parseInt(twoLineQtyPrice[4].replace(/,/g, ''), 10);
          const parsedName = extractItemAndQty(pendingName, detectedQ);
          if (parsedName.item && amt > 0 && amt <= 100000) {
            items.push({
              item: parsedName.item,
              qty: parsedName.qty,
              category: guessCategoryFromName(parsedName.item),
              amount: amt,
              checked: true
            });
            pendingName = null;
            continue;
          }
        }
      }

      // 情況 A1：單行含「品名 + 單價 x 數量 + 總價」（例：「拿鐵 55 x 2 110」、「御飯糰 39*1 39TX」）
      const unitMulTotalMatch = line.match(
        /^(.+?)\s+(?:NT\$?|\$)?\d+\s*[xX×*]\s*(\d{1,2})\s+(?:NT\$?|\$)?\s*([\d,]{1,6})\s*(?:TX|元|塊|\*)?$/i
      );
      if (unitMulTotalMatch) {
        const parsedName = extractItemAndQty(unitMulTotalMatch[1], parseInt(unitMulTotalMatch[2], 10));
        const amt = parseInt(unitMulTotalMatch[3].replace(/,/g, ''), 10);
        if (parsedName.item && /[\u4e00-\u9fa5A-Za-z]/.test(parsedName.item) && amt > 0 && amt <= 100000 && !noiseRe.test(parsedName.item)) {
          items.push({
            item: parsedName.item,
            qty: parsedName.qty,
            category: guessCategoryFromName(parsedName.item),
            amount: amt,
            checked: true
          });
          pendingName = null;
          continue;
        }
      }

      // 情況 A2：單行含「品名 + 數量 + 金額」（例：「滷肉飯 1 40」、「原萃綠茶 x2 50」、「珍珠奶茶 1杯 $65TX」）
      const nameQtyPriceMatch = line.match(
        /^(.+?)\s+(?:[xX×*]\s*)?(\d{1,2})(?:個|份|杯|碗|瓶|罐|盒|支|條|顆)?\s+(?:NT\$?|NTD|\$)?\s*([\d,]{1,6})\s*(?:TX|元|塊|\*)?$/i
      );
      if (nameQtyPriceMatch) {
        const q = parseInt(nameQtyPriceMatch[2], 10);
        const amt = parseInt(nameQtyPriceMatch[3].replace(/,/g, ''), 10);
        const parsedName = extractItemAndQty(nameQtyPriceMatch[1], q);
        if (parsedName.item && /[\u4e00-\u9fa5A-Za-z]/.test(parsedName.item) && !/^[xX×*\d\s]+$/.test(parsedName.item) && amt > 0 && amt <= 100000 && !noiseRe.test(parsedName.item)) {
          items.push({
            item: parsedName.item,
            qty: parsedName.qty,
            category: guessCategoryFromName(parsedName.item),
            amount: amt,
            checked: true
          });
          pendingName = null;
          continue;
        }
      }

      // 情況 A3：單行含「品名 + 金額」（同時檢查品名尾端是否黏著數量 1）
      const singleLineMatch = line.match(
        /^(.+?)\s+(?:NT\$?|NTD|\$)?\s*([\d,]{1,6})\s*(?:TX|元|塊|\*)?$/i
      );
      if (singleLineMatch) {
        const parsedName = extractItemAndQty(singleLineMatch[1], 1);
        const amt = parseInt(singleLineMatch[2].replace(/,/g, ''), 10);
        if (
          parsedName.item.length >= 1 &&
          /[\u4e00-\u9fa5A-Za-z]/.test(parsedName.item) &&
          !/^[xX×*\d\s]+$/.test(parsedName.item) &&
          amt > 0 &&
          amt <= 100000 &&
          !noiseRe.test(parsedName.item)
        ) {
          items.push({
            item: parsedName.item,
            qty: parsedName.qty,
            category: guessCategoryFromName(parsedName.item),
            amount: amt,
            checked: true
          });
          pendingName = null;
          continue;
        }
      }

      // 否則若這行含中英文品名，暫存給下一行配對
      if (/[\u4e00-\u9fa5A-Za-z]{2,}/.test(line) && line.length <= 28) {
        pendingName = line;
      } else {
        pendingName = null;
      }
    }

    if (items.length === 0 && detectedTotal > 0) {
      items.push({
        item: `${merchant} 消費`,
        qty: 1,
        category: guessCategoryFromName(merchant),
        amount: detectedTotal,
        checked: true
      });
    }

    return {
      merchant,
      date: detectedDate,
      items,
      rawText: cleanLines.join('\n')
    };
  }

  async function analyzeUploadedFile(file, onProgress) {
    const report = (pct, msg) => {
      if (typeof onProgress === 'function') onProgress(pct, msg);
    };

    report(10, '正在讀取圖片...');
    const dataUrl = await fileToDataUrl(file);
    const mimeType = file.type || 'image/jpeg';
    const base64 = dataUrl.split(',')[1] || '';

    const state = Store.getState();
    const hasGeminiKey = Boolean(state.settings.geminiApiKey && state.settings.geminiApiKey.trim());
    const useGemini = state.settings.aiMode === 'gemini' && hasGeminiKey;

    if (useGemini) {
      try {
        report(35, '✨ 正在透過 Gemini Vision 辨識收據與明細...');
        const res = await Gemini.parseReceiptImageWithGemini(base64, mimeType);
        if (res && Array.isArray(res.items) && res.items.length > 0) {
          report(100, '辨識完成');
          return {
            source: 'gemini',
            imageDataUrl: dataUrl,
            merchant: compactCjkSpaces(res.merchant || '發票／收據辨識'),
            date: res.date || Store.formatDateISO(Store.getEffectiveNow()),
            items: res.items.map((it) => {
              const cleaned = extractItemAndQty(it.item || '消費品項', Number(it.qty) || 1);
              return {
                item: cleaned.item || '消費品項',
                qty: cleaned.qty,
                category: C.CATEGORIES.some((c) => c.id === it.category)
                  ? it.category
                  : guessCategoryFromName(cleaned.item),
                amount: Math.round(Number(it.amount) || 0),
                checked: true
              };
            }),
            rawText: '',
            notice: null
          };
        }
      } catch (err) {
        report(40, 'Gemini Vision 暫時無法連線，改用本地 OCR 辨識...');
      }
    }

    try {
      report(20, '正在強化發票圖片對比度與字跡...');
      const processedUrl = await preprocessReceiptImage(dataUrl);

      report(30, '正在載入本地繁體中文 OCR 引擎...');
      const Tesseract = await loadTesseractScript();

      const worker = await Tesseract.createWorker('chi_tra+eng', 1, {
        logger: (m) => {
          if (m && m.status) {
            const p = typeof m.progress === 'number' ? Math.round(35 + m.progress * 60) : 55;
            const statusMap = {
              'loading tesseract core': '載入 OCR 核心中...',
              'initializing tesseract': '初始化 OCR 中...',
              'loading language traineddata': '下載繁體中文辨識模型中...',
              'initializing api': '準備文字辨識中...',
              'recognizing text': '正在讀取圖片上的品項、數量與金額...'
            };
            report(p, statusMap[m.status] || `辨識處理中...`);
          }
        }
      });

      const ocrResult = await worker.recognize(processedUrl);
      await worker.terminate();

      report(98, '正在清理中文字空白並拆解品項與數量...');
      const rawText = (ocrResult && ocrResult.data && ocrResult.data.text) || '';
      const parsed = parseReceiptOcrText(rawText);

      report(100, '辨識完成');
      return {
        source: 'ocr',
        imageDataUrl: dataUrl,
        merchant: parsed.merchant,
        date: parsed.date,
        items: parsed.items,
        rawText: parsed.rawText,
        notice:
          parsed.items.length === 0
            ? '本地 OCR 未抓到明確「品名＋金額」格式（可展開下方原文參考）；請點「＋ 補加一筆品項」輸入，或於「⚙️ AI 設定」填入 Gemini API Key 啟用超高準確度 Vision 辨識。'
            : '已自動清理中文字空白並將「數量」獨立拆出！若有模糊錯字請直接在下方微調，之後對話關鍵字搜尋會更精準（設定 Gemini API Key 可再大幅提升讀圖準確率）。'
      };
    } catch (err) {
      report(100, '離線狀態無法執行自動 OCR');
      return {
        source: 'manual',
        imageDataUrl: dataUrl,
        merchant: '手動核對收據',
        date: Store.formatDateISO(Store.getEffectiveNow()),
        items: [],
        rawText: '',
        notice: `⚠️ ${err.message || '目前無法執行自動 OCR'}。請對照圖片手動補加品項，或連網／填入 Gemini API Key。`
      };
    }
  }

  global.JBZ_RECEIPT = {
    analyzeUploadedFile,
    parseReceiptOcrText,
    compactCjkSpaces,
    extractItemAndQty
  };
})(window);
