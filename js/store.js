// store.js · Stage 6 r19 (IndexedDB + Light/Dark Theme + HK/MO Terminology)
(function () {
  'use strict';

  const STORAGE_KEY = 'wealth_pwa_state_v19';
  const APP_VERSION = 'Stage 6 r19';
  const SCHEMA_VERSION = '1.9';

  const CURRENCIES = [
    { code: 'MOP', symbol: 'MOP$', name: '澳門元', rateToBase: 1.0 },
    { code: 'HKD', symbol: 'HK$', name: '港元', rateToBase: 1.03 },
    { code: 'USD', symbol: 'US$', name: '美元', rateToBase: 8.03 },
    { code: 'CNY', symbol: '¥', name: '人民幣', rateToBase: 1.11 },
    { code: 'TWD', symbol: 'NT$', name: '新台幣', rateToBase: 0.25 },
    { code: 'JPY', symbol: 'JP¥', name: '日圓', rateToBase: 0.053 }
  ];

  const CARD_THEMES = [
    {
      id: 'sapphire', name: '蔚藍晴海',
      bg: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 54%, #1E3A8A 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(191,219,254,0.42) 0%, rgba(96,165,250,0.14) 38%, transparent 70%)',
      accent: '#93C5FD'
    },
    {
      id: 'teal', name: '湖水青碧',
      bg: 'linear-gradient(135deg, #14B8A6 0%, #0D9488 52%, #0F766E 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(153,246,228,0.42) 0%, rgba(45,212,191,0.14) 38%, transparent 70%)',
      accent: '#5EEAD4'
    },
    {
      id: 'emerald', name: '極光翡翠',
      bg: 'linear-gradient(135deg, #10B981 0%, #059669 54%, #047857 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(167,243,208,0.40) 0%, rgba(52,211,153,0.14) 38%, transparent 70%)',
      accent: '#6EE7B7'
    },
    {
      id: 'sky', name: '晴空冰藍',
      bg: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 54%, #0369A1 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(224,242,254,0.44) 0%, rgba(56,189,248,0.15) 38%, transparent 70%)',
      accent: '#BAE6FD'
    },
    {
      id: 'crimson', name: '紅寶玫紅',
      bg: 'linear-gradient(135deg, #F43F5E 0%, #E11D48 54%, #9F1239 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(254,205,211,0.40) 0%, rgba(251,113,133,0.14) 38%, transparent 70%)',
      accent: '#FDA4AF'
    },
    {
      id: 'amber', name: '香檳暖金',
      bg: 'linear-gradient(135deg, #F59E0B 0%, #D97706 54%, #92400E 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(254,243,199,0.44) 0%, rgba(251,191,36,0.15) 38%, transparent 70%)',
      accent: '#FDE68A'
    },
    {
      id: 'copper', name: '珊瑚暖橘',
      bg: 'linear-gradient(135deg, #FB923C 0%, #EA580C 54%, #9A3412 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(255,237,213,0.42) 0%, rgba(251,146,60,0.15) 38%, transparent 70%)',
      accent: '#FED7AA'
    },
    {
      id: 'rose', name: '櫻花粉釉',
      bg: 'linear-gradient(135deg, #F472B6 0%, #DB2777 54%, #9D174D 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(252,231,243,0.44) 0%, rgba(244,114,182,0.15) 38%, transparent 70%)',
      accent: '#FBCFE8'
    },
    {
      id: 'violet', name: '星雲薰紫',
      bg: 'linear-gradient(135deg, #8B5CF6 0%, #7C3AED 54%, #5B21B6 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(237,233,254,0.42) 0%, rgba(167,139,250,0.15) 38%, transparent 70%)',
      accent: '#DDD6FE'
    },
    {
      id: 'indigo', name: '皇家靛藍',
      bg: 'linear-gradient(135deg, #6366F1 0%, #4F46E5 54%, #3730A3 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(224,231,255,0.42) 0%, rgba(129,140,248,0.15) 38%, transparent 70%)',
      accent: '#C7D2FE'
    },
    {
      id: 'forest', name: '森霧松綠',
      bg: 'linear-gradient(135deg, #22C55E 0%, #15803D 54%, #14532D 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(220,252,231,0.38) 0%, rgba(74,222,128,0.14) 38%, transparent 70%)',
      accent: '#86EFAC'
    },
    {
      id: 'aurora', name: '極光幻彩',
      bg: 'linear-gradient(135deg, #0EA5E9 0%, #6366F1 52%, #8B5CF6 100%)',
      glow: 'radial-gradient(circle at 84% 14%, rgba(224,242,254,0.46) 0%, rgba(167,139,250,0.18) 40%, transparent 70%)',
      accent: '#BAE6FD'
    },
    {
      id: 'sunset', name: '暮霞流金',
      bg: 'linear-gradient(135deg, #F43F5E 0%, #EC4899 48%, #F59E0B 100%)',
      glow: 'radial-gradient(circle at 84% 14%, rgba(254,243,199,0.48) 0%, rgba(251,113,133,0.16) 40%, transparent 70%)',
      accent: '#FDE68A'
    },
    {
      id: 'titanium', name: '原色鈦銀',
      bg: 'linear-gradient(135deg, #64748B 0%, #475569 52%, #334155 100%)',
      glow: 'radial-gradient(circle at 84% 14%, rgba(248,250,252,0.34) 0%, rgba(203,213,225,0.12) 38%, transparent 70%)',
      accent: '#F1F5F9'
    },
    {
      id: 'obsidian', name: '曜石石墨',
      bg: 'linear-gradient(135deg, #3F4454 0%, #272B36 52%, #181B24 100%)',
      glow: 'radial-gradient(circle at 86% 14%, rgba(226,232,240,0.28) 0%, rgba(148,163,184,0.10) 38%, transparent 70%)',
      accent: '#E2E8F0'
    }
  ];

  const POOL_COLORS = [
    '#10B981', '#0EA5E9', '#3B82F6', '#6366F1',
    '#8B5CF6', '#EC4899', '#F43F5E', '#F97316',
    '#F59E0B', '#14B8A6', '#84CC16', '#64748B'
  ];

  const INVESTMENT_TYPES = [
    { id: 'FIXED_DEPOSIT', label: '定期存款', shortLabel: '定期', color: '#FBBF24', isTerm: true, isInsurance: false, theme: 'amber' },
    { id: 'TBILL', label: '美國國債 / 債券', shortLabel: '美債', color: '#38BDF8', isTerm: true, isInsurance: false, theme: 'sapphire' },
    { id: 'STOCK_ETF', label: '股票 / ETF', shortLabel: '股/ETF', color: '#34D399', isTerm: false, isInsurance: false, theme: 'emerald' },
    { id: 'INSURANCE', label: '儲蓄／投資保單', shortLabel: '保單', color: '#8B5CF6', isTerm: false, isInsurance: true, theme: 'violet' }
  ];

  const CATEGORY_ICONS = [
    { id: 'utensils', label: '飲食' },
    { id: 'coffee', label: '咖啡' },
    { id: 'cart', label: '超市' },
    { id: 'car', label: '交通' },
    { id: 'bag', label: '購物' },
    { id: 'home', label: '居家' },
    { id: 'baby', label: '親子' },
    { id: 'book', label: '教育' },
    { id: 'dumbbell', label: '運動' },
    { id: 'plane', label: '旅遊' },
    { id: 'heart', label: '醫療' },
    { id: 'paw', label: '寵物' },
    { id: 'shirt', label: '服飾' },
    { id: 'phone', label: '數碼' },
    { id: 'droplet', label: '水電' },
    { id: 'sparkles', label: '娛樂' },
    { id: 'film', label: '影視' },
    { id: 'music', label: '音樂' },
    { id: 'briefcase', label: '工作' },
    { id: 'gift', label: '禮金' },
    { id: 'trend', label: '投資' },
    { id: 'piggy', label: '儲蓄' },
    { id: 'shield', label: '保險' },
    { id: 'coins', label: '資金' },
    { id: 'tag', label: '其他' }
  ];

  const CATEGORY_EMOJIS = [
    '🍜', '☕', '🧋', '🛒', '🍱', '🍰',
    '🚗', '⛽', '🚇', '✈️', '🏠', '💡',
    '🛍️', '👕', '📱', '🎬', '⚽', '🏊',
    '👶', '📚', '🏥', '💊', '🐾', '🎁',
    '💼', '💰', '📈', '🏦', '🛡️', '✨'
  ];

  const DEFAULT_POOL_LIMITS = {
    pool_liquid: 31500,
    pool_household: 18000,
    pool_reserve: 15540,
    pool_goal: 2500,
    pool_invest: 2750
  };

  const DEFAULT_POOLS = [
    { id: 'pool_liquid', name: '日常流動', color: '#34D399', monthlyLimit: 31500, settlementAccountId: null, settlementBalanceId: null, note: '日常飲食、個人消費與生活開支' },
    { id: 'pool_household', name: '家庭共同', color: '#38BDF8', monthlyLimit: 18000, settlementAccountId: null, settlementBalanceId: null, note: '居家帳單、買菜日用與共同支出' },
    { id: 'pool_reserve', name: '應急備用', color: '#60A5FA', monthlyLimit: 15540, settlementAccountId: null, settlementBalanceId: null, note: '應急備用金及大額固定開支' },
    { id: 'pool_goal', name: '專項目標', color: '#FBBF24', monthlyLimit: 2500, settlementAccountId: null, settlementBalanceId: null, note: '旅遊、換車或年度儲蓄專項' },
    { id: 'pool_invest', name: '投資交割', color: '#A78BFA', monthlyLimit: 2750, settlementAccountId: null, settlementBalanceId: null, note: '券商入金、定期與投資收益' }
  ];

  const DEFAULT_CATEGORIES = [
    {
      id: 'cat_food', type: 'EXPENSE', name: '日常飲食', icon: 'utensils', color: '#F59E0B', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_food_1', name: '早餐', defaultPoolId: null },
        { id: 'sub_food_2', name: '午餐', defaultPoolId: null },
        { id: 'sub_food_3', name: '晚餐', defaultPoolId: null },
        { id: 'sub_food_4', name: '咖啡飲品', defaultPoolId: null },
        { id: 'sub_food_5', name: '聚餐外食', defaultPoolId: null },
        { id: 'sub_food_6', name: '超市買菜', defaultPoolId: 'pool_household' }
      ]
    },
    {
      id: 'cat_transport', type: 'EXPENSE', name: '交通出行', icon: 'car', color: '#38BDF8', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_tr_1', name: '加油充電', defaultPoolId: null },
        { id: 'sub_tr_2', name: '泊車路費', defaultPoolId: null },
        { id: 'sub_tr_3', name: '公共交通', defaultPoolId: null },
        { id: 'sub_tr_4', name: '的士網約車', defaultPoolId: null },
        { id: 'sub_tr_5', name: '車輛保養', defaultPoolId: 'pool_reserve' }
      ]
    },
    {
      id: 'cat_shopping', type: 'EXPENSE', name: '日用購物', icon: 'bag', color: '#EC4899', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_sh_1', name: '日用百貨', defaultPoolId: 'pool_household' },
        { id: 'sub_sh_2', name: '服飾鞋包', defaultPoolId: null },
        { id: 'sub_sh_3', name: '數碼家電', defaultPoolId: 'pool_goal' },
        { id: 'sub_sh_4', name: '網購消費', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_home', type: 'EXPENSE', name: '居家帳單', icon: 'home', color: '#818CF8', defaultPoolId: 'pool_household',
      subcategories: [
        { id: 'sub_hm_1', name: '水電煤網', defaultPoolId: null },
        { id: 'sub_hm_2', name: '大廈管理費', defaultPoolId: null },
        { id: 'sub_hm_3', name: '電話月費', defaultPoolId: 'pool_liquid' },
        { id: 'sub_hm_4', name: '訂閱服務', defaultPoolId: 'pool_liquid' },
        { id: 'sub_hm_5', name: '家居維修', defaultPoolId: 'pool_reserve' }
      ]
    },
    {
      id: 'cat_leisure', type: 'EXPENSE', name: '休閒娛樂', icon: 'sparkles', color: '#C084FC', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_le_1', name: '電影演出', defaultPoolId: null },
        { id: 'sub_le_2', name: '運動健身', defaultPoolId: null },
        { id: 'sub_le_3', name: '旅遊度假', defaultPoolId: 'pool_goal' },
        { id: 'sub_le_4', name: '興趣愛好', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_health', type: 'EXPENSE', name: '醫療保險', icon: 'heart', color: '#FB7185', defaultPoolId: 'pool_reserve',
      subcategories: [
        { id: 'sub_hl_1', name: '門診醫藥', defaultPoolId: 'pool_liquid' },
        { id: 'sub_hl_2', name: '保費支出', defaultPoolId: 'pool_reserve' },
        { id: 'sub_hl_3', name: '體檢保健', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_other_exp', type: 'EXPENSE', name: '其他支出', icon: 'tag', color: '#9CA3AF', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_oe_1', name: '人情禮金', defaultPoolId: null },
        { id: 'sub_oe_2', name: '教育進修', defaultPoolId: 'pool_household' },
        { id: 'sub_oe_3', name: '雜項開支', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_salary', type: 'INCOME', name: '薪資收入', icon: 'briefcase', color: '#34D399', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_sa_1', name: '月薪入帳', defaultPoolId: null },
        { id: 'sub_sa_2', name: '加班津貼', defaultPoolId: null },
        { id: 'sub_sa_3', name: '兼職副業', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_bonus', type: 'INCOME', name: '獎金轉入', icon: 'gift', color: '#60A5FA', defaultPoolId: 'pool_goal',
      subcategories: [
        { id: 'sub_bn_1', name: '績效獎金', defaultPoolId: null },
        { id: 'sub_bn_2', name: '家庭共同轉入', defaultPoolId: 'pool_household' },
        { id: 'sub_bn_3', name: '節日津貼', defaultPoolId: null }
      ]
    },
    {
      id: 'cat_dividend', type: 'INCOME', name: '股息回贈', icon: 'trend', color: '#A78BFA', defaultPoolId: 'pool_invest',
      subcategories: [
        { id: 'sub_dv_1', name: '信用卡回贈', defaultPoolId: 'pool_liquid' },
        { id: 'sub_dv_2', name: '定存利息', defaultPoolId: 'pool_reserve' },
        { id: 'sub_dv_3', name: '股息分紅', defaultPoolId: 'pool_invest' }
      ]
    },
    {
      id: 'cat_other_inc', type: 'INCOME', name: '其他收入', icon: 'coins', color: '#9CA3AF', defaultPoolId: 'pool_liquid',
      subcategories: [
        { id: 'sub_oi_1', name: '退款退稅', defaultPoolId: null },
        { id: 'sub_oi_2', name: '二手出讓', defaultPoolId: null },
        { id: 'sub_oi_3', name: '其他入帳', defaultPoolId: null }
      ]
    }
  ];

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatDateISO(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function todayISO() {
    return formatDateISO(new Date());
  }

  function demoDateForStmt(stmtDay, isBilled, offsetDays) {
    const now = new Date();
    const todayD = now.getDate();
    const lastStmt = todayD >= stmtDay
      ? new Date(now.getFullYear(), now.getMonth(), stmtDay)
      : new Date(now.getFullYear(), now.getMonth() - 1, stmtDay);
    const d = new Date(lastStmt.getTime());
    if (isBilled) {
      d.setDate(d.getDate() - Math.max(1, offsetDays || 2));
    } else {
      d.setDate(d.getDate() + Math.max(1, offsetDays || 1));
      if (d.getTime() > now.getTime()) return formatDateISO(now);
    }
    return formatDateISO(d);
  }

  function nowTimeHM() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function round2(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 100) / 100;
  }

  function round4(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 10000) / 10000;
  }

  function daysBetweenISO(fromISO, toISO) {
    if (!fromISO || !toISO) return 0;
    const p1 = String(fromISO).split('-').map(Number);
    const p2 = String(toISO).split('-').map(Number);
    if (p1.length !== 3 || p2.length !== 3 || !p1[0] || !p2[0]) return 0;
    const d1 = new Date(p1[0], p1[1] - 1, p1[2]);
    const d2 = new Date(p2[0], p2[1] - 1, p2[2]);
    return Math.round((d2.getTime() - d1.getTime()) / 86400000);
  }

  function buildFxMap(baseCurrency) {
    const baseObj = CURRENCIES.find((c) => c.code === baseCurrency) || CURRENCIES[0];
    const rates = {};
    CURRENCIES.forEach((c) => {
      rates[c.code] = c.rateToBase / baseObj.rateToBase;
    });
    rates[baseObj.code] = 1;
    return rates;
  }

  function createBlankState(baseCurrency) {
    const base = baseCurrency || 'MOP';
    const accId = 'acc_main';
    const balId = 'bal_main_1';
    const pools = JSON.parse(JSON.stringify(DEFAULT_POOLS));
    pools[0].settlementAccountId = accId;
    pools[0].settlementBalanceId = balId;
    return {
      meta: {
        schemaVersion: SCHEMA_VERSION,
        appVersion: APP_VERSION,
        onboardingDone: true,
        baseCurrency: base,
        privacyMode: false,
        theme: 'light',
        fontScale: 'large',
        policyValuationMode: 'ACCOUNT',
        defaultExpenseSource: `ACCOUNT::${accId}::${balId}`,
        fxPrecision: 2,
        fxRates: buildFxMap(base)
      },
      pools,
      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
      accounts: [
        {
          id: accId,
          name: '主力銀行帳戶',
          subtitle: '綜合活期',
          type: 'BANK',
          theme: 'obsidian',
          balances: [
            { id: balId, currency: base, amount: 0, poolId: 'pool_liquid', isDefaultPayment: true }
          ],
          allocations: []
        }
      ],
      cards: [],
      investments: [],
      wealthSnapshots: [],
      transactions: [],
      splitRules: []
    };
  }

  function createDemoState(baseCurrency) {
    const demo = createBlankState(baseCurrency);
    const base = demo.meta.baseCurrency;
    const today = todayISO();
    const offsetDate = days => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return formatDateISO(d);
    };
    const fixtures = [
      ['main', '模擬銀行甲', 'BANK', base, 8000, 'pool_liquid'],
      ['family', '模擬家庭戶', 'BANK', base, 4000, 'pool_household'],
      ['reserve', '模擬儲蓄戶', 'BANK', base, 12000, 'pool_reserve'],
      ['wallet', '模擬電子錢包', 'EWALLET', base, 200, 'pool_liquid'],
      ['broker', '模擬券商', 'BROKER', 'USD', 500, 'pool_invest']
    ];
    demo.accounts = fixtures.map(([id,name,type,currency,amount,poolId]) => ({
      id, name, type, subtitle: '虛構示範戶口', theme: 'obsidian', allocations: [],
      balances: [{ id:id + '_balance', currency, amount, poolId, isDefaultPayment:id === 'main' }]
    }));
    demo.accounts[0].balances.push({ id:'demo_fx', currency:base === 'USD' ? 'HKD' : 'USD', amount:100, poolId:'pool_reserve' });
    demo.accounts[2].allocations.push({id:'demo_reserve',name:'示範備用金',currency:base,amount:3000,locked:false,poolId:'pool_reserve'});
    for (const pool of demo.pools) {
      const account = demo.accounts.find(a => a.balances[0].poolId === pool.id) || demo.accounts[2];
      pool.settlementAccountId = account.id;
      pool.settlementBalanceId = account.balances[0].id;
    }
    demo.cards = ['日常','家庭','旅遊'].map((label,i) => ({
      id:'demo_card_' + i, name:'模擬' + label + '卡', last4:'000' + (i+1), currency:base,
      creditLimit:10000, statementDay:12 + i, dueDay:4 + i, billed:0, unbilled:0,
      theme:['titanium','crimson','sapphire'][i], autoPayAccountId:'main', autoPayBalanceId:'main_balance'
    }));
    demo.meta.defaultExpenseSource = 'CARD::demo_card_0::';
    for (const [i,card] of demo.cards.entries()) {
      for (const billed of [true,false]) {
        const tx = {id:'demo_charge_' + i + '_' + billed, type:'EXPENSE', title:billed ? '示範超市購物' : '示範餐費',
          amount:billed ? 30 + 10*i : 12 + i, currency:base, accountKind:'CARD', accountId:card.id,
          poolId:billed ? 'pool_household' : 'pool_liquid', categoryId:billed ? 'cat_home' : 'cat_food',
          billingBucket:billed ? 'BILLED' : 'UNBILLED', date:demoDateForStmt(card.statementDay,billed,1), time:'12:00'};
        tx.settledAmount = tx.amount;
        tx.settledCurrency = base;
        applyTransactionEffect(demo, tx, 1);
        demo.transactions.unshift(tx);
      }
    }
    demo.investments = [
      {id:'demo_deposit', name:'示範定存', type:'FIXED_DEPOSIT', currency:base, principal:2000, currentValue:2000,
        apr:2, startDate:offsetDate(-30), maturityDate:offsetDate(60), linkedAccountId:'reserve',linkedBalanceId:'reserve_balance'},
      {id:'demo_fund', name:'模擬指數基金', ticker:'DEMO-ETF', type:'STOCK_ETF', currency:'USD', shares:4,
        principal:80,currentValue:100,linkedAccountId:'broker',linkedBalanceId:'broker_balance',
        dca:{enabled:true,frequency:'MONTHLY',dayOfMonth:5,amount:20,defaultFee:0,lastExecutedDate:today}},
      {id:'demo_bill', name:'示範短期債券', ticker:'DEMO-BOND', type:'TBILL', currency:'USD',
        principal:95, currentValue:98, faceValue:100, startDate:offsetDate(-45), maturityDate:offsetDate(45),
        linkedAccountId:'broker',linkedBalanceId:'broker_balance'}
    ];
    demo.wealthSnapshots.push({id:'demo_statement',source:'BROKER_SYNC',scope:'STATEMENT',broker:'模擬券商',
      accountRef:'DEMO-ACCOUNT-A',date:today,label:'模擬券商結單',baseCurrency:'USD',totalValueBase:198,
      totalPrincipalBase:175,totalPnlBase:23,items:demo.investments.slice(1).map(i=>({...i}))});
    demo.splitRules = [
      {id:'demo_salary',name:'示範薪金',enabled:true,type:'INCOME',amount:3000,currency:base,
        toAccountId:'main',toBalanceId:'main_balance',categoryId:'cat_salary',poolId:'pool_liquid'},
      {id:'demo_transfer',name:'示範每月儲蓄',enabled:true,type:'TRANSFER',amount:300,currency:base,
        fromAccountId:'main',fromBalanceId:'main_balance',toAccountId:'reserve',toBalanceId:'reserve_balance',poolId:'pool_reserve'}
    ];
    return migrateState(demo);
  }

  function createInitialUnboardedState() {
    const st = createBlankState('MOP');
    st.meta.onboardingDone = false;
    return st;
  }

  function normalizePoolLimit(value) {
    const amount = round2(Number(value));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  }

  function getPoolLimitForPeriod(pool, period, days) {
    if (!pool) return 0;
    if (pool.limitPeriod === 'YEAR') return period === 'YEAR' ? (pool.annualLimit || 0) : 0;
    const monthly = pool.monthlyLimit || 0;
    if (period === 'YEAR') return round2(monthly * 12);
    if (period === 'CUSTOM') return Math.round(monthly * (days / 30));
    return monthly;
  }

  function migrateState(raw) {
    if (!raw || typeof raw !== 'object') return createInitialUnboardedState();
    const base = (raw.meta && raw.meta.baseCurrency) || 'MOP';
    const rawPools = Array.isArray(raw.pools) && raw.pools.length
      ? raw.pools
      : JSON.parse(JSON.stringify(DEFAULT_POOLS));

    const migratedPools = rawPools.map((p) => {
      const hasLimitField = p && Object.prototype.hasOwnProperty.call(p, 'monthlyLimit') && p.monthlyLimit !== undefined;
      const resolvedLimit = hasLimitField
        ? normalizePoolLimit(p.monthlyLimit)
        : (p && Object.prototype.hasOwnProperty.call(DEFAULT_POOL_LIMITS, p.id) ? DEFAULT_POOL_LIMITS[p.id] : null);
      return Object.assign(
        { settlementAccountId: null, settlementBalanceId: null, note: '' },
        p,
        {
          limitPeriod: p?.limitPeriod === 'YEAR' ? 'YEAR' : 'MONTH',
          monthlyLimit: p?.limitPeriod === 'YEAR' ? null : resolvedLimit,
          annualLimit: p?.limitPeriod === 'YEAR' ? normalizePoolLimit(p.annualLimit) : null
        }
      );
    });

    const rawCats = Array.isArray(raw.categories) && raw.categories.length
      ? raw.categories
      : JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));

    const migratedCats = rawCats.map((c) => {
      const defMatch = DEFAULT_CATEGORIES.find((d) => d.id === c.id);
      const subs = Array.isArray(c.subcategories)
        ? c.subcategories.map((s) => Object.assign({ defaultPoolId: null }, s))
        : (defMatch ? JSON.parse(JSON.stringify(defMatch.subcategories)) : []);
      return Object.assign({}, c, { subcategories: subs });
    });

    const next = {
      meta: Object.assign(
        {
          schemaVersion: SCHEMA_VERSION,
          appVersion: APP_VERSION,
          onboardingDone: true,
          baseCurrency: base,
          privacyMode: false,
          theme: 'light',
          fontScale: 'large',
          policyValuationMode: 'ACCOUNT',
          defaultExpenseSource: null,
          updatedAt: null,
          revision: 0,
          fxPrecision: 2,
        fxRates: buildFxMap(base)
        },
        raw.meta || {},
        { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION }
      ),
      pools: migratedPools,
      categories: migratedCats,
      accounts: Array.isArray(raw.accounts) ? raw.accounts.map((acc) => Object.assign({}, acc, {
        balances: Array.isArray(acc.balances) ? acc.balances.map((b) => Object.assign(
          { interestApr: 0, interestMode: 'ACCRUE', accruedInterest: 0, lastInterestDate: null },
          b
        )) : [],
        allocations: Array.isArray(acc.allocations) ? acc.allocations : []
      })) : [],
      cards: Array.isArray(raw.cards) ? raw.cards.map((c) => Object.assign(
        { last4: '', currency: base, creditLimit: 50000, statementDay: 15, dueDay: 5, unbilled: 0, billed: 0, theme: 'titanium', autoPayAccountId: null, autoPayBalanceId: null, note: '' },
        c
      )) : [],
      investments: Array.isArray(raw.investments) ? raw.investments.map((inv) => {
        const baseObj = Object.assign({
          ticker: '',
          type: 'FIXED_DEPOSIT',
          status: 'ACTIVE',
          entryMode: 'EXISTING',
          fundingSource: null,
          currency: base,
          principal: 0,
          currentValue: 0,
          shares: null,
          apr: null,
          faceValue: null,
          startDate: null,
          maturityDate: null,
          closedDate: null,
          hiddenFromArchive: false,
          realizedPnl: 0,
          cumulativeDividends: 0,
          cumulativeFees: 0,
          insurer: '',
          policyNo: '',
          policyKind: null,
          closeReason: null,
          finalPayout: null,
          surrenderValue: null,
          fpdaBalance: 0,
          cumulativeRedeemed: 0,
          cumulativeCharges: 0,
          subHoldings: [],
          policySchedule: null,
          lastStatementDate: null,
          linkedAccountId: null,
          linkedBalanceId: null,
          dca: null,
          dcaHistory: [],
          lastUpdated: todayISO(),
          note: ''
        }, inv || {});
        if (baseObj.type === 'TBILL') {
          baseObj.maturityDate = treasuryDate(baseObj.maturityDate) || treasuryNameDate(baseObj.name, baseObj.ticker);
        }
        if (!Array.isArray(baseObj.subHoldings)) baseObj.subHoldings = [];
        if (baseObj.type === 'INSURANCE' && baseObj.premiumAddsValue == null) {
          const last = (Array.isArray(raw.transactions) ? raw.transactions : []).filter(t =>
            t && t.linkedPolicyId === baseObj.id && t.type === 'POLICY_CONTRIB' && t.policyPrincipalDelta > 0 && t.policyValueDelta != null
          ).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
          baseObj.premiumAddsValue = last ? last.policyValueDelta > 0 : inferPolicyKind(baseObj) !== 'SAVINGS';
        }
        if (baseObj.type === 'INSURANCE' && !baseObj.policyKind) {
          baseObj.policyKind = inferPolicyKind(baseObj);
        }
        if (baseObj.type === 'ETF' || baseObj.type === 'STOCK') {
          baseObj.type = 'STOCK_ETF';
        }
        if (baseObj.id === 'inv_1' && baseObj.type === 'FIXED_DEPOSIT' && !baseObj.linkedAccountId && Array.isArray(raw.accounts) && raw.accounts.some((a) => a.id === 'acc_bank_high')) {
          baseObj.linkedAccountId = 'acc_bank_high';
          baseObj.linkedBalanceId = 'bal_high_base';
        }
        if (baseObj.type === 'FIXED_DEPOSIT' && !baseObj.startDate && baseObj.maturityDate) {
          const md = new Date(baseObj.maturityDate);
          if (!Number.isNaN(md.getTime())) {
            md.setMonth(md.getMonth() - 6);
            baseObj.startDate = formatDateISO(md);
          }
        }
        if (!Array.isArray(baseObj.dcaHistory)) baseObj.dcaHistory = [];
        return baseObj;
      }) : [],
      wealthSnapshots: Array.isArray(raw.wealthSnapshots) ? raw.wealthSnapshots : [],
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      splitRules: Array.isArray(raw.splitRules) ? raw.splitRules.map((r) => Object.assign(
        {
          frequency: 'MONTHLY',
          dueDay: 1,
          dueMonth: 1,
          lastExecutedDate: null,
          budgetScope: (r && r.frequency === 'YEARLY') ? 'YEARLY_ONLY' : 'BOTH',
          accountKind: 'ACCOUNT',
          subCategoryId: null,
          subCategoryName: '',
          policyId: null,
          medicalRiderAmount: 0,
          medicalCategoryId: 'cat_health',
          medicalPoolId: null,
          savingsEndYear: null,
          fpdaSourcePolicyId: null
        },
        r || {}
      )) : []
    };
    if (!next.meta.fxRates || typeof next.meta.fxRates !== 'object') {
      next.meta.fxRates = buildFxMap(base);
    }

    if (raw.meta && raw.meta.fxPrecision !== 2) {
      const defaults = buildFxMap(base);
      const wasDefault = Object.entries(defaults).every(([currency, rate]) =>
        next.meta.fxRates[currency] === (round2(rate) || 1));
      if (wasDefault) next.meta.fxRates = defaults;
    }
    const defaultRates = buildFxMap(base);
    for (const [currency, fallback] of Object.entries(defaultRates)) {
      const rate = Number(next.meta.fxRates[currency]);
      next.meta.fxRates[currency] = rate > 0 && Number.isFinite(rate) ? rate : fallback;
    }
    next.meta.fxRates[base] = 1;
    next.meta.fxPrecision = 2;

    // Migrate legacy whole-portfolio wealthSnapshots -> statement-scoped items (shows ONLY that statement's contents)
    if (Array.isArray(next.wealthSnapshots) && next.wealthSnapshots.length > 0) {
      const invById = new Map();
      (next.investments || []).forEach((inv) => {
        if (inv && inv.id) invById.set(inv.id, inv);
      });
      next.wealthSnapshots = next.wealthSnapshots.map((sn) => {
        if (sn?.source === 'BROKER_SYNC' && Array.isArray(sn.items)) {
          sn = {...sn, items: sn.items.map(it => it?.type === 'TBILL' && !it.maturityDate
            ? {...it, maturityDate: treasuryNameDate(it.name, it.ticker)} : it)};
        }
        if (!sn || sn.scope === 'STATEMENT' || !Array.isArray(sn.items) || sn.items.length === 0) {
          return sn;
        }
        const cloneSn = Object.assign({}, sn);
        if (cloneSn.source === 'BROKER_SYNC') {
          const brokerName = String(cloneSn.broker || '').trim();
          let matched = cloneSn.items.filter((it) => {
            const inv = it && it.id ? invById.get(it.id) : null;
            if (!inv) return false;
            if (inv.type === 'FIXED_DEPOSIT' || inv.type === 'INSURANCE') return false;
            return Boolean(brokerName && String(inv.note || '').includes(brokerName));
          });
          if (matched.length === 0) {
            matched = cloneSn.items.filter((it) => {
              const inv = it && it.id ? invById.get(it.id) : null;
              if (inv && (inv.type === 'FIXED_DEPOSIT' || inv.type === 'INSURANCE')) return false;
              if (it.type === 'FIXED_DEPOSIT' || it.type === 'INSURANCE') return false;
              return Boolean(inv && inv.lastUpdated === cloneSn.date);
            });
          }
          if (matched.length > 0 && matched.length < cloneSn.items.length) {
            let pBase = 0;
            let vBase = 0;
            matched.forEach((it) => {
              pBase = round2(pBase + convertToBase(it.principal || 0, it.currency, next));
              vBase = round2(vBase + convertToBase(it.currentValue != null ? it.currentValue : (it.principal || 0), it.currency, next));
            });
            cloneSn.items = matched;
            cloneSn.totalPrincipalBase = pBase;
            cloneSn.totalValueBase = vBase;
            cloneSn.totalPnlBase = round2(vBase - pBase);
            cloneSn.scope = 'STATEMENT';
          }
        } else if (cloneSn.source === 'POLICY_SYNC') {
          const matchedPol = cloneSn.items.filter((it) => it && it.type === 'INSURANCE');
          if (matchedPol.length > 0 && matchedPol.length < cloneSn.items.length) {
            let pBase = 0;
            let vBase = 0;
            matchedPol.forEach((it) => {
              pBase = round2(pBase + convertToBase(it.principal || 0, it.currency, next));
              vBase = round2(vBase + convertToBase(it.currentValue != null ? it.currentValue : (it.principal || 0), it.currency, next));
            });
            cloneSn.items = matchedPol;
            cloneSn.totalPrincipalBase = pBase;
            cloneSn.totalValueBase = vBase;
            cloneSn.totalPnlBase = round2(vBase - pBase);
          }
          cloneSn.scope = 'STATEMENT';
        }
        return cloneSn;
      });
    }
    return next;
  }

  // ---- IndexedDB Primary Storage Engine (Gigabyte-Scale, Non-Blocking, Auto-Migrated from localStorage) ----
  const IDB_NAME = 'WealthLedgerDB';
  const IDB_VERSION = 1;
  const IDB_STORE = 'kv';
  const IDB_KEY = STORAGE_KEY;

  const storageStatus = {
    engine: 'localStorage',
    idbSupported: typeof indexedDB !== 'undefined',
    idbReady: false,
    idbHydrated: false,
    persisted: false,
    approxBytes: 0,
    lastSavedAt: null,
    mirrorSkipped: false,
    error: null
  };

  let idbPromise = null;
  function openIdb() {
    if (!storageStatus.idbSupported) return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = (ev) => {
          storageStatus.idbReady = true;
          storageStatus.engine = 'IndexedDB';
          resolve(ev.target.result);
        };
        req.onerror = () => {
          reject(new Error('IndexedDB 無法開啟。'));
        };
      } catch (e) {
        reject(e);
      }
    });
    return idbPromise;
  }

  const RECOVERY_KEY = STORAGE_KEY + '_before_restore';
  const CARD_UPGRADE_KEY = STORAGE_KEY + '_before_card_upgrade';
  function needsCardUpgrade(raw) {
    return raw?.cards?.some(card => !card.lastBillingClose) ||
      raw?.transactions?.some(tx => tx.billingReview && !tx.billingOriginal ||
        tx.billingStatement && !tx.billingDue && !tx.billingReview && raw.meta?.appVersion === 'Stage 6 r17');
  }
  const storageListeners = new Set();
  let expectedDB = null;
  let expectedMirror = null;
  let fallbackBase = null;
  let pendingWrite = Promise.resolve();
  let replacing = false;
  let lastEdit = 0;

  function versionOf(value) {
    if (!value) return null;
    return value.meta?.commitId || JSON.stringify([value.meta?.revision || 0, value.meta?.updatedAt || '']);
  }

  function readMirror(key) {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }

  function setSaveStatus(phase, error = null) {
    storageStatus.phase = phase;
    storageStatus.error = error;
    for (const listener of storageListeners) listener({ ...storageStatus });
  }

  function readRecord(db, key) {
    if (!db) return Promise.resolve(readMirror(key));
    return new Promise((resolve, reject) => {
      const request = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  // CryptoKeys can be structured-cloned by IndexedDB; keep this key outside ledger exports.
  async function getDeviceCredentialKey(create = false) {
    const db = await openIdb();
    if (!db) throw new Error('記住此裝置需要 IndexedDB。');
    const name = 'cloud_device_aes_key_v1';
    const existing = await readRecord(db, name);
    if (existing || !create) return existing;
    const generated = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const kv = tx.objectStore(IDB_STORE);
      const lookup = kv.get(name);
      let key;
      lookup.onsuccess = () => {
        key = lookup.result || generated;
        if (!lookup.result) kv.add(key, name);
      };
      tx.oncomplete = () => resolve(key);
      tx.onabort = () => reject(tx.error || new Error('裝置金鑰儲存失敗。'));
    });
  }

  function writeRecord(db, next, previous, upgrade) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const kv = tx.objectStore(IDB_STORE);
      const request = kv.get(IDB_KEY);
      let conflict = false;
      request.onsuccess = () => {
        if (versionOf(request.result) !== expectedDB) {
          conflict = true;
          tx.abort();
          return;
        }
        if (upgrade) kv.put(upgrade, CARD_UPGRADE_KEY);
        if (previous) kv.put(previous, RECOVERY_KEY);
        kv.put(next, IDB_KEY);
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(new Error(conflict ? '其他分頁已修改帳本，請先匯出本頁再重新載入。' : '資料庫寫入失敗，請重試或匯出帳本。'));
      tx.onerror = () => {}; // onabort carries the final transaction outcome.
    });
  }

  async function saveSnapshot(next, previous, upgrade) {
    const db = await openIdb();
    if (db) delete next.meta.fallbackBase;
    else next.meta.fallbackBase = fallbackBase;
    const serialized = JSON.stringify(next);
    if (db) {
      await writeRecord(db, next, previous, upgrade);
      expectedDB = versionOf(next);
      storageStatus.engine = 'IndexedDB';
      try {
        storageStatus.mirrorSkipped = serialized.length >= 1600000;
        if (storageStatus.mirrorSkipped) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, serialized);
      } catch (_) { storageStatus.mirrorSkipped = true; }
    } else {
      // Without IndexedDB, Web Locks serializes the compare-and-write across tabs.
      if (!globalThis.navigator?.locks) throw new Error('瀏覽器未提供安全的本機寫入功能，請匯出帳本。');
      await navigator.locks.request(STORAGE_KEY, () => {
        if (versionOf(readMirror(STORAGE_KEY)) !== expectedMirror) throw new Error('其他分頁已修改帳本，請先匯出本頁再重新載入。');
        if (upgrade) localStorage.setItem(CARD_UPGRADE_KEY, JSON.stringify(upgrade));
        if (previous) localStorage.setItem(RECOVERY_KEY, JSON.stringify(previous));
        localStorage.setItem(STORAGE_KEY, serialized);
      });
      storageStatus.engine = 'localStorage';
      storageStatus.mirrorSkipped = false;
    }
    expectedMirror = versionOf(next);
    storageStatus.approxBytes = serialized.length * 2;
    storageStatus.lastSavedAt = new Date().toISOString();
  }

  let state = (function loadInitial() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        storageStatus.approxBytes = saved.length * 2;
        const parsed = JSON.parse(saved);
        expectedMirror = versionOf(parsed);
        fallbackBase = 'fallbackBase' in parsed.meta ? parsed.meta.fallbackBase : expectedMirror;
        return migrateState(parsed);
      }
    } catch (e) {}
    return createInitialUnboardedState();
  })();

  const THEME_LS_KEY = 'wealth_theme_mode_v1';
  function applyThemeToDOM(mode) {
    const resolved = mode === 'dark' ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolved);
      const mt = document.querySelector('meta[name="theme-color"]');
      if (mt) mt.setAttribute('content', resolved === 'dark' ? '#000000' : '#F2F4F8');
      const mb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (mb) mb.setAttribute('content', resolved === 'dark' ? 'black-translucent' : 'default');
      const mcs = document.querySelector('meta[name="color-scheme"]');
      if (mcs) mcs.setAttribute('content', resolved === 'dark' ? 'dark' : 'light');
    }
    try { localStorage.setItem(THEME_LS_KEY, resolved); } catch (e) {}
  }
  applyThemeToDOM(state && state.meta && state.meta.theme ? state.meta.theme : 'light');

  const FONT_SCALE_LS_KEY = 'wealth_font_scale_v1';
  function applyFontScaleToDOM(scale) {
    const resolved = scale === 'normal' ? 'normal' : 'large';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-font-scale', resolved);
    }
    try { localStorage.setItem(FONT_SCALE_LS_KEY, resolved); } catch (e) {}
  }
  applyFontScaleToDOM(state && state.meta && state.meta.fontScale ? state.meta.fontScale : 'large');

  const listeners = new Set();

  function persist() {
    state.meta.updatedAt = new Date().toISOString();
    state.meta.revision = (Number(state.meta.revision) || 0) + 1;
    state.meta.commitId = uid('commit');
    const snapshot = state;
    const edit = ++lastEdit;
    setSaveStatus('pending');
    pendingWrite = pendingWrite.catch(() => {}).then(async () => {
      await ready;
      await saveSnapshot(snapshot);
      if (edit === lastEdit) setSaveStatus('saved');
    }).catch(error => {
      if (edit === lastEdit) setSaveStatus('error', error.message);
      throw error;
    });
    pendingWrite.catch(() => {}); // A failed save stays visible and retryable in the UI.
  }

  function emit(metaInfo) {
    const info = metaInfo || { source: 'LOCAL' };
    listeners.forEach((fn) => {
      try { fn(state, info); } catch (e) {}
    });
  }

  function notify(opts) {
    persist(opts);
    emit({ source: (opts && opts.source) || 'LOCAL' });
  }

  const ready = (async () => {
    try {
      const db = await openIdb();
      let source = expectedMirror ? readMirror(STORAGE_KEY) : null;
      if (db) {
        const raw = await readRecord(db, IDB_KEY);
        expectedDB = versionOf(raw);
        if (expectedMirror && Object.prototype.hasOwnProperty.call(state.meta, 'fallbackBase') && raw && expectedDB !== state.meta.fallbackBase) {
          const alternate = state;
          source = raw;
          state = migrateState(raw);
          await writeRecord(db, state, alternate, needsCardUpgrade(raw) ? raw : null);
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
          storageStatus.notice = '發現兩份不同的本機帳本。已載入資料庫版本；另一份可在設定的還原點取回。';
        }
        if (raw && !Object.hasOwn(state.meta, 'fallbackBase') && (raw.meta?.commitId || !state.meta.onboardingDone ||
            !expectedMirror || Date.parse(raw.meta?.updatedAt || '') >= Date.parse(state.meta.updatedAt || ''))) {
          source = raw;
          state = migrateState(raw);
        } else if (state.meta.onboardingDone && expectedMirror) {
          delete state.meta.fallbackBase;
          await writeRecord(db, state, undefined, needsCardUpgrade(source) ? source : null);
          expectedDB = versionOf(state);
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
        }
        if (globalThis.navigator?.storage?.persist) navigator.storage.persist()
          .then(ok => { storageStatus.persisted = Boolean(ok); }).catch(() => {});
      }
      if (needsCardUpgrade(source)) {
        const upgraded = JSON.parse(JSON.stringify(state));
        refreshCardCycles(upgraded);
        upgraded.meta.commitId = uid('upgrade');
        upgraded.meta.revision = (Number(state.meta.revision) || 0) + 1;
        upgraded.meta.updatedAt = new Date().toISOString();
        await saveSnapshot(upgraded, undefined, source);
        state = upgraded;
      }
      storageStatus.idbHydrated = true;
      applyThemeToDOM(state.meta.theme);
      applyFontScaleToDOM(state.meta.fontScale);
      setSaveStatus('saved');
      syncCardCycles();
      emit({ source: 'IDB_READY' });
    } catch (error) {
      setSaveStatus('error', '讀取本機帳本失敗，請重新載入：' + error.message);
      throw error;
    }
  })();
  ready.catch(() => {});

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', event => {
      if (storageStatus.phase === 'pending' || storageStatus.phase === 'error') {
        event.preventDefault();
        event.returnValue = '';
      }
    });
  }

  function validateBackup(raw) {
    if (!raw || !raw.meta || typeof raw.meta.baseCurrency !== 'string' ||
        !Array.isArray(raw.accounts) || !Array.isArray(raw.transactions) ||
        ['cards','investments','categories','pools','wealthSnapshots','splitRules'].some(key => raw[key] != null && !Array.isArray(raw[key]))) {
      throw new Error('請選擇 Wealth 完整帳本備份檔。');
    }
    const schema = Number(raw.meta.schemaVersion);
    if (!Number.isFinite(schema) || schema <= 0) throw new Error('帳本備份缺少有效的格式版本。');
    if (schema === Number(SCHEMA_VERSION) && ['cards','investments','categories','pools','wealthSnapshots','splitRules']
        .some(key => !Array.isArray(raw[key]))) throw new Error('完整帳本缺少必要的資料集合。');
    if (schema > Number(SCHEMA_VERSION)) throw new Error('此備份需要較新版本的 App。');
    for (const key of ['accounts','transactions','cards','investments','pools','categories','wealthSnapshots','splitRules']) {
      const ids = new Set();
      for (const row of raw[key] || []) {
        if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id)) throw new Error('備份含無效或重複的紀錄。');
        ids.add(row.id);
        if (key === 'accounts' && (!Array.isArray(row.balances) || row.balances.some(b =>
          !b || !b.id || !b.currency || !Number.isFinite(b.amount)))) throw new Error('帳戶餘額資料不完整。');
        if (key === 'transactions' && (!row.type || !Number.isFinite(row.amount))) throw new Error('交易資料不完整。');
      }
    }
    return raw;
  }

  async function replaceLedger(raw, expected = state) {
    validateBackup(raw);
    const upgrade = needsCardUpgrade(raw) ? JSON.parse(JSON.stringify(raw)) : null;
    const next = migrateState(raw);
    refreshCardCycles(next);
    await ready;
    await pendingWrite;
    if (replacing || state !== expected) throw new Error('帳本已變更，請重新確認還原。');
    replacing = true;
    try {
      next.meta.commitId = uid('restore');
      next.meta.revision = Math.max(Number(state.meta.revision) || 0, Number(next.meta.revision) || 0) + 1;
      next.meta.updatedAt = new Date().toISOString();
      await saveSnapshot(next, state, upgrade);
      state = next;
      setSaveStatus('saved');
      applyThemeToDOM(next.meta.theme);
      applyFontScaleToDOM(next.meta.fontScale);
      emit({ source: 'RESTORE' });
      return state;
    } finally { replacing = false; }
  }

  function cloneState() {
    if (!storageStatus.idbHydrated || replacing) throw new Error('帳本正在載入或還原，請稍後再試。');
    return JSON.parse(JSON.stringify(state));
  }

  function adjustAccountOrCard(draft, kind, accountId, balanceId, delta, cardBucket) {
    const d = round2(delta);
    if (!d) return;
    if (kind === 'CARD') {
      const card = draft.cards.find((c) => c.id === accountId);
      if (card) {
        if (cardBucket === 'BILLED') {
          card.billed = round2((card.billed || 0) + d);
        } else {
          card.unbilled = round2((card.unbilled || 0) + d);
        }
      }
      return;
    }
    const acc = draft.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    let bal = balanceId ? acc.balances.find((b) => b.id === balanceId) : acc.balances[0];
    if (!bal && acc.balances.length > 0) bal = acc.balances[0];
    if (bal) {
      bal.amount = round2((bal.amount || 0) + d);
    }
  }

  function applyTransactionEffect(draft, tx, sign) {
    const amt = round2(tx.amount);
    const settled = round2(tx.settledAmount != null ? tx.settledAmount : amt);

    if (tx.type === 'EXPENSE') {
      if (tx.accountKind === 'CARD') {
        adjustAccountOrCard(draft, 'CARD', tx.accountId, null, sign * settled, tx.billingBucket);
      } else {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, -sign * settled);
      }
    } else if (tx.type === 'INCOME') {
      if (tx.accountKind === 'CARD') {
        adjustAccountOrCard(draft, 'CARD', tx.accountId, null, -sign * settled, tx.billingBucket);
      } else {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, sign * settled);
      }
    } else if (tx.type === 'TRANSFER') {
      if (tx.accountKind === 'CARD') {
        adjustAccountOrCard(draft, 'CARD', tx.accountId, null, sign * amt, tx.billingBucket);
      } else {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, -sign * amt);
      }
      if (tx.toAccountKind === 'CARD') {
        if (tx.billedApplied != null || tx.unbilledApplied != null) {
          if (tx.billedApplied) adjustAccountOrCard(draft, 'CARD', tx.toAccountId, null, -sign * tx.billedApplied, 'BILLED');
          if (tx.unbilledApplied) adjustAccountOrCard(draft, 'CARD', tx.toAccountId, null, -sign * tx.unbilledApplied, 'UNBILLED');
        } else {
          adjustAccountOrCard(draft, 'CARD', tx.toAccountId, null, -sign * settled, tx.billingBucket);
        }
      } else {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.toAccountId, tx.toBalanceId, sign * settled);
      }
    } else if (tx.type === 'RECEIVABLE') {
      if (tx.accountKind === 'CARD') {
        adjustAccountOrCard(draft, 'CARD', tx.accountId, null, sign * settled, tx.billingBucket);
      } else {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, -sign * settled);
      }
    } else if (tx.type === 'PAYABLE') {
      if (tx.accountId && tx.accountKind !== 'CARD') {
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, sign * settled);
      }
    } else if (tx.type === 'LOAN_SETTLEMENT') {
      if (tx.settlementDirection === 'IN') {
        if (tx.accountKind === 'CARD') {
          adjustAccountOrCard(draft, 'CARD', tx.accountId, null, -sign * settled, tx.billingBucket);
        } else {
          adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, sign * settled);
        }
      } else {
        if (tx.accountKind === 'CARD') {
          adjustAccountOrCard(draft, 'CARD', tx.accountId, null, sign * settled, tx.billingBucket);
        } else {
          adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, -sign * settled);
        }
      }
    } else if (tx.type === 'INVEST_FLOW') {
      if (tx.accountId && tx.accountKind !== 'CARD') {
        const dir = tx.flowDirection === 'IN' ? 1 : -1;
        adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, dir * sign * settled);
      }
    } else if (tx.type === 'INVEST_SETTLEMENT') {
      // One-time historical realized settlement record from broker statement:
      // already reflected in broker ending cash, so zero balance mutation.
    } else if (tx.type === 'POLICY_CONTRIB') {
      // Cash actually paid by bank or credit card (after any FPDA offset)
      const cashOut = round2(tx.cashPaidSettled != null ? tx.cashPaidSettled : settled);
      if (cashOut > 0 && tx.accountId) {
        if (tx.accountKind === 'CARD') {
          adjustAccountOrCard(draft, 'CARD', tx.accountId, null, sign * cashOut, tx.billingBucket);
        } else {
          adjustAccountOrCard(draft, 'ACCOUNT', tx.accountId, tx.balanceId, -sign * cashOut);
        }
      }
      // Update target policy principal & optionally currentValue
      if (tx.linkedPolicyId) {
        const pol = (draft.investments || []).find((x) => x.id === tx.linkedPolicyId);
        if (pol) {
          const priDelta = round2(tx.policyPrincipalDelta != null ? tx.policyPrincipalDelta : amt);
          const valDelta = round2(tx.policyValueDelta != null ? tx.policyValueDelta : 0);
          pol.principal = Math.max(0, round2((pol.principal || 0) + sign * priDelta));
          if (valDelta !== 0) {
            pol.currentValue = Math.max(0, round2((pol.currentValue != null ? pol.currentValue : 0) + sign * valDelta));
          }
          pol.lastUpdated = todayISO();
        }
      }
    }
    if (tx.type === 'POLICY_CONTRIB' || tx.type === 'EXPENSE') {
      // Optional cross-policy FPDA redeem (reduces source fpdaBalance & tracks cumulativeRedeemed; NEVER reduces cumulativeDividends!)
      if (tx.fpdaRedeem && tx.fpdaRedeem.sourcePolicyId && Number(tx.fpdaRedeem.amount || 0) > 0) {
        const srcPol = (draft.investments || []).find((x) => x.id === tx.fpdaRedeem.sourcePolicyId);
        if (srcPol) {
          const rAmt = round2(tx.fpdaRedeem.amount);
          srcPol.fpdaBalance = Math.max(0, round2((srcPol.fpdaBalance || 0) - sign * rAmt));
          srcPol.cumulativeRedeemed = Math.max(0, round2((srcPol.cumulativeRedeemed || 0) + sign * rAmt));
          srcPol.lastUpdated = todayISO();
        }
      }
    }
  }

  function convertToBase(amount, currency, st) {
    const s = st || state;
    const base = s.meta.baseCurrency || 'MOP';
    if (!currency || currency === base) return round2(amount);
    const rate = (s.meta.fxRates && s.meta.fxRates[currency]) || 1;
    return round2(Number(amount || 0) * rate);
  }

  function getCurrencySymbol(code) {
    const found = CURRENCIES.find((c) => c.code === code);
    return found ? found.symbol : (code || '') + '$';
  }

  function formatMoney(amount, currency, options) {
    const opts = options || {};
    const hide = opts.privacy != null ? opts.privacy : state.meta.privacyMode;
    const cur = currency || state.meta.baseCurrency || 'MOP';
    const sym = getCurrencySymbol(cur);
    if (hide) return `${sym} •••••`;
    const num = Number(amount || 0);
    const absNum = Math.abs(num);
    const formatted = absNum.toLocaleString('en-US', {
      minimumFractionDigits: opts.noDecimals ? 0 : 2,
      maximumFractionDigits: 2
    });
    const prefix = num < 0 ? '-' : (opts.showPlus && num > 0 ? '+' : '');
    return `${prefix}${sym} ${formatted}`;
  }

  function suggestExpenseCategory(date, time, st = state) {
    const categories = st.categories.filter(cat => cat.type === 'EXPENSE');
    const byId = new Map(categories.map(cat => [cat.id, cat]));
    const first = categories[0];
    const fallback = {categoryId: first?.id || '', subCategoryId: first?.subcategories?.[0]?.id || ''};
    const cutoff = new Date(date + 'T12:00:00');
    cutoff.setDate(cutoff.getDate() - 59);
    const since = formatDateISO(cutoff);
    const minutes = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
    const reference = minutes(time);
    const patterns = new Map();
    let latest = null;

    for (const tx of st.transactions) {
      if (tx.type !== 'EXPENSE' || !tx.date || tx.date > date) continue;
      // Recurring expenses and policy medical riders are generated by other workflows.
      if (tx.budgetScope && ('pairedTxId' in tx || tx.note === '年度預約固定支出' || tx.note === '週期預約支出')) continue;
      const cat = byId.get(tx.categoryId);
      if (!cat) continue;
      const sub = tx.subCategoryId && cat.subcategories?.find(item => item.id === tx.subCategoryId);
      if (tx.subCategoryId && !sub) continue;
      const hm = /^([01]\d|2[0-3]):[0-5]\d$/.test(tx.time) ? tx.time : '';
      if (tx.date === date && hm > time) continue;
      const stamp = tx.date + ' ' + hm;
      if (!latest || stamp > latest.stamp) latest = {stamp, categoryId: cat.id, subCategoryId: sub?.id || ''};
      if (!hm || tx.date < since) continue;
      const distance = Math.abs(minutes(hm) - reference);
      if (Math.min(distance, 1440 - distance) > 90) continue;
      const key = sub || cat;
      let pattern = patterns.get(key);
      if (!pattern) {
        pattern = {days: new Set(), stamp, categoryId: cat.id, subCategoryId: sub?.id || ''};
        patterns.set(key, pattern);
      }
      pattern.days.add(tx.date);
      if (stamp > pattern.stamp) pattern.stamp = stamp;
    }
    let best = null;
    for (const pattern of patterns.values()) {
      if (pattern.days.size < 2) continue;
      if (!best || pattern.days.size > best.days.size ||
          (pattern.days.size === best.days.size && pattern.stamp > best.stamp)) best = pattern;
    }
    const choice = best || latest || fallback;
    return {categoryId: choice.categoryId, subCategoryId: choice.subCategoryId};
  }

  function resolveEffectivePoolId(categoryId, subCategoryId, st) {
    const s = st || state;
    const fallback = (s.pools[0] && s.pools[0].id) || 'pool_liquid';
    const cat = (s.categories || []).find((c) => c.id === categoryId);
    if (!cat) return fallback;
    if (subCategoryId && Array.isArray(cat.subcategories)) {
      const sub = cat.subcategories.find((x) => x.id === subCategoryId);
      if (sub && sub.defaultPoolId && s.pools.some((p) => p.id === sub.defaultPoolId)) {
        return sub.defaultPoolId;
      }
    }
    if (cat.defaultPoolId && s.pools.some((p) => p.id === cat.defaultPoolId)) {
      return cat.defaultPoolId;
    }
    return fallback;
  }

  function getPoolSettlementLabel(poolId, st) {
    const s = st || state;
    const pool = (s.pools || []).find((p) => p.id === poolId);
    if (!pool || !pool.settlementAccountId) return null;
    const acc = (s.accounts || []).find((a) => a.id === pool.settlementAccountId);
    if (!acc) return null;
    const bal = pool.settlementBalanceId
      ? (acc.balances || []).find((b) => b.id === pool.settlementBalanceId)
      : (acc.balances || [])[0];
    return bal && acc.balances.length > 1 ? `${acc.name} (${bal.currency})` : acc.name;
  }

  function getAccountOverflowInfo(acc, st) {
    if (!acc) return { hasOverflow: false, currencies: [], primaryOverflow: null };
    const allocByCur = {};
    (acc.allocations || []).forEach((al) => {
      allocByCur[al.currency] = round2((allocByCur[al.currency] || 0) + Math.max(0, Number(al.amount || 0)));
    });
    const currencies = [];
    (acc.balances || []).forEach((bal) => {
      const total = round2(bal.amount || 0);
      const allocated = round2(allocByCur[bal.currency] || 0);
      if (allocated > Math.max(0, total) + 0.01) {
        currencies.push({
          balanceId: bal.id,
          currency: bal.currency,
          total,
          allocated,
          deficit: round2(allocated - Math.max(0, total))
        });
      }
    });
    return {
      hasOverflow: currencies.length > 0,
      currencies,
      primaryOverflow: currencies[0] || null
    };
  }

  function getSummaryMetrics(st) {
    const s = st || state;
    let walletTotal = 0;
    let freeWallet = 0;
    let allocatedWallet = 0;
    let overflowAccountCount = 0;

    s.accounts.forEach((acc) => {
      const allocByCur = {};
      (acc.allocations || []).forEach((al) => {
        allocByCur[al.currency] = round2((allocByCur[al.currency] || 0) + Math.max(0, Number(al.amount || 0)));
      });
      let accHasOverflow = false;
      (acc.balances || []).forEach((bal) => {
        const totalCur = round2(bal.amount || 0);
        const allocCur = round2(allocByCur[bal.currency] || 0);
        if (allocCur > Math.max(0, totalCur) + 0.01) accHasOverflow = true;
        const effectiveAllocCur = Math.min(Math.max(0, totalCur), allocCur);
        const freeCur = totalCur > 0 ? round2(totalCur - effectiveAllocCur) : 0;
        walletTotal += convertToBase(totalCur, bal.currency, s);
        allocatedWallet += convertToBase(effectiveAllocCur, bal.currency, s);
        freeWallet += convertToBase(freeCur, bal.currency, s);
      });
      if (accHasOverflow) overflowAccountCount += 1;
    });

    let investmentsTotal = 0;
    (s.investments || []).forEach((inv) => {
      if (inv.status === 'CLOSED') return;
      const m = getInvestmentMetrics(inv, s);
      investmentsTotal += convertToBase(m.marketValue, inv.currency, s);
    });

    let cardDebt = 0;
    (s.cards || []).forEach((c) => {
      cardDebt += convertToBase((c.unbilled || 0) + (c.billed || 0), c.currency, s);
    });

    let pendingReceivables = 0;
    let pendingPayables = 0;
    (s.transactions || []).forEach((tx) => {
      if (tx.type === 'RECEIVABLE' && !tx.isLoanSettled) {
        pendingReceivables += convertToBase(tx.amount, tx.currency, s);
      } else if (tx.type === 'PAYABLE' && !tx.isLoanSettled) {
        pendingPayables += convertToBase(tx.amount, tx.currency, s);
      }
    });

    const walletTotalR = round2(walletTotal);
    const investmentsTotalR = round2(investmentsTotal);
    const totalNetWorth = round2(walletTotalR + investmentsTotalR + pendingReceivables - pendingPayables - cardDebt);

    return {
      walletTotal: walletTotalR,
      freeWallet: round2(freeWallet),
      allocatedWallet: round2(allocatedWallet),
      overflowAccountCount,
      liquidCash: walletTotalR,
      lockedWallet: 0,
      investmentsTotal: investmentsTotalR,
      lockedAndInvestments: investmentsTotalR,
      cardDebt: round2(cardDebt),
      pendingReceivables: round2(pendingReceivables),
      pendingPayables: round2(pendingPayables),
      totalNetWorth
    };
  }

  function cardDay(value, fallback) {
    return Math.min(31, Math.max(1, Math.trunc(Number(value)) || fallback));
  }

  function cardMonthDate(year, month, day) {
    const last = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, last));
  }

  function cardMonthEnd(card, iso, offset = 0) {
    const [year, month] = String(iso).split('-').map(Number);
    return formatDateISO(cardMonthDate(year, month - 1 + offset, cardDay(card?.statementDay, 15)));
  }

  function autoStatementDate(card, date = todayISO()) {
    const close = cardMonthEnd(card, date);
    return date <= close ? close : cardMonthEnd(card, date, 1);
  }

  function statementInfo(card, end, today = todayISO(), savedDue) {
    const [year, month, day] = end.split('-').map(Number);
    const start = cardMonthDate(year, month - 2, cardDay(card?.statementDay, 15));
    start.setDate(start.getDate() + 1);
    const closing = new Date(year, month - 1, day);
    const dueDay = cardDay(card?.dueDay, 5);
    let due = cardMonthDate(year, month - 1, dueDay);
    if (due <= closing) due = cardMonthDate(year, month, dueDay);
    if (savedDue) due = new Date(savedDue + 'T00:00:00');
    const kind = end <= today ? 'BILLED' : 'UNBILLED';
    const hasDebt = kind === 'BILLED' && card?.billed > 0;
    const diff = Math.round((Date.parse(formatDateISO(due)) - Date.parse(today)) / 86400000);
    const slash = d => `${d.getMonth() + 1}/${d.getDate()}`;
    return {
      kind, end, start: formatDateISO(start), due: formatDateISO(due),
      monthNum: month, monthLabel: `${month}月帳單`, label: `${year}年${month}月帳單`,
      periodLabel: `${slash(start)} – ${slash(closing)}`,
      stmtDateLabel: `${slash(closing)} 截數`,
      dueLabel: `${due.getMonth() + 1}月${due.getDate()}日`,
      shortDueLabel: slash(due), daysToDue: diff,
      countdownText: diff < 0 ? (hasDebt ? `已逾期 ${-diff} 天` : '已過到期日')
        : diff === 0 ? '今日到期' : `${diff} 天後到期`,
      isOverdue: hasDebt && diff < 0,
      isUrgent: hasDebt && diff >= 0 && diff <= 5
    };
  }

  function getCardCalendar(card, bucket, today = todayISO()) {
    const close = cardMonthEnd(card, today);
    const last = close <= today ? close : cardMonthEnd(card, today, -1);
    const billed = statementInfo(card, last, today);
    const unbilled = statementInfo(card, cardMonthEnd(card, last, 1), today);
    const useBilled = bucket === 'BILLED' || (bucket !== 'UNBILLED' && card?.billed > 0);
    const active = useBilled ? billed : unbilled;
    return { ...active, billed, unbilled, active };
  }

  function getCreditCardCycle(card, bucket, today = todayISO(), s = state) {
    const cycle = getCardCalendar(card, bucket, today);
    const groups = new Map();
    let unknownAmount = Math.max(0, round2(card?.billed || 0));
    if (unknownAmount) {
      const { outstanding } = getCardPoolBreakdown(card.id, 'BILLED', s);
      for (const tx of s.transactions) {
        const amount = outstanding?.get(tx.id);
        if (!amount || tx.billingReview || !tx.billingStatement || !tx.billingDue) continue;
        const key = tx.billingStatement + '/' + tx.billingDue;
        if (!groups.has(key)) groups.set(key, {
          ...statementInfo(card, tx.billingStatement, today, tx.billingDue), amount:0
        });
        const row = groups.get(key);
        row.amount = round2(row.amount + amount);
        unknownAmount = round2(unknownAmount - amount);
      }
    }
    const statements = [...groups.values()].sort((a,b) => a.due.localeCompare(b.due));
    let active = cycle.active;
    if (active.kind === 'BILLED' && card?.billed > 0) {
      active = statements[0] || { ...cycle.billed, due:null, dueLabel:'待核對', shortDueLabel:'待核對',
        countdownText:'到期日待核對', daysToDue:null, isOverdue:false, isUrgent:false };
    }
    return { ...cycle, ...active, active, statements, unknownAmount };
  }

  function getAutoCardBillingBucket(card, date, today = todayISO()) {
    return autoStatementDate(card, date || today) <= today ? 'BILLED' : 'UNBILLED';
  }

  function cardBilling(card, date, chosenEnd, bucket) {
    const automatic = autoStatementDate(card, date || todayISO());
    let end = chosenEnd || automatic;
    // Older callers may supply only the two-bucket selection.
    if (!chosenEnd && bucket && bucket !== getAutoCardBillingBucket(card, date)) {
      const cycle = getCardCalendar(card);
      end = bucket === 'BILLED' ? cycle.billed.end : cycle.unbilled.end;
    }
    const info = statementInfo(card, end);
    return { billingStatement:end, billingBucket:info.kind, billingDue:info.due };
  }

  function cardStatementLabel(tx) {
    const end = tx.billingStatement;
    return end ? `${end.slice(0, 4)}年${Number(end.slice(5, 7))}月帳單`
      : tx.billingBucket === 'BILLED' ? '已出帳' : '未出帳';
  }

  // An r16 bucket does not tell us whether the user overrode the bank's closing date.
  // Preserve the recorded balances and flag only discrepancies for reconciliation.
  function initializeCardHistory(draft, card, cycle) {
    for (const tx of draft.transactions) {
      if (tx.accountKind !== 'CARD' || tx.accountId !== card.id || tx.billingStatement) continue;
      const bucket = tx.billingBucket || 'UNBILLED';
      Object.assign(tx, cardBilling(card, tx.date, null, bucket));
      if (tx.billingStatement !== autoStatementDate(card, tx.date || todayISO())) tx.billingReview = true;
      // A legacy bucket cannot prove a historical deadline.
      if (bucket === 'BILLED') delete tx.billingDue;
    }
    card.lastBillingClose = cycle.billed.end;
  }

  function rollCardStatement(draft, card, end) {
    // Record which purchases the funds cover before two statements share a bucket.
    reserveCardFunding(draft, card);
    let moved = round2(card.unbilled);
    const prepayments = [];
    for (const tx of draft.transactions) {
      if (tx.accountKind === 'CARD' && tx.accountId === card.id && tx.billingBucket === 'UNBILLED') {
        if (tx.billingStatement > end) {
          // Keep later purchases pending even when reopening after a long absence.
          const effect = { id: card.id, billed: 0, unbilled: 0 };
          applyTransactionEffect({ cards: [effect], accounts: [], investments: [] }, tx, 1);
          moved = round2(moved - effect.unbilled);
        } else {
          tx.billingBucket = 'BILLED';
        }
      }
      if (tx.toAccountKind === 'CARD' && tx.toAccountId === card.id) {
        if (tx.unbilledApplied) prepayments.push(tx);
        else tx.billingBucket = 'BILLED';
      }
      if (tx.cardReimbursement?.cardId === card.id && tx.cardReimbursement.bucket === 'UNBILLED') {
        tx.cardReimbursement.bucket = 'ALL';
      }
    }
    // Prepayments beyond the closing balance stay with the later purchases.
    // Retain the split on the original payment so reversal restores both balances.
    for (const tx of prepayments) {
      const pending = Math.min(tx.unbilledApplied, Math.max(0, -moved));
      moved = round2(moved + pending);
      tx.billedApplied = round2((tx.billedApplied || 0) + tx.unbilledApplied - pending);
      tx.unbilledApplied = pending;
      tx.billingBucket = pending ? 'UNBILLED' : 'BILLED';
      if (!pending) tx.paymentPriority = 'BILLED_FIRST';
    }
    card.billed = round2(card.billed + moved);
    card.unbilled = round2(card.unbilled - moved);
    card.lastBillingClose = end;
    return moved;
  }

  function refreshCardCycles(draft) {
    for (const card of draft.cards) {
      const cycle = getCardCalendar(card);
      if (!card.lastBillingClose) initializeCardHistory(draft, card, cycle);
      for (const tx of draft.transactions) {
        if (tx.accountKind !== 'CARD' || tx.accountId !== card.id) continue;
        if (!tx.billingDue && tx.billingStatement && tx.billingBucket === 'UNBILLED') {
          tx.billingDue = statementInfo(card, tx.billingStatement).due;
        }
        if (!tx.billingReview || tx.billingOriginal) continue;
        tx.billingOriginal = tx.billingBucket;
        tx.billingSuggested = autoStatementDate(card, tx.date || todayISO());
        tx.billingPossibleDue = statementInfo(card, tx.billingSuggested).due;
      }
      if (card.lastBillingClose < cycle.billed.end) rollCardStatement(draft, card, cycle.billed.end);
      if (card.billed > 0) {
        const { outstanding } = getCardPoolBreakdown(card.id, 'BILLED', draft);
        for (const tx of draft.transactions) {
          if (tx.billingDue || tx.billingReview || !outstanding.has(tx.id) || !tx.billingStatement) continue;
          tx.billingReview = true;
          tx.billingOriginal = tx.billingBucket;
          tx.billingSuggested = tx.billingStatement;
          tx.billingPossibleDue = statementInfo(card, tx.billingStatement).due;
        }
      }
    }
  }

  function getCardReviews(cardId, s = state) {
    const card = s.cards.find(c => c.id === cardId);
    if (!card) return [];
    const pending = s.transactions.filter(tx => tx.accountKind === 'CARD' && tx.accountId === cardId && tx.billingReview);
    if (!pending.length) return [];
    const { outstanding } = getCardPoolBreakdown(cardId, 'ALL', s);
    return pending.map(tx => {
      const end = tx.billingSuggested || autoStatementDate(card, tx.date);
      const amount = outstanding.get(tx.id) || 0;
      return { id:tx.id, title:tx.title, date:tx.date, original:tx.billingOriginal || tx.billingBucket,
        recorded:tx.billingStatement, recordedDue:tx.billingDue, end, due:tx.billingPossibleDue || statementInfo(card,end).due,
        amount, protected:amount < (tx.cashPaidSettled ?? tx.settledAmount ?? tx.amount) };
    });
  }

  function syncCardCycles() {
    if (!storageStatus.idbHydrated || replacing || !state.cards.some(card =>
      !card.lastBillingClose || card.lastBillingClose < getCardCalendar(card).billed.end)) return;
    const draft = cloneState();
    refreshCardCycles(draft);
    state = draft;
    notify();
  }

  function resolveBankAccountInfo(accId, balId, preferredCurrency, st) {
    const s = st || state;
    let acc = accId ? (s.accounts || []).find((a) => a.id === accId) : null;
    if (!acc) {
      for (let i = 0; i < (s.accounts || []).length; i++) {
        const a = s.accounts[i];
        const defB = (a.balances || []).find((b) => b.isDefaultPayment);
        if (defB) {
          return {
            key: `${a.id}::${defB.id}`,
            accountId: a.id,
            balanceId: defB.id,
            currency: defB.currency,
            balanceAmount: round2(defB.amount || 0),
            label: a.balances.length > 1 ? `${a.name} (${defB.currency})` : a.name,
            shortName: a.name
          };
        }
      }
      acc = (s.accounts || [])[0] || null;
    }
    if (!acc || !(acc.balances || []).length) return null;
    let bal = balId ? acc.balances.find((b) => b.id === balId) : null;
    if (!bal && preferredCurrency) bal = acc.balances.find((b) => b.currency === preferredCurrency);
    if (!bal) bal = acc.balances[0];
    return {
      key: `${acc.id}::${bal.id}`,
      accountId: acc.id,
      balanceId: bal.id,
      currency: bal.currency,
      balanceAmount: round2(bal.amount || 0),
      label: acc.balances.length > 1 ? `${acc.name} (${bal.currency})` : acc.name,
      shortName: acc.name
    };
  }

  function convertBetweenCurrencies(amount, fromCur, toCur, st) {
    if (!fromCur || !toCur || fromCur === toCur) return round2(amount);
    const s = st || state;
    const inBase = Number(amount) * (s.meta.fxRates[fromCur] || 1);
    const toRate = (s.meta.fxRates && s.meta.fxRates[toCur]) || 1;
    return round2(inBase / toRate);
  }

  function getCardPoolBreakdown(cardId, bucketFilter, st) {
    const s = st || state;
    const card = (s.cards || []).find((c) => c.id === cardId);
    if (!card) return { targetTotal: 0, outstanding:new Map(), pools: [], byBank: [] };

    const mode = bucketFilter || 'ALL';
    const targetTotal = mode === 'BILLED'
      ? Math.max(0, round2(card.billed || 0))
      : mode === 'UNBILLED'
      ? Math.max(0, round2(card.unbilled || 0))
      : Math.max(0, round2((card.billed || 0) + (card.unbilled || 0)));

    const mainBank = resolveBankAccountInfo(card.autoPayAccountId, card.autoPayBalanceId, card.currency, s);

    const outstanding = new Map();
    const poolTotals = {};
    const cardEntries = s.transactions.filter(tx =>
      (tx.accountKind === 'CARD' && tx.accountId === cardId) ||
      (tx.toAccountKind === 'CARD' && tx.toAccountId === cardId)).reverse().sort((a,b) =>
        (a.billingDue || a.billingStatement || a.date || '').localeCompare(b.billingDue || b.billingStatement || b.date || '') ||
        (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
    // Reconstruct the opening balance, then apply repayments to the oldest unpaid charges.
    // Replaying also covers legacy ledgers, edited payments and reversals.
    for (const bucket of ['BILLED', 'UNBILLED']) {
      if (mode !== 'ALL' && mode !== bucket) continue;
      const field = bucket === 'BILLED' ? 'billed' : 'unbilled';
      const entries = [];
      let movement = 0;
      for (const tx of cardEntries) {
        const effect = { id: cardId, billed: 0, unbilled: 0 };
        applyTransactionEffect({ cards: [effect], accounts: [], investments: [] }, tx, 1);
        if (!effect[field]) continue;
        entries.push({ id: tx.id, pool: tx.poolId || '__unassigned__', amount: effect[field], applications:tx.cardApplications });
        movement = round2(movement + effect[field]);
      }
      // Keep an advance payment on the charges it actually settled even after
      // another statement closes. Any unmatched legacy amount still uses FIFO.
      const byId = new Map(entries.map(entry => [entry.id,entry]));
      for (const entry of entries) {
        if (entry.amount >= 0 || !Array.isArray(entry.applications)) continue;
        for (const part of entry.applications) {
          const charge = byId.get(part.id);
          if (!charge || charge.amount <= 0 || !(part.amount > 0)) continue;
          const applied = Math.min(charge.amount, part.amount, -entry.amount);
          charge.amount = round2(charge.amount - applied);
          entry.amount = round2(entry.amount + applied);
        }
      }
      const queue = [];
      let credit = 0;
      let first = 0;
      entries.unshift({ pool: '__unassigned__', amount: round2(card[field] - movement) });
      for (const entry of entries) {
        let amount = round2(entry.amount - credit);
        credit = 0;
        if (amount > 0) queue.push({ id: entry.id, pool: entry.pool, amount });
        else {
          while (amount < 0 && first < queue.length) {
            const used = Math.min(-amount, queue[first].amount);
            queue[first].amount = round2(queue[first].amount - used);
            amount = round2(amount + used);
            if (!queue[first].amount) first++;
          }
          credit = -amount;
        }
      }
      for (const item of queue.slice(first)) {
        if (item.id) outstanding.set(item.id, item.amount);
        if (item.pool !== '__unassigned__') poolTotals[item.pool] = round2((poolTotals[item.pool] || 0) + item.amount);
      }
    }

    const poolsList = [];
    let taggedPositiveSum = 0;
    Object.keys(poolTotals).forEach((pid) => {
      const val = round2(poolTotals[pid]);
      if (val <= 0) return;
      const pObj = (s.pools || []).find((p) => p.id === pid) || { id: pid, name: '一般用途', color: '#9CA3AF' };
      const bankInfo = resolveBankAccountInfo(
        pObj.settlementAccountId || card.autoPayAccountId,
        pObj.settlementBalanceId || card.autoPayBalanceId,
        card.currency,
        s
      );
      poolsList.push({
        poolId: pObj.id,
        poolName: pObj.name,
        color: pObj.color || '#9CA3AF',
        amount: val,
        bank: bankInfo
      });
      taggedPositiveSum = round2(taggedPositiveSum + val);
    });

    if (targetTotal > 0) {
      if (taggedPositiveSum === 0) {
        poolsList.push({
          poolId: '__unassigned__',
          poolName: '未歸類／期初帳款',
          color: '#71717A',
          amount: targetTotal,
          bank: mainBank
        });
      } else if (taggedPositiveSum < targetTotal) {
        poolsList.push({
          poolId: '__unassigned__',
          poolName: '前期結轉／未分類餘額',
          color: '#71717A',
          amount: round2(targetTotal - taggedPositiveSum),
          bank: mainBank
        });
      } else if (taggedPositiveSum > targetTotal) {
        const ratio = targetTotal / taggedPositiveSum;
        let running = 0;
        poolsList.forEach((item, idx) => {
          if (idx === poolsList.length - 1) {
            item.amount = Math.max(0, round2(targetTotal - running));
          } else {
            item.amount = round2(item.amount * ratio);
            running = round2(running + item.amount);
          }
        });
      }
    } else {
      poolsList.length = 0;
    }

    const bankMap = new Map();
    poolsList.forEach((item) => {
      const bKey = item.bank ? item.bank.key : '__unassigned_bank__';
      if (!bankMap.has(bKey)) {
        bankMap.set(bKey, {
          key: bKey,
          accountId: item.bank ? item.bank.accountId : null,
          balanceId: item.bank ? item.bank.balanceId : null,
          label: item.bank ? item.bank.label : '未綁定找數戶口',
          shortName: item.bank ? item.bank.shortName : '未綁定戶口',
          bankCurrency: item.bank ? item.bank.currency : card.currency,
          bankBalance: item.bank ? item.bank.balanceAmount : 0,
          currency: card.currency,
          amount: 0,
          pools: []
        });
      }
      const entry = bankMap.get(bKey);
      entry.amount = round2(entry.amount + item.amount);
      entry.pools.push({ poolId: item.poolId, name: item.poolName, color: item.color, amount: item.amount });
    });

    return {
      targetTotal,
      outstanding,
      mainBank,
      pools: poolsList.sort((a, b) => b.amount - a.amount),
      byBank: Array.from(bankMap.values()).sort((a, b) => b.amount - a.amount)
    };
  }

  // Spend each transfer once, across both tabs. Reserve a transfer tied to a
  // particular account and purchase before distributing shared funds FIFO.
  function allocateCardFunding(s, card, breakdown = getCardPoolBreakdown(card.id, 'ALL', s)) {
    const used = new Map();
    const charges = [];
    const transfers = [];
    const banks = new Map(breakdown.pools.map(p => [p.poolId, p.bank?.key]));
    for (const tx of [...s.transactions].reverse()) {
      for (const use of tx.reimbursementUses || []) {
        used.set(use.id, round2((used.get(use.id) || 0) + use.amount));
      }
      const cr = tx.cardReimbursement;
      if (cr?.cardId === card.id && !cr.cleared && tx.toAccountId === breakdown.mainBank?.accountId &&
          tx.toBalanceId === breakdown.mainBank?.balanceId) transfers.push(tx);
      if (!breakdown.outstanding.has(tx.id)) continue;
      charges.push({id:tx.id, key:banks.get(tx.poolId), amount:breakdown.outstanding.get(tx.id),
        bucket:tx.billingBucket || 'UNBILLED', deadline:tx.billingDue || tx.billingStatement || tx.date || '', date:tx.date || ''});
    }
    charges.sort((a,b) => a.deadline.localeCompare(b.deadline) || a.date.localeCompare(b.date));
    const result = [];
    for (const tx of transfers) {
      const cr = tx.cardReimbursement;
      const key = tx.accountId + '::' + tx.balanceId;
      let available = round2((cr.amountInCardCur ?? tx.settledAmount) - (used.get(tx.id) || 0));
      if (available <= 0) continue;
      const reserved = new Set(cr.chargeIds || []);
      const eligible = charges.filter(c => c.key === key && c.amount > 0);
      eligible.sort((a,b) => {
        const rank = c => reserved.has(c.id) ? 0 : c.bucket === cr.bucket || cr.bucket === 'ALL' ? 1 : 2;
        return rank(a) - rank(b);
      });
      for (const charge of eligible) {
        if (available <= 0) break;
        if (cr.bucket === 'UNBILLED' && charge.bucket !== cr.bucket && !reserved.has(charge.id)) continue;
        const amount = Math.min(available, charge.amount);
        result.push({id:tx.id, chargeId:charge.id, key, bucket:charge.bucket, amount});
        available = round2(available - amount);
        charge.amount = round2(charge.amount - amount);
      }
    }
    return result;
  }

  function reserveCardFunding(draft, card) {
    const reservations = new Map();
    for (const part of allocateCardFunding(draft, card)) {
      if (!reservations.has(part.id)) reservations.set(part.id, []);
      reservations.get(part.id).push(part.chargeId);
    }
    for (const tx of draft.transactions) {
      if (reservations.has(tx.id)) tx.cardReimbursement.chargeIds = reservations.get(tx.id);
    }
  }

  function getCardSettlementPlan(cardId, bucketFilter, st) {
    const s = st || state;
    const card = (s.cards || []).find((c) => c.id === cardId);
    if (!card) {
      return {
        targetTotal: 0,
        currency: s.meta.baseCurrency,
        mainBank: null,
        inboundTransfers: [],
        mainBankSelfAmount: 0,
        mainBankSelfPools: [],
        totalInboundRequired: 0,
        totalInboundRemaining: 0,
        totalInboundDone: 0,
        mainBankAfterInbound: 0,
        mainBankAfterPay: 0,
        isMainBankSufficientAfterInbound: true,
        pools: [],
        byBank: []
      };
    }

    const mode = bucketFilter || 'ALL';
    const bd = getCardPoolBreakdown(cardId, mode, s);
    const mainBank = bd.mainBank;
    const mainKey = mainBank ? mainBank.key : null;

    const reimbursedByFromKey = {};
    for (const part of allocateCardFunding(s, card, mode === 'ALL' ? bd : undefined)) {
      if (mode !== 'ALL' && part.bucket !== mode) continue;
      reimbursedByFromKey[part.key] = round2((reimbursedByFromKey[part.key] || 0) + part.amount);
    }

    const inboundTransfers = [];
    let mainBankSelfAmount = 0;
    const mainBankSelfPools = [];

    bd.byBank.forEach((b) => {
      if (mainKey && b.key === mainKey) {
        mainBankSelfAmount = round2(mainBankSelfAmount + b.amount);
        b.pools.forEach((p) => mainBankSelfPools.push(p));
      } else {
        const doneAmt = Math.min(b.amount, round2(reimbursedByFromKey[b.key] || 0));
        const remAmt = Math.max(0, round2(b.amount - doneAmt));
        const remInSourceCur = convertBetweenCurrencies(remAmt, card.currency, b.bankCurrency, s);
        inboundTransfers.push({
          fromKey: b.key,
          fromAccountId: b.accountId,
          fromBalanceId: b.balanceId,
          fromLabel: b.label,
          fromShortName: b.shortName,
          fromCurrency: b.bankCurrency,
          fromBalance: b.bankBalance,
          toKey: mainKey,
          toAccountId: mainBank ? mainBank.accountId : null,
          toBalanceId: mainBank ? mainBank.balanceId : null,
          toLabel: mainBank ? mainBank.label : '未設定主找數戶口',
          toCurrency: mainBank ? mainBank.currency : card.currency,
          cardCurrency: card.currency,
          requiredAmount: b.amount,
          alreadyReimbursed: doneAmt,
          remainingAmount: remAmt,
          remainingInSourceCur: remInSourceCur,
          isDone: remAmt === 0,
          pools: b.pools
        });
      }
    });

    const totalInboundRequired = round2(inboundTransfers.reduce((acc, x) => acc + x.requiredAmount, 0));
    const totalInboundDone = round2(inboundTransfers.reduce((acc, x) => acc + x.alreadyReimbursed, 0));
    const totalInboundRemaining = round2(inboundTransfers.reduce((acc, x) => acc + x.remainingAmount, 0));

    const mainCur = mainBank ? mainBank.currency : card.currency;
    const mainBalNow = mainBank ? mainBank.balanceAmount : 0;
    const remInboundInMainCur = convertBetweenCurrencies(totalInboundRemaining, card.currency, mainCur, s);
    const totalDueInMainCur = convertBetweenCurrencies(bd.targetTotal, card.currency, mainCur, s);

    const mainBankAfterInbound = round2(mainBalNow + remInboundInMainCur);
    const mainBankAfterPay = round2(mainBankAfterInbound - totalDueInMainCur);

    return {
      targetTotal: bd.targetTotal,
      currency: card.currency,
      mainBank,
      inboundTransfers,
      mainBankSelfAmount,
      mainBankSelfPools,
      totalInboundRequired,
      totalInboundDone,
      totalInboundRemaining,
      mainBankAfterInbound,
      mainBankAfterPay,
      isMainBankSufficientAfterInbound: mainBankAfterPay >= -0.01,
      pools: bd.pools,
      byBank: bd.byBank
    };
  }

  function applyReimbursements(draft, items) {
    // items: [{ cardId, cardName, bucket, fromAccountId, fromBalanceId, toAccountId, toBalanceId, amountInCardCur, cardCurrency, note }]
    if (!Array.isArray(items) || !items.length) return 0;
    const today = todayISO();
    const time = nowTimeHM();
    let count = 0;

    items.forEach((it) => {
      const amtCard = round2(it.amountInCardCur);
      if (amtCard <= 0 || !it.fromAccountId || !it.toAccountId) return;
      if (it.fromAccountId === it.toAccountId && it.fromBalanceId === it.toBalanceId) return;

      const fromAcc = draft.accounts.find((a) => a.id === it.fromAccountId);
      const toAcc = draft.accounts.find((a) => a.id === it.toAccountId);
      if (!fromAcc || !toAcc) return;
      const fromBal = it.fromBalanceId ? fromAcc.balances.find((b) => b.id === it.fromBalanceId) : fromAcc.balances[0];
      const toBal = it.toBalanceId ? toAcc.balances.find((b) => b.id === it.toBalanceId) : toAcc.balances[0];
      if (!fromBal || !toBal) return;

      const cardObj = draft.cards.find((c) => c.id === it.cardId);
      const cardCur = it.cardCurrency || (cardObj ? cardObj.currency : draft.meta.baseCurrency);
      const cardLabel = it.cardName || (cardObj ? cardObj.name : '信用卡');

      const deductFromAmt = convertBetweenCurrencies(amtCard, cardCur, fromBal.currency, draft);
      const creditToAmt = convertBetweenCurrencies(amtCard, cardCur, toBal.currency, draft);

      const tx = {
        id: uid('tx_reimb'),
        type: 'TRANSFER',
        title: `找數歸墊：${fromAcc.name} ➔ ${toAcc.name}`,
        amount: deductFromAmt,
        currency: fromBal.currency,
        settledAmount: creditToAmt,
        settledCurrency: toBal.currency,
        accountKind: 'ACCOUNT',
        accountId: fromAcc.id,
        balanceId: fromBal.id,
        toAccountKind: 'ACCOUNT',
        toAccountId: toAcc.id,
        toBalanceId: toBal.id,
        categoryId: null,
        subCategoryId: null,
        subCategoryName: '',
        poolId: null,
        cardReimbursement: {
          cardId: it.cardId || null,
          bucket: it.bucket || 'ALL',
          amountInCardCur: amtCard,
          cleared: false
        },
        date: today,
        time,
        note: it.note || `為「${cardLabel}」主找數戶口歸墊資金`
      };

      applyTransactionEffect(draft, tx, 1);
      draft.transactions.unshift(tx);
      count++;
    });

    return count;
  }

  function applyCardPayments(draft, cardId, payments, targetMode) {
    const card = draft.cards.find((c) => c.id === cardId);
    if (!card || !Array.isArray(payments) || !payments.length) return 0;

    const today = todayISO();
    const time = nowTimeHM();
    let count = 0;

    payments.forEach(p => {
      const payAmt = round2(p.amount);
      if (payAmt <= 0 || !p.fromAccountId || payAmt > round2(card.billed + card.unbilled)) return;
      const fromAcc = draft.accounts.find((a) => a.id === p.fromAccountId);
      if (!fromAcc) return;
      const fromBal = p.fromBalanceId
        ? fromAcc.balances.find((b) => b.id === p.fromBalanceId)
        : fromAcc.balances[0];
      if (!fromBal) return;

      const bankDeduct = convertBetweenCurrencies(payAmt, card.currency, fromBal.currency, draft);

      let billedApplied = 0;
      let unbilledApplied = 0;
      if (targetMode === 'UNBILLED_FIRST') {
        const availUnbilled = Math.max(0, round2(card.unbilled || 0));
        unbilledApplied = Math.min(payAmt, availUnbilled);
        billedApplied = round2(payAmt - unbilledApplied);
      } else {
        const availBilled = Math.max(0, round2(card.billed || 0));
        billedApplied = Math.min(payAmt, availBilled);
        unbilledApplied = round2(payAmt - billedApplied);
      }

      const tx = {
        id: uid('tx_cardpay'),
        type: 'TRANSFER',
        title: `主戶找數 · ${card.name}`,
        amount: bankDeduct,
        currency: fromBal.currency,
        settledAmount: payAmt,
        settledCurrency: card.currency,
        accountKind: 'ACCOUNT',
        accountId: fromAcc.id,
        balanceId: fromBal.id,
        toAccountKind: 'CARD',
        toAccountId: card.id,
        toBalanceId: null,
        billedApplied,
        unbilledApplied,
        paymentPriority: targetMode === 'UNBILLED_FIRST' ? 'UNBILLED_FIRST' : 'BILLED_FIRST',
        reimbursementUses: [],
        billingBucket: billedApplied > 0 && unbilledApplied === 0 ? 'BILLED' : 'UNBILLED',
        categoryId: null,
        subCategoryId: null,
        subCategoryName: '',
        poolId: null,
        date: today,
        time,
        note: p.note || `由 ${fromAcc.name} 扣款找數`
      };

      assignPaymentUses(draft, tx);
      draft.transactions.unshift(tx);
      count++;
    });

    return count;
  }

  function assignPaymentUses(draft, tx) {
    const before = getCardPoolBreakdown(tx.toAccountId, 'ALL', draft);
    const card = draft.cards.find(c => c.id === tx.toAccountId);
    const funding = allocateCardFunding(draft, card, before);
    tx.cardApplications = [];
    applyTransactionEffect(draft, tx, 1);
    draft.transactions.unshift(tx);
    const after = getCardPoolBreakdown(tx.toAccountId, 'ALL', draft);
    draft.transactions.shift();
    const paid = new Map();
    for (const [id, amount] of before.outstanding) {
      const applied = round2(amount - (after.outstanding.get(id) || 0));
      if (applied <= 0) continue;
      paid.set(id, applied);
      tx.cardApplications.push({id, amount:applied});
    }
    const uses = new Map();
    for (const part of funding) {
      const remaining = paid.get(part.chargeId) || 0;
      if (remaining <= 0) continue;
      const amount = Math.min(remaining, part.amount);
      uses.set(part.id, round2((uses.get(part.id) || 0) + amount));
      paid.set(part.chargeId, round2(remaining - amount));
    }
    tx.reimbursementUses = Array.from(uses, ([id, amount]) => ({id, amount}));
  }

  function getAllCardsTransferPlan(bucketFilter, st) {
    const s = st || state;
    const mode = bucketFilter || 'BILLED';
    const routeMap = new Map();
    const mainBankPayMap = new Map();
    let grandDebtBase = 0;
    let grandTransferRemainingBase = 0;
    let grandTransferRequiredBase = 0;

    (s.cards || []).forEach((card) => {
      const plan = getCardSettlementPlan(card.id, mode, s);
      if (plan.targetTotal <= 0) return;

      const cardDebtBase = convertToBase(plan.targetTotal, card.currency, s);
      grandDebtBase = round2(grandDebtBase + cardDebtBase);
      grandTransferRequiredBase = round2(grandTransferRequiredBase + convertToBase(plan.totalInboundRequired, card.currency, s));
      grandTransferRemainingBase = round2(grandTransferRemainingBase + convertToBase(plan.totalInboundRemaining, card.currency, s));

      // Aggregate per-Main-Bank total upcoming autopay deduction
      if (plan.mainBank) {
        const mKey = plan.mainBank.key;
        if (!mainBankPayMap.has(mKey)) {
          mainBankPayMap.set(mKey, {
            key: mKey,
            accountId: plan.mainBank.accountId,
            balanceId: plan.mainBank.balanceId,
            label: plan.mainBank.label,
            currency: plan.mainBank.currency,
            currentBalance: plan.mainBank.balanceAmount,
            totalPayInMainCur: 0,
            totalInboundRemInMainCur: 0,
            cards: []
          });
        }
        const mEntry = mainBankPayMap.get(mKey);
        const payInMain = convertBetweenCurrencies(plan.targetTotal, card.currency, plan.mainBank.currency, s);
        const inRemInMain = convertBetweenCurrencies(plan.totalInboundRemaining, card.currency, plan.mainBank.currency, s);
        mEntry.totalPayInMainCur = round2(mEntry.totalPayInMainCur + payInMain);
        mEntry.totalInboundRemInMainCur = round2(mEntry.totalInboundRemInMainCur + inRemInMain);
        mEntry.cards.push({
          cardId: card.id,
          cardName: card.name,
          last4: card.last4,
          currency: card.currency,
          amount: plan.targetTotal
        });
      }

      // Aggregate cross-bank transfer routes: (fromBank -> toMainBank)
      plan.inboundTransfers.forEach((tr) => {
        const rKey = `${tr.fromKey}==>${tr.toKey}`;
        if (!routeMap.has(rKey)) {
          routeMap.set(rKey, {
            routeKey: rKey,
            fromKey: tr.fromKey,
            fromAccountId: tr.fromAccountId,
            fromBalanceId: tr.fromBalanceId,
            fromLabel: tr.fromLabel,
            fromShortName: tr.fromShortName,
            fromCurrency: tr.fromCurrency,
            toKey: tr.toKey,
            toAccountId: tr.toAccountId,
            toBalanceId: tr.toBalanceId,
            toLabel: tr.toLabel,
            toCurrency: tr.toCurrency,
            totalRequiredBase: 0,
            totalRemainingBase: 0,
            totalRemainingInToCur: 0,
            isDone: true,
            breakdown: []
          });
        }
        const rEntry = routeMap.get(rKey);
        rEntry.totalRequiredBase = round2(rEntry.totalRequiredBase + convertToBase(tr.requiredAmount, card.currency, s));
        rEntry.totalRemainingBase = round2(rEntry.totalRemainingBase + convertToBase(tr.remainingAmount, card.currency, s));
        rEntry.totalRemainingInToCur = round2(
          rEntry.totalRemainingInToCur + convertBetweenCurrencies(tr.remainingAmount, card.currency, tr.toCurrency, s)
        );
        if (!tr.isDone) rEntry.isDone = false;
        rEntry.breakdown.push({
          cardId: card.id,
          cardName: card.name,
          last4: card.last4,
          currency: card.currency,
          requiredAmount: tr.requiredAmount,
          remainingAmount: tr.remainingAmount,
          isDone: tr.isDone,
          pools: tr.pools
        });
      });
    });

    const routes = Array.from(routeMap.values()).sort((a, b) => b.totalRemainingBase - a.totalRemainingBase);
    const mainBanks = Array.from(mainBankPayMap.values()).map((m) => {
      const afterInbound = round2(m.currentBalance + m.totalInboundRemInMainCur);
      const afterPay = round2(afterInbound - m.totalPayInMainCur);
      return Object.assign({}, m, { afterInbound, afterPay, isSufficient: afterPay >= -0.01 });
    }).sort((a, b) => b.totalPayInMainCur - a.totalPayInMainCur);

    return {
      grandDebtBase,
      grandTransferRequiredBase,
      grandTransferRemainingBase,
      pendingRouteCount: routes.filter((r) => !r.isDone).length,
      routes,
      mainBanks
    };
  }

  function getAllCardsSettlementSummary(bucketFilter, st) {
    // Kept for backwards compatibility
    const plan = getAllCardsTransferPlan(bucketFilter, st);
    return { grandBase: plan.grandDebtBase, banks: plan.mainBanks };
  }

  function getDefaultExpenseSourceKey(st) {
    const s = st || state;
    const saved = s.meta && s.meta.defaultExpenseSource;
    if (saved) {
      if (saved.startsWith('CARD::')) {
        const cid = saved.split('::')[1];
        if ((s.cards || []).some((c) => c.id === cid)) return saved;
      } else if (saved.startsWith('ACCOUNT::')) {
        const parts = saved.split('::');
        const acc = (s.accounts || []).find((a) => a.id === parts[1]);
        if (acc && (acc.balances || []).some((b) => b.id === parts[2])) return saved;
      }
    }
    for (let i = 0; i < (s.accounts || []).length; i++) {
      const a = s.accounts[i];
      const defB = (a.balances || []).find((b) => b.isDefaultPayment);
      if (defB) return `ACCOUNT::${a.id}::${defB.id}`;
    }
    if ((s.accounts || []).length && (s.accounts[0].balances || []).length) {
      return `ACCOUNT::${s.accounts[0].id}::${s.accounts[0].balances[0].id}`;
    }
    if ((s.cards || []).length) {
      return `CARD::${s.cards[0].id}::`;
    }
    return '';
  }

  function getAccountLinkedDeposits(accId, st) {
    const s = st || state;
    const items = (s.investments || []).filter(
      (inv) => inv.type === 'FIXED_DEPOSIT' && inv.status !== 'CLOSED' && inv.linkedAccountId === accId
    );
    let totalBase = 0;
    const byCur = {};
    items.forEach((inv) => {
      const val = round2(inv.principal || inv.currentValue || 0);
      const cur = inv.currency || s.meta.baseCurrency;
      totalBase = round2(totalBase + convertToBase(val, cur, s));
      byCur[cur] = round2((byCur[cur] || 0) + val);
    });
    return {
      count: items.length,
      items,
      totalBase,
      byCurrency: byCur
    };
  }

  function getInvestmentMetrics(inv, st) {
    if (!inv) return { isTerm: false, isFD: false, isTBill: false, isInsurance: false, marketValue: 0, accountValue: 0, surrenderValue: 0, fpdaBalance: 0, principal: 0, pnl: 0, pnlPct: 0, cumulativeDividends: 0, cumulativeRedeemed: 0, cumulativeCharges: 0, expectedInterest: 0, maturityTotal: 0, totalDays: 0, elapsedDays: 0, remainingDays: null, progressPct: 0, isMatured: false, impliedApr: 0 };
    const s = st || state;
    const isFD = inv.type === 'FIXED_DEPOSIT';
    const isTBill = inv.type === 'TBILL';
    const isInsurance = inv.type === 'INSURANCE';
    const isTerm = isFD || isTBill;
    const principal = Math.max(0, round2(inv.principal || 0));
    const faceValue = inv.faceValue ? Math.max(0, round2(inv.faceValue)) : null;
    const apr = Number(inv.apr || 0);

    if (isInsurance) {
      const accountValue = Math.max(0, round2(inv.currentValue != null ? inv.currentValue : 0));
      const surrenderValue = inv.surrenderValue != null ? Math.max(0, round2(inv.surrenderValue)) : accountValue;
      const fpdaBalance = Math.max(0, round2(inv.fpdaBalance || 0));
      const cumulativeDividends = Math.max(0, round2(inv.cumulativeDividends || 0));
      const cumulativeRedeemed = Math.max(0, round2(inv.cumulativeRedeemed || 0));
      const cumulativeCharges = Math.max(0, round2(inv.cumulativeCharges || 0));
      const valMode = (s && s.meta && s.meta.policyValuationMode) === 'SURRENDER' ? 'SURRENDER' : 'ACCOUNT';
      const basePolicyVal = valMode === 'SURRENDER' ? surrenderValue : accountValue;
      const marketValue = round2(basePolicyVal + fpdaBalance);
      // Total Policy Return: (Account Value - Principal) + ALL historical cumulative dividends (never drops on FPDA redeem!)
      const pnl = round2((accountValue - principal) + cumulativeDividends);
      const pnlPct = principal > 0 ? round2((pnl / principal) * 100) : 0;
      return {
        isTerm: false,
        isFD: false,
        isTBill: false,
        isInsurance: true,
        valuationMode: valMode,
        principal,
        accountValue,
        surrenderValue,
        fpdaBalance,
        marketValue,
        faceValue: null,
        pnl,
        pnlPct,
        cumulativeDividends,
        cumulativeRedeemed,
        cumulativeCharges,
        expectedInterest: 0,
        impliedApr: 0,
        maturityTotal: marketValue,
        totalDays: 0,
        elapsedDays: 0,
        remainingDays: null,
        progressPct: 0,
        isMatured: false
      };
    }

    const parseISO = (iso) => {
      if (!iso) return null;
      const p = String(iso).split('-').map(Number);
      if (p.length !== 3 || !p[0]) return null;
      return new Date(p[0], p[1] - 1, p[2]);
    };

    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startD = parseISO(inv.startDate);
    const matD = parseISO(inv.maturityDate);

    let totalDays = 0;
    let elapsedDays = 0;
    let remainingDays = null;
    let progressPct = 0;
    let isMatured = false;

    if (matD) {
      remainingDays = Math.round((matD.getTime() - todayMid.getTime()) / 86400000);
      isMatured = remainingDays <= 0;
      if (startD && matD.getTime() > startD.getTime()) {
        totalDays = Math.max(1, Math.round((matD.getTime() - startD.getTime()) / 86400000));
        elapsedDays = Math.max(0, Math.min(totalDays, Math.round((todayMid.getTime() - startD.getTime()) / 86400000)));
        progressPct = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));
      } else {
        totalDays = isTBill ? 0 : 180;
        progressPct = isMatured ? 100 : (isTBill ? 0 : 50);
      }
    }

    let expectedInterest = 0;
    let impliedApr = apr;
    if (isFD) {
      const daysForCalc = totalDays > 0 ? totalDays : 180;
      expectedInterest = apr > 0 ? round2(principal * (apr / 100) * (daysForCalc / 365)) : 0;
    } else if (isTBill) {
      if (faceValue && faceValue > principal) {
        expectedInterest = round2(faceValue - principal);
        if (principal > 0 && totalDays > 0) {
          impliedApr = round2((expectedInterest / principal) * (365 / totalDays) * 100);
        }
      } else if (apr > 0) {
        const daysForCalc = totalDays > 0 ? totalDays : 180;
        expectedInterest = round2(principal * (apr / 100) * (daysForCalc / 365));
      }
    }

    const maturityTotal = isTBill && faceValue && faceValue > 0
      ? faceValue
      : round2(principal + expectedInterest);

    const marketValue = isFD
      ? principal
      : round2(inv.currentValue != null ? inv.currentValue : principal);

    const pnl = isFD
      ? expectedInterest
      : round2(marketValue - principal);

    const pnlPct = principal > 0 ? round2((pnl / principal) * 100) : 0;

    return {
      isTerm,
      isFD,
      isTBill,
      isInsurance: false,
      principal,
      accountValue: marketValue,
      surrenderValue: marketValue,
      fpdaBalance: 0,
      marketValue,
      faceValue,
      pnl,
      pnlPct,
      cumulativeDividends: Math.max(0, round2(inv.cumulativeDividends || 0)),
      cumulativeRedeemed: 0,
      cumulativeCharges: 0,
      expectedInterest,
      impliedApr,
      maturityTotal,
      totalDays,
      elapsedDays,
      remainingDays,
      progressPct,
      isMatured
    };
  }

  function checkSufficientBalance(accountId, balanceId, requiredAmount, requiredCurrency, st) {
    const s = st || state;
    const acc = (s.accounts || []).find((a) => a.id === accountId);
    if (!acc || !(acc.balances || []).length) {
      return { ok: false, available: 0, required: round2(requiredAmount), shortfall: round2(requiredAmount), bankCurrency: requiredCurrency || s.meta.baseCurrency, accountLabel: '未指定帳戶' };
    }
    const bal = (balanceId ? acc.balances.find((b) => b.id === balanceId) : null)
      || (requiredCurrency ? acc.balances.find((b) => b.currency === requiredCurrency) : null)
      || acc.balances[0];
    const reqInBankCur = convertBetweenCurrencies(Math.max(0, round2(requiredAmount || 0)), requiredCurrency || bal.currency, bal.currency, s);
    const avail = round2(bal.amount || 0);
    const shortfall = Math.max(0, round2(reqInBankCur - avail));
    return {
      ok: avail + 0.005 >= reqInBankCur,
      available: avail,
      required: reqInBankCur,
      shortfall,
      bankCurrency: bal.currency,
      balanceId: bal.id,
      accountLabel: acc.balances.length > 1 ? `${acc.name} (${bal.currency})` : acc.name
    };
  }

  function getDcaStatus(inv) {
    if (!inv || inv.type !== 'STOCK_ETF' || inv.status === 'CLOSED' || !inv.dca || !inv.dca.enabled || Number(inv.dca.amount || 0) <= 0) {
      return { enabled: false, isDue: false, isSoon: false, nextDueDate: null, freqLabel: '' };
    }
    const dca = inv.dca;
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const todayD = now.getDate();
    const todayMid = new Date(y, m, todayD);
    const curYM = `${y}-${String(m + 1).padStart(2, '0')}`;
    const last = dca.lastExecutedDate || '';
    const freq = dca.frequency || 'MONTHLY';

    const parseISO = (iso) => {
      if (!iso) return null;
      const p = String(iso).split('-').map(Number);
      return p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : null;
    };

    let nextD;
    let isDue = false;
    let freqLabel = '';

    if (freq === 'MONTHLY') {
      const dom = Math.min(28, Math.max(1, Number(dca.dayOfMonth || 15)));
      freqLabel = `每月 ${dom} 日`;
      const doneThisMonth = last.startsWith(curYM);
      if (doneThisMonth) {
        nextD = new Date(y, m + 1, dom);
        isDue = false;
      } else {
        nextD = new Date(y, m, dom);
        isDue = todayD >= dom;
      }
    } else {
      const stepDays = freq === 'WEEKLY' ? 7 : 14;
      freqLabel = freq === 'WEEKLY' ? '每週' : '每兩週';
      const lastD = parseISO(last);
      if (!lastD) {
        nextD = todayMid;
        isDue = true;
      } else {
        nextD = new Date(lastD.getTime() + stepDays * 86400000);
        isDue = todayMid.getTime() >= nextD.getTime();
      }
    }

    const diffDays = Math.round((nextD.getTime() - todayMid.getTime()) / 86400000);
    const isSoon = !isDue && diffDays >= 0 && diffDays <= 3;

    return {
      enabled: true,
      isDue,
      isSoon,
      diffDays,
      nextDueDate: formatDateISO(nextD),
      freqLabel
    };
  }

  function cleanNumeric(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const str = String(val == null ? '' : val).replace(/[,$\sA-Za-z¥]/g, '');
    const n = parseFloat(str);
    return Number.isFinite(n) ? n : 0;
  }

  function inferPolicyKind(inv) {
    if (!inv) return 'ILAS';
    if (inv.policyKind === 'SAVINGS' || inv.policyKind === 'ILAS') return inv.policyKind;
    const nm = String(inv.name || '');
    const ps = inv.policySchedule || {};
    if (
      /儲蓄|愛無憂|年金|終身壽險/.test(nm) ||
      Number(ps.medicalRiderAmount || 0) > 0 ||
      Boolean(ps.savingsEndYear)
    ) {
      return 'SAVINGS';
    }
    return 'ILAS';
  }

  function brokerIdentity(broker, ref) {
    const name = String(broker || '').trim();
    const account = String(ref || '').trim();
    if (account && /^(?:IBKR|Interactive\s*Brokers)$/i.test(name)) {
      return ['Interactive Brokers', account.toUpperCase()];
    }
    return [name, account];
  }

  function validCalendarDate(value) {
    const iso = String(value || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const date = new Date(iso + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === iso ? iso : null;
  }

  function getSnapshotGroupKey(sn) {
    if (!sn) return 'STATEMENT';
    if (sn.source === 'POLICY_SYNC') return 'POLICY_SYNC::' + JSON.stringify((sn.items || []).map(it => it.id || it.ticker || it.name).sort());
    const [broker, ref] = brokerIdentity(sn.broker || sn.source || 'BROKER', sn.accountRef || sn.brokerAccountId);
    return ref ? `${broker}::${ref}` : broker;
  }

  function getSnapshotGroupLabel(sn) {
    if (!sn) return '結單';
    if (sn.source === 'POLICY_SYNC') return (sn.items || []).map(it => it.name || it.ticker).join('、') || '保單結單';
    const broker = String(sn.broker || '券商結單').trim();
    const ref = String(sn.accountRef || sn.brokerAccountId || '').trim();
    return ref ? `${broker} ${ref}` : broker;
  }

  // Each statement supplies totals for an inclusive interval, not daily transactions.
  // Choose the greatest non-overlapping coverage per account. Prefer one cumulative
  // statement over an equally complete set of shorter reports, then the newest revision.
  function selectStatementPeriods(list, window) {
    const byAccount = new Map();
    const notes = Object.create(null);
    const selected = [];
    for (const sn of list) {
      const ps = sn.periodSummary;
      if (!ps || !['netDividends','realizedPnl','commissions','brokerInterest'].some(k => ps[k]?.length)) continue;
      const key = getSnapshotGroupKey(sn);
      if (!byAccount.has(key)) byAccount.set(key, []);
      byAccount.get(key).push(sn);
    }
    for (const statements of byAccount.values()) {
      const periods = [];
      for (const sn of statements) {
        const start = validCalendarDate(sn.periodStart);
        const end = validCalendarDate(sn.periodEnd || sn.date);
        if (!start || !end || start > end) {
          // Preserve a lone legacy total for the all-time view only.
          if (!sn.periodStart && end && !window.bounded && statements.length === 1) {
            selected.push({sn});
            notes[sn.id] = 'legacy';
          } else notes[sn.id] = 'unknown';
        } else if (window.bounded && (start < window.start || end > window.end)) {
          notes[sn.id] = 'outside';
        } else periods.push({sn,start,end});
      }
      // Input is newest first. Stable ordering makes the first exact tie win.
      periods.sort((a,b) => a.end.localeCompare(b.end));
      const best = [{days:0, count:0}];
      for (const p of periods) {
        let lo = 0, hi = best.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (periods[mid].end < p.start) lo = mid + 1;
          else hi = mid;
        }
        const prev = best[lo], skip = best[best.length - 1];
        const days = prev.days + daysBetweenISO(p.start, p.end) + 1;
        const count = prev.count + 1;
        const use = days > skip.days || (days === skip.days &&
          (count < skip.count || (count === skip.count && p.sn.date > skip.item.sn.date)));
        best.push(use ? {days,count,prev,item:p} : skip);
      }
      const chosen = new Set();
      for (let step = best[best.length - 1]; step.item; step = step.prev) chosen.add(step.item);
      selected.push(...chosen);
      for (const p of periods) {
        if (chosen.has(p)) continue;
        notes[p.sn.id] = Array.from(chosen).some(c => c.start <= p.start && c.end >= p.end)
          ? 'covered' : 'partial';
      }
    }
    const ranges = new Set(selected.map(p => p.start ? p.start + ' 至 ' + p.end : ''));
    return {selected, notes, coverage:ranges.size === 1 ? [...ranges][0] : ''};
  }

  function getStatementPerformance(state, invWindow, stmtGroupFilter) {
    const baseCur = state.meta.baseCurrency;
    const seen = new Set();
    const all = (state.wealthSnapshots || []).filter(sn => {
      if (!sn || !sn.date) return false;
      const id = sn.source ? snapshotIdentity(sn) : sn.id;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    const totals = sn => {
      const convert = n => convertBetweenCurrencies(n, sn.baseCurrency || baseCur, baseCur, state);
      const value = Number(sn.totalValueBase || 0), principal = Number(sn.totalPrincipalBase || 0);
      return { totalValueBase: convert(value), totalPrincipalBase: convert(principal),
        totalPnlBase: convert(sn.totalPnlBase ?? value - principal) };
    };
    const inPeriod = invWindow.bounded
      ? all.filter((sn) => sn.date >= invWindow.start && sn.date <= invWindow.end)
      : all;

    // Sort newest first for display list
    const allDesc = [...inPeriod].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    // Build account/source filter chips
    const groupMap = new Map();
    allDesc.forEach((sn) => {
      const gKey = getSnapshotGroupKey(sn);
      const gLabel = getSnapshotGroupLabel(sn);
      if (!groupMap.has(gKey)) {
        groupMap.set(gKey, { key: gKey, label: gLabel, items: [] });
      }
      groupMap.get(gKey).items.push(sn);
    });
    const groups = Array.from(groupMap.values());
    const activeGroupKey = stmtGroupFilter !== 'ALL' && groupMap.has(stmtGroupFilter) ? stmtGroupFilter : 'ALL';
    const activeGroupLabel = activeGroupKey === 'ALL' ? '全部結單' : groupMap.get(activeGroupKey).label;
    const displayList = activeGroupKey === 'ALL' ? allDesc : groupMap.get(activeGroupKey).items;

    // Chronological ascending list for the currently selected scope ("全部結單" or single account)
    const ascRaw = [...displayList].reverse();

    // Keep every valuation for the chart, even when an overlapping period total is excluded.
    const periods = selectStatementPeriods(displayList, invWindow);
    let sumPeriodDivBase = 0;
    let sumPeriodRealizedBase = 0;
    let sumPeriodCommBase = 0;
    let sumPeriodInterestBase = 0;
    let hasPeriodMetrics = false;

    periods.selected.forEach(({sn}) => {
      const ps = sn.periodSummary;
      (ps.netDividends || []).forEach((d) => {
        const v = convertToBase(d.net || 0, d.currency, state);
        if (v !== 0) { sumPeriodDivBase = round2(sumPeriodDivBase + v); hasPeriodMetrics = true; }
      });
      (ps.realizedPnl || []).forEach((r) => {
        const v = convertToBase(r.amount || 0, r.currency, state);
        if (v !== 0) { sumPeriodRealizedBase = round2(sumPeriodRealizedBase + v); hasPeriodMetrics = true; }
      });
      (ps.commissions || []).forEach((c) => {
        const v = convertToBase(c.amount || 0, c.currency, state);
        if (v !== 0) { sumPeriodCommBase = round2(sumPeriodCommBase + v); hasPeriodMetrics = true; }
      });
      (ps.brokerInterest || []).forEach((bi) => {
        const v = convertToBase(bi.amount || 0, bi.currency, state);
        if (v !== 0) { sumPeriodInterestBase = round2(sumPeriodInterestBase + v); hasPeriodMetrics = true; }
      });
    });

    // Build chart series & combined totals:
    // - For "全部結單": carry-forward latest known state per account group at each statement step (NEVER double-counts same account!)
    // - For a single account: direct chronological sequence of that account's statements
    let chartSeries = [];
    let endingValueBase = 0;
    let endingPrincipalBase = 0;
    let endingPnlBase = 0;
    let includedAccountsCount = 0;

    if (activeGroupKey === 'ALL') {
      const latestByGroup = new Map();
      chartSeries = ascRaw.map((sn, idx) => {
        const gk = getSnapshotGroupKey(sn);
        if (sn.source === 'POLICY_SYNC' && sn.items?.length) {
          // Older combined statements only retained aggregate P&L. Allocate that residual
          // by value so the original statement reconciles even when one policy is updated later.
          const total = totals(sn);
          const weights = sn.items.map(it => convertToBase(it.currentValue || 0, it.currency, state));
          const sum = weights.reduce((a,b) => a+b, 0);
          const priWeights = sn.items.map(it => convertToBase(it.principal || 0, it.currency, state));
          const priSum = priWeights.reduce((a,b) => a+b, 0);
          const left = {...total};
          sn.items.forEach((it, i) => {
            const fraction = sum ? weights[i] / sum : 1 / sn.items.length;
            const principalShare = priSum ? priWeights[i] / priSum : 1 / sn.items.length;
            const values = i === sn.items.length - 1 ? {...left} : it.totalValueBase != null ? totals({...it, baseCurrency:sn.baseCurrency}) : {
              totalValueBase: round2(total.totalValueBase * fraction),
              totalPrincipalBase: round2(total.totalPrincipalBase * principalShare),
              totalPnlBase: it.pnl != null ? convertToBase(it.pnl, it.currency, state) : round2(total.totalPnlBase * fraction)
            };
            for (const key of Object.keys(left)) left[key] = round2(left[key] - values[key]);
            latestByGroup.set('POLICY:' + (it.id || it.ticker || it.name), values);
          });
        } else latestByGroup.set(gk, totals(sn));
        let vSum = 0;
        let pSum = 0;
        let gSum = 0;
        latestByGroup.forEach((entry) => {
          const ev = Number(entry.totalValueBase || 0);
          const ep = Number(entry.totalPrincipalBase || 0);
          const eg = Number(entry.totalPnlBase != null ? entry.totalPnlBase : (ev - ep));
          vSum = round2(vSum + ev);
          pSum = round2(pSum + ep);
          gSum = round2(gSum + eg);
        });
        const accCnt = latestByGroup.size;
        return {
          id: `all_${sn.id}_${idx}`,
          date: sn.date,
          label: `${sn.label}`,
          broker: accCnt > 1 ? `合併 ${accCnt} 戶口` : (sn.broker || '結單'),
          totalValueBase: vSum,
          totalPrincipalBase: pSum,
          totalPnlBase: gSum
        };
      });
      includedAccountsCount = latestByGroup.size;
      if (chartSeries.length > 0) {
        const lastPt = chartSeries[chartSeries.length - 1];
        endingValueBase = lastPt.totalValueBase;
        endingPrincipalBase = lastPt.totalPrincipalBase;
        endingPnlBase = lastPt.totalPnlBase;
      }
    } else {
      chartSeries = ascRaw.map((sn) => {
        const { totalValueBase: ev, totalPrincipalBase: ep, totalPnlBase: eg } = totals(sn);
        return {
          id: sn.id,
          date: sn.date,
          label: sn.label,
          broker: sn.broker || '',
          totalValueBase: ev,
          totalPrincipalBase: ep,
          totalPnlBase: eg
        };
      });
      includedAccountsCount = chartSeries.length > 0 ? 1 : 0;
      if (chartSeries.length > 0) {
        const lastPt = chartSeries[chartSeries.length - 1];
        endingValueBase = lastPt.totalValueBase;
        endingPrincipalBase = lastPt.totalPrincipalBase;
        endingPnlBase = lastPt.totalPnlBase;
      }
    }

    const endingRoiPct = endingPrincipalBase > 0
      ? round2((endingPnlBase / endingPrincipalBase) * 100)
      : null;

    const hasTrend = chartSeries.length >= 2;
    const firstPt = hasTrend ? chartSeries[0] : (chartSeries[0] || null);
    const lastPt = hasTrend ? chartSeries[chartSeries.length - 1] : (chartSeries[0] || null);

    const valDelta = hasTrend ? round2(lastPt.totalValueBase - firstPt.totalValueBase) : 0;
    const valDeltaPct = hasTrend && firstPt.totalValueBase > 0
      ? round2((valDelta / firstPt.totalValueBase) * 100)
      : null;
    const priDelta = hasTrend ? round2(lastPt.totalPrincipalBase - firstPt.totalPrincipalBase) : 0;
    const pnlDelta = hasTrend ? round2(lastPt.totalPnlBase - firstPt.totalPnlBase) : 0;
    const baseForPnlPct = hasTrend ? (firstPt.totalPrincipalBase > 0 ? firstPt.totalPrincipalBase : firstPt.totalValueBase) : 0;
    const pnlDeltaPct = hasTrend && baseForPnlPct > 0
      ? round2((pnlDelta / baseForPnlPct) * 100)
      : null;

    return {
      totalCount: allDesc.length,
      count: displayList.length,
      groups,
      activeGroupKey,
      activeGroupLabel,
      includedAccountsCount,
      list: displayList,
      chartSeries,
      hasTrend,
      firstPt,
      lastPt,
      endingValueBase,
      endingPrincipalBase,
      endingPnlBase,
      endingRoiPct,
      valDelta,
      valDeltaPct,
      priDelta,
      pnlDelta,
      pnlDeltaPct,
      hasPeriodMetrics,
      periodNotes: periods.notes,
      periodCount: periods.selected.length,
      periodCoverage: periods.coverage,
      sumPeriodDivBase,
      sumPeriodRealizedBase,
      sumPeriodCommBase,
      sumPeriodInterestBase
    };
  }

  // IB Treasury descriptions use US month/day/year. Never infer a date from an
  // arbitrary security name, the report dates or an unrecognised identifier.
  function treasuryDate(value) {
    const text = String(value || '').trim();
    const fields = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
    if (!fields) return validCalendarDate(text);
    const [,m,d,y] = fields;
    return validCalendarDate((y.length === 2 ? '20' + y : y) + '-' + m.padStart(2,'0') + '-' + d.padStart(2,'0'));
  }

  function treasuryNameDate(name, ticker) {
    const candidates = new Set();
    for (const text of [name, ticker]) {
      const match = String(text || '').trim().match(/(?:\btreasury(?:\s+(?:b|bill|t-?bill))?|\bt-?bill|^B)\s+(\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})|\d{4}-\d{2}-\d{2})\b/i);
      const date = match && treasuryDate(match[1]);
      if (date) candidates.add(date);
    }
    return candidates.size === 1 ? [...candidates][0] : null;
  }

  function syncedMaturity(position, existing) {
    if (position.inferredMaturity && existing?.maturityDate) return existing.maturityDate;
    return position.maturityDate || existing?.maturityDate || null;
  }

  function normalizeBrokerInvType(rawType) {
    const t = String(rawType || '').toUpperCase().trim();
    if (t === 'FIXED_DEPOSIT' || t === 'FD' || t === 'DEPOSIT') return 'FIXED_DEPOSIT';
    if (t === 'TBILL' || t === 'T-BILL' || t === 'BOND' || t === 'TREASURY' || t === 'BILL') return 'TBILL';
    if (t === 'INSURANCE' || t === 'POLICY' || t === 'ILAS' || t === 'SAVINGS_INSURANCE') return 'INSURANCE';
    return 'STOCK_ETF';
  }

  function findMatchingPolicy(list, policyNo, name) {
    const pno = String(policyNo || '').trim().toUpperCase();
    const nm = String(name || '').trim().toUpperCase();
    if (pno) {
      const byNo = list.find((x) => x.type === 'INSURANCE' && String(x.policyNo || '').trim().toUpperCase() === pno);
      if (byNo) return byNo;
      return list.find(x => x.type === 'INSURANCE' && !x.policyNo && String(x.name || '').trim().toUpperCase() === nm) || null;
    }
    if (nm) {
      const byNm = list.find((x) => x.type === 'INSURANCE' && String(x.name || '').trim().toUpperCase() === nm);
      if (byNm) return byNm;
    }
    return null;
  }

  function parsePolicySyncPayload(rawInput) {
    let obj = rawInput;
    if (typeof rawInput === 'string') {
      let cleaned = rawInput.trim();
      const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fence && fence[1]) cleaned = fence[1].trim();
      obj = JSON.parse(cleaned);
    }
    if (!obj || typeof obj !== 'object') {
      throw new Error('JSON 根結構必須為物件');
    }
    const rawList = Array.isArray(obj.policies)
      ? obj.policies
      : (obj.policyNo || obj.accountValue != null ? [obj] : []);
    if (!rawList.length) {
      throw new Error('找不到 policies 陣列或保單欄位（policyNo / accountValue）');
    }
    const policies = rawList.map((p) => {
      const policyNo = String(p.policyNo || p.policyNumber || p.code || '').trim().toUpperCase();
      const insurer = String(p.insurer || p.company || obj.insurer || '保險公司').trim();
      const name = String(p.name || p.planName || (insurer + (policyNo ? ' ' + policyNo : ' 保單'))).trim();
      const currency = String(p.currency || 'USD').trim().toUpperCase();
      const accountValue = Math.max(0, round2(cleanNumeric(p.accountValue != null ? p.accountValue : p.currentValue)));
      const surrenderValue = p.surrenderValue != null ? Math.max(0, round2(cleanNumeric(p.surrenderValue))) : accountValue;
      const fpdaBalance = p.fpdaBalance != null ? Math.max(0, round2(cleanNumeric(p.fpdaBalance))) : null;
      const principal = p.principal != null ? Math.max(0, round2(cleanNumeric(p.principal))) : null;
      const periodPremiumPaid = Math.max(0, round2(cleanNumeric(p.periodPremiumPaid || 0)));
      const periodDividends = Math.max(0, round2(cleanNumeric(p.periodDividends || 0)));
      const cumulativeDividends = p.cumulativeDividends != null ? Math.max(0, round2(cleanNumeric(p.cumulativeDividends))) : null;
      const periodCharges = Math.max(0, round2(cleanNumeric(p.periodCharges || 0)));
      const cumulativeCharges = p.cumulativeCharges != null ? Math.max(0, round2(cleanNumeric(p.cumulativeCharges))) : null;
      const dividendTarget = String(p.dividendTarget || 'FPDA').toUpperCase();
      const subHoldings = Array.isArray(p.subHoldings) ? p.subHoldings.map((h) => ({
        code: String(h.code || h.ticker || '').trim().toUpperCase(),
        name: String(h.name || h.code || '底層基金').trim(),
        group: String(h.group || '').trim(),
        units: h.units != null ? round4(cleanNumeric(h.units)) : null,
        unitPrice: h.unitPrice != null ? round4(cleanNumeric(h.unitPrice)) : null,
        value: Math.max(0, round2(cleanNumeric(h.value))),
        weightPct: h.weightPct != null ? round2(cleanNumeric(h.weightPct)) : null,
        currency: String(h.currency || currency).trim().toUpperCase()
      })) : [];
      return {
        insurer,
        policyNo,
        policyKind: ['SAVINGS', 'ILAS'].includes(p.policyKind) ? p.policyKind : null,
        name,
        currency,
        startDate: p.startDate || null,
        statementDate: p.statementDate || obj.statementDate || todayISO(),
        principal,
        accountValue,
        surrenderValue,
        fpdaBalance,
        periodPremiumPaid,
        periodDividends,
        cumulativeDividends,
        dividendTarget,
        periodCharges,
        cumulativeCharges,
        nextPremiumAmount: p.nextPremiumAmount != null ? Math.max(0, round2(cleanNumeric(p.nextPremiumAmount))) : null,
        medicalRiderAmount: p.medicalRiderAmount != null ? Math.max(0, round2(cleanNumeric(p.medicalRiderAmount))) : null,
        savingsEndYear: p.savingsEndYear != null ? Number(p.savingsEndYear) : null,
        paymentFrequency: p.paymentFrequency ? String(p.paymentFrequency).toUpperCase() : null,
        nextDueDate: p.nextDueDate || null,
        note: String(p.note || '').trim(),
        subHoldings
      };
    });
    const statementDate = obj.statementDate || (policies[0] && policies[0].statementDate) || todayISO();
    const label = String(obj.label || `保單結單同步 (${statementDate})`).trim();
    return {
      kind: 'POLICY',
      schema: 'wealth-policy-sync-v1',
      statementDate,
      label,
      policies
    };
  }

  function parseStatementSyncPayload(rawInput) {
    let obj = rawInput;
    if (typeof rawInput === 'string') {
      let cleaned = rawInput.trim();
      const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fence && fence[1]) cleaned = fence[1].trim();
      obj = JSON.parse(cleaned);
    }
    if (!obj || typeof obj !== 'object') {
      throw new Error('JSON 根結構必須為物件');
    }
    const isPolicy = obj.schema === 'wealth-policy-sync-v1'
      || Array.isArray(obj.policies)
      || (Boolean(obj.policyNo || obj.policyNumber) && !Array.isArray(obj.positions));
    if (isPolicy) {
      return parsePolicySyncPayload(obj);
    }
    const brokerParsed = parseBrokerSyncPayload(obj);
    return Object.assign({ kind: 'BROKER' }, brokerParsed);
  }

  function previewPolicySync(parsed, st) {
    const s = st || state;
    const invs = s.investments || [];
    const diffs = (parsed.policies || []).map((p) => {
      const existing = findMatchingPolicy(invs, p.policyNo, p.name);
      const dupStmt = Boolean(existing && existing.lastStatementDate && p.statementDate && existing.lastStatementDate === p.statementDate);
      if (existing) {
        return {
          action: 'UPDATE',
          existingId: existing.id,
          dupStmt,
          insurer: p.insurer || existing.insurer,
          policyNo: p.policyNo || existing.policyNo,
          name: existing.name || p.name,
          currency: p.currency,
          before: {
            accountValue: round2(existing.currentValue || 0),
            surrenderValue: existing.surrenderValue != null ? round2(existing.surrenderValue) : round2(existing.currentValue || 0),
            fpdaBalance: round2(existing.fpdaBalance || 0),
            cumulativeDividends: round2(existing.cumulativeDividends || 0)
          },
          after: {
            accountValue: p.accountValue,
            surrenderValue: p.surrenderValue,
            fpdaBalance: p.fpdaBalance != null ? p.fpdaBalance : round2((existing.fpdaBalance || 0) + (!dupStmt && p.dividendTarget === 'FPDA' ? p.periodDividends : 0)),
            periodDividends: p.periodDividends,
            periodCharges: p.periodCharges,
            subCount: (p.subHoldings || []).length
          }
        };
      }
      return {
        action: 'CREATE',
        existingId: null,
        dupStmt: false,
        insurer: p.insurer,
        policyNo: p.policyNo,
        name: p.name,
        currency: p.currency,
        before: null,
        after: {
          accountValue: p.accountValue,
          surrenderValue: p.surrenderValue,
          fpdaBalance: p.fpdaBalance != null ? p.fpdaBalance : (p.dividendTarget === 'FPDA' ? p.periodDividends : 0),
          periodDividends: p.periodDividends,
          periodCharges: p.periodCharges,
          subCount: (p.subHoldings || []).length
        }
      };
    });
    return {
      diffs,
      counts: {
        create: diffs.filter((d) => d.action === 'CREATE').length,
        update: diffs.filter((d) => d.action === 'UPDATE').length
      }
    };
  }

  function getScheduledRuleStatus(rule, refISO) {
    if (!rule) {
      return {
        isDone: false,
        isDue: false,
        isOverdue: false,
        isUrgentSoon: false,
        alertLevel: 'NORMAL',
        diffDays: 9999,
        sortKey: Number.MAX_SAFE_INTEGER,
        freqLabel: '手動',
        dueBadge: ''
      };
    }
    const today = refISO || todayISO();
    const parts = today.split('-').map(Number);
    const curY = parts[0];
    const curM = parts[1];
    const curD = parts[2];
    const curYM = today.slice(0, 7);
    const todayDate = new Date(curY, curM - 1, curD);
    const last = String(rule.lastExecutedDate || '');
    const freq = rule.frequency || 'MONTHLY';

    if (freq === 'MANUAL') {
      return {
        isDone: false,
        isDue: false,
        isOverdue: false,
        isUrgentSoon: false,
        alertLevel: 'MANUAL',
        diffDays: 9999,
        sortKey: Number.MAX_SAFE_INTEGER,
        freqLabel: '手動執行',
        dueBadge: '手動'
      };
    }
    if (freq === 'YEARLY') {
      const m = Math.min(12, Math.max(1, Number(rule.dueMonth || 1)));
      const d = Math.min(28, Math.max(1, Number(rule.dueDay || 1)));
      const doneThisYear = last.startsWith(String(curY) + '-');
      const targetDate = new Date(curY, m - 1, d);
      const diffDays = Math.round((targetDate.getTime() - todayDate.getTime()) / 86400000);
      const isDue = !doneThisYear && diffDays <= 30;
      const isOverdue = !doneThisYear && diffDays < 0;
      const isUrgentSoon = !doneThisYear && diffDays >= 0 && diffDays <= 2;
      const alertLevel = doneThisYear ? 'DONE' : (isOverdue ? 'OVERDUE' : isUrgentSoon ? 'URGENT' : 'NORMAL');
      const dueBadge = doneThisYear
        ? '今年已完成'
        : diffDays < 0
        ? `已逾期 ${Math.abs(diffDays)} 天 (${m}/${d})`
        : diffDays === 0
        ? `今日到期 (${m}/${d})`
        : diffDays === 1
        ? `明日到期 (${m}/${d})`
        : diffDays === 2
        ? `2天後到期 (${m}/${d})`
        : diffDays <= 30
        ? `${diffDays}天後 (${m}/${d})`
        : `${m}月${d}日`;
      return {
        isDone: doneThisYear,
        isDue,
        isOverdue,
        isUrgentSoon,
        alertLevel,
        diffDays,
        sortKey: targetDate.getTime(),
        freqLabel: `每年 ${m}月${d}日`,
        dueBadge
      };
    }
    // MONTHLY
    const d = Math.min(28, Math.max(1, Number(rule.dueDay || 1)));
    const doneThisMonth = last.startsWith(curYM);
    const targetDate = new Date(curY, curM - 1, d);
    const diffDays = Math.round((targetDate.getTime() - todayDate.getTime()) / 86400000);
    const isPastOrNear = diffDays <= 5;
    const isDue = !doneThisMonth;
    const isOverdue = !doneThisMonth && diffDays < 0;
    const isUrgentSoon = !doneThisMonth && diffDays >= 0 && diffDays <= 2;
    const alertLevel = doneThisMonth ? 'DONE' : (isOverdue ? 'OVERDUE' : isUrgentSoon ? 'URGENT' : 'NORMAL');
    const dueBadge = doneThisMonth
      ? '本月已完成'
      : diffDays < 0
      ? `已逾期 ${Math.abs(diffDays)} 天 (${d}日)`
      : diffDays === 0
      ? `今日到期 (${d}日)`
      : diffDays === 1
      ? `明日到期 (${d}日)`
      : diffDays === 2
      ? `2天後到期 (${d}日)`
      : `每月 ${d} 日`;
    return {
      isDone: doneThisMonth,
      isDue,
      isPastOrNear,
      isOverdue,
      isUrgentSoon,
      alertLevel,
      diffDays,
      sortKey: targetDate.getTime(),
      freqLabel: `每月 ${d} 日`,
      dueBadge
    };
  }

  function getScheduledSummary(st) {
    const s = st || state;
    const today = todayISO();
    let pendingCount = 0;
    let overdueCount = 0;
    let urgentCount = 0;
    (s.splitRules || []).forEach((r) => {
      if (r.enabled === false) return;
      const stInfo = getScheduledRuleStatus(r, today);
      if (stInfo.isDone) return;
      if (stInfo.isDue) pendingCount++;
      if (stInfo.isOverdue) overdueCount++;
      else if (stInfo.isUrgentSoon) urgentCount++;
    });
    const level = overdueCount > 0
      ? 'OVERDUE'
      : urgentCount > 0
      ? 'URGENT'
      : pendingCount > 0
      ? 'PENDING'
      : 'NONE';
    return {
      pendingCount,
      overdueCount,
      urgentCount,
      alertCount: overdueCount + urgentCount,
      level
    };
  }

  function getPendingScheduledCount(st) {
    return getScheduledSummary(st).pendingCount;
  }

  function parseBrokerSyncPayload(rawInput) {
    let obj = rawInput;
    if (typeof rawInput === 'string') {
      let cleaned = rawInput.trim();
      // Strip optional markdown code fences (```json ... ```)
      const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fence && fence[1]) cleaned = fence[1].trim();
      obj = JSON.parse(cleaned);
    }
    if (!obj || typeof obj !== 'object') {
      throw new Error('JSON 根結構必須為物件');
    }

    const rawPositions = Array.isArray(obj.positions) ? obj.positions : [];
    const rawClosed = Array.isArray(obj.closedPositions) ? obj.closedPositions : [];
    const rawCash = Array.isArray(obj.cashBalances) ? obj.cashBalances : [];

    if (rawPositions.length === 0 && rawCash.length === 0 && rawClosed.length === 0) {
      throw new Error('找不到 positions、cashBalances 或 closedPositions 欄位');
    }

    const positions = rawPositions.map((p) => {
      const ticker = String(p.ticker || p.symbol || p.code || '').trim().toUpperCase();
      const name = String(p.name || p.description || ticker || '未命名持倉').trim();
      const shares = round2(cleanNumeric(p.shares != null ? p.shares : (p.quantity != null ? p.quantity : p.qty)));
      const costBasis = Math.max(0, round2(cleanNumeric(p.costBasis != null ? p.costBasis : (p.principal != null ? p.principal : p.cost))));
      const marketValue = Math.max(0, round2(cleanNumeric(p.marketValue != null ? p.marketValue : (p.currentValue != null ? p.currentValue : p.value))));
      const closePrice = cleanNumeric(p.closePrice != null ? p.closePrice : p.price);
      const type = (!p.type && /\b(?:treasury\s+(?:b|bill)|t-?bill)\b/i.test(name)) ? 'TBILL' : normalizeBrokerInvType(p.type);
      const explicit = type === 'TBILL' ? treasuryDate(p.maturityDate || p.maturity || p.maturity_date) : validCalendarDate(p.maturityDate);
      const inferred = type === 'TBILL' && !explicit ? treasuryNameDate(name,ticker) : null;
      return {
        ticker,
        name,
        type,
        currency: String(p.currency || 'USD').trim().toUpperCase(),
        shares: shares > 0 ? shares : null,
        costBasis,
        marketValue,
        closePrice: closePrice > 0 ? round2(closePrice) : null,
        maturityDate: explicit || inferred,
        inferredMaturity: Boolean(inferred),
        startDate: type === 'TBILL' ? validCalendarDate(p.startDate || p.purchaseDate || p.tradeDate) : null,
        faceValue: p.faceValue ? round2(cleanNumeric(p.faceValue)) : null
      };
    }).filter((p) => p.ticker || p.name);

    const closedPositions = rawClosed.map((c) => ({
      ticker: String(c.ticker || c.symbol || c.code || '').trim().toUpperCase(),
      name: String(c.name || c.ticker || '已平倉標的').trim(),
      currency: String(c.currency || 'USD').trim().toUpperCase(),
      realizedPnl: round2(cleanNumeric(c.realizedPnl)),
      closedDate: c.closedDate || obj.statementDate || obj.periodEnd || todayISO()
    })).filter((c) => c.ticker || c.name);

    const cashBalances = rawCash.map((cb) => ({
      currency: String(cb.currency || '').trim().toUpperCase(),
      amount: round2(cleanNumeric(cb.amount))
    })).filter((cb) => cb.currency);

    const statementDate = obj.statementDate || obj.periodEnd || todayISO();
    const broker = String(obj.broker || '券商結單').trim();
    const accountRef = String(obj.accountRef || obj.account || '').trim();
    const label = String(obj.label || `${broker}${accountRef ? ' ' + accountRef : ''} (${statementDate})`).trim();

    return {
      schema: obj.schema || 'wealth-broker-sync-v1',
      broker,
      accountRef,
      baseCurrency: String(obj.baseCurrency || state.meta.baseCurrency).toUpperCase(),
      statementDate,
      periodStart: obj.periodStart || null,
      periodEnd: obj.periodEnd || statementDate,
      label,
      fxRatesToBase: obj.fxRatesToBase || null,
      cashBalances,
      positions,
      closedPositions,
      periodSummary: obj.periodSummary || null
    };
  }

  function brokerOwner(parsed) {
    return JSON.stringify(brokerIdentity(parsed.broker, parsed.accountRef));
  }

  function sameBrokerOwner(owner, parsed) {
    if (owner === brokerOwner(parsed)) return true;
    try {
      const [broker, ref] = JSON.parse(owner);
      return brokerOwner({broker, accountRef:ref}) === brokerOwner(parsed);
    } catch { return false; }
  }

  function matchesOwner(item, parsed, accountId, st) {
    if (accountId && item.linkedAccountId && accountId !== item.linkedAccountId) return false;
    if (item.statementOwner) return sameBrokerOwner(item.statementOwner, parsed);
    const previous = (st.wealthSnapshots || []).find(sn => sn.source === 'BROKER_SYNC' && sn.items?.some(it => it.id === item.id));
    if (previous) return brokerOwner(previous) === brokerOwner(parsed);
    return Boolean(accountId && item.linkedAccountId === accountId);
  }

  function findMatchingInvestment(st, position, parsed, accountId, closedDate) {
    const key = value => String(value || '').trim().toUpperCase();
    return st.investments.find(inv =>
      (closedDate ? inv.status === 'CLOSED' && inv.closedDate === closedDate : inv.status !== 'CLOSED') &&
      matchesOwner(inv, parsed, accountId, st) &&
      key(inv.currency) === key(position.currency) &&
      (position.ticker ? key(inv.ticker) === key(position.ticker) : key(inv.name) === key(position.name)));
  }

  function snapshotIdentity(sn) {
    const group = sn.source === 'POLICY_SYNC'
      ? (sn.items || []).map(it => it.id || it.ticker || it.name).sort()
      : brokerIdentity(sn.broker, sn.accountRef || sn.brokerAccountId);
    return JSON.stringify([sn.source, group, sn.date, sn.periodStart || '', sn.periodEnd || '']);
  }

  function upsertSnapshot(draft, snap) {
    const key = snapshotIdentity(snap);
    draft.wealthSnapshots = (draft.wealthSnapshots || []).filter(old => snapshotIdentity(old) !== key);
    draft.wealthSnapshots.unshift(snap);
  }

  function previewBrokerSync(parsed, brokerAccountId, st) {
    const s = st || state;
    const invs = s.investments || [];
    const positionDiffs = [];
    const matchedIds = new Set();

    (parsed.positions || []).forEach((p) => {
      const existing = findMatchingInvestment(s, p, parsed, brokerAccountId);
      if (existing) {
        matchedIds.add(existing.id);
        positionDiffs.push({
          action: 'UPDATE',
          existingId: existing.id,
          ticker: p.ticker || existing.ticker,
          name: existing.name || p.name,
          currency: p.currency,
          type: p.type,
          maturityDate: syncedMaturity(p,existing),
          startDate: existing.startDate || p.startDate,
          faceValue: p.faceValue || existing.faceValue,
          before: {
            shares: existing.shares,
            costBasis: round2(existing.principal || 0),
            marketValue: round2(existing.currentValue != null ? existing.currentValue : (existing.principal || 0))
          },
          after: {
            shares: p.shares,
            costBasis: p.costBasis,
            marketValue: p.marketValue
          }
        });
      } else {
        positionDiffs.push({
          action: 'CREATE',
          existingId: null,
          ticker: p.ticker,
          name: p.name,
          currency: p.currency,
          type: p.type,
          maturityDate: syncedMaturity(p),
          startDate: p.startDate,
          faceValue: p.faceValue,
          before: null,
          after: {
            shares: p.shares,
            costBasis: p.costBasis,
            marketValue: p.marketValue
          }
        });
      }
    });

    (parsed.closedPositions || []).forEach((cp) => {
      const existing = findMatchingInvestment(s, cp, parsed, brokerAccountId);
      if (existing) {
        matchedIds.add(existing.id);
        positionDiffs.push({
          action: 'CLOSE',
          existingId: existing.id,
          ticker: cp.ticker || existing.ticker,
          name: existing.name || cp.name,
          currency: cp.currency,
          realizedPnl: cp.realizedPnl,
          closedDate: cp.closedDate,
          before: {
            shares: existing.shares,
            costBasis: round2(existing.principal || 0),
            marketValue: round2(existing.currentValue || 0)
          },
          after: { shares: 0, costBasis: 0, marketValue: 0 }
        });
      } else {
        const tk = String(cp.ticker || '').trim().toUpperCase();
        const alreadyInLedger = (s.transactions || []).some(
          (t) => t.type === 'INVEST_SETTLEMENT' && (t.statementOwner ? sameBrokerOwner(t.statementOwner, parsed) : t.broker === parsed.broker && (t.accountId || null) === (brokerAccountId || null)) &&
            String(t.ticker || '').trim().toUpperCase() === tk &&
            t.date === cp.closedDate
        );
        if (!alreadyInLedger && !findMatchingInvestment(s, cp, parsed, brokerAccountId, cp.closedDate)) {
          positionDiffs.push({
            action: 'LEDGER_SETTLEMENT',
            existingId: null,
            ticker: cp.ticker,
            name: cp.name,
            currency: cp.currency,
            realizedPnl: cp.realizedPnl,
            closedDate: cp.closedDate,
            before: null,
            after: { shares: 0, costBasis: 0, marketValue: 0 }
          });
        }
      }
    });

    const cashDiffs = [];
    const brokerAcc = brokerAccountId ? (s.accounts || []).find((a) => a.id === brokerAccountId) : null;
    (parsed.cashBalances || []).forEach((cb) => {
      const existingBal = brokerAcc ? (brokerAcc.balances || []).find((b) => b.currency === cb.currency) : null;
      cashDiffs.push({
        currency: cb.currency,
        action: existingBal ? 'UPDATE' : 'CREATE_CUR',
        beforeAmount: existingBal ? round2(existingBal.amount || 0) : null,
        afterAmount: cb.amount
      });
    });

    return {
      brokerAccountName: brokerAcc ? brokerAcc.name : null,
      positionDiffs,
      cashDiffs,
      counts: {
        create: positionDiffs.filter((d) => d.action === 'CREATE').length,
        update: positionDiffs.filter((d) => d.action === 'UPDATE').length,
        close: positionDiffs.filter((d) => d.action === 'CLOSE' || d.action === 'LEDGER_SETTLEMENT').length
      }
    };
  }

  function checkAccountDeductions(events, st) {
    // Virtual allocations do NOT block or trigger warnings; warn ONLY when real balance would go negative (OVERDRAFT)
    const s = st || state;
    if (!Array.isArray(events) || !events.length) {
      return { hasRisk: false, highestSeverity: 'OK', warnings: [] };
    }

    const simMap = new Map();
    const touchedOrder = [];

    events.forEach((ev) => {
      if (!ev || !ev.accountId) return;
      const acc = (s.accounts || []).find((a) => a.id === ev.accountId);
      if (!acc || !(acc.balances || []).length) return;
      const bal = ev.balanceId
        ? acc.balances.find((b) => b.id === ev.balanceId)
        : acc.balances[0];
      if (!bal) return;

      const key = `${acc.id}::${bal.id}`;
      if (!simMap.has(key)) {
        const curBal = round2(bal.amount || 0);
        simMap.set(key, {
          key,
          accountId: acc.id,
          balanceId: bal.id,
          accountLabel: acc.balances.length > 1 ? `${acc.name} (${bal.currency})` : acc.name,
          currency: bal.currency,
          initialBalance: curBal,
          runningBalance: curBal,
          totalOutflow: 0
        });
        touchedOrder.push(key);
      }

      const rec = simMap.get(key);
      const d = round2(ev.delta || 0);
      rec.runningBalance = round2(rec.runningBalance + d);
      if (d < 0) rec.totalOutflow = round2(rec.totalOutflow + Math.abs(d));
    });

    const warnings = [];
    touchedOrder.forEach((key) => {
      const rec = simMap.get(key);
      if (rec.totalOutflow <= 0 || rec.runningBalance >= rec.initialBalance) return;
      if (rec.runningBalance < -0.005) {
        warnings.push({
          status: 'OVERDRAFT',
          accountId: rec.accountId,
          balanceId: rec.balanceId,
          accountLabel: rec.accountLabel,
          currency: rec.currency,
          currentBalance: rec.initialBalance,
          deductAmount: round2(rec.initialBalance - rec.runningBalance),
          afterBalance: rec.runningBalance
        });
      }
    });

    return {
      hasRisk: warnings.length > 0,
      highestSeverity: warnings.length > 0 ? 'OVERDRAFT' : 'OK',
      warnings
    };
  }

  function getDailySavingsInterest(bal) {
    const apr = Math.max(0, Number((bal && bal.interestApr) || 0));
    const amt = Math.max(0, round2((bal && bal.amount) || 0));
    const dailyRaw = apr > 0 && amt > 0 ? round4(amt * (apr / 100) / 365) : 0;
    const monthlyEst = apr > 0 && amt > 0 ? round2(amt * (apr / 100) * (30 / 365)) : 0;
    const annualEst = apr > 0 && amt > 0 ? round2(amt * (apr / 100)) : 0;
    return {
      enabled: apr > 0,
      apr,
      mode: (bal && bal.interestMode) === 'DAILY_AUTO' ? 'DAILY_AUTO' : 'ACCRUE',
      dailyAmount: round2(dailyRaw),
      dailyExact: dailyRaw,
      monthlyEst,
      annualEst,
      accrued: round2((bal && bal.accruedInterest) || 0),
      accruedExact: round4((bal && bal.accruedInterest) || 0),
      lastDate: (bal && bal.lastInterestDate) || null
    };
  }

  const WealthStore = {
    APP_VERSION,
    SCHEMA_VERSION,
    CURRENCIES,
    CARD_THEMES,
    POOL_COLORS,
    INVESTMENT_TYPES,
    CATEGORY_ICONS,
    CATEGORY_EMOJIS,
    uid,
    todayISO,
    nowTimeHM,
    round2,
    getCurrencySymbol,
    convertToBase,
    convertBetweenCurrencies,
    getDailySavingsInterest,
    formatMoney,
    resolveEffectivePoolId,
    getPoolLimitForPeriod,
    suggestExpenseCategory,
    getPoolSettlementLabel,
    getAccountOverflowInfo,
    getSummaryMetrics,
    getDefaultExpenseSourceKey,
    getAccountLinkedDeposits,
    getInvestmentMetrics,
    inferPolicyKind,
    getStatementPerformance,
    snapshotIdentity,
    getSnapshotGroupKey,
    getSnapshotGroupLabel,
    checkSufficientBalance,
    getDcaStatus,
    parseBrokerSyncPayload,
    previewBrokerSync,
    parsePolicySyncPayload,
    parseStatementSyncPayload,
    previewPolicySync,
    getScheduledRuleStatus,
    getScheduledSummary,
    getPendingScheduledCount,
    checkAccountDeductions,
    getCreditCardCycle,
    getCardCalendar,
    getAutoCardBillingBucket,
    autoStatementDate,
    cardMonthEnd,
    statementInfo,
    cardStatementLabel,
    getCardPoolBreakdown,
    getCardSettlementPlan,
    getAllCardsTransferPlan,
    getAllCardsSettlementSummary,

    getState() {
      return state;
    },

    getStorageStats() {
      const years = new Set();
      (state.transactions || []).forEach((tx) => {
        if (tx && tx.date && tx.date.length >= 4) years.add(tx.date.slice(0, 4));
      });
      return Object.assign({}, storageStatus, {
        txCount: (state.transactions || []).length,
        yearsCount: years.size,
        years: Array.from(years).sort(),
        updatedAt: (state.meta && state.meta.updatedAt) || null,
        revision: (state.meta && state.meta.revision) || 0
      });
    },

    ready,
    getDeviceCredentialKey,
    validateBackup,
    hydrateFromCloudState: replaceLedger,
    async flush() { await ready; await pendingWrite; },
    async isLedgerCurrent() {
      await this.flush();
      const db = await openIdb();
      return versionOf(await readRecord(db, IDB_KEY)) === (db ? expectedDB : expectedMirror);
    },
    retrySave() { if (storageStatus.phase === 'error' && storageStatus.idbHydrated) persist(); return pendingWrite; },
    subscribeStorage(fn) { storageListeners.add(fn); return () => storageListeners.delete(fn); },
    async readCardUpgrade() { await ready; return readRecord(await openIdb(), CARD_UPGRADE_KEY); },
    async readRecovery() { await ready; return readRecord(await openIdb(), RECOVERY_KEY); },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    completeOnboarding(baseCurrency, useDemo) {
      state = useDemo ? createDemoState(baseCurrency) : createBlankState(baseCurrency);
      refreshCardCycles(state);
      notify();
    },

    resetOnboarding() {
      const draft = cloneState();
      draft.meta.onboardingDone = false;
      state = draft;
      notify();
    },

    setBaseCurrency(code) {
      const draft = cloneState();
      const factor = draft.meta.fxRates[code];
      if (!Number.isFinite(factor) || factor <= 0) throw new Error('缺少有效的目標幣種匯率');
      for (const currency of Object.keys(draft.meta.fxRates)) draft.meta.fxRates[currency] /= factor;
      draft.meta.baseCurrency = code;
      state = draft;
      notify();
    },

    updateFxRate(code, rate) {
      const num = Number(rate);
      if (!Number.isFinite(num) || num <= 0) return;
      const draft = cloneState();
      draft.meta.fxRates[code] = num;
      state = draft;
      notify();
    },

    togglePrivacy() {
      const draft = cloneState();
      draft.meta.privacyMode = !draft.meta.privacyMode;
      state = draft;
      notify();
    },

    setTheme(mode) {
      const nextMode = mode === 'dark' ? 'dark' : 'light';
      const draft = cloneState();
      draft.meta.theme = nextMode;
      state = draft;
      applyThemeToDOM(nextMode);
      notify();
    },

    setFontScale(scale) {
      const nextScale = scale === 'normal' ? 'normal' : 'large';
      const draft = cloneState();
      draft.meta.fontScale = nextScale;
      state = draft;
      applyFontScaleToDOM(nextScale);
      notify();
    },

    setPolicyValuationMode(mode) {
      const nextMode = mode === 'SURRENDER' ? 'SURRENDER' : 'ACCOUNT';
      const draft = cloneState();
      draft.meta.policyValuationMode = nextMode;
      state = draft;
      notify();
    },

    setDefaultExpenseSource(sourceKey) {
      const draft = cloneState();
      draft.meta.defaultExpenseSource = sourceKey || null;
      if (sourceKey && sourceKey.startsWith('ACCOUNT::')) {
        const parts = sourceKey.split('::');
        draft.accounts.forEach((a) => {
          (a.balances || []).forEach((b) => {
            b.isDefaultPayment = (a.id === parts[1] && b.id === parts[2]);
          });
        });
      }
      state = draft;
      notify();
    },

    // ---- Accounts & Wallet (Module 1) ----
    addAccount(payload) {
      const draft = cloneState();
      const acc = {
        id: uid('acc'),
        name: (payload.name || '新帳戶').trim(),
        subtitle: (payload.subtitle || '活期帳戶').trim(),
        type: payload.type || 'BANK',
        theme: payload.theme || 'obsidian',
        balances: [
          {
            id: uid('bal'),
            currency: payload.currency || draft.meta.baseCurrency,
            amount: round2(payload.initialAmount || 0),
            poolId: payload.poolId || (draft.pools[0] && draft.pools[0].id) || 'pool_liquid',
            isDefaultPayment: draft.accounts.length === 0,
            interestApr: Math.max(0, round2(payload.interestApr || 0)),
            interestMode: payload.interestMode === 'DAILY_AUTO' ? 'DAILY_AUTO' : 'ACCRUE',
            accruedInterest: 0,
            lastInterestDate: Number(payload.interestApr || 0) > 0 ? todayISO() : null
          }
        ],
        allocations: []
      };
      draft.accounts.push(acc);
      state = draft;
      notify();
      return acc;
    },

    updateAccount(accId, patch) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      if (patch.name != null) acc.name = patch.name.trim() || acc.name;
      if (patch.subtitle != null) acc.subtitle = patch.subtitle.trim();
      if (patch.type != null) acc.type = patch.type;
      if (patch.theme != null) acc.theme = patch.theme;
      state = draft;
      notify();
    },

    deleteAccount(accId) {
      const draft = cloneState();
      draft.accounts = draft.accounts.filter((a) => a.id !== accId);
      draft.pools.forEach((p) => {
        if (p.settlementAccountId === accId) {
          p.settlementAccountId = null;
          p.settlementBalanceId = null;
        }
      });
      draft.cards.forEach((c) => {
        if (c.autoPayAccountId === accId) {
          c.autoPayAccountId = null;
          c.autoPayBalanceId = null;
        }
      });
      draft.investments.forEach((inv) => {
        if (inv.linkedAccountId === accId) inv.linkedAccountId = null;
      });
      if (draft.meta.defaultExpenseSource && draft.meta.defaultExpenseSource.startsWith(`ACCOUNT::${accId}::`)) {
        draft.meta.defaultExpenseSource = null;
      }
      state = draft;
      notify();
    },

    addAccountCurrency(accId, currency, initialAmount, poolId) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return false;
      if (acc.balances.some((b) => b.currency === currency)) return false;
      acc.balances.push({
        id: uid('bal'),
        currency,
        amount: round2(initialAmount || 0),
        poolId: poolId || (draft.pools[0] && draft.pools[0].id) || 'pool_liquid',
        isDefaultPayment: false,
        interestApr: 0,
        interestMode: 'ACCRUE',
        accruedInterest: 0,
        lastInterestDate: null
      });
      state = draft;
      notify();
      return true;
    },

    calibrateBalance(accId, balId, newAmount, poolId) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const bal = acc.balances.find((b) => b.id === balId);
      if (!bal) return;
      if (newAmount != null && Number.isFinite(Number(newAmount))) {
        bal.amount = round2(newAmount);
      }
      if (poolId) bal.poolId = poolId;
      state = draft;
      notify();
    },

    setDefaultPaymentBalance(accId, balId) {
      const draft = cloneState();
      draft.accounts.forEach((a) => {
        a.balances.forEach((b) => {
          b.isDefaultPayment = (a.id === accId && b.id === balId);
        });
      });
      state = draft;
      notify();
    },

    topUpEWallet(fromAccId, fromBalId, toAccId, toBalId, amount) {
      const amt = round2(amount);
      if (amt <= 0) return null;
      const fromAcc = state.accounts.find((a) => a.id === fromAccId);
      const fromBal = fromAcc && fromAcc.balances.find((b) => b.id === fromBalId);
      const toAcc = state.accounts.find((a) => a.id === toAccId);
      const toBal = toAcc && toAcc.balances.find((b) => b.id === toBalId);
      if (!fromBal || !toBal) return null;

      return this.addTransaction({
        type: 'TRANSFER',
        title: `${toAcc.name} 增值`,
        amount: convertBetweenCurrencies(amt, toBal.currency, fromBal.currency),
        currency: fromBal.currency,
        settledAmount: amt,
        settledCurrency: toBal.currency,
        accountKind: 'ACCOUNT',
        accountId: fromAccId,
        balanceId: fromBalId,
        toAccountKind: 'ACCOUNT',
        toAccountId: toAccId,
        toBalanceId: toBalId,
        poolId: toBal.poolId || 'pool_liquid',
        date: todayISO(),
        time: nowTimeHM(),
        note: `由 ${fromAcc.name} 扣款增值`
      });
    },

    exchangeAccountCurrency(accId, fromBalId, toBalId, fromAmount, toAmount, note) {
      const fAmt = round2(fromAmount);
      const tAmt = round2(toAmount);
      if (fAmt <= 0 || tAmt <= 0 || !fromBalId || !toBalId || fromBalId === toBalId) return null;
      const acc = state.accounts.find((a) => a.id === accId);
      if (!acc) return null;
      const fromBal = (acc.balances || []).find((b) => b.id === fromBalId);
      const toBal = (acc.balances || []).find((b) => b.id === toBalId);
      if (!fromBal || !toBal) return null;

      const impliedRate = fAmt > 0 ? round4(tAmt / fAmt) : 0;
      const autoNote = `${acc.name} 同行兌換（1 ${fromBal.currency} ≈ ${impliedRate} ${toBal.currency}）`;
      return this.addTransaction({
        type: 'TRANSFER',
        title: `外幣兌換：${fromBal.currency} ➔ ${toBal.currency}`,
        amount: fAmt,
        currency: fromBal.currency,
        settledAmount: tAmt,
        settledCurrency: toBal.currency,
        accountKind: 'ACCOUNT',
        accountId: accId,
        balanceId: fromBalId,
        toAccountKind: 'ACCOUNT',
        toAccountId: accId,
        toBalanceId: toBalId,
        poolId: toBal.poolId || 'pool_liquid',
        date: todayISO(),
        time: nowTimeHM(),
        note: (note && String(note).trim()) ? String(note).trim() : autoNote
      });
    },

    configureBalanceInterest(accId, balId, patch) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return null;
      const bal = (acc.balances || []).find((b) => b.id === balId);
      if (!bal) return null;
      const prevApr = Number(bal.interestApr || 0);
      if (patch.interestApr != null) {
        bal.interestApr = Math.max(0, round2(patch.interestApr));
      }
      if (patch.interestMode === 'DAILY_AUTO' || patch.interestMode === 'ACCRUE') {
        bal.interestMode = patch.interestMode;
      }
      if (patch.accruedInterest != null && Number.isFinite(Number(patch.accruedInterest))) {
        bal.accruedInterest = Math.max(0, round4(patch.accruedInterest));
      }
      if (bal.interestApr > 0) {
        if (!bal.lastInterestDate || prevApr <= 0) {
          bal.lastInterestDate = todayISO();
        }
      } else {
        bal.lastInterestDate = null;
      }
      state = draft;
      notify();
      return bal;
    },

    settleBalanceInterest(accId, balId, customAmount) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return null;
      const bal = (acc.balances || []).find((b) => b.id === balId);
      if (!bal) return null;
      const amt = round2(customAmount != null ? customAmount : (bal.accruedInterest || 0));
      if (amt <= 0) return null;

      const today = todayISO();
      const tx = {
        id: uid('tx_savint'),
        type: 'INCOME',
        title: `活期利息：${acc.name}`,
        amount: amt,
        currency: bal.currency,
        settledAmount: amt,
        settledCurrency: bal.currency,
        accountKind: 'ACCOUNT',
        accountId: acc.id,
        balanceId: bal.id,
        categoryId: 'cat_dividend',
        subCategoryId: 'sub_dv_2',
        subCategoryName: '活期利息',
        poolId: bal.poolId || 'pool_liquid',
        date: today,
        time: nowTimeHM(),
        note: bal.interestApr > 0 ? `活期高息年利率 ${bal.interestApr}% 派息入帳` : '活期存款利息入帳'
      };
      applyTransactionEffect(draft, tx, 1);
      draft.transactions.unshift(tx);
      bal.accruedInterest = 0;
      bal.lastInterestDate = today;
      state = draft;
      notify();
      return tx;
    },

    syncDailySavingsInterest() {
      const today = todayISO();
      const ym = today.slice(0, 7);
      const draft = cloneState();
      let changed = false;
      let autoCreditedAccounts = 0;
      let accruedAccounts = 0;
      let totalAutoBase = 0;

      (draft.accounts || []).forEach((acc) => {
        (acc.balances || []).forEach((bal) => {
          const apr = Number(bal.interestApr || 0);
          if (apr <= 0) return;
          if (!bal.lastInterestDate) {
            bal.lastInterestDate = today;
            changed = true;
            return;
          }
          const rawDays = daysBetweenISO(bal.lastInterestDate, today);
          if (rawDays <= 0) return;
          const days = Math.min(365, rawDays);
          const principal = Math.max(0, round2(bal.amount || 0));

          if (principal <= 0) {
            bal.lastInterestDate = today;
            changed = true;
            return;
          }

          if (bal.interestMode === 'DAILY_AUTO') {
            // Daily compounding: roll each day's interest into running balance
            let running = principal;
            for (let i = 0; i < days; i++) {
              const dayInt = round4(running * (apr / 100) / 365);
              running = round4(running + dayInt);
            }
            const added = round2(running - principal);
            bal.lastInterestDate = today;
            changed = true;

            if (added > 0) {
              const txId = `tx_savauto_${acc.id}_${bal.id}_${ym}`;
              const existing = draft.transactions.find((t) => t.id === txId);
              if (existing) {
                applyTransactionEffect(draft, existing, -1);
                existing.amount = round2((existing.amount || 0) + added);
                existing.settledAmount = existing.amount;
                existing.date = today;
                existing.time = nowTimeHM();
                existing.note = `年利率 ${apr}% 每日自動計息滾存（更新至 ${today}）`;
                applyTransactionEffect(draft, existing, 1);
              } else {
                const tx = {
                  id: txId,
                  type: 'INCOME',
                  title: `活期高息：${acc.name}`,
                  amount: added,
                  currency: bal.currency,
                  settledAmount: added,
                  settledCurrency: bal.currency,
                  accountKind: 'ACCOUNT',
                  accountId: acc.id,
                  balanceId: bal.id,
                  categoryId: 'cat_dividend',
                  subCategoryId: 'sub_dv_2',
                  subCategoryName: '活期利息',
                  poolId: bal.poolId || 'pool_liquid',
                  date: today,
                  time: nowTimeHM(),
                  note: `年利率 ${apr}% 每日自動計息滾存（更新至 ${today}）`
                };
                applyTransactionEffect(draft, tx, 1);
                draft.transactions.unshift(tx);
              }
              autoCreditedAccounts++;
              totalAutoBase = round2(totalAutoBase + convertToBase(added, bal.currency, draft));
            }
          } else {
            // Daily accrual into pending accruedInterest bucket
            const added = round4(principal * (apr / 100) * (days / 365));
            bal.accruedInterest = round4((bal.accruedInterest || 0) + added);
            bal.lastInterestDate = today;
            changed = true;
            accruedAccounts++;
          }
        });
      });

      if (changed) {
        state = draft;
        notify();
      }
      return { changed, autoCreditedAccounts, accruedAccounts, totalAutoBase };
    },

    addAllocation(accId, currency, payload) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      acc.allocations = acc.allocations || [];
      acc.allocations.push({
        id: uid('alloc'),
        currency,
        name: (payload.name || '新預留款項').trim(),
        amount: Math.max(0, round2(payload.amount || 0)),
        locked: false,
        poolId: payload.poolId || 'pool_reserve'
      });
      state = draft;
      notify();
    },

    updateAllocation(accId, allocId, patch) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const al = (acc.allocations || []).find((x) => x.id === allocId);
      if (!al) return;
      if (patch.name != null) al.name = patch.name.trim() || al.name;
      if (patch.amount != null) al.amount = Math.max(0, round2(patch.amount));
      if (patch.locked != null) al.locked = Boolean(patch.locked);
      if (patch.poolId != null) al.poolId = patch.poolId;
      state = draft;
      notify();
    },

    deleteAllocation(accId, allocId) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      acc.allocations = (acc.allocations || []).filter((x) => x.id !== allocId);
      state = draft;
      notify();
    },

    absorbFreeAmount(accId, currency, allocId) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const bal = acc.balances.find((b) => b.currency === currency);
      if (!bal) return;
      const used = (acc.allocations || [])
        .filter((x) => x.currency === currency)
        .reduce((sum, x) => sum + Number(x.amount || 0), 0);
      const free = Math.max(0, round2(bal.amount - used));
      const target = (acc.allocations || []).find((x) => x.id === allocId);
      if (target && free > 0) {
        target.amount = round2(target.amount + free);
        state = draft;
        notify();
      }
    },

    replaceAccountAllocations(accId, currency, nextList) {
      const draft = cloneState();
      const acc = draft.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const others = (acc.allocations || []).filter((x) => x.currency !== currency);
      const sanitized = (Array.isArray(nextList) ? nextList : [])
        .filter((x) => x && !x.deleted)
        .map((x) => ({
          id: x.id || uid('alloc'),
          currency,
          name: String(x.name || '未命名款項').trim() || '未命名款項',
          amount: Math.max(0, round2(x.amount || 0)),
          locked: false,
          poolId: x.poolId || 'pool_reserve'
        }));
      acc.allocations = others.concat(sanitized);
      state = draft;
      notify();
    },

    // ---- Credit Cards Management & Cross-Pool Settlement (Module 2) ----
    addCard(payload) {
      const draft = cloneState();
      const card = {
        id: uid('card'),
        name: (payload.name || '新信用卡').trim(),
        last4: String(payload.last4 || '').replace(/[^0-9]/g, '').slice(-4),
        currency: payload.currency || draft.meta.baseCurrency,
        creditLimit: Math.max(0, round2(payload.creditLimit || 50000)),
        statementDay: cardDay(payload.statementDay, 15),
        dueDay: cardDay(payload.dueDay, 5),
        billed: Math.max(0, round2(payload.billed || 0)),
        unbilled: Math.max(0, round2(payload.unbilled || 0)),
        theme: payload.theme || 'titanium',
        autoPayAccountId: payload.autoPayAccountId || null,
        autoPayBalanceId: payload.autoPayBalanceId || null,
        note: (payload.note || '').trim()
      };
      card.lastBillingClose = getCardCalendar(card).billed.end;
      draft.cards.push(card);
      state = draft;
      notify();
      return card;
    },

    updateCard(cardId, patch) {
      const draft = cloneState();
      const card = draft.cards.find((c) => c.id === cardId);
      if (!card) return;
      if (patch.name != null) card.name = patch.name.trim() || card.name;
      if (patch.last4 != null) card.last4 = String(patch.last4).replace(/[^0-9]/g, '').slice(-4);
      if (patch.currency != null) card.currency = patch.currency;
      if (patch.creditLimit != null && Number.isFinite(Number(patch.creditLimit))) {
        card.creditLimit = Math.max(0, round2(patch.creditLimit));
      }
      const previousDay = card.statementDay;
      const previousDue = card.dueDay;
      if (patch.statementDay != null) card.statementDay = cardDay(patch.statementDay, 15);
      if (patch.dueDay != null) card.dueDay = cardDay(patch.dueDay, 5);
      if (patch.billed != null && Number.isFinite(Number(patch.billed))) card.billed = Math.max(0, round2(patch.billed));
      if (patch.unbilled != null && Number.isFinite(Number(patch.unbilled))) card.unbilled = Math.max(0, round2(patch.unbilled));
      if (previousDay !== card.statementDay || previousDue !== card.dueDay) {
        card.lastBillingClose = getCardCalendar(card).billed.end;
        for (const tx of draft.transactions) {
          if (tx.accountKind !== 'CARD' || tx.accountId !== cardId || tx.billingBucket !== 'UNBILLED' ||
              tx.billingManual || tx.billingReview) continue;
          const suggested = autoStatementDate(card, tx.date || todayISO());
          const due = statementInfo(card, suggested).due;
          if (suggested === tx.billingStatement && due === tx.billingDue) continue;
          tx.billingOriginal = tx.billingBucket;
          tx.billingReview = true;
          tx.billingSuggested = suggested;
          tx.billingPossibleDue = due;
        }
      }
      if (patch.theme != null) card.theme = patch.theme;
      if ('autoPayAccountId' in patch) card.autoPayAccountId = patch.autoPayAccountId || null;
      if ('autoPayBalanceId' in patch) card.autoPayBalanceId = patch.autoPayBalanceId || null;
      if (patch.note != null) card.note = patch.note.trim();
      state = draft;
      notify();
    },

    deleteCard(cardId) {
      const draft = cloneState();
      draft.cards = draft.cards.filter((c) => c.id !== cardId);
      if (draft.meta.defaultExpenseSource === `CARD::${cardId}::`) {
        draft.meta.defaultExpenseSource = null;
      }
      state = draft;
      notify();
    },

    syncCardCycles,
    getCardReviews,

    resolveCardReview(id, end, useSuggestion) {
      const tx = state.transactions.find(t => t.id === id);
      if (!tx?.billingReview) return null;
      const review = getCardReviews(tx.accountId).find(r => r.id === id);
      const suggested = useSuggestion ?? (end === review?.end);
      if (!review || end !== (suggested ? review.end : review.recorded)) throw new Error('帳期已變更，請重新核對');
      return this.updateTransaction(id, {billingStatement:end, billingReview:false,
        billingManual:!suggested, acceptSuggestedDue:suggested});
    },

    closeCardStatement(cardId) {
      const before = state.cards.find(c => c.id === cardId)?.billed || 0;
      syncCardCycles();
      return round2((state.cards.find(c => c.id === cardId)?.billed || 0) - before);
    },

    executeCardReimbursements(items, expected = state) {
      if (expected !== state) return 0;
      const draft = cloneState();
      const count = applyReimbursements(draft, items);
      if (!count || count !== items.length) return 0;
      state = draft;
      notify();
      return count;
    },

    payCardBill(cardId, payments, targetMode, expected = state) {
      if (expected !== state) return 0;
      const draft = cloneState();
      const count = applyCardPayments(draft, cardId, payments, targetMode);
      if (!count || count !== payments.length) return 0;
      state = draft;
      notify();
      return count;
    },

    settleCardWithReimbursements(cardId, bucket, items, payment, targetMode, expected = state) {
      const aborted = {reimbCount:0, payCount:0};
      if (state !== expected) return aborted;
      const draft = cloneState();
      const reimbCount = applyReimbursements(draft, items || []);
      if (reimbCount !== (items?.length || 0)) return aborted;
      const mode = targetMode || (bucket === 'UNBILLED' ? 'UNBILLED_FIRST' : 'BILLED_FIRST');
      const payCount = payment ? applyCardPayments(draft, cardId, [payment], mode) : 0;
      if ((payment && !payCount) || (!payCount && !reimbCount)) return aborted;
      state = draft;
      notify();
      return {reimbCount, payCount};
    },

    updateCardSettlementTx(txId, patch) {
      // Safely edits a card payment (toAccountKind === 'CARD') or card reimbursement (cardReimbursement)
      // while preserving exact account/card links, cross-currency conversion, and billed/unbilled split.
      const draft = cloneState();
      const idx = draft.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) return null;
      const oldTx = draft.transactions[idx];
      const isCardPay = oldTx.type === 'TRANSFER' && oldTx.toAccountKind === 'CARD';
      const isReimb = oldTx.type === 'TRANSFER' && Boolean(oldTx.cardReimbursement);
      if (!isCardPay && !isReimb) return null;

      applyTransactionEffect(draft, oldTx, -1);

      const updated = Object.assign({}, oldTx);
      if (patch.date) updated.date = patch.date;
      if (patch.time) updated.time = patch.time;
      if (patch.note != null) updated.note = String(patch.note).trim();

      const nextAmt = patch.amount != null ? Math.abs(round2(patch.amount)) : null;
      if (nextAmt != null && nextAmt > 0) {
        if (isCardPay) {
          const card = draft.cards.find((c) => c.id === updated.toAccountId);
          const cardCur = (card && card.currency) || updated.settledCurrency || draft.meta.baseCurrency;
          const bankDeduct = nextAmt === oldTx.settledAmount ? oldTx.amount
            : convertBetweenCurrencies(nextAmt, cardCur, updated.currency, draft);
          updated.amount = bankDeduct;
          updated.settledAmount = nextAmt;
          updated.settledCurrency = cardCur;

          const availBilled = card ? Math.max(0, round2(card.billed || 0)) : 0;
          const availUnbilled = card ? Math.max(0, round2(card.unbilled || 0)) : 0;
          const unbilledFirst = updated.paymentPriority
            ? updated.paymentPriority === 'UNBILLED_FIRST'
            : updated.unbilledApplied > 0 && !updated.billedApplied;
          if (nextAmt === oldTx.settledAmount && oldTx.billedApplied != null && oldTx.unbilledApplied != null) {
            // A note-only edit must retain the original payment allocation.
            updated.billedApplied = oldTx.billedApplied;
            updated.unbilledApplied = oldTx.unbilledApplied;
          } else if (unbilledFirst) {
            updated.unbilledApplied = Math.min(nextAmt, availUnbilled);
            updated.billedApplied = round2(nextAmt - updated.unbilledApplied);
          } else {
            updated.billedApplied = Math.min(nextAmt, availBilled);
            updated.unbilledApplied = round2(nextAmt - updated.billedApplied);
          }
        } else if (isReimb) {
          const card = draft.cards.find((c) => c.id === updated.cardReimbursement.cardId);
          const cardCur = (card && card.currency) || updated.settledCurrency || draft.meta.baseCurrency;
          const fromAmt = convertBetweenCurrencies(nextAmt, cardCur, updated.currency, draft);
          const toAmt = convertBetweenCurrencies(nextAmt, cardCur, updated.settledCurrency, draft);
          updated.amount = fromAmt;
          updated.settledAmount = toAmt;
          updated.cardReimbursement = Object.assign({}, updated.cardReimbursement, {
            amountInCardCur: nextAmt
          });
        }
      }

      if (isCardPay && updated.settledAmount !== oldTx.settledAmount && Array.isArray(oldTx.reimbursementUses)) {
        draft.transactions.splice(idx, 1);
        assignPaymentUses(draft, updated);
        draft.transactions.splice(idx, 0, updated);
      } else applyTransactionEffect(draft, updated, 1);
      draft.transactions[idx] = updated;
      state = draft;
      notify();
      return updated;
    },

    // ---- Pools Management (Settlement Accounts and Budget Limits) ----
    addPool(payload) {
      const draft = cloneState();
      const annual = payload.limitPeriod === 'YEAR';
      const pool = {
        id: uid('pool'),
        name: (payload.name || '新用途分類').trim(),
        color: payload.color || POOL_COLORS[draft.pools.length % POOL_COLORS.length],
        limitPeriod: annual ? 'YEAR' : 'MONTH',
        monthlyLimit: annual ? null : normalizePoolLimit(payload.monthlyLimit),
        annualLimit: annual ? normalizePoolLimit(payload.annualLimit) : null,
        settlementAccountId: payload.settlementAccountId || null,
        settlementBalanceId: payload.settlementBalanceId || null,
        note: (payload.note || '').trim()
      };
      draft.pools.push(pool);
      state = draft;
      notify();
      return pool;
    },

    updatePool(poolId, patch) {
      const draft = cloneState();
      const p = draft.pools.find((x) => x.id === poolId);
      if (!p) return;
      if (patch.name != null) p.name = patch.name.trim() || p.name;
      if (patch.color != null) p.color = patch.color;
      if (patch.note != null) p.note = patch.note.trim();
      if ('limitPeriod' in patch) p.limitPeriod = patch.limitPeriod === 'YEAR' ? 'YEAR' : 'MONTH';
      if ('monthlyLimit' in patch) p.monthlyLimit = normalizePoolLimit(patch.monthlyLimit);
      if ('annualLimit' in patch) p.annualLimit = normalizePoolLimit(patch.annualLimit);
      if (p.limitPeriod === 'YEAR') p.monthlyLimit = null;
      else p.annualLimit = null;
      if ('settlementAccountId' in patch) p.settlementAccountId = patch.settlementAccountId || null;
      if ('settlementBalanceId' in patch) p.settlementBalanceId = patch.settlementBalanceId || null;
      state = draft;
      notify();
    },

    deletePool(poolId) {
      const draft = cloneState();
      if (draft.pools.length <= 1) return false;
      draft.pools = draft.pools.filter((x) => x.id !== poolId);
      const fallbackId = draft.pools[0].id;
      draft.categories.forEach((c) => {
        if (c.defaultPoolId === poolId) c.defaultPoolId = fallbackId;
        (c.subcategories || []).forEach((s) => {
          if (s.defaultPoolId === poolId) s.defaultPoolId = null;
        });
      });
      draft.transactions.forEach((tx) => {
        if (tx.poolId === poolId) tx.poolId = fallbackId;
      });
      state = draft;
      notify();
      return true;
    },

    // ---- Categories & Subcategories Management ----
    addCategory(payload) {
      const draft = cloneState();
      const cat = {
        id: uid('cat'),
        type: payload.type || 'EXPENSE',
        name: (payload.name || '新分類').trim(),
        icon: payload.icon || 'tag',
        color: payload.color || '#60A5FA',
        defaultPoolId: payload.defaultPoolId || (draft.pools[0] && draft.pools[0].id) || 'pool_liquid',
        subcategories: Array.isArray(payload.subcategories) ? payload.subcategories : []
      };
      draft.categories.push(cat);
      state = draft;
      notify();
      return cat;
    },

    updateCategory(catId, patch) {
      const draft = cloneState();
      const cat = draft.categories.find((c) => c.id === catId);
      if (!cat) return;
      if (patch.name != null) cat.name = patch.name.trim() || cat.name;
      if (patch.icon != null) cat.icon = patch.icon;
      if (patch.color != null) cat.color = patch.color;
      if (patch.defaultPoolId != null) cat.defaultPoolId = patch.defaultPoolId;
      state = draft;
      notify();
    },

    deleteCategory(catId) {
      const draft = cloneState();
      const target = draft.categories.find((c) => c.id === catId);
      if (!target) return false;
      const sameTypeCount = draft.categories.filter((c) => c.type === target.type).length;
      if (sameTypeCount <= 1) return false;
      draft.categories = draft.categories.filter((c) => c.id !== catId);
      state = draft;
      notify();
      return true;
    },

    addSubcategory(catId, payload) {
      const draft = cloneState();
      const cat = draft.categories.find((c) => c.id === catId);
      if (!cat) return null;
      cat.subcategories = cat.subcategories || [];
      const sub = {
        id: uid('sub'),
        name: (payload.name || '新小類別').trim(),
        defaultPoolId: payload.defaultPoolId || null
      };
      cat.subcategories.push(sub);
      state = draft;
      notify();
      return sub;
    },

    updateSubcategory(catId, subId, patch) {
      const draft = cloneState();
      const cat = draft.categories.find((c) => c.id === catId);
      if (!cat || !Array.isArray(cat.subcategories)) return;
      const sub = cat.subcategories.find((s) => s.id === subId);
      if (!sub) return;
      if (patch.name != null) sub.name = patch.name.trim() || sub.name;
      if ('defaultPoolId' in patch) sub.defaultPoolId = patch.defaultPoolId || null;
      state = draft;
      notify();
    },

    deleteSubcategory(catId, subId) {
      const draft = cloneState();
      const cat = draft.categories.find((c) => c.id === catId);
      if (!cat || !Array.isArray(cat.subcategories)) return;
      cat.subcategories = cat.subcategories.filter((s) => s.id !== subId);
      state = draft;
      notify();
    },

    // ---- Transactions & Paired Loan Logic (Module 3) ----
    addTransaction(payload) {
      const draft = cloneState();
      const tx = Object.assign(
        {
          id: uid('tx'),
          type: 'EXPENSE',
          title: '未命名紀錄',
          amount: 0,
          currency: draft.meta.baseCurrency,
          settledAmount: null,
          settledCurrency: null,
          accountKind: 'ACCOUNT',
          accountId: null,
          balanceId: null,
          toAccountKind: null,
          toAccountId: null,
          toBalanceId: null,
          categoryId: null,
          subCategoryId: null,
          subCategoryName: '',
          poolId: (draft.pools[0] && draft.pools[0].id) || 'pool_liquid',
          billingBucket: null,
          counterparty: '',
          isLoanSettled: false,
          settlementTxId: null,
          linkedLoanId: null,
          settlementDirection: null,
          date: todayISO(),
          time: nowTimeHM(),
          note: ''
        },
        payload
      );
      tx.amount = Math.abs(round2(tx.amount));
      tx.settledAmount = tx.settledAmount != null ? Math.abs(round2(tx.settledAmount)) : tx.amount;
      tx.settledCurrency = tx.settledCurrency || tx.currency;
      if (tx.accountKind === 'CARD') {
        const card = draft.cards.find(c => c.id === tx.accountId);
        Object.assign(tx, cardBilling(card, tx.date, tx.billingStatement, tx.billingBucket));
      }

      applyTransactionEffect(draft, tx, 1);
      draft.transactions.unshift(tx);
      state = draft;
      notify();
      return tx;
    },

    updateTransaction(txId, patch) {
      const draft = cloneState();
      const idx = draft.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) return null;
      const oldTx = draft.transactions[idx];
      const updated = Object.assign({}, oldTx, patch);
      if (updated.accountKind === 'CARD') {
        const card = draft.cards.find(c => c.id === updated.accountId);
        if (!card) throw new Error('找不到這筆簽帳的信用卡');
        const changed = updated.date !== oldTx.date || updated.accountId !== oldTx.accountId;
        const chosen = patch.billingStatement || (!changed && !patch.billingBucket && oldTx.billingStatement);
        Object.assign(updated, cardBilling(card, updated.date, chosen, patch.billingBucket));
        if (patch.acceptSuggestedDue && oldTx.billingPossibleDue) {
          updated.billingDue = oldTx.billingPossibleDue;
        } else if (updated.billingStatement === oldTx.billingStatement && updated.accountId === oldTx.accountId &&
                   oldTx.billingDue && !patch.acceptSuggestedDue) updated.billingDue = oldTx.billingDue;
        delete updated.acceptSuggestedDue;
        if (updated.billingReview && changed && patch.billingReview !== false) {
          throw new Error('請先確認原帳期或按新日期重新選期。');
        }
        if (changed || updated.billingStatement !== oldTx.billingStatement) delete updated.billingReview;
        if (!updated.billingReview) {
          delete updated.billingOriginal;
          delete updated.billingSuggested;
          delete updated.billingPossibleDue;
        }
        if (changed && !patch.billingStatement) delete updated.billingManual;
      } else {
        delete updated.billingStatement;
        delete updated.billingDue;
        delete updated.billingReview;
        delete updated.billingManual;
      }
      if (oldTx.accountKind === 'CARD' && oldTx.accountId === updated.accountId &&
          updated.accountKind === 'CARD' && oldTx.billingBucket !== updated.billingBucket) {
        const bd = getCardPoolBreakdown(oldTx.accountId, oldTx.billingBucket || 'UNBILLED', draft);
        if ((bd.outstanding?.get(txId) || 0) < round2(oldTx.cashPaidSettled ?? oldTx.settledAmount ?? oldTx.amount)) {
          throw new Error('這筆簽帳已有還款或抵扣，請先核對原有找數紀錄，再調整帳期。');
        }
        reserveCardFunding(draft, draft.cards.find(c => c.id === oldTx.accountId));
      }
      // Period confirmation must never replay a policy contribution or FPDA redemption.
      const effects = Object.hasOwn(patch, 'acceptSuggestedDue')
        ? {cards:draft.cards, accounts:[], investments:[]} : draft;
      applyTransactionEffect(effects, oldTx, -1);
      updated.amount = Math.abs(round2(updated.amount));
      updated.settledAmount = updated.settledAmount != null ? Math.abs(round2(updated.settledAmount)) : updated.amount;
      updated.settledCurrency = updated.settledCurrency || updated.currency;

      applyTransactionEffect(effects, updated, 1);
      draft.transactions[idx] = updated;
      state = draft;
      notify();
      return updated;
    },

    settleLoan(loanTxId, targetAccKind, targetAccId, targetBalId) {
      const draft = cloneState();
      const loanTx = draft.transactions.find((t) => t.id === loanTxId);
      if (!loanTx || loanTx.isLoanSettled) return null;
      if (loanTx.type !== 'RECEIVABLE' && loanTx.type !== 'PAYABLE') return null;

      const dest = targetAccKind === 'CARD'
        ? draft.cards.find(c => c.id === targetAccId)
        : draft.accounts.find(a => a.id === targetAccId)?.balances.find(b => b.id === targetBalId);
      if (!dest) throw new Error('找不到結清戶口');
      const isReceivable = loanTx.type === 'RECEIVABLE';
      const settleTx = {
        id: uid('tx_settle'),
        type: 'LOAN_SETTLEMENT',
        settlementDirection: isReceivable ? 'IN' : 'OUT',
        linkedLoanId: loanTx.id,
        title: (isReceivable ? '收回：' : '還款：') + loanTx.title,
        amount: loanTx.amount,
        currency: loanTx.currency,
        settledAmount: convertBetweenCurrencies(loanTx.amount, loanTx.currency, dest.currency, draft),
        settledCurrency: dest.currency,
        accountKind: targetAccKind || 'ACCOUNT',
        accountId: targetAccId,
        balanceId: targetBalId || null,
        categoryId: null,
        subCategoryId: null,
        subCategoryName: '',
        poolId: loanTx.poolId || 'pool_liquid',
        counterparty: loanTx.counterparty || '',
        date: todayISO(),
        time: nowTimeHM(),
        note: `對應${isReceivable ? '代墊' : '借貸'}原單結清`
      };

      if (targetAccKind === 'CARD') Object.assign(settleTx, cardBilling(dest, settleTx.date));
      applyTransactionEffect(draft, settleTx, 1);
      loanTx.isLoanSettled = true;
      loanTx.settlementTxId = settleTx.id;
      draft.transactions.unshift(settleTx);
      state = draft;
      notify();
      return settleTx;
    },

    unsettleLoan(loanTxId) {
      const draft = cloneState();
      const loanTx = draft.transactions.find((t) => t.id === loanTxId);
      if (!loanTx || !loanTx.isLoanSettled) return false;

      if (loanTx.settlementTxId) {
        const settleIdx = draft.transactions.findIndex((t) => t.id === loanTx.settlementTxId);
        if (settleIdx !== -1) {
          applyTransactionEffect(draft, draft.transactions[settleIdx], -1);
          draft.transactions.splice(settleIdx, 1);
        }
      }
      loanTx.isLoanSettled = false;
      loanTx.settlementTxId = null;
      state = draft;
      notify();
      return true;
    },

    deleteTransaction(txId) {
      const draft = cloneState();
      const idx = draft.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) return { deleted: 0, mode: 'NONE' };
      const tx = draft.transactions[idx];

      if (tx.type === 'LOAN_SETTLEMENT') {
        applyTransactionEffect(draft, tx, -1);
        draft.transactions.splice(idx, 1);
        if (tx.linkedLoanId) {
          const orig = draft.transactions.find((t) => t.id === tx.linkedLoanId);
          if (orig) {
            orig.isLoanSettled = false;
            orig.settlementTxId = null;
          }
        }
        state = draft;
        notify();
        return { deleted: 1, mode: 'REOPEN_LOAN' };
      }

      if ((tx.type === 'RECEIVABLE' || tx.type === 'PAYABLE') && tx.isLoanSettled && tx.settlementTxId) {
        applyTransactionEffect(draft, tx, -1);
        draft.transactions.splice(idx, 1);
        const sIdx = draft.transactions.findIndex((t) => t.id === tx.settlementTxId);
        if (sIdx !== -1) {
          applyTransactionEffect(draft, draft.transactions[sIdx], -1);
          draft.transactions.splice(sIdx, 1);
        }
        state = draft;
        notify();
        return { deleted: 2, mode: 'PAIRED_DELETE' };
      }

      if (Array.isArray(tx.clearedReimbursementIds) && tx.clearedReimbursementIds.length > 0) {
        tx.clearedReimbursementIds.forEach((rid) => {
          const rTx = draft.transactions.find((t) => t.id === rid);
          if (rTx && rTx.cardReimbursement) rTx.cardReimbursement.cleared = false;
        });
      }
      if (tx.pairedTxId) {
        const pairIdx = draft.transactions.findIndex((t) => t.id === tx.pairedTxId);
        applyTransactionEffect(draft, tx, -1);
        draft.transactions.splice(idx, 1);
        if (pairIdx !== -1) {
          const adjIdx = pairIdx > idx ? pairIdx - 1 : pairIdx;
          if (draft.transactions[adjIdx]) {
            applyTransactionEffect(draft, draft.transactions[adjIdx], -1);
            draft.transactions.splice(adjIdx, 1);
            state = draft;
            notify();
            return { deleted: 2, mode: 'PAIRED_POLICY_DELETE' };
          }
        }
        state = draft;
        notify();
        return { deleted: 1, mode: 'SINGLE' };
      }
      applyTransactionEffect(draft, tx, -1);
      draft.transactions.splice(idx, 1);
      state = draft;
      notify();
      return { deleted: 1, mode: 'SINGLE' };
    },

    // ---- Scheduled & Recurring Rules Engine (預約與週期帳務: INCOME / TRANSFER / EXPENSE / POLICY) ----
    addSplitRule(payload) {
      const draft = cloneState();
      const freq = payload.frequency || 'MONTHLY';
      const rule = {
        id: uid('sr'),
        name: (payload.name || '新預約項目').trim(),
        enabled: payload.enabled !== false,
        type: payload.type || 'TRANSFER',
        frequency: freq,
        dueDay: Math.min(28, Math.max(1, Number(payload.dueDay || 1))),
        dueMonth: Math.min(12, Math.max(1, Number(payload.dueMonth || 1))),
        lastExecutedDate: payload.lastExecutedDate || null,
        budgetScope: payload.budgetScope || (freq === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH'),
        amount: Math.abs(round2(payload.amount || 0)),
        currency: payload.currency || draft.meta.baseCurrency,
        settledAmount: payload.settledAmount != null && Number(payload.settledAmount) > 0 ? Math.abs(round2(payload.settledAmount)) : null,
        toCurrency: payload.toCurrency || null,
        accountKind: payload.accountKind === 'CARD' ? 'CARD' : 'ACCOUNT',
        fromAccountId: payload.fromAccountId || null,
        fromBalanceId: payload.fromBalanceId || null,
        toAccountId: payload.toAccountId || null,
        toBalanceId: payload.toBalanceId || null,
        categoryId: payload.categoryId || null,
        subCategoryId: payload.subCategoryId || null,
        subCategoryName: payload.subCategoryName || '',
        poolId: payload.poolId || 'pool_liquid',
        policyId: payload.policyId || null,
        medicalRiderAmount: Math.max(0, round2(payload.medicalRiderAmount || 0)),
        medicalCategoryId: payload.medicalCategoryId || 'cat_health',
        medicalPoolId: payload.medicalPoolId || null,
        savingsEndYear: payload.savingsEndYear ? Number(payload.savingsEndYear) : null,
        fpdaSourcePolicyId: payload.fpdaSourcePolicyId || null
      };
      draft.splitRules.push(rule);
      state = draft;
      notify();
      return rule;
    },

    updateSplitRule(ruleId, patch) {
      const draft = cloneState();
      const r = draft.splitRules.find((x) => x.id === ruleId);
      if (!r) return;
      Object.assign(r, patch);
      if (patch.amount != null) r.amount = Math.abs(round2(patch.amount));
      if (patch.medicalRiderAmount != null) r.medicalRiderAmount = Math.max(0, round2(patch.medicalRiderAmount));
      if ('settledAmount' in patch) {
        r.settledAmount = patch.settledAmount != null && Number(patch.settledAmount) > 0 ? Math.abs(round2(patch.settledAmount)) : null;
      }
      if ('dueDay' in patch) r.dueDay = Math.min(28, Math.max(1, Number(patch.dueDay || 1)));
      if ('dueMonth' in patch) r.dueMonth = Math.min(12, Math.max(1, Number(patch.dueMonth || 1)));
      state = draft;
      notify();
    },

    deleteSplitRule(ruleId) {
      const draft = cloneState();
      draft.splitRules = draft.splitRules.filter((x) => x.id !== ruleId);
      state = draft;
      notify();
    },

    executeSplitRules(selectedItems) {
      const draft = cloneState();
      const today = todayISO();
      const curYear = Number(today.slice(0, 4));
      const time = nowTimeHM();
      let count = 0;

      const findBal = (accId, balId) => {
        const a = accId ? draft.accounts.find((x) => x.id === accId) : null;
        if (!a || !(a.balances || []).length) return null;
        return (balId ? a.balances.find((b) => b.id === balId) : null) || a.balances[0];
      };

      const findCard = (cardId) => (cardId ? draft.cards.find((c) => c.id === cardId) : null);

      selectedItems.forEach((item) => {
        const rule = draft.splitRules.find((r) => r.id === item.ruleId);
        if (!rule) return;
        if (rule.frequency !== 'MANUAL' && getScheduledRuleStatus(rule, today).isDone) return;
        const amt = Math.abs(round2(item.amount != null ? item.amount : rule.amount));
        const medAmtRaw = item.medicalRiderAmount != null ? item.medicalRiderAmount : (rule.medicalRiderAmount || 0);
        const medAmt = Math.max(0, round2(medAmtRaw));

        if (rule.type !== 'POLICY' && amt <= 0) return;

        if (rule.type === 'INCOME') {
          const toBal = findBal(rule.toAccountId, rule.toBalanceId);
          const cur = (toBal && toBal.currency) || rule.currency || draft.meta.baseCurrency;
          const tx = {
            id: uid('tx'),
            type: 'INCOME',
            title: rule.name,
            amount: amt,
            currency: cur,
            settledAmount: amt,
            settledCurrency: cur,
            accountKind: 'ACCOUNT',
            accountId: rule.toAccountId,
            balanceId: rule.toBalanceId,
            categoryId: rule.categoryId || 'cat_salary',
            subCategoryId: rule.subCategoryId || null,
            subCategoryName: rule.subCategoryName || '',
            poolId: rule.poolId || 'pool_liquid',
            date: today,
            time,
            note: '週期預約入帳'
          };
          applyTransactionEffect(draft, tx, 1);
          draft.transactions.unshift(tx);
          rule.lastExecutedDate = today;
          count++;
        } else if (rule.type === 'EXPENSE') {
          const isCard = rule.accountKind === 'CARD';
          const cardObj = isCard ? findCard(rule.fromAccountId) : null;
          const fromBal = !isCard ? findBal(rule.fromAccountId, rule.fromBalanceId) : null;
          const payCur = isCard ? ((cardObj && cardObj.currency) || rule.currency || draft.meta.baseCurrency) : ((fromBal && fromBal.currency) || rule.currency || draft.meta.baseCurrency);
          const ruleCur = rule.currency || payCur;
          const settledAmt = ruleCur === payCur ? amt : convertBetweenCurrencies(amt, ruleCur, payCur, draft);
          const tx = {
            id: uid('tx'),
            type: 'EXPENSE',
            title: rule.name,
            amount: amt,
            currency: ruleCur,
            settledAmount: settledAmt,
            settledCurrency: payCur,
            accountKind: isCard ? 'CARD' : 'ACCOUNT',
            accountId: rule.fromAccountId,
            balanceId: isCard ? null : rule.fromBalanceId,
            ...(isCard ? cardBilling(cardObj, today) : { billingBucket: null }),
            categoryId: rule.categoryId || 'cat_home',
            subCategoryId: rule.subCategoryId || null,
            subCategoryName: rule.subCategoryName || '',
            poolId: rule.poolId || 'pool_liquid',
            budgetScope: rule.budgetScope || 'BOTH',
            date: today,
            time,
            note: rule.frequency === 'YEARLY' ? '年度預約固定支出' : '週期預約支出'
          };
          applyTransactionEffect(draft, tx, 1);
          draft.transactions.unshift(tx);
          rule.lastExecutedDate = today;
          count++;
        } else if (rule.type === 'POLICY') {
          const pol = draft.investments.find((x) => x.id === rule.policyId);
          const polCur = (pol && pol.currency) || rule.currency || draft.meta.baseCurrency;
          const savingsEnded = Boolean(rule.savingsEndYear && curYear > Number(rule.savingsEndYear));
          const savingsAmt = savingsEnded ? 0 : amt;
          const totalDue = round2(savingsAmt + medAmt);
          if (totalDue <= 0) return;

          const isCard = rule.accountKind === 'CARD';
          const cardObj = isCard ? findCard(rule.fromAccountId) : null;
          const fromBal = !isCard ? findBal(rule.fromAccountId, rule.fromBalanceId) : null;
          const payCur = isCard ? ((cardObj && cardObj.currency) || polCur) : ((fromBal && fromBal.currency) || polCur);

          // Optional cross-policy FPDA redeem
          let fpdaUsed = 0;
          let fpdaSrcId = null;
          let fpdaSrcName = '';
          if (item.fpdaRedeemAmount && Number(item.fpdaRedeemAmount) > 0 && item.fpdaSourcePolicyId) {
            const srcPol = draft.investments.find((x) => x.id === item.fpdaSourcePolicyId);
            if (srcPol && Number(srcPol.fpdaBalance || 0) > 0) {
              const reqInSrcCur = convertBetweenCurrencies(Math.min(totalDue, Number(item.fpdaRedeemAmount)), polCur, srcPol.currency, draft);
              const actualInSrcCur = Math.min(round2(srcPol.fpdaBalance), round2(reqInSrcCur));
              if (actualInSrcCur > 0) {
                fpdaUsed = convertBetweenCurrencies(actualInSrcCur, srcPol.currency, polCur, draft);
                fpdaSrcId = srcPol.id;
                fpdaSrcName = srcPol.name;
                // store exact source currency amount for accurate balance deduction
                item._fpdaSrcCurAmt = actualInSrcCur;
              }
            }
          }

          // Split FPDA offset across savings first, then medical (so cashPaid across both txs sums cleanly to totalDue - fpdaUsed)
          const fpdaOnSavings = Math.min(savingsAmt, fpdaUsed);
          const fpdaOnMed = Math.min(medAmt, Math.max(0, round2(fpdaUsed - fpdaOnSavings)));
          const cashForSavings = Math.max(0, round2(savingsAmt - fpdaOnSavings));
          const cashForMed = Math.max(0, round2(medAmt - fpdaOnMed));
          const bScope = rule.budgetScope || (rule.frequency === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH');

          const contribTxId = savingsAmt > 0 ? uid('tx_pol') : null;
          const medTxId = medAmt > 0 ? uid('tx_polmed') : null;

          if (savingsAmt > 0) {
            const cashSettled = convertBetweenCurrencies(cashForSavings, polCur, payCur, draft);
            const fpdaNote = fpdaSrcId ? `（已以 ${fpdaSrcName} FPDA 抵扣 ${formatMoney(fpdaUsed, polCur, { privacy: false })}）` : '';
            const cTx = {
              id: contribTxId,
              pairedTxId: medTxId,
              type: 'POLICY_CONTRIB',
              title: `保單供款 · ${pol ? pol.name : rule.name}`,
              amount: savingsAmt,
              currency: polCur,
              settledAmount: convertBetweenCurrencies(savingsAmt, polCur, payCur, draft),
              settledCurrency: payCur,
              cashPaidAmount: cashForSavings,
              cashPaidSettled: cashSettled,
              accountKind: isCard ? 'CARD' : 'ACCOUNT',
              accountId: rule.fromAccountId,
              balanceId: isCard ? null : rule.fromBalanceId,
              ...(isCard ? cardBilling(cardObj, today) : { billingBucket: null }),
              linkedPolicyId: pol ? pol.id : null,
              linkedPolicyName: pol ? pol.name : rule.name,
              policyPrincipalDelta: savingsAmt,
              policyValueDelta: pol && pol.premiumAddsValue === false ? 0 : savingsAmt,
              fpdaRedeem: fpdaSrcId ? { sourcePolicyId: fpdaSrcId, sourcePolicyName: fpdaSrcName, amount: item._fpdaSrcCurAmt, amountInTargetCur: fpdaUsed } : null,
              poolId: rule.poolId || 'pool_invest',
              budgetScope: bScope,
              date: today,
              time,
              note: `${rule.name}${medAmt > 0 ? '（儲蓄主約）' : ''}${fpdaNote}`
            };
            applyTransactionEffect(draft, cTx, 1);
            draft.transactions.unshift(cTx);
            count++;
          }

          if (medAmt > 0) {
            const medCashSettled = convertBetweenCurrencies(cashForMed, polCur, payCur, draft);
            const mTx = {
              id: medTxId,
              pairedTxId: contribTxId,
              type: 'EXPENSE',
              title: `${rule.name}（醫療保障）`,
              amount: medAmt,
              currency: polCur,
              settledAmount: medCashSettled,
              settledCurrency: payCur,
              accountKind: isCard ? 'CARD' : 'ACCOUNT',
              accountId: rule.fromAccountId,
              balanceId: isCard ? null : rule.fromBalanceId,
              ...(isCard ? cardBilling(cardObj, today) : { billingBucket: null }),
              categoryId: rule.medicalCategoryId || 'cat_health',
              subCategoryId: 'sub_hl_2',
              subCategoryName: '保費支出',
              poolId: rule.medicalPoolId || rule.poolId || 'pool_reserve',
              budgetScope: bScope,
              date: today,
              time,
              note: `保單拆單醫療附加費${fpdaOnMed > 0 ? `（FPDA 已抵扣 ${formatMoney(fpdaOnMed, polCur, { privacy: false })}）` : ''}`
            };
            if (savingsAmt === 0 && fpdaSrcId) mTx.fpdaRedeem = { sourcePolicyId: fpdaSrcId, amount: item._fpdaSrcCurAmt };
            applyTransactionEffect(draft, mTx, 1);
            draft.transactions.unshift(mTx);
            count++;
          }
          rule.lastExecutedDate = today;
        } else {
          // TRANSFER
          const fromBal = findBal(rule.fromAccountId, rule.fromBalanceId);
          const toBal = findBal(rule.toAccountId, rule.toBalanceId);
          const fromCur = (fromBal && fromBal.currency) || rule.currency || draft.meta.baseCurrency;
          const toCur = (toBal && toBal.currency) || rule.toCurrency || fromCur;
          const isFx = fromCur !== toCur;
          let toAmt = amt;
          if (isFx) {
            if (item.settledAmount != null && Number(item.settledAmount) > 0) {
              toAmt = Math.abs(round2(item.settledAmount));
            } else if (rule.settledAmount != null && Number(rule.settledAmount) > 0 && Math.abs(amt - rule.amount) < 0.01) {
              toAmt = Math.abs(round2(rule.settledAmount));
            } else {
              toAmt = convertBetweenCurrencies(amt, fromCur, toCur, draft);
            }
          }
          const isSameBank = Boolean(rule.fromAccountId && rule.fromAccountId === rule.toAccountId);
          const tx = {
            id: uid('tx'),
            type: 'TRANSFER',
            title: rule.name,
            amount: amt,
            currency: fromCur,
            settledAmount: toAmt,
            settledCurrency: toCur,
            accountKind: 'ACCOUNT',
            accountId: rule.fromAccountId,
            balanceId: rule.fromBalanceId,
            toAccountKind: 'ACCOUNT',
            toAccountId: rule.toAccountId,
            toBalanceId: rule.toBalanceId,
            categoryId: null,
            subCategoryId: null,
            subCategoryName: '',
            poolId: rule.poolId || 'pool_reserve',
            date: today,
            time,
            note: isFx
              ? (isSameBank ? `預約同行外幣兌換 (${fromCur} ➔ ${toCur})` : `預約跨幣種轉撥 (${fromCur} ➔ ${toCur})`)
              : '週期預約帳戶轉撥'
          };
          applyTransactionEffect(draft, tx, 1);
          draft.transactions.unshift(tx);
          rule.lastExecutedDate = today;
          count++;
        }
      });

      if (count > 0) {
        state = draft;
        notify();
      }
      return count;
    },

    // ---- Fixed Deposits & Investments Lifecycle (Module 4 · Plan A Pure Ledger) ----
    addInvestment(payload, opts) {
      const draft = cloneState();
      const options = opts || {};
      const today = todayISO();
      const type = normalizeBrokerInvType(payload.type || 'FIXED_DEPOSIT');
      const rawPrincipal = Math.max(0, round2(payload.principal || 0));
      const fee = type === 'FIXED_DEPOSIT' ? 0 : Math.max(0, round2(payload.fee || 0));
      const costBasisTotal = options.deductFromBank ? round2(rawPrincipal + fee) : rawPrincipal;
      const initVal = type === 'FIXED_DEPOSIT'
        ? rawPrincipal
        : Math.max(0, round2(payload.currentValue != null ? payload.currentValue : rawPrincipal));

      let fundingSource = null;
      let resolvedLinkedAccId = payload.linkedAccountId || null;
      let resolvedLinkedBalId = payload.linkedBalanceId || null;

      // Plan A: When opening NEW from a bank/broker account, adjust bank balance directly (principal + fee)
      // WITHOUT cluttering daily ledger transactions. Store fundingSource for safe refund on delete.
      if (options.deductFromBank && costBasisTotal > 0 && (options.fromAccountId || resolvedLinkedAccId)) {
        const fromAccId = options.fromAccountId || resolvedLinkedAccId;
        const fromBalId = options.fromBalanceId || resolvedLinkedBalId;
        const fromAcc = draft.accounts.find((a) => a.id === fromAccId);
        if (fromAcc && (fromAcc.balances || []).length) {
          const fromBal = (fromBalId ? fromAcc.balances.find((b) => b.id === fromBalId) : null)
            || fromAcc.balances.find((b) => b.currency === (payload.currency || draft.meta.baseCurrency))
            || fromAcc.balances[0];
          if (fromBal) {
            const deductAmt = convertBetweenCurrencies(costBasisTotal, payload.currency || draft.meta.baseCurrency, fromBal.currency, draft);
            adjustAccountOrCard(draft, 'ACCOUNT', fromAcc.id, fromBal.id, -deductAmt);
            resolvedLinkedAccId = fromAcc.id;
            resolvedLinkedBalId = fromBal.id;
            fundingSource = {
              deductedFromBank: true,
              accountId: fromAcc.id,
              balanceId: fromBal.id,
              deductedAmount: deductAmt,
              deductedCurrency: fromBal.currency
            };
          }
        }
      }

      const inv = {
        id: uid('inv'),
        name: (payload.name || (type === 'FIXED_DEPOSIT' ? '定期存款' : '新投資項目')).trim(),
        ticker: (payload.ticker || '').trim().toUpperCase(),
        type,
        status: 'ACTIVE',
        entryMode: options.deductFromBank ? 'NEW_OPEN' : 'EXISTING',
        fundingSource,
        currency: payload.currency || draft.meta.baseCurrency,
        principal: costBasisTotal,
        currentValue: initVal,
        shares: payload.shares != null && Number(payload.shares) > 0 ? round2(payload.shares) : null,
        apr: payload.apr != null && Number(payload.apr) > 0 ? round2(payload.apr) : null,
        faceValue: payload.faceValue != null && Number(payload.faceValue) > 0 ? round2(payload.faceValue) : null,
        startDate: payload.startDate || today,
        maturityDate: payload.maturityDate || null,
        closedDate: null,
        realizedPnl: 0,
        cumulativeDividends: Math.max(0, round2(payload.cumulativeDividends || 0)),
        cumulativeFees: fee,
        insurer: (payload.insurer || '').trim(),
        policyNo: (payload.policyNo || '').trim().toUpperCase(),
        premiumAddsValue: payload.premiumAddsValue != null ? Boolean(payload.premiumAddsValue) : inferPolicyKind(payload) !== 'SAVINGS',
        policyKind: type === 'INSURANCE' ? (payload.policyKind || inferPolicyKind(payload)) : null,
        closeReason: null,
        finalPayout: null,
        surrenderValue: payload.surrenderValue != null ? Math.max(0, round2(payload.surrenderValue)) : (type === 'INSURANCE' ? initVal : null),
        fpdaBalance: Math.max(0, round2(payload.fpdaBalance || 0)),
        cumulativeRedeemed: Math.max(0, round2(payload.cumulativeRedeemed || 0)),
        cumulativeCharges: Math.max(0, round2(payload.cumulativeCharges || 0)),
        subHoldings: Array.isArray(payload.subHoldings) ? payload.subHoldings : [],
        policySchedule: payload.policySchedule || null,
        lastStatementDate: payload.lastStatementDate || null,
        linkedAccountId: resolvedLinkedAccId,
        linkedBalanceId: resolvedLinkedBalId,
        dca: payload.dca || null,
        dcaHistory: [],
        lastUpdated: today,
        note: (payload.note || '').trim()
      };

      draft.investments.unshift(inv);
      state = draft;
      notify();
      return inv;
    },

    updateInvestment(invId, patch) {
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      if (patch.name != null) inv.name = String(patch.name).trim() || inv.name;
      if (patch.ticker != null) inv.ticker = String(patch.ticker).trim().toUpperCase();
      if (patch.type != null) inv.type = normalizeBrokerInvType(patch.type);
      if (patch.currency != null) inv.currency = patch.currency;
      if (patch.principal != null && Number.isFinite(Number(patch.principal))) {
        inv.principal = Math.max(0, round2(patch.principal));
        if (inv.type === 'FIXED_DEPOSIT') inv.currentValue = inv.principal;
      }
      if (patch.currentValue != null && Number.isFinite(Number(patch.currentValue))) {
        inv.currentValue = Math.max(0, round2(patch.currentValue));
      }
      if ('shares' in patch) inv.shares = patch.shares != null && Number(patch.shares) > 0 ? round2(patch.shares) : null;
      if ('apr' in patch) inv.apr = patch.apr != null && Number(patch.apr) > 0 ? round2(patch.apr) : null;
      if ('faceValue' in patch) inv.faceValue = patch.faceValue != null && Number(patch.faceValue) > 0 ? round2(patch.faceValue) : null;
      if ('startDate' in patch) inv.startDate = patch.startDate || null;
      if ('maturityDate' in patch) inv.maturityDate = patch.maturityDate || null;
      if ('linkedAccountId' in patch) inv.linkedAccountId = patch.linkedAccountId || null;
      if ('linkedBalanceId' in patch) inv.linkedBalanceId = patch.linkedBalanceId || null;
      if ('dca' in patch) inv.dca = patch.dca || null;
      if ('insurer' in patch) inv.insurer = String(patch.insurer || '').trim();
      if ('policyNo' in patch) inv.policyNo = String(patch.policyNo || '').trim().toUpperCase();
      if (typeof patch.premiumAddsValue === 'boolean') inv.premiumAddsValue = patch.premiumAddsValue;
      if ('policyKind' in patch) inv.policyKind = patch.policyKind === 'SAVINGS' ? 'SAVINGS' : 'ILAS';
      if ('surrenderValue' in patch) inv.surrenderValue = patch.surrenderValue != null && Number.isFinite(Number(patch.surrenderValue)) ? Math.max(0, round2(patch.surrenderValue)) : null;
      if ('fpdaBalance' in patch && Number.isFinite(Number(patch.fpdaBalance))) inv.fpdaBalance = Math.max(0, round2(patch.fpdaBalance));
      if ('cumulativeDividends' in patch && Number.isFinite(Number(patch.cumulativeDividends))) inv.cumulativeDividends = Math.max(0, round2(patch.cumulativeDividends));
      if ('cumulativeRedeemed' in patch && Number.isFinite(Number(patch.cumulativeRedeemed))) inv.cumulativeRedeemed = Math.max(0, round2(patch.cumulativeRedeemed));
      if ('cumulativeCharges' in patch && Number.isFinite(Number(patch.cumulativeCharges))) inv.cumulativeCharges = Math.max(0, round2(patch.cumulativeCharges));
      if (Array.isArray(patch.subHoldings)) inv.subHoldings = patch.subHoldings;
      if ('policySchedule' in patch) inv.policySchedule = patch.policySchedule || null;
      if (patch.note != null) inv.note = String(patch.note).trim();
      if (patch.status != null) inv.status = patch.status;
      inv.lastUpdated = todayISO();
      state = draft;
      notify();
      return inv;
    },

    setInvestmentArchiveHidden(invId, hidden) {
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      inv.hiddenFromArchive = Boolean(hidden);
      state = draft;
      notify();
      return inv;
    },

    deleteInvestment(invId, opts) {
      const draft = cloneState();
      const options = opts || {};
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return { refunded: false, refundAmount: 0, currency: draft.meta.baseCurrency };

      let refunded = false;
      let refundAmount = 0;
      let refundCur = inv.currency || draft.meta.baseCurrency;

      if (options.refundToBank && inv.status !== 'CLOSED') {
        // First check if there were any legacy Stage 3 r1 INVEST_FLOW txs tied to this investment
        const legacyOutTxs = draft.transactions.filter(
          (t) => t.type === 'INVEST_FLOW' && t.flowDirection === 'OUT' && t.linkedInvestmentId === inv.id
        );

        if (inv.fundingSource && inv.fundingSource.deductedFromBank && !options.toAccountId) {
          const fs = inv.fundingSource;
          adjustAccountOrCard(draft, 'ACCOUNT', fs.accountId, fs.balanceId, fs.deductedAmount);
          refunded = true;
          refundAmount = fs.deductedAmount;
          refundCur = fs.deductedCurrency;
        } else if (legacyOutTxs.length > 0 && !options.toAccountId) {
          legacyOutTxs.forEach((lt) => {
            applyTransactionEffect(draft, lt, -1);
            refundAmount = round2(refundAmount + (lt.settledAmount || lt.amount || 0));
            refundCur = lt.settledCurrency || lt.currency;
          });
          draft.transactions = draft.transactions.filter(
            (t) => !(t.type === 'INVEST_FLOW' && t.flowDirection === 'OUT' && t.linkedInvestmentId === inv.id)
          );
          refunded = true;
        } else {
          const targetAccId = options.toAccountId || inv.linkedAccountId;
          const targetBalId = options.toBalanceId || inv.linkedBalanceId;
          const acc = targetAccId ? draft.accounts.find((a) => a.id === targetAccId) : null;
          if (acc && (acc.balances || []).length && inv.principal > 0) {
            const bal = (targetBalId ? acc.balances.find((b) => b.id === targetBalId) : null)
              || acc.balances.find((b) => b.currency === inv.currency)
              || acc.balances[0];
            if (bal) {
              const creditAmt = convertBetweenCurrencies(inv.principal, inv.currency, bal.currency, draft);
              adjustAccountOrCard(draft, 'ACCOUNT', acc.id, bal.id, creditAmt);
              refunded = true;
              refundAmount = creditAmt;
              refundCur = bal.currency;
            }
          }
        }
      }

      draft.investments = draft.investments.filter((x) => x.id !== invId);
      state = draft;
      notify();
      return { refunded, refundAmount, currency: refundCur };
    },

    topUpInvestment(invId, payload) {
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      const addAmt = Math.max(0, round2(payload.addAmount || 0));
      const fee = Math.max(0, round2(payload.fee || 0));
      if (addAmt <= 0) return null;

      const totalCost = round2(addAmt + fee);
      inv.principal = round2((inv.principal || 0) + totalCost);
      inv.currentValue = round2((inv.currentValue != null ? inv.currentValue : inv.principal) + addAmt);
      inv.cumulativeFees = round2((inv.cumulativeFees || 0) + fee);
      if (payload.addShares && Number(payload.addShares) > 0) {
        inv.shares = round2((inv.shares || 0) + Number(payload.addShares));
      }
      inv.lastUpdated = todayISO();

      // Plan A: Deduct (addAmount + fee) from bank/broker cash directly without polluting daily ledger
      if (payload.deductFromBank && (payload.fromAccountId || inv.linkedAccountId)) {
        const fromAccId = payload.fromAccountId || inv.linkedAccountId;
        const fromBalId = payload.fromBalanceId || inv.linkedBalanceId;
        const fromAcc = draft.accounts.find((a) => a.id === fromAccId);
        if (fromAcc && (fromAcc.balances || []).length) {
          const fromBal = (fromBalId ? fromAcc.balances.find((b) => b.id === fromBalId) : null)
            || fromAcc.balances.find((b) => b.currency === inv.currency)
            || fromAcc.balances[0];
          if (fromBal) {
            const deductAmt = convertBetweenCurrencies(totalCost, inv.currency, fromBal.currency, draft);
            adjustAccountOrCard(draft, 'ACCOUNT', fromAcc.id, fromBal.id, -deductAmt);
            if (inv.fundingSource && inv.fundingSource.accountId === fromAcc.id && inv.fundingSource.balanceId === fromBal.id) {
              inv.fundingSource.deductedAmount = round2((inv.fundingSource.deductedAmount || 0) + deductAmt);
            }
          }
        }
      }

      state = draft;
      notify();
      return inv;
    },

    executeDcaInstallment(invId, payload) {
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      const amt = Math.max(0, round2(payload.amount || (inv.dca && inv.dca.amount) || 0));
      const fee = Math.max(0, round2(payload.fee != null ? payload.fee : ((inv.dca && inv.dca.defaultFee) || 0)));
      if (amt <= 0) return null;
      const execDate = payload.date || todayISO();
      const addShares = payload.shares != null && Number(payload.shares) > 0 ? round2(payload.shares) : 0;
      const totalCost = round2(amt + fee);

      inv.principal = round2((inv.principal || 0) + totalCost);
      inv.currentValue = round2((inv.currentValue != null ? inv.currentValue : inv.principal) + amt);
      inv.cumulativeFees = round2((inv.cumulativeFees || 0) + fee);
      if (addShares > 0) {
        inv.shares = round2((inv.shares || 0) + addShares);
      }
      inv.dca = Object.assign({ enabled: true, frequency: 'MONTHLY', dayOfMonth: 15, amount: amt, defaultFee: fee }, inv.dca || {}, {
        lastExecutedDate: execDate
      });
      inv.dcaHistory = Array.isArray(inv.dcaHistory) ? inv.dcaHistory : [];
      inv.dcaHistory.unshift({
        id: uid('dca'),
        date: execDate,
        amount: amt,
        fee,
        shares: addShares > 0 ? addShares : null,
        note: (payload.note || '').trim()
      });
      inv.lastUpdated = execDate;

      // Plan A: Deduct (amount + fee) from broker cash directly (no daily expense clutter)
      if (payload.deductFromBank !== false && (payload.fromAccountId || inv.linkedAccountId)) {
        const fromAccId = payload.fromAccountId || inv.linkedAccountId;
        const fromBalId = payload.fromBalanceId || inv.linkedBalanceId;
        const fromAcc = draft.accounts.find((a) => a.id === fromAccId);
        if (fromAcc && (fromAcc.balances || []).length) {
          const fromBal = (fromBalId ? fromAcc.balances.find((b) => b.id === fromBalId) : null)
            || fromAcc.balances.find((b) => b.currency === inv.currency)
            || fromAcc.balances[0];
          if (fromBal) {
            const deductAmt = convertBetweenCurrencies(totalCost, inv.currency, fromBal.currency, draft);
            adjustAccountOrCard(draft, 'ACCOUNT', fromAcc.id, fromBal.id, -deductAmt);
          }
        }
      }

      state = draft;
      notify();
      return inv;
    },

    recordInvestmentCashEvent(invId, payload) {
      // payload.mode: 'DIVIDEND' | 'SELL'
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      const amt = Math.max(0, round2(payload.amount || 0));
      const fee = Math.max(0, round2(payload.fee || 0));
      if (amt <= 0) return null;
      const today = todayISO();
      const time = nowTimeHM();

      const resolveDest = () => {
        const accId = payload.toAccountId || inv.linkedAccountId;
        const balId = payload.toBalanceId || inv.linkedBalanceId;
        const acc = accId ? draft.accounts.find((a) => a.id === accId) : null;
        if (!acc || !(acc.balances || []).length) return null;
        const bal = (balId ? acc.balances.find((b) => b.id === balId) : null)
          || acc.balances.find((b) => b.currency === inv.currency)
          || acc.balances[0];
        return bal ? { acc, bal } : null;
      };

      if (payload.mode === 'DIVIDEND') {
        const netDiv = Math.max(0, round2(amt - fee));
        inv.cumulativeDividends = round2((inv.cumulativeDividends || 0) + netDiv);
        inv.cumulativeFees = round2((inv.cumulativeFees || 0) + fee);
        inv.lastUpdated = today;
        const dest = payload.creditToBank !== false ? resolveDest() : null;
        if (dest && netDiv > 0) {
          const creditAmt = convertBetweenCurrencies(netDiv, inv.currency, dest.bal.currency, draft);
          const isDeposit = inv.type === 'FIXED_DEPOSIT' || inv.type === 'TBILL';
          const feeDetail = fee > 0
            ? `（毛額 ${formatMoney(amt, inv.currency, { privacy: false })}，稅費 -${formatMoney(fee, inv.currency, { privacy: false })}）`
            : '';
          const tx = {
            id: uid('tx_div'),
            type: 'INCOME',
            title: `${isDeposit ? '利息入帳' : '股息入帳'}：${inv.name}`,
            amount: netDiv,
            currency: inv.currency,
            settledAmount: creditAmt,
            settledCurrency: dest.bal.currency,
            accountKind: 'ACCOUNT',
            accountId: dest.acc.id,
            balanceId: dest.bal.id,
            categoryId: 'cat_dividend',
            subCategoryId: isDeposit ? 'sub_dv_2' : 'sub_dv_3',
            subCategoryName: isDeposit ? '定存利息' : '股息分紅',
            poolId: 'pool_invest',
            date: today,
            time,
            note: (payload.note ? payload.note + ' ' : `來自 ${inv.name} 之配息收益`) + feeDetail
          };
          applyTransactionEffect(draft, tx, 1);
          draft.transactions.unshift(tx);
        }
      } else {
        // Plan A: SELL / Redemption credits net proceeds (amount - fee) directly to broker/bank cash
        const netProceeds = Math.max(0, round2(amt - fee));
        const isFull = Boolean(payload.fullClose);
        const costReduce = isFull
          ? round2(inv.principal || 0)
          : (payload.costBasisReduced != null
              ? Math.min(round2(inv.principal || 0), Math.max(0, round2(payload.costBasisReduced)))
              : (inv.currentValue > 0
                  ? Math.min(round2(inv.principal || 0), round2((inv.principal || 0) * (amt / inv.currentValue)))
                  : Math.min(round2(inv.principal || 0), amt)));

        const realizedGain = round2(netProceeds - costReduce);
        inv.realizedPnl = round2((inv.realizedPnl || 0) + realizedGain);
        inv.cumulativeFees = round2((inv.cumulativeFees || 0) + fee);

        if (isFull) {
          inv.principal = 0;
          inv.currentValue = 0;
          inv.shares = inv.shares != null ? 0 : null;
          inv.status = 'CLOSED';
          inv.closedDate = today;
        } else {
          inv.principal = Math.max(0, round2((inv.principal || 0) - costReduce));
          inv.currentValue = Math.max(0, round2((inv.currentValue || 0) - amt));
          if (payload.sellShares && inv.shares != null) {
            inv.shares = Math.max(0, round2(inv.shares - Number(payload.sellShares)));
          }
          if (inv.principal <= 0.01 && inv.currentValue <= 0.01) {
            inv.status = 'CLOSED';
            inv.closedDate = today;
          }
        }
        inv.lastUpdated = today;

        const dest = payload.creditToBank !== false ? resolveDest() : null;
        if (dest && netProceeds > 0) {
          const creditAmt = convertBetweenCurrencies(netProceeds, inv.currency, dest.bal.currency, draft);
          adjustAccountOrCard(draft, 'ACCOUNT', dest.acc.id, dest.bal.id, creditAmt);
        }
      }

      state = draft;
      notify();
      return inv;
    },

    settleTermInvestment(invId, payload) {
      // Plan A: Principal moves directly back to bank balance (NO principal ledger tx);
      // ONLY true interest income (>0) is written to daily ledger!
      const draft = cloneState();
      const inv = draft.investments.find((x) => x.id === invId);
      if (!inv) return null;
      const today = todayISO();
      const time = nowTimeHM();
      const actualInterest = Math.max(0, round2(payload.actualInterest || 0));
      const principal = Math.max(0, round2(inv.principal || 0));

      const resolveDest = () => {
        const accId = payload.toAccountId || inv.linkedAccountId;
        const balId = payload.toBalanceId || inv.linkedBalanceId;
        const acc = accId ? draft.accounts.find((a) => a.id === accId) : null;
        if (!acc || !(acc.balances || []).length) return null;
        const bal = (balId ? acc.balances.find((b) => b.id === balId) : null)
          || acc.balances.find((b) => b.currency === inv.currency)
          || acc.balances[0];
        return bal ? { acc, bal } : null;
      };

      const mode = payload.mode || 'CASH_OUT';
      const isTBill = inv.type === 'TBILL';

      if (mode === 'CASH_OUT') {
        inv.status = 'CLOSED';
        inv.closedDate = today;
        inv.realizedPnl = round2((inv.realizedPnl || 0) + actualInterest);
        inv.cumulativeDividends = round2((inv.cumulativeDividends || 0) + actualInterest);
        inv.currentValue = round2(principal + actualInterest);
        inv.lastUpdated = today;

        const dest = resolveDest();
        if (dest) {
          // 1. Principal returns directly to bank balance (Plan A: no ledger noise)
          if (principal > 0) {
            const pCredit = convertBetweenCurrencies(principal, inv.currency, dest.bal.currency, draft);
            adjustAccountOrCard(draft, 'ACCOUNT', dest.acc.id, dest.bal.id, pCredit);
          }

          // 2. Only actual interest is recorded as INCOME in daily ledger
          if (actualInterest > 0) {
            const iCredit = convertBetweenCurrencies(actualInterest, inv.currency, dest.bal.currency, draft);
            const iTx = {
              id: uid('tx_int'),
              type: 'INCOME',
              title: `${isTBill ? '美債到期收益' : '定存利息'}：${inv.name}`,
              amount: actualInterest,
              currency: inv.currency,
              settledAmount: iCredit,
              settledCurrency: dest.bal.currency,
              accountKind: 'ACCOUNT',
              accountId: dest.acc.id,
              balanceId: dest.bal.id,
              categoryId: 'cat_dividend',
              subCategoryId: 'sub_dv_2',
              subCategoryName: '定存利息',
              poolId: 'pool_reserve',
              date: today,
              time,
              note: `${inv.name} 到期實收利息（本金 ${formatMoney(principal, inv.currency, { privacy: false })} 已同步退回活期）`
            };
            applyTransactionEffect(draft, iTx, 1);
            draft.transactions.unshift(iTx);
          }
        }
      } else if (mode === 'ROLLOVER_PRINCIPAL') {
        inv.cumulativeDividends = round2((inv.cumulativeDividends || 0) + actualInterest);
        inv.realizedPnl = round2((inv.realizedPnl || 0) + actualInterest);
        inv.startDate = payload.newStartDate || today;
        inv.maturityDate = payload.newMaturityDate || inv.maturityDate;
        if (payload.newApr != null && Number(payload.newApr) > 0) inv.apr = round2(payload.newApr);
        inv.currentValue = inv.type === 'FIXED_DEPOSIT' ? principal : inv.currentValue;
        inv.lastUpdated = today;

        const dest = resolveDest();
        if (dest && actualInterest > 0) {
          const iCredit = convertBetweenCurrencies(actualInterest, inv.currency, dest.bal.currency, draft);
          const iTx = {
            id: uid('tx_int'),
            type: 'INCOME',
            title: `定存續存領息：${inv.name}`,
            amount: actualInterest,
            currency: inv.currency,
            settledAmount: iCredit,
            settledCurrency: dest.bal.currency,
            accountKind: 'ACCOUNT',
            accountId: dest.acc.id,
            balanceId: dest.bal.id,
            categoryId: 'cat_dividend',
            subCategoryId: 'sub_dv_2',
            subCategoryName: '定存利息',
            poolId: 'pool_reserve',
            date: today,
            time,
            note: `本金續存，利息入帳至 ${dest.acc.name}`
          };
          applyTransactionEffect(draft, iTx, 1);
          draft.transactions.unshift(iTx);
        }
      } else if (mode === 'ROLLOVER_ALL') {
        const nextPrincipal = round2(principal + actualInterest);
        inv.principal = nextPrincipal;
        inv.currentValue = nextPrincipal;
        inv.cumulativeDividends = round2((inv.cumulativeDividends || 0) + actualInterest);
        inv.realizedPnl = round2((inv.realizedPnl || 0) + actualInterest);
        inv.startDate = payload.newStartDate || today;
        inv.maturityDate = payload.newMaturityDate || inv.maturityDate;
        if (payload.newApr != null && Number(payload.newApr) > 0) inv.apr = round2(payload.newApr);
        inv.lastUpdated = today;
      }

      state = draft;
      notify();
      return inv;
    },

    applyBrokerSync(parsed, options) {
      const opts = options || {};
      const draft = cloneState();
      const brokerAccId = opts.brokerAccountId || null;
      const syncPositions = opts.syncPositions !== false;
      const syncCash = opts.syncCash !== false;
      const syncDate = parsed.statementDate || todayISO();

      const brokerAcc = brokerAccId ? draft.accounts.find((a) => a.id === brokerAccId) : null;
      const resolveBrokerBalId = (cur) => {
        if (!brokerAcc) return null;
        const found = (brokerAcc.balances || []).find((b) => b.currency === cur);
        return found ? found.id : ((brokerAcc.balances || [])[0] ? brokerAcc.balances[0].id : null);
      };

      // 1. Sync multi-currency cash balances on the selected broker account
      let cashUpdated = 0;
      if (syncCash && brokerAcc && Array.isArray(parsed.cashBalances)) {
        parsed.cashBalances.forEach((cb) => {
          let bal = (brokerAcc.balances || []).find((b) => b.currency === cb.currency);
          if (bal) {
            bal.amount = round2(cb.amount);
          } else {
            brokerAcc.balances.push({
              id: uid('bal'),
              currency: cb.currency,
              amount: round2(cb.amount),
              poolId: 'pool_invest',
              isDefaultPayment: false
            });
          }
          cashUpdated++;
        });
      }

      // 2. Sync open & closed positions
      let createdCnt = 0;
      let updatedCnt = 0;
      let closedCnt = 0;
      const syncedStatementItems = [];

      if (syncPositions) {
        (parsed.positions || []).forEach((p) => {
          const existing = findMatchingInvestment(draft, p, parsed, brokerAccId);
          const balId = resolveBrokerBalId(p.currency);
          let syncedInv;
          if (existing) {
            existing.type = p.type;
            existing.ticker = p.ticker || existing.ticker;
            existing.currency = p.currency;
            existing.shares = p.shares;
            existing.principal = p.costBasis;
            existing.currentValue = p.marketValue;
            existing.maturityDate = syncedMaturity(p, existing);
            if (!existing.startDate && p.startDate) existing.startDate = p.startDate;
            if (p.faceValue) existing.faceValue = p.faceValue;
            if (brokerAccId) {
              existing.linkedAccountId = brokerAccId;
              existing.linkedBalanceId = balId;
            }
            existing.lastUpdated = syncDate;
            syncedInv = existing;
            updatedCnt++;
          } else {
            syncedInv = {
              id: uid('inv'),
              name: p.name,
              ticker: p.ticker,
              type: p.type,
              status: 'ACTIVE',
              entryMode: 'EXISTING',
              fundingSource: null,
              currency: p.currency,
              principal: p.costBasis,
              currentValue: p.marketValue,
              shares: p.shares,
              apr: null,
              faceValue: p.faceValue || null,
              startDate: p.type === 'TBILL' ? (p.startDate || null) : (parsed.periodStart || syncDate),
              maturityDate: p.maturityDate || null,
              closedDate: null,
              realizedPnl: 0,
              cumulativeDividends: 0,
              cumulativeFees: 0,
              linkedAccountId: brokerAccId,
              linkedBalanceId: balId,
              dca: null,
              dcaHistory: [],
              lastUpdated: syncDate,
              note: `由 ${parsed.broker} 結單匯入`
            };
            draft.investments.unshift(syncedInv);
            createdCnt++;
          }
          syncedInv.statementOwner = brokerOwner(parsed);
          syncedStatementItems.push({
            id: syncedInv.id,
            name: syncedInv.name,
            ticker: syncedInv.ticker || '',
            type: syncedInv.type,
            currency: syncedInv.currency,
            shares: syncedInv.shares,
            startDate: syncedInv.startDate,
            maturityDate: syncedInv.maturityDate,
            faceValue: syncedInv.faceValue,
            principal: round2(p.costBasis || 0),
            currentValue: round2(p.marketValue || 0)
          });
        });

        (parsed.closedPositions || []).forEach((cp) => {
          const existing = findMatchingInvestment(draft, cp, parsed, brokerAccId);
          if (existing) {
            existing.status = 'CLOSED';
            existing.shares = 0;
            existing.principal = 0;
            existing.currentValue = 0;
            existing.closedDate = cp.closedDate || syncDate;
            existing.realizedPnl = round2((existing.realizedPnl || 0) + (cp.realizedPnl || 0));
            existing.lastUpdated = syncDate;
            closedCnt++;
          } else {
            const tk = String(cp.ticker || '').trim().toUpperCase();
            const closedD = cp.closedDate || syncDate;
            const cur = cp.currency || 'USD';
            const pnl = round2(cp.realizedPnl || 0);
            const alreadyInLedger = draft.transactions.some(
              (t) => t.type === 'INVEST_SETTLEMENT' && (t.statementOwner ? sameBrokerOwner(t.statementOwner, parsed) : t.broker === parsed.broker && (t.accountId || null) === (brokerAccId || null)) &&
                String(t.ticker || '').trim().toUpperCase() === tk &&
                t.date === closedD
            );
            if (!alreadyInLedger && !findMatchingInvestment(draft, cp, parsed, brokerAccId, closedD)) {
              draft.transactions.unshift({
                id: uid('tx_invsettle'),
                type: 'INVEST_SETTLEMENT',
                statementOwner: brokerOwner(parsed),
                title: `股票結算損益：${tk || cp.name}`,
                ticker: tk,
                broker: parsed.broker,
                amount: Math.abs(pnl),
                realizedPnl: pnl,
                currency: cur,
                settledAmount: Math.abs(pnl),
                settledCurrency: cur,
                accountKind: 'ACCOUNT',
                accountId: brokerAccId,
                balanceId: resolveBrokerBalId(cur),
                categoryId: null,
                subCategoryId: null,
                subCategoryName: '',
                poolId: 'pool_invest',
                date: closedD,
                time: '23:59',
                note: `${cp.name || tk} 期內清倉一次性結算（已含於期末券商現金，不重複異動餘額）`
              });
              closedCnt++;
            }
          }
        });
      }

      // 3. Archive statement-only snapshot into wealthSnapshots (ONLY items from THIS statement!)
      let totalPrincipalBase = 0;
      let totalValueBase = 0;
      syncedStatementItems.forEach((it) => {
        totalPrincipalBase = round2(totalPrincipalBase + convertToBase(it.principal || 0, it.currency, draft));
        totalValueBase = round2(totalValueBase + convertToBase(it.currentValue || 0, it.currency, draft));
      });
      const closedSnapItems = (parsed.closedPositions || []).map((cp) => ({
        ticker: cp.ticker || '',
        name: cp.name || cp.ticker || '',
        currency: cp.currency || 'USD',
        realizedPnl: round2(cp.realizedPnl || 0),
        closedDate: cp.closedDate || syncDate
      }));

      const snap = {
        id: uid('snap'),
        scope: 'STATEMENT',
        source: 'BROKER_SYNC',
        broker: parsed.broker,
        accountRef: parsed.accountRef,
        brokerAccountId: brokerAccId,
        label: parsed.label,
        date: syncDate,
        periodStart: parsed.periodStart,
        periodEnd: parsed.periodEnd,
        baseCurrency: draft.meta.baseCurrency,
        totalPrincipalBase,
        totalValueBase,
        totalPnlBase: round2(totalValueBase - totalPrincipalBase),
        cashBalances: parsed.cashBalances || [],
        periodSummary: parsed.periodSummary || null,
        note: `同步：新增 ${createdCnt}、更新 ${updatedCnt}、清倉 ${closedCnt}，現金更新 ${cashUpdated} 幣種`,
        items: syncedStatementItems,
        closedItems: closedSnapItems
      };

      upsertSnapshot(draft, snap);
      state = draft;
      notify();
      return { snap, createdCnt, updatedCnt, closedCnt, cashUpdated };
    },

    // ---- Insurance Policy Actions (Premium Payment w/ Split & FPDA Redeem, FPDA Withdraw, Dividend, AI Sync) ----
    payPolicyPremium(payload) {
      // payload: { policyId, savingsAmount, medicalAmount, accountKind, fromAccountId, fromBalanceId,
      //            poolId, medicalPoolId, medicalCategoryId, budgetScope, fpdaSourcePolicyId, fpdaRedeemAmount,
      //            addValueEqualSavings, note }
      const draft = cloneState();
      const pol = draft.investments.find((x) => x.id === payload.policyId);
      if (!pol) return 0;
      const today = payload.date || todayISO();
      const time = nowTimeHM();
      const polCur = pol.currency || draft.meta.baseCurrency;
      const savingsAmt = Math.max(0, round2(payload.savingsAmount || 0));
      const medAmt = Math.max(0, round2(payload.medicalAmount || 0));
      const totalDue = round2(savingsAmt + medAmt);
      if (totalDue <= 0) return 0;

      const isCard = payload.accountKind === 'CARD';
      const cardObj = isCard ? draft.cards.find((c) => c.id === payload.fromAccountId) : null;
      const fromAcc = !isCard && payload.fromAccountId ? draft.accounts.find((a) => a.id === payload.fromAccountId) : null;
      const fromBal = fromAcc ? ((payload.fromBalanceId ? fromAcc.balances.find((b) => b.id === payload.fromBalanceId) : null) || fromAcc.balances[0]) : null;
      const payCur = isCard ? ((cardObj && cardObj.currency) || polCur) : ((fromBal && fromBal.currency) || polCur);

      let fpdaUsedTargetCur = 0;
      let fpdaSrcCurAmt = 0;
      let fpdaSrcId = null;
      let fpdaSrcName = '';
      if (payload.fpdaSourcePolicyId && Number(payload.fpdaRedeemAmount || 0) > 0) {
        const srcPol = draft.investments.find((x) => x.id === payload.fpdaSourcePolicyId);
        if (srcPol && Number(srcPol.fpdaBalance || 0) > 0) {
          const reqInSrc = convertBetweenCurrencies(Math.min(totalDue, Number(payload.fpdaRedeemAmount)), polCur, srcPol.currency, draft);
          fpdaSrcCurAmt = Math.min(round2(srcPol.fpdaBalance), round2(reqInSrc));
          if (fpdaSrcCurAmt > 0) {
            fpdaUsedTargetCur = convertBetweenCurrencies(fpdaSrcCurAmt, srcPol.currency, polCur, draft);
            fpdaSrcId = srcPol.id;
            fpdaSrcName = srcPol.name;
          }
        }
      }

      const fpdaOnSavings = Math.min(savingsAmt, fpdaUsedTargetCur);
      const fpdaOnMed = Math.min(medAmt, Math.max(0, round2(fpdaUsedTargetCur - fpdaOnSavings)));
      const cashForSavings = Math.max(0, round2(savingsAmt - fpdaOnSavings));
      const cashForMed = Math.max(0, round2(medAmt - fpdaOnMed));
      const bScope = payload.budgetScope || 'BOTH';

      const contribTxId = savingsAmt > 0 ? uid('tx_pol') : null;
      const medTxId = medAmt > 0 ? uid('tx_polmed') : null;
      let createdCount = 0;

      if (savingsAmt > 0) {
        const cTx = {
          id: contribTxId,
          pairedTxId: medTxId,
          type: 'POLICY_CONTRIB',
          title: `保單供款 · ${pol.name}`,
          amount: savingsAmt,
          currency: polCur,
          settledAmount: convertBetweenCurrencies(savingsAmt, polCur, payCur, draft),
          settledCurrency: payCur,
          cashPaidAmount: cashForSavings,
          cashPaidSettled: convertBetweenCurrencies(cashForSavings, polCur, payCur, draft),
          accountKind: isCard ? 'CARD' : 'ACCOUNT',
          accountId: payload.fromAccountId || null,
          balanceId: isCard ? null : (fromBal ? fromBal.id : null),
          ...(isCard ? cardBilling(cardObj, today) : { billingBucket: null }),
          linkedPolicyId: pol.id,
          linkedPolicyName: pol.name,
          policyPrincipalDelta: savingsAmt,
          policyValueDelta: payload.addValueEqualSavings ? savingsAmt : 0,
          fpdaRedeem: fpdaSrcId ? { sourcePolicyId: fpdaSrcId, sourcePolicyName: fpdaSrcName, amount: fpdaSrcCurAmt, amountInTargetCur: fpdaUsedTargetCur } : null,
          poolId: payload.poolId || 'pool_invest',
          budgetScope: bScope,
          date: today,
          time,
          note: (payload.note ? String(payload.note).trim() : `${pol.name} 供款`) + (fpdaSrcId ? `（以 ${fpdaSrcName} FPDA 抵扣 ${formatMoney(fpdaUsedTargetCur, polCur, { privacy: false })}）` : '')
        };
        applyTransactionEffect(draft, cTx, 1);
        draft.transactions.unshift(cTx);
        createdCount++;
      }

      if (medAmt > 0) {
        const mTx = {
          id: medTxId,
          pairedTxId: contribTxId,
          type: 'EXPENSE',
          title: `${pol.name}（醫療保障）`,
          amount: medAmt,
          currency: polCur,
          settledAmount: convertBetweenCurrencies(cashForMed, polCur, payCur, draft),
          settledCurrency: payCur,
          accountKind: isCard ? 'CARD' : 'ACCOUNT',
          accountId: payload.fromAccountId || null,
          balanceId: isCard ? null : (fromBal ? fromBal.id : null),
          ...(isCard ? cardBilling(cardObj, today) : { billingBucket: null }),
          categoryId: payload.medicalCategoryId || 'cat_health',
          subCategoryId: 'sub_hl_2',
          subCategoryName: '保費支出',
          poolId: payload.medicalPoolId || payload.poolId || 'pool_reserve',
          budgetScope: bScope,
          date: today,
          time,
          note: `醫療保障保費${fpdaOnMed > 0 ? `（FPDA 已抵扣 ${formatMoney(fpdaOnMed, polCur, { privacy: false })}）` : ''}`
        };
        if (savingsAmt === 0 && fpdaSrcId) mTx.fpdaRedeem = { sourcePolicyId: fpdaSrcId, amount: fpdaSrcCurAmt };
        applyTransactionEffect(draft, mTx, 1);
        draft.transactions.unshift(mTx);
        createdCount++;
      }

      if (createdCount > 0) {
        state = draft;
        notify();
      }
      return createdCount;
    },

    redeemPolicyFpda(policyId, payload) {
      // mode: 'TO_BANK' (提領至銀行) | 'OFFSET_ONLY' (手動抵扣清零，不入銀行)
      // NEVER reduces cumulativeDividends so overall fund return stays 100% intact!
      const draft = cloneState();
      const pol = draft.investments.find((x) => x.id === policyId);
      if (!pol) return null;
      const avail = Math.max(0, round2(pol.fpdaBalance || 0));
      const amt = Math.min(avail, Math.max(0, round2(payload.amount != null ? payload.amount : avail)));
      if (amt <= 0) return null;

      pol.fpdaBalance = Math.max(0, round2(avail - amt));
      pol.cumulativeRedeemed = round2((pol.cumulativeRedeemed || 0) + amt);
      pol.lastUpdated = todayISO();

      if (payload.mode === 'TO_BANK' && payload.toAccountId) {
        const acc = draft.accounts.find((a) => a.id === payload.toAccountId);
        if (acc && (acc.balances || []).length) {
          const bal = (payload.toBalanceId ? acc.balances.find((b) => b.id === payload.toBalanceId) : null)
            || acc.balances.find((b) => b.currency === pol.currency)
            || acc.balances[0];
          if (bal) {
            const creditAmt = convertBetweenCurrencies(amt, pol.currency, bal.currency, draft);
            adjustAccountOrCard(draft, 'ACCOUNT', acc.id, bal.id, creditAmt);
          }
        }
      }

      state = draft;
      notify();
      return { policy: pol, redeemed: amt };
    },

    recordPolicyDividend(policyId, payload) {
      // target: 'FPDA' (存入儲備金戶口) | 'BANK' (直接派入銀行)
      const draft = cloneState();
      const pol = draft.investments.find((x) => x.id === policyId);
      if (!pol) return null;
      const amt = Math.max(0, round2(payload.amount || 0));
      if (amt <= 0) return null;

      const today = payload.date || todayISO();
      pol.cumulativeDividends = round2((pol.cumulativeDividends || 0) + amt);
      pol.lastUpdated = today;

      if (payload.target === 'BANK' && payload.toAccountId) {
        const acc = draft.accounts.find((a) => a.id === payload.toAccountId);
        if (acc && (acc.balances || []).length) {
          const bal = (payload.toBalanceId ? acc.balances.find((b) => b.id === payload.toBalanceId) : null)
            || acc.balances.find((b) => b.currency === pol.currency)
            || acc.balances[0];
          if (bal) {
            const creditAmt = convertBetweenCurrencies(amt, pol.currency, bal.currency, draft);
            const tx = {
              id: uid('tx_poldiv'),
              type: 'INCOME',
              title: `保單派息：${pol.name}`,
              amount: amt,
              currency: pol.currency,
              settledAmount: creditAmt,
              settledCurrency: bal.currency,
              accountKind: 'ACCOUNT',
              accountId: acc.id,
              balanceId: bal.id,
              categoryId: 'cat_dividend',
              subCategoryId: 'sub_dv_3',
              subCategoryName: '股息分紅',
              poolId: 'pool_invest',
              date: today,
              time: nowTimeHM(),
              note: payload.note ? String(payload.note).trim() : `${pol.name} 現金股息入帳`
            };
            applyTransactionEffect(draft, tx, 1);
            draft.transactions.unshift(tx);
          }
        }
      } else {
        pol.fpdaBalance = round2((pol.fpdaBalance || 0) + amt);
      }

      state = draft;
      notify();
      return pol;
    },

    applyPolicySync(parsed) {
      const draft = cloneState();
      const syncDate = parsed.statementDate || todayISO();
      let createdCnt = 0;
      let updatedCnt = 0;
      const syncedPolicyList = [];

      (parsed.policies || []).forEach((p) => {
        const existing = findMatchingPolicy(draft.investments, p.policyNo, p.name);
        const isDupStmt = Boolean(existing && existing.lastStatementDate && p.statementDate && existing.lastStatementDate === p.statementDate);

        if (existing) {
          existing.insurer = p.insurer || existing.insurer;
          if (p.policyKind) existing.policyKind = p.policyKind;
          existing.policyNo = p.policyNo || existing.policyNo;
          existing.currency = p.currency || existing.currency;
          existing.currentValue = p.accountValue;
          existing.surrenderValue = p.surrenderValue;
          if (p.principal != null) {
            existing.principal = p.principal;
          }
          if (p.fpdaBalance != null) {
            existing.fpdaBalance = p.fpdaBalance;
          } else if (!isDupStmt && p.dividendTarget === 'FPDA' && p.periodDividends > 0) {
            existing.fpdaBalance = round2((existing.fpdaBalance || 0) + p.periodDividends);
          }
          if (p.cumulativeDividends != null) {
            existing.cumulativeDividends = Math.max(round2(existing.cumulativeDividends || 0), p.cumulativeDividends);
          } else if (!isDupStmt && p.periodDividends > 0) {
            existing.cumulativeDividends = round2((existing.cumulativeDividends || 0) + p.periodDividends);
          }
          if (p.cumulativeCharges != null) {
            existing.cumulativeCharges = p.cumulativeCharges;
          } else if (!isDupStmt && p.periodCharges > 0) {
            existing.cumulativeCharges = round2((existing.cumulativeCharges || 0) + p.periodCharges);
          }
          if (Array.isArray(p.subHoldings) && p.subHoldings.length > 0) {
            existing.subHoldings = p.subHoldings;
          }
          if (p.nextPremiumAmount != null || p.medicalRiderAmount != null) {
            existing.policySchedule = Object.assign({}, existing.policySchedule || {}, {
              frequency: p.paymentFrequency || (existing.policySchedule && existing.policySchedule.frequency) || 'MONTHLY',
              totalPremium: p.nextPremiumAmount != null ? p.nextPremiumAmount : (existing.policySchedule && existing.policySchedule.totalPremium),
              medicalRiderAmount: p.medicalRiderAmount != null ? p.medicalRiderAmount : (existing.policySchedule && existing.policySchedule.medicalRiderAmount) || 0,
              savingsEndYear: p.savingsEndYear != null ? p.savingsEndYear : (existing.policySchedule && existing.policySchedule.savingsEndYear) || null,
              nextDueDate: p.nextDueDate || (existing.policySchedule && existing.policySchedule.nextDueDate) || null
            });
          }
          if (p.note && !existing.note) existing.note = p.note;
          existing.lastStatementDate = p.statementDate || syncDate;
          existing.lastUpdated = p.statementDate || syncDate;
          syncedPolicyList.push(existing);
          updatedCnt++;
        } else {
          const initFpda = p.fpdaBalance != null ? p.fpdaBalance : (p.dividendTarget === 'FPDA' ? p.periodDividends : 0);
          const initDivs = p.cumulativeDividends != null ? p.cumulativeDividends : p.periodDividends;
          const initCharges = p.cumulativeCharges != null ? p.cumulativeCharges : p.periodCharges;
          const initPri = p.principal != null ? p.principal : p.accountValue;
          const newPol = {
            id: uid('inv_pol'),
            name: p.name,
            ticker: p.policyNo,
            insurer: p.insurer,
            policyNo: p.policyNo,
            policyKind: p.policyKind || inferPolicyKind(p),
            premiumAddsValue: (p.policyKind || inferPolicyKind(p)) !== 'SAVINGS',
            closeReason: null,
            finalPayout: null,
            type: 'INSURANCE',
            status: 'ACTIVE',
            entryMode: 'EXISTING',
            fundingSource: null,
            currency: p.currency,
            principal: initPri,
            currentValue: p.accountValue,
            surrenderValue: p.surrenderValue,
            fpdaBalance: initFpda,
            cumulativeDividends: initDivs,
            cumulativeRedeemed: 0,
            cumulativeCharges: initCharges,
            shares: null,
            apr: null,
            faceValue: null,
            startDate: p.startDate || syncDate,
            maturityDate: null,
            closedDate: null,
            realizedPnl: 0,
            cumulativeFees: 0,
            subHoldings: p.subHoldings || [],
            policySchedule: (p.nextPremiumAmount != null || p.medicalRiderAmount != null) ? {
              frequency: p.paymentFrequency || 'MONTHLY',
              totalPremium: p.nextPremiumAmount || 0,
              medicalRiderAmount: p.medicalRiderAmount || 0,
              savingsEndYear: p.savingsEndYear || null,
              nextDueDate: p.nextDueDate || null
            } : null,
            linkedAccountId: null,
            linkedBalanceId: null,
            dca: null,
            dcaHistory: [],
            lastStatementDate: p.statementDate || syncDate,
            lastUpdated: p.statementDate || syncDate,
            note: p.note || `${p.insurer} 保單結單匯入`
          };
          draft.investments.unshift(newPol);
          syncedPolicyList.push(newPol);
          createdCnt++;
        }
      });

      // Archive statement-only policy snapshot into wealthSnapshots (ONLY policies from THIS statement!)
      let totalPrincipalBase = 0;
      let totalValueBase = 0;
      let totalPnlBase = 0;
      const snapItems = syncedPolicyList.map((inv) => {
        const m = getInvestmentMetrics(inv, draft);
        totalPrincipalBase = round2(totalPrincipalBase + convertToBase(m.principal, inv.currency, draft));
        totalValueBase = round2(totalValueBase + convertToBase(m.marketValue, inv.currency, draft));
        totalPnlBase = round2(totalPnlBase + convertToBase(m.pnl, inv.currency, draft));
        return {
          id: inv.id,
          name: inv.name,
          ticker: inv.policyNo || inv.ticker || '',
          insurer: inv.insurer || '',
          type: 'INSURANCE',
          currency: inv.currency,
          shares: null,
          totalValueBase: convertToBase(m.marketValue, inv.currency, draft),
          totalPrincipalBase: convertToBase(m.principal, inv.currency, draft),
          totalPnlBase: convertToBase(m.pnl, inv.currency, draft),
          principal: m.principal,
          pnl: m.pnl,
          currentValue: m.marketValue
        };
      });

      const snap = {
        id: uid('snap'),
        scope: 'STATEMENT',
        source: 'POLICY_SYNC',
        broker: '保單結單',
        label: parsed.label,
        date: syncDate,
        baseCurrency: draft.meta.baseCurrency,
        totalPrincipalBase,
        totalValueBase,
        totalPnlBase,
        note: `保單同步：新增 ${createdCnt} 份、更新 ${updatedCnt} 份`,
        items: snapItems
      };
      upsertSnapshot(draft, snap);

      state = draft;
      notify();
      return { snap, createdCnt, updatedCnt };
    },

    closePolicy(policyId, payload) {
      // payload: { mode: 'MATURED' | 'SURRENDER' | 'STOPPED', payoutAmount, includeFpda,
      //            creditToBank, toAccountId, toBalanceId, disableLinkedRules, closedDate, note }
      const draft = cloneState();
      const pol = draft.investments.find((x) => x.id === policyId && x.type === 'INSURANCE');
      if (!pol) return null;

      const mode = payload.mode || 'MATURED';
      const closedDate = payload.closedDate || todayISO();
      const payout = Math.max(0, round2(payload.payoutAmount != null ? payload.payoutAmount : 0));
      const availFpda = Math.max(0, round2(pol.fpdaBalance || 0));
      const fpdaOut = payload.includeFpda !== false ? availFpda : 0;
      const totalCashOut = round2(payout + fpdaOut);

      // Save pre-close snapshot on the policy so reopenPolicy can cleanly undo if needed
      pol.preCloseSnapshot = {
        currentValue: round2(pol.currentValue || 0),
        surrenderValue: pol.surrenderValue != null ? round2(pol.surrenderValue) : round2(pol.currentValue || 0),
        fpdaBalance: availFpda
      };

      // Capital gain/loss only (cumulativeDividends tracked separately -> zero double-counting!)
      pol.realizedPnl = round2(payout - round2(pol.principal || 0));
      pol.finalPayout = totalCashOut;
      pol.closeReason = mode;
      pol.status = 'CLOSED';
      pol.closedDate = closedDate;
      pol.currentValue = 0;
      pol.surrenderValue = 0;
      if (fpdaOut > 0) {
        pol.fpdaBalance = 0;
        pol.cumulativeRedeemed = round2((pol.cumulativeRedeemed || 0) + fpdaOut);
      }
      if (payload.note && String(payload.note).trim()) {
        pol.note = (pol.note ? pol.note + ' · ' : '') + `完結：${String(payload.note).trim()}`;
      }
      pol.lastUpdated = closedDate;

      let creditedBankAmt = 0;
      let creditedCur = pol.currency;
      if (payload.creditToBank && totalCashOut > 0 && payload.toAccountId) {
        const acc = draft.accounts.find((a) => a.id === payload.toAccountId);
        if (acc && (acc.balances || []).length) {
          const bal = (payload.toBalanceId ? acc.balances.find((b) => b.id === payload.toBalanceId) : null)
            || acc.balances.find((b) => b.currency === pol.currency)
            || acc.balances[0];
          if (bal) {
            creditedBankAmt = convertBetweenCurrencies(totalCashOut, pol.currency, bal.currency, draft);
            creditedCur = bal.currency;
            adjustAccountOrCard(draft, 'ACCOUNT', acc.id, bal.id, creditedBankAmt);
          }
        }
      }

      // Auto-disable linked scheduled rules in 「明細 ➔ 預約」 so stopped policy stops reminding
      let disabledRules = 0;
      if (payload.disableLinkedRules !== false) {
        (draft.splitRules || []).forEach((r) => {
          if (r.type === 'POLICY' && r.policyId === policyId && r.enabled !== false) {
            r.enabled = false;
            disabledRules++;
          }
        });
      }

      state = draft;
      notify();
      return { policy: pol, totalCashOut, creditedBankAmt, creditedCur, disabledRules };
    },

    reopenPolicy(policyId) {
      const draft = cloneState();
      const pol = draft.investments.find((x) => x.id === policyId && x.type === 'INSURANCE');
      if (!pol || pol.status !== 'CLOSED') return null;
      const snap = pol.preCloseSnapshot || {};
      pol.status = 'ACTIVE';
      pol.closedDate = null;
      pol.closeReason = null;
      if (snap.currentValue != null) pol.currentValue = snap.currentValue;
      if (snap.surrenderValue != null) pol.surrenderValue = snap.surrenderValue;
      if (snap.fpdaBalance != null) pol.fpdaBalance = snap.fpdaBalance;
      pol.lastUpdated = todayISO();
      state = draft;
      notify();
      return pol;
    },

    deleteWealthSnapshot(snapId) {
      const draft = cloneState();
      draft.wealthSnapshots = (draft.wealthSnapshots || []).filter((s) => s.id !== snapId);
      state = draft;
      notify();
    },

    // ---- Backup & Diagnostics ----
    exportJSON() {
      return JSON.stringify(state, null, 2);
    },

    importJSON(text) {
      return replaceLedger(JSON.parse(text));
    },

    runDiagnostics() {
      const checks = [];
      let nanFound = false;
      state.accounts.forEach((a) => {
        (a.balances || []).forEach((b) => {
          if (!Number.isFinite(Number(b.amount))) nanFound = true;
        });
      });
      checks.push({
        label: '帳戶餘額數值完整性',
        ok: !nanFound,
        detail: nanFound ? '發現無效數值' : `已檢查 ${state.accounts.length} 個帳戶`
      });

      let overflow = false;
      state.accounts.forEach((a) => {
        (a.balances || []).forEach((b) => {
          const sumAl = (a.allocations || [])
            .filter((al) => al.currency === b.currency)
            .reduce((s, al) => s + Number(al.amount || 0), 0);
          if (sumAl > Number(b.amount || 0) + 0.01) overflow = true;
        });
      });
      checks.push({
        label: '戶口預留款項檢查',
        ok: !overflow,
        detail: overflow ? '部分帳戶預留金額超出餘額' : '所有預留金額均在餘額範圍內'
      });

      let brokenLoan = false;
      state.transactions.forEach((tx) => {
        if ((tx.type === 'RECEIVABLE' || tx.type === 'PAYABLE') && tx.isLoanSettled) {
          if (!tx.settlementTxId || !state.transactions.some((x) => x.id === tx.settlementTxId)) {
            brokenLoan = true;
          }
        }
        if (tx.type === 'LOAN_SETTLEMENT' && tx.linkedLoanId) {
          if (!state.transactions.some((x) => x.id === tx.linkedLoanId)) {
            brokenLoan = true;
          }
        }
      });
      checks.push({
        label: '代墊及借貸紀錄核對',
        ok: !brokenLoan,
        detail: brokenLoan ? '發現異常結清紀錄' : '資料核對正常'
      });

      const boundPools = state.pools.filter((p) => p.settlementAccountId).length;
      checks.push({
        label: '分類及用途設定',
        ok: state.pools.length > 0 && state.categories.length > 0,
        detail: `${state.pools.length} 個用途分類（已綁定找數戶口 ${boundPools} 個）`
      });

      const kb = Math.max(1, Math.round((storageStatus.approxBytes || 0) / 1024));
      const sizeStr = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
      checks.push({
        label: '本機資料庫狀態',
        ok: storageStatus.phase === 'saved',
        detail: `${storageStatus.engine} · 已用 ${sizeStr} · ${(state.transactions || []).length} 筆明細${storageStatus.persisted ? '（系統持久化已授權）' : ''}`
      });

      return checks;
    }
  };

  window.WealthStore = WealthStore;
})();
