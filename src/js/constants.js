/* ==========================================================================
   記不註 (JiBuZhu) — 常數、分類、匯率、餐別時段、人設與展示範本
   ========================================================================== */
(function (global) {
  'use strict';

  const CATEGORIES = [
    { id: '飲食', icon: '飲食', color: '#9c7b63', keywords: ['吃', '喝', '飯', '麵', '餐', '便當', '滷肉飯', '麥當勞', '漢堡', '火鍋', '燒烤', '拉麵', '壽司', '咖哩', '牛排', '蛋餅', '吐司', '三明治', '麵包', '水餃', '鹽酥雞', '雞排', '珍奶', '奶茶', '咖啡', '星巴克', '拿鐵', '手搖', '飲料', '五十嵐', '迷客夏', '麻古', '清心', '甜點', '蛋糕', '宵夜', '消夜', '早餐', '午餐', '晚餐', '下午茶', '外送', 'ubereats', 'foodpanda', '水果', '豆花', '小吃'] },
    { id: '交通', icon: '交通', color: '#6b7f93', keywords: ['計程車', 'uber', '高鐵', '台鐵', '火車', '捷運', '公車', '客運', '油錢', '加油', '停車', '過路費', '機票', '悠遊卡', '一卡通', '租車', '腳踏車', 'youbike', '機車', '搭車', '車資', '車票'] },
    { id: '日用品', icon: '日用品', color: '#b59d84', keywords: ['衛生紙', '牙膏', '洗髮', '沐浴', '洗衣', '清潔', '日用品', '生活用品', '垃圾袋', '電池', '文具', '毛巾', '口罩'] },
    { id: '治裝費', icon: '治裝費', color: '#b88b8d', keywords: ['衣服', '褲子', '外套', '鞋子', '球鞋', '洋裝', '裙子', '帽子', '包包', 'uniqlo', 'zara', 'net', '飾品', '襪子', '內衣', '治裝'] },
    { id: '娛樂', icon: '娛樂', color: '#c4966e', keywords: ['電影', '唱歌', 'ktv', '遊戲', 'steam', 'switch', '演唱會', '展覽', '旅遊', '門票', '桌遊', '酒吧', '夜店', '漫畫', '書', '課金', '氪金', '儲值', '抽卡', '月卡', '通行證', '禮包', '造型', '點數', '原神', '星鐵', '傳說對決', '絕區零', '鳴潮', '戀與深空', '神魔之塔', '楓之谷', '英雄聯盟', '特戰英豪', '第五人格', '世界計畫', '蔚藍檔案', '明日方舟'] },
    { id: '訂閱', icon: '訂閱', color: '#8f819e', keywords: ['netflix', 'youtube', 'spotify', 'disney+', 'disney', 'icloud', 'chatgpt', 'openai', '會員', '訂閱', '月費', '年費', 'apple music', 'kkbox', 'xbox', 'ps plus', '健身房'] },
    { id: '帳單', icon: '帳單', color: '#b8766d', keywords: ['房租', '水費', '電費', '瓦斯', '網路費', '電話費', '手機費', '健保', '勞保', '保險', '稅', '管理費', '學費', '卡費'] },
    { id: '醫療', icon: '醫療', color: '#789499', keywords: ['看醫生', '掛號', '藥', '診所', '醫院', '牙醫', '中醫', '維他命', '保健', '體檢'] },
    { id: '零食飲料', icon: '零食飲料', color: '#cfa882', keywords: ['零食', '餅乾', '洋芋片', '巧克力', '糖果', '冰', '冰淇淋', '布丁'] },
    { id: '三餐食材', icon: '三餐食材', color: '#a89680', keywords: ['食材', '青菜', '肉', '蛋', '牛奶', '水果', '生鮮', '菜市場', '買菜'] },
    { id: '學習', icon: '學習', color: '#7a879e', keywords: ['課本', '講義', '影印', '線上課程', '補習', '考試', '報名費', '書本'] },
    { id: '收入', icon: '收入', color: '#7d6e63', keywords: ['薪水', '打工', '獎學金', '零用錢', '家教', '獎金', '紅包', '股息', '入帳', '賺了'] },
    { id: '其他', icon: '其他', color: '#9c958e', keywords: ['罰單', '違規', '紅包', '捐款', '雜項', '待確認'] }
  ];

  // PDF 第 4 頁時間分類規則
  const MEAL_TIME_SLOTS = [
    { id: '早餐', startHour: 5, endHour: 10, icon: '🌅', overnight: false, label: '05:00 - 10:59 早餐' },
    { id: '午餐', startHour: 11, endHour: 13, icon: '☀️', overnight: false, label: '11:00 - 13:59 午餐' },
    { id: '下午茶', startHour: 14, endHour: 16, icon: '🫖', overnight: false, label: '14:00 - 16:59 下午茶' },
    { id: '晚餐', startHour: 17, endHour: 20, icon: '🌙', overnight: false, label: '17:00 - 20:59 晚餐' },
    { id: '消夜', startHour: 21, endHour: 4, icon: '🦉', overnight: true, label: '21:00 - 04:59 消夜（跨日計算）' }
  ];

  // 匯率表（以台幣 TWD 計價，對齊 PDF 第 5 頁 4300 日幣 * 0.22 = 946 元）
  const FX_RATES = {
    JPY: { name: '日幣', flag: '🇯🇵', rate: 0.22, aliases: ['日幣', '日圓', '日元', '円', 'jpy'] },
    USD: { name: '美金', flag: '🇺🇸', rate: 32.5, aliases: ['美金', '美元', 'usd', '美刀'] },
    KRW: { name: '韓元', flag: '🇰🇷', rate: 0.023, aliases: ['韓元', '韓幣', 'krw'] },
    EUR: { name: '歐元', flag: '🇪🇺', rate: 34.8, aliases: ['歐元', 'eur'] },
    HKD: { name: '港幣', flag: '🇭🇰', rate: 4.18, aliases: ['港幣', '港元', 'hkd'] },
    CNY: { name: '人民幣', flag: '🇨🇳', rate: 4.48, aliases: ['人民幣', 'rmb', 'cny'] },
    GBP: { name: '英鎊', flag: '🇬🇧', rate: 41.2, aliases: ['英鎊', 'gbp'] },
    THB: { name: '泰銖', flag: '🇹🇭', rate: 0.94, aliases: ['泰銖', 'thb'] }
  };

  // 模糊消費自動選項追問規則（對齊 PDF 第 5、6 頁，搭配簡約線性 Icon）
  const AMBIGUOUS_RULES = [
    {
      pattern: /全聯|家樂福|好市多|costco|大潤發|愛買|美廉社|超市/i,
      defaultCategory: '日用品',
      prompt: (item, amount) => `這筆在「${item}」消費的 ${amount} 元，主要買了哪種類型的東西呢？`,
      options: [
        { label: '三餐食材', iconKey: 'cat_grocery', action: 'setCategory', category: '三餐食材' },
        { label: '生活日用品', iconKey: 'cat_daily', action: 'setCategory', category: '日用品' },
        { label: '零食飲料', iconKey: 'cat_snack', action: 'setCategory', category: '零食飲料' },
        { label: '拆分記帳', iconKey: 'split', action: 'openSplit' }
      ]
    },
    {
      pattern: /罰單|違規|紅單|拖吊/i,
      defaultCategory: '其他',
      prompt: (item, amount) => `這筆 ${amount} 元（${item}）要歸類在「其他」、「帳單」還是「交通」呢？`,
      options: [
        { label: '歸類在其他', iconKey: 'cat_other', action: 'setCategory', category: '其他' },
        { label: '歸類在帳單', iconKey: 'cat_bill', action: 'setCategory', category: '帳單' },
        { label: '歸類在交通', iconKey: 'cat_transport', action: 'setCategory', category: '交通' }
      ]
    },
    {
      pattern: /7-?11|全家|萊爾富|ok超商|超商|便利商店|寶雅|屈臣氏|康是美|蝦皮|momo|pchome/i,
      defaultCategory: '其他',
      prompt: (item, amount) => `這筆在「${item}」的 ${amount} 元消費，要歸類在哪一類呢？也可以直接拆成多筆喔！`,
      options: [
        { label: '飲食', iconKey: 'cat_food', action: 'setCategory', category: '飲食' },
        { label: '日用品', iconKey: 'cat_daily', action: 'setCategory', category: '日用品' },
        { label: '零食飲料', iconKey: 'cat_snack', action: 'setCategory', category: '零食飲料' },
        { label: '治裝/美妝', iconKey: 'cat_clothing', action: 'setCategory', category: '治裝費' },
        { label: '拆分記帳', iconKey: 'split', action: 'openSplit' }
      ]
    }
  ];

  // 週期性訂閱服務清單（對齊 PDF 第 6 頁）
  const SUBSCRIPTION_CATALOG = [
    { keyword: /netflix/i, name: 'Netflix 訂閱', cycle: '每月' },
    { keyword: /youtube(\s*(premium|會員))?/i, name: 'YouTube 會員', cycle: '每月' },
    { keyword: /spotify/i, name: 'Spotify 會員', cycle: '每月' },
    { keyword: /disney\+?/i, name: 'Disney+ 訂閱', cycle: '每月' },
    { keyword: /icloud/i, name: 'iCloud 雲端空間', cycle: '每月' },
    { keyword: /chatgpt|openai|claude/i, name: 'AI 訂閱方案', cycle: '每月' },
    { keyword: /kkbox|apple\s*music/i, name: '音樂串流訂閱', cycle: '每月' },
    { keyword: /健身房|world\s*gym|健身工廠/i, name: '健身房月費', cycle: '每月' },
    { keyword: /房租|租金/i, name: '房租固定支出', cycle: '每月' },
    { keyword: /電話費|手機費|網路費|中華電信|遠傳|台灣大哥大/i, name: '電信／網路月租', cycle: '每月' }
  ];

  // AI 人設設定（加分功能 E）
  const PERSONAS = {
    gentle: {
      id: 'gentle',
      name: '溫柔管家',
      emoji: '🌿',
      greeting: '嗨！我是你的記帳小助手「記不註」🌿 像跟朋友聊天一樣告訴我你花了什麼，剩下的分類、匯率、提醒都交給我吧！',
      recordedPrefix: '已為你記好囉！',
      budgetWarn: (pct, left) => `🌿 貼心提醒：本月預算已使用 ${pct}%，剩下 NT$${left.toLocaleString()}，接下來我們一起溫柔守住荷包吧！`,
      budgetOver: (over) => `🌿 本月預算已經超出 NT$${over.toLocaleString()} 囉～沒關係，我們檢視一下報表，下週一起慢慢調整節奏！`,
      drinkAlert: (cnt) => `🧋 溫柔小提醒：這週已經喝了 ${cnt} 杯飲料囉，偶爾換杯無糖茶或白開水，省錢又顧健康！`,
      nightAlert: (cnt) => `🦉 最近已經記錄 ${cnt} 次消夜了呢，辛苦了～記得早點休息，別讓荷包和胃太累喔！`,
      highSpend: (amt) => `✨ 這筆 NT$${amt.toLocaleString()} 屬於較大額消費，記得確認一下是不是真的需要的投資喔！`
    },
    sarcastic: {
      id: 'sarcastic',
      name: '毒舌損友',
      emoji: '😏',
      greeting: 'yo！又花錢了齁？😏 我是「記不註」，快從實招來今天又敗了什麼，我幫你記下來順便監督你！',
      recordedPrefix: '收到！帳本又多一筆罪證：',
      budgetWarn: (pct, left) => `😏 喂喂喂！預算已經燒掉 ${pct}% 了，只剩 NT$${left.toLocaleString()}，月底不想吃土就收斂一點喔！`,
      budgetOver: (over) => `🚨 恭喜突破本月預算 NT$${over.toLocaleString()}！你的錢包正在角落默默流淚，要不要先看看報表冷靜一下？`,
      drinkAlert: (cnt) => `🧋 這是本週第 ${cnt} 杯飲料了欸，你血管裡流的是全糖珍奶嗎？再喝下去飲料店都要頒 VIP 給你了！`,
      nightAlert: (cnt) => `🦉 第 ${cnt} 次吃消夜！半夜不睡覺一直點吃的，錢包變瘦人變胖，這買賣不划算吧？`,
      highSpend: (amt) => `💸 哇賽一次噴 NT$${amt.toLocaleString()}！希望這東西帶給你的快樂能撐超過三天！`
    },
    rational: {
      id: 'rational',
      name: '理性分析師',
      emoji: '📊',
      greeting: '您好，我是「記不註」智慧財務助手 📊。請以自然語言輸入收支、外幣、分帳或查詢指令，系統將即時結構化入帳並追蹤預算指標。',
      recordedPrefix: '已完成結構化入帳：',
      budgetWarn: (pct, left) => `📊 預算預警：本月累計支出達預算 ${pct}%，可用餘額 NT$${left.toLocaleString()}，建議控管非必要彈性支出。`,
      budgetOver: (over) => `📊 超支警示：本月支出已超過預算上限 NT$${over.toLocaleString()}，建議開啟「帳本報表」檢視前三大支出項目。`,
      drinkAlert: (cnt) => `📊 消費頻率洞察：本週飲料類消費已累計 ${cnt} 次，屬高頻小額漏財項目，建議設定每週杯數上限。`,
      nightAlert: (cnt) => `📊 時段消費分析：近期夜間消夜時段（21:00–04:59）已累計 ${cnt} 筆消費，建議評估作息與飲食開銷。`,
      highSpend: (amt) => `📊 大額交易註記：單筆金額達 NT$${amt.toLocaleString()}，已納入本月高占比項目追蹤。`
    }
  };

  // 常見遊戲／專項名稱別名表（自動歸納到專屬主題標籤，免手動加 #）
  const KNOWN_GAME_TAGS = [
    { tag: '原神', aliases: ['原神', 'genshin'] },
    { tag: '崩壞：星穹鐵道', aliases: ['崩壞星穹鐵道', '崩壞：星穹鐵道', '星穹鐵道', '星鐵', '崩鐵'] },
    { tag: '傳說對決', aliases: ['傳說對決', '傳說'] },
    { tag: '絕區零', aliases: ['絕區零', 'zzz'] },
    { tag: '鳴潮', aliases: ['鳴潮'] },
    { tag: '戀與深空', aliases: ['戀與深空'] },
    { tag: '世界計畫', aliases: ['世界計畫', '世界計劃', 'pjsk', '烤'] },
    { tag: '蔚藍檔案', aliases: ['蔚藍檔案', '檔案'] },
    { tag: 'FGO', aliases: ['fgo', '命運冠位指定'] },
    { tag: '楓之谷', aliases: ['楓之谷', '新楓之谷'] },
    { tag: '英雄聯盟', aliases: ['英雄聯盟', 'lol'] },
    { tag: '特戰英豪', aliases: ['特戰英豪', 'valorant', '瓦羅蘭'] },
    { tag: '第五人格', aliases: ['第五人格'] },
    { tag: '神魔之塔', aliases: ['神魔之塔', '神魔'] },
    { tag: '明日方舟', aliases: ['明日方舟', '方舟'] },
    { tag: '寶可夢', aliases: ['寶可夢', 'pokemon', 'pokemongo'] },
    { tag: 'Minecraft', aliases: ['minecraft', '麥塊', '當個創世神'] },
    { tag: '王者榮耀', aliases: ['王者榮耀'] },
    { tag: '光遇', aliases: ['光遇'] },
    { tag: '重返未來1999', aliases: ['重返未來', '1999'] }
  ];

  // 展示試玩情境清單（完整涵蓋 PDF 所有情境 + 六大加分功能，於「展示試玩區」沙盒呈現）
  const DEMO_PROMPTS = [
    { label: '基礎＋時間自動分類', iconKey: 'cat_food', desc: '依當下或模擬時間自動判斷早餐／午餐／下午茶／晚餐／跨日消夜', text: '吃滷肉飯 40 元' },
    { label: '主題標籤自動追蹤', iconKey: 'tag', desc: '可用 #標籤 或先於主題標籤新增關鍵字（如追星、夜幕之下），記帳自動歸類', text: '買手燈周邊 950 元 #追星' },
    { label: '統整單一主題累積花費', iconKey: 'ledger', desc: '直接查詢某個主題標籤（追星、遊戲、旅遊等）累積花了多少錢與明細', text: '我在追星上總共花了多少錢？' },
    { label: '模糊消費追問＋拆帳', iconKey: 'cat_grocery', desc: '複合賣場消費自動跳出快捷追問與拆分記帳按鈕', text: '去全聯買了 1200 塊' },
    { label: '昨天退貨扣額度', iconKey: 'cat_clothing', desc: '自動比對歷史帳目執行退貨並扣回對應分類額度', text: '昨天買的衣服 1200 元退貨了' },
    { label: '日本外幣匯率換算', iconKey: 'globe', desc: '自動依匯率折算台幣並追問刷卡／現金／報帳', text: '在日本搭計程車花了 4300 日幣' },
    { label: '週期性訂閱偵測', iconKey: 'subs', desc: '自動辨識固定月費並詢問是否建立每月自動記帳提醒', text: 'Netflix 扣款 390 元' },
    { label: '自然語言查哪天吃多少', iconKey: 'clock', desc: '支援「甚麼時候 / 哪一天」等繁中口語直接回報日期與金額', text: '我甚麼時候吃招牌排骨便當' },
    { label: '一句話同時記多筆', iconKey: 'sandbox', desc: '單句含多筆花費一次拆解並各自對應正確餐別與分類', text: '今天早餐蛋餅45、午餐便當115、下午買珍奶65' },
    { label: 'AA 代墊自動拆帳', iconKey: 'users', desc: '自動計算個人份額入帳並為朋友建立待收代墊清單', text: '剛幫大家先付火鍋 2400 元，4個人平分，小明小美阿傑' }
  ];

  // 時間模擬選項（用於展示 PDF 第 4 頁的跨日消夜與各餐別自動分類）
  const SIMULATED_TIMES = [
    { id: 'real', label: '系統即時時間', hour: null, minute: null },
    { id: '08:30', label: '模擬 08:30 (早餐)', hour: 8, minute: 30 },
    { id: '12:30', label: '模擬 12:30 (午餐)', hour: 12, minute: 30 },
    { id: '15:15', label: '模擬 15:15 (下午茶)', hour: 15, minute: 15 },
    { id: '18:30', label: '模擬 18:30 (晚餐)', hour: 18, minute: 30 },
    { id: '23:10', label: '模擬 23:10 (消夜)', hour: 23, minute: 10 },
    { id: '01:30', label: '模擬 01:30 (跨日消夜)', hour: 1, minute: 30 }
  ];

  const PAYMENT_METHODS = ['現金', '刷卡', '行動支付', '轉帳', '專案報帳'];

  function getCategoryInfo(categoryName) {
    return CATEGORIES.find((c) => c.id === categoryName) || CATEGORIES[CATEGORIES.length - 1];
  }

  function getMealSlotByHour(hour) {
    if (hour >= 5 && hour <= 10) return MEAL_TIME_SLOTS[0];
    if (hour >= 11 && hour <= 13) return MEAL_TIME_SLOTS[1];
    if (hour >= 14 && hour <= 16) return MEAL_TIME_SLOTS[2];
    if (hour >= 17 && hour <= 20) return MEAL_TIME_SLOTS[3];
    return MEAL_TIME_SLOTS[4];
  }

  global.JBZ_CONSTANTS = {
    CATEGORIES,
    MEAL_TIME_SLOTS,
    FX_RATES,
    AMBIGUOUS_RULES,
    SUBSCRIPTION_CATALOG,
    KNOWN_GAME_TAGS,
    PERSONAS,
    DEMO_PROMPTS,
    SIMULATED_TIMES,
    PAYMENT_METHODS,
    getCategoryInfo,
    getMealSlotByHour
  };
})(window);
