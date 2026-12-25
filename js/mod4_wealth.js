// mod4_wealth.js · Stage 6 r19
(function () {
  'use strict';

  const { useState, useMemo, useEffect, useRef } = React;

  function addMonthsISO(iso, months) {
    const p = String(iso || '').split('-').map(Number);
    const d = p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : new Date();
    d.setMonth(d.getMonth() + months);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDisplayDate(iso) {
    if (!iso) return '未設定';
    const parts = String(iso).split('-');
    if (parts.length !== 3) return iso;
    return `${parts[0]} / ${parts[1]} / ${parts[2]}`;
  }

  const SAMPLE_SYNC_SCHEMA = JSON.stringify({
    schema: 'wealth-broker-sync-v1', broker: '模擬券商', accountRef: 'DEMO-ACCOUNT-A',
    statementDate: '2024-01-31', cashBalances: [{ currency: 'USD', amount: 100 }],
    positions: [{ ticker: 'DEMO-ETF', name: '模擬指數基金', type: 'STOCK_ETF',
      currency: 'USD', shares: 4, costBasis: 80, marketValue: 100 }],
    closedPositions: []
  }, null, 2);

  const UNIFIED_AI_PROMPT = `請分析我上傳的金融結單 PDF，自動判斷屬於「券商／銀行股票結單」或「保險保單結單」，並嚴格按以下最新 JSON 格式（Stage 6 r19）只輸出純 JSON（數值一律為純數字、不加千分位逗號）：

【情況 A：券商／銀行股票結單（IBKR、大豐銀行證券、富途等）】
{
  "schema": "wealth-broker-sync-v1",
  "broker": "Interactive Brokers 或 大豐銀行證券",
  "accountRef": "帳戶號碼",
  "baseCurrency": "HKD",
  "statementDate": "YYYY-MM-DD",
  "periodStart": "YYYY-MM-DD",
  "periodEnd": "YYYY-MM-DD",
  "label": "券商名稱 帳號 (期間)",
  "cashBalances": [
    { "currency": "HKD", "amount": 0 },
    { "currency": "USD", "amount": 0 }
  ],
  "positions": [
    {
      "ticker": "美股填 VOO / 港股填 00002.HK",
      "name": "標的名稱",
      "type": "STOCK_ETF 或 TBILL",
      "currency": "USD 或 HKD",
      "shares": 0,
      "costBasis": 0,
      "marketValue": 0,
      "closePrice": 0,
      "startDate": null,
      "maturityDate": null,
      "faceValue": null
    }
  ],
  "closedPositions": [
    { "ticker": "僅限期末持股=0的完全清倉標的", "name": "名稱", "currency": "USD", "realizedPnl": 0, "closedDate": "YYYY-MM-DD" }
  ],
  "periodSummary": {
    "twrPct": 0,
    "netDividends": [{ "currency": "USD", "gross": 0, "tax": 0, "net": 0 }],
    "realizedPnl": [{ "currency": "USD", "amount": 0 }],
    "commissions": [{ "currency": "USD", "amount": 0 }],
    "brokerInterest": [{ "currency": "USD", "amount": 0 }]
  }
}
※ 股票結單防呆規則：
1. 若結單未獨立列示證券現金結餘（如銀行證券日結單），cashBalances 填 [] 以免覆寫銀行活期。
2. closedPositions 只放「期末持股已歸零」的標的；期內部分減倉但仍持有者只計入 periodSummary.realizedPnl，切勿放入 closedPositions。

3. 券商名稱、accountRef、periodStart、periodEnd 要按結單填寫，日期用 YYYY-MM-DD，年初至今結單保留完整起訖日。periodSummary 只填該期間原始總額，保留收支正負號，不能自行扣除舊結單。佣金及利息按各原幣填寫，不重複加入基準幣換算合計。
4. IBKR 美國短期國債（Treasury Bill、BILL）填 type = "TBILL"。以 CUSIP 對照「金融工具資料」的到期日，maturityDate 填 YYYY-MM-DD。若僅有 United States Treasury B MM/DD/YY 描述，按月／日／年轉換。以交易明細確認該筆持倉的買入日，startDate 填 YYYY-MM-DD，無法確認或多批買入無單一起日則填 null，勿用結單起日。保留完整名稱及一致的 ticker，面值總額填 faceValue，切勿把成交價、成本或市值當作面值。無法確認的欄位及股票的到期日和面值均填 null。

【情況 B：保險保單結單（AIA、宏利等，支援單份或多份合併）】
{
  "schema": "wealth-policy-sync-v1",
  "statementDate": "YYYY-MM-DD",
  "label": "保單結單同步 (YYYY-MM)",
  "policies": [
    {
      "insurer": "AIA 或 Manulife",
      "policyNo": "保單號碼",
      "name": "保單名稱",
      "policyKind": "ILAS（投資相連保單）或 SAVINGS（傳統儲蓄保單）",
      "currency": "USD 或 HKD",
      "startDate": "YYYY-MM-DD",
      "statementDate": "YYYY-MM-DD",
      "principal": null,
      "accountValue": 0,
      "surrenderValue": 0,
      "fpdaBalance": null,
      "periodPremiumPaid": 0,
      "periodDividends": 0,
      "dividendTarget": "FPDA 或 BANK",
      "periodCharges": 0,
      "nextPremiumAmount": 0,
      "medicalRiderAmount": 0,
      "savingsEndYear": null,
      "paymentFrequency": "MONTHLY 或 YEARLY",
      "nextDueDate": "YYYY-MM-DD",
      "note": "重點摘要",
      "subHoldings": [
        { "code": "代號", "name": "基金名稱", "group": "帳戶分類", "units": 0, "unitPrice": 0, "value": 0, "weightPct": 0, "currency": "USD" }
      ]
    }
  ]
}
※ 保單結單防呆規則：
1. policyKind 必填："ILAS"（投資相連保單如 AIA 您想、宏利傲峰）或 "SAVINGS"（傳統儲蓄如 AIA 愛無憂5），供報表分開計算回報。
2. 如結單未列明開單至今累計本金，principal 填 null（保留 App 既有本金不覆寫）；未列明現有 FPDA 總結餘時 fpdaBalance 填 null（系統會自動將本期 periodDividends 累加至 FPDA）。
3. 若含純消費醫療附加保障，請獨立拆填入 medicalRiderAmount，並於 savingsEndYear 填入儲蓄主約供滿年份（如 2029）。
4. 退保價值如無獨立列明則填與 accountValue 相同。`;

  function WealthCardAura({ theme }) {
    return (
      <>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, rgba(15,23,42,0.16) 0%, rgba(15,23,42,0.34) 100%)' }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: theme.glow || 'radial-gradient(circle at 86% 14%, rgba(255,255,255,0.18) 0%, transparent 65%)' }}
        />
        <div className="absolute -right-8 -bottom-10 w-36 h-36 rounded-full border border-white/[0.08] pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" />
      </>
    );
  }

  function WealthView({ state, showToast, onFocusChange, resetSignal }) {
    const { Icon, BottomSheet, NumericInput, SegmentedControl, useHorizontalSwipe } = window.WealthUI;
    const Store = window.WealthStore;

    const [filterTab, setFilterTab] = useState('ALL'); // ALL | FD | INVEST
    const [focusedInvId, setFocusedInvId] = useState(null);
    const invDetailSwipeHandlers = useHorizontalSwipe(
      null,
      () => {
        if (flipped) setFlipped(false);
        else setFocusedInvId(null);
      }
    );
    const [flipped, setFlipped] = useState(false);
    const [closedExpanded, setClosedExpanded] = useState(false);
    const [showHiddenClosed, setShowHiddenClosed] = useState(false);
    const [openGroups, setOpenGroups] = useState({ FIXED_DEPOSIT: false, TBILL: false, STOCK_ETF: false, INSURANCE: false });

    // Sheet 1: Add New Investment (Explicit Top Mode: NEW_OPEN vs EXISTING)
    const [addOpen, setAddOpen] = useState(false);
    const [entryMode, setEntryMode] = useState('NEW_OPEN'); // NEW_OPEN | EXISTING
    const [newInv, setNewInv] = useState({
      type: 'FIXED_DEPOSIT',
      name: '',
      ticker: '',
      currency: state.meta.baseCurrency,
      principal: 50000,
      fee: 0,
      currentValue: 50000,
      faceValue: 0,
      shares: 0,
      apr: 3.5,
      startDate: Store.todayISO(),
      maturityDate: addMonthsISO(Store.todayISO(), 6),
      insurer: '',
      policyNo: '',
      policyKind: 'ILAS',
      surrenderValue: 0,
      fpdaBalance: 0,
      cumulativeDividends: 0,
      cumulativeCharges: 0,
      linkedKey: '',
      note: ''
    });

    // Card Back Edit Draft
    const [editDraft, setEditDraft] = useState({
      name: '',
      ticker: '',
      type: 'FIXED_DEPOSIT',
      currency: state.meta.baseCurrency,
      principal: 0,
      currentValue: 0,
      faceValue: 0,
      shares: 0,
      apr: 0,
      startDate: '',
      maturityDate: '',
      insurer: '',
      policyNo: '',
      policyKind: 'ILAS',
      surrenderValue: 0,
      fpdaBalance: 0,
      cumulativeDividends: 0,
      cumulativeCharges: 0,
      linkedKey: '',
      note: ''
    });

    // Safe Delete Sheet (Refund Principal to Bank vs Delete Record Only)
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteRefund, setDeleteRefund] = useState(true);
    const [deleteRefundKey, setDeleteRefundKey] = useState('');

    // Sheet 2: Term Maturity Settle / Rollover
    const [settleOpen, setSettleOpen] = useState(false);
    const [settleDraft, setSettleDraft] = useState({
      mode: 'CASH_OUT',
      actualInterest: 0,
      toKey: '',
      newApr: 3.5,
      newMaturityDate: addMonthsISO(Store.todayISO(), 6)
    });

    // Sheet 3: Market Value Calibration
    const [valOpen, setValOpen] = useState(false);
    const [valMode, setValMode] = useState('TOTAL');
    const [valTotal, setValTotal] = useState(0);
    const [valShares, setValShares] = useState(0);
    const [valUnitPrice, setValUnitPrice] = useState(0);

    // Sheet 4: TopUp / Dividend / Sell
    const [cashEventOpen, setCashEventOpen] = useState(false);
    const [cashEventMode, setCashEventMode] = useState('TOPUP');
    const [cashDraft, setCashDraft] = useState({
      amount: 0,
      fee: 0,
      sharesDelta: 0,
      costReduce: 0,
      fullClose: false,
      linkCash: true,
      bankKey: '',
      note: ''
    });

    // Sheet 5: DCA Setup & One-Tap Execute
    const [dcaConfigOpen, setDcaConfigOpen] = useState(false);
    const [dcaConfigDraft, setDcaConfigDraft] = useState({
      enabled: true,
      frequency: 'MONTHLY',
      dayOfMonth: 15,
      amount: 500,
      defaultFee: 1
    });
    const [dcaExecTarget, setDcaExecTarget] = useState(null);
    const [dcaExecDraft, setDcaExecDraft] = useState({
      amount: 500,
      fee: 1,
      shares: 0,
      bankKey: '',
      deductFromBank: true,
      date: Store.todayISO(),
      note: ''
    });

    // Sheet 6: Broker Statement JSON Sync & History
    const [syncOpen, setSyncOpen] = useState(false);
    const [syncTab, setSyncTab] = useState('IMPORT'); // IMPORT | HISTORY
    const [syncJsonText, setSyncJsonText] = useState('');
    const [syncBrokerAccId, setSyncBrokerAccId] = useState('');
    const [syncCashEnabled, setSyncCashEnabled] = useState(true);
    const [syncSchemaHintOpen, setSyncSchemaHintOpen] = useState(false);
    const [expandedSnapId, setExpandedSnapId] = useState(null);
    const syncFileInputRef = useRef(null);

    // Policy-specific states (Sub-holdings collapse, Pay Premium Sheet, FPDA/Dividend Sheet)
    const [subHoldingsOpen, setSubHoldingsOpen] = useState(false);
    const [polPayOpen, setPolPayOpen] = useState(false);
    const [polPayDraft, setPolPayDraft] = useState({
      savingsAmount: 0,
      medicalAmount: 0,
      payKey: '',
      poolId: 'pool_invest',
      medicalPoolId: 'pool_reserve',
      budgetScope: 'BOTH',
      fpdaSourcePolicyId: '',
      fpdaRedeemAmount: 0,
      addValueEqualSavings: true,
      note: ''
    });
    const [polFpdaOpen, setPolFpdaOpen] = useState(false);
    const [polFpdaTab, setPolFpdaTab] = useState('REDEEM'); // REDEEM | DIVIDEND
    const [polFpdaDraft, setPolFpdaDraft] = useState({
      redeemMode: 'OFFSET_ONLY',
      redeemAmount: 0,
      divTarget: 'FPDA',
      divAmount: 0,
      bankKey: '',
      note: ''
    });
    const [polCloseOpen, setPolCloseOpen] = useState(false);
    const [polCloseDraft, setPolCloseDraft] = useState({
      mode: 'MATURED',
      payoutAmount: 0,
      includeFpda: true,
      creditToBank: true,
      bankKey: '',
      disableLinkedRules: true,
      closedDate: Store.todayISO(),
      note: ''
    });

    // All bank/broker balances for linking & cash flow closure
    const bankOptions = useMemo(() => {
      const list = [];
      (state.accounts || []).forEach((a) => {
        (a.balances || []).forEach((b) => {
          list.push({
            key: `${a.id}::${b.id}`,
            accountId: a.id,
            balanceId: b.id,
            accountType: a.type,
            currency: b.currency,
            amount: b.amount,
            label: a.balances.length > 1
              ? `${a.name} (${b.currency}) · ${Store.formatMoney(b.amount, b.currency)}`
              : `${a.name} · ${Store.formatMoney(b.amount, b.currency)}`,
            shortLabel: a.balances.length > 1 ? `${a.name} (${b.currency})` : a.name
          });
        });
      });
      return list;
    }, [state.accounts]);

    const allPayOptions = useMemo(() => {
      const list = bankOptions.map((b) => Object.assign({}, b, { kind: 'ACCOUNT', key: `ACCOUNT::${b.accountId}::${b.balanceId}` }));
      (state.cards || []).forEach((c) => {
        list.push({
          kind: 'CARD',
          key: `CARD::${c.id}::`,
          accountId: c.id,
          balanceId: null,
          accountType: 'CARD',
          currency: c.currency,
          amount: 0,
          shortLabel: c.name,
          label: `信用卡 · ${c.name} (${c.currency})`
        });
      });
      return list;
    }, [bankOptions, state.cards]);

    const activePolicies = useMemo(
      () => (state.investments || []).filter((x) => x.type === 'INSURANCE' && x.status !== 'CLOSED'),
      [state.investments]
    );

    const defaultBrokerAccountId = useMemo(() => {
      const brk = (state.accounts || []).find((a) => a.type === 'BROKER');
      return brk ? brk.id : ((state.accounts || [])[0] ? state.accounts[0].id : '');
    }, [state.accounts]);

    const getTypeMeta = (t) => {
      const norm = (t === 'ETF' || t === 'STOCK') ? 'STOCK_ETF' : t;
      return (Store.INVESTMENT_TYPES || []).find((x) => x.id === norm) || Store.INVESTMENT_TYPES[0];
    };
    const getThemeObj = (themeId) => Store.CARD_THEMES.find((t) => t.id === themeId) || Store.CARD_THEMES[0];

    const getBankShortLabel = (accId, balId) => {
      if (!accId) return null;
      const found = bankOptions.find((b) => b.accountId === accId && (!balId || b.balanceId === balId))
        || bankOptions.find((b) => b.accountId === accId);
      return found ? found.shortLabel : null;
    };

    const findBestBankKey = (type, currency) => {
      const preferBroker = type === 'STOCK_ETF' || type === 'TBILL';
      if (preferBroker) {
        const brkExact = bankOptions.find((b) => b.accountType === 'BROKER' && b.currency === currency);
        if (brkExact) return brkExact.key;
        const brkAny = bankOptions.find((b) => b.accountType === 'BROKER');
        if (brkAny) return brkAny.key;
      }
      const curMatch = bankOptions.find((b) => b.accountType === 'BANK' && b.currency === currency)
        || bankOptions.find((b) => b.currency === currency);
      if (curMatch) return curMatch.key;
      return bankOptions[0] ? bankOptions[0].key : '';
    };

    const activeInvestments = useMemo(
      () => (state.investments || []).filter((x) => x.status !== 'CLOSED'),
      [state.investments]
    );
    const closedInvestments = useMemo(
      () => (state.investments || []).filter((x) => x.status === 'CLOSED'),
      [state.investments]
    );
    const visibleClosedInvestments = useMemo(
      () => closedInvestments.filter((x) => !x.hiddenFromArchive),
      [closedInvestments]
    );
    const hiddenClosedInvestments = useMemo(
      () => closedInvestments.filter((x) => Boolean(x.hiddenFromArchive)),
      [closedInvestments]
    );

    const focusedInv = useMemo(() => {
      if (!focusedInvId) return null;
      return (state.investments || []).find((x) => x.id === focusedInvId) || null;
    }, [state.investments, focusedInvId]);

    const isFocused = Boolean(focusedInv);
    useEffect(() => {
      if (onFocusChange) onFocusChange(isFocused);
    }, [isFocused, onFocusChange]);

    useEffect(() => {
      return () => {
        if (onFocusChange) onFocusChange(false);
      };
    }, [onFocusChange]);

    useEffect(() => {
      if (resetSignal > 0) {
        setFocusedInvId(null);
        setFlipped(false);
      }
    }, [resetSignal]);

    useEffect(() => {
      setFlipped(false);
    }, [focusedInvId]);

    const syncEditDraft = (inv) => {
      if (!inv) return;
      const lKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId && (!inv.linkedBalanceId || b.balanceId === inv.linkedBalanceId))?.key || '')
        : '';
      setEditDraft({
        name: inv.name || '',
        ticker: inv.ticker || '',
        type: (inv.type === 'ETF' || inv.type === 'STOCK') ? 'STOCK_ETF' : (inv.type || 'FIXED_DEPOSIT'),
        currency: inv.currency || state.meta.baseCurrency,
        principal: inv.principal || 0,
        currentValue: inv.currentValue != null ? inv.currentValue : (inv.principal || 0),
        faceValue: inv.faceValue || 0,
        shares: inv.shares || 0,
        apr: inv.apr || 0,
        startDate: inv.startDate || '',
        maturityDate: inv.maturityDate || '',
        insurer: inv.insurer || '',
        policyNo: inv.policyNo || '',
        policyKind: Store.inferPolicyKind(inv),
        premiumAddsValue: inv.premiumAddsValue !== false,
        surrenderValue: inv.surrenderValue != null ? inv.surrenderValue : (inv.currentValue || 0),
        fpdaBalance: inv.fpdaBalance || 0,
        cumulativeDividends: inv.cumulativeDividends || 0,
        cumulativeCharges: inv.cumulativeCharges || 0,
        linkedKey: lKey,
        note: inv.note || ''
      });
    };

    // Portfolio Totals, Maturity Alerts & DCA Due Alerts
    const portfolio = useMemo(() => {
      let totalPrincipalBase = 0;
      let totalValueBase = 0;
      let fdBase = 0;
      let tbillBase = 0;
      let equityBase = 0;
      let policyBase = 0;
      let expectedTermIntBase = 0;
      let combinedPnlBase = 0;
      const upcomingMaturities = [];
      const dueDcaList = [];

      activeInvestments.forEach((inv) => {
        const m = Store.getInvestmentMetrics(inv, state);
        const priB = Store.convertToBase(m.principal, inv.currency, state);
        const valB = Store.convertToBase(m.marketValue, inv.currency, state);
        totalPrincipalBase = Store.round2(totalPrincipalBase + priB);
        totalValueBase = Store.round2(totalValueBase + valB);

        if (inv.type === 'FIXED_DEPOSIT') {
          fdBase = Store.round2(fdBase + valB);
          expectedTermIntBase = Store.round2(expectedTermIntBase + Store.convertToBase(m.expectedInterest, inv.currency, state));
        } else if (inv.type === 'TBILL') {
          tbillBase = Store.round2(tbillBase + valB);
          expectedTermIntBase = Store.round2(expectedTermIntBase + Store.convertToBase(m.expectedInterest, inv.currency, state));
          combinedPnlBase = Store.round2(combinedPnlBase + Store.convertToBase(m.pnl, inv.currency, state));
        } else if (inv.type === 'INSURANCE') {
          policyBase = Store.round2(policyBase + valB);
          combinedPnlBase = Store.round2(combinedPnlBase + Store.convertToBase(m.pnl, inv.currency, state));
        } else {
          equityBase = Store.round2(equityBase + valB);
          combinedPnlBase = Store.round2(combinedPnlBase + Store.convertToBase(m.pnl, inv.currency, state));
        }

        if (m.isTerm && m.remainingDays != null && m.remainingDays <= 14) {
          upcomingMaturities.push({ inv, m });
        }

        const dcaSt = Store.getDcaStatus(inv);
        if (dcaSt.enabled && (dcaSt.isDue || dcaSt.isSoon)) {
          dueDcaList.push({ inv, dcaSt });
        }
      });

      const totalValSafe = Math.max(totalValueBase, 1);
      const fdPct = totalValueBase > 0 ? Math.round((fdBase / totalValSafe) * 100) : 0;
      const tbillPct = totalValueBase > 0 ? Math.round((tbillBase / totalValSafe) * 100) : 0;
      const equityPct = totalValueBase > 0 ? Math.round((equityBase / totalValSafe) * 100) : 0;
      const policyPct = totalValueBase > 0 ? Math.max(0, 100 - fdPct - tbillPct - equityPct) : 0;

      return {
        totalPrincipalBase,
        totalValueBase,
        fdBase,
        tbillBase,
        equityBase,
        policyBase,
        fdPct,
        tbillPct,
        equityPct,
        policyPct,
        expectedTermIntBase,
        combinedPnlBase,
        upcomingMaturities: upcomingMaturities.sort((a, b) => (a.m.remainingDays || 0) - (b.m.remainingDays || 0)),
        dueDcaList
      };
    }, [activeInvestments, state]);

    const filteredActive = useMemo(() => {
      if (filterTab === 'FD') return activeInvestments.filter((x) => x.type === 'FIXED_DEPOSIT' || x.type === 'TBILL');
      if (filterTab === 'INVEST') return activeInvestments.filter((x) => x.type !== 'FIXED_DEPOSIT' && x.type !== 'TBILL' && x.type !== 'INSURANCE');
      if (filterTab === 'POLICY') return activeInvestments.filter((x) => x.type === 'INSURANCE');
      return activeInvestments;
    }, [activeInvestments, filterTab]);

    // Live preview + Hard Balance Check for Add Investment Sheet
    const newInvPreview = useMemo(() => {
      return Store.getInvestmentMetrics({
        type: newInv.type,
        principal: Number(newInv.principal || 0),
        currentValue: Number(newInv.currentValue || 0),
        faceValue: Number(newInv.faceValue || 0) || null,
        apr: Number(newInv.apr || 0),
        startDate: newInv.startDate,
        maturityDate: newInv.maturityDate
      });
    }, [newInv]);

    const addBalanceCheck = useMemo(() => {
      if (entryMode !== 'NEW_OPEN') return { ok: true, available: 0, required: 0, shortfall: 0 };
      const feeVal = newInv.type === 'FIXED_DEPOSIT' ? 0 : Math.max(0, Number(newInv.fee || 0));
      const totalReq = Store.round2(Number(newInv.principal || 0) + feeVal);
      if (!newInv.linkedKey) return { ok: false, missingAccount: true, available: 0, required: totalReq, shortfall: totalReq };
      const [accId, balId] = newInv.linkedKey.split('::');
      return Store.checkSufficientBalance(accId, balId, totalReq, newInv.currency, state);
    }, [entryMode, newInv.linkedKey, newInv.principal, newInv.fee, newInv.type, newInv.currency, state]);

    const topUpBalanceCheck = useMemo(() => {
      if (!cashEventOpen || cashEventMode !== 'TOPUP' || !cashDraft.linkCash || !focusedInv) return { ok: true };
      if (!cashDraft.bankKey) return { ok: false, missingAccount: true };
      const [accId, balId] = cashDraft.bankKey.split('::');
      const totalReq = Store.round2(Number(cashDraft.amount || 0) + Math.max(0, Number(cashDraft.fee || 0)));
      return Store.checkSufficientBalance(accId, balId, totalReq, focusedInv.currency, state);
    }, [cashEventOpen, cashEventMode, cashDraft.linkCash, cashDraft.bankKey, cashDraft.amount, cashDraft.fee, focusedInv, state]);

    const dcaBalanceCheck = useMemo(() => {
      if (!dcaExecTarget || !dcaExecDraft.deductFromBank) return { ok: true };
      if (!dcaExecDraft.bankKey) return { ok: false, missingAccount: true };
      const [accId, balId] = dcaExecDraft.bankKey.split('::');
      const totalReq = Store.round2(Number(dcaExecDraft.amount || 0) + Math.max(0, Number(dcaExecDraft.fee || 0)));
      return Store.checkSufficientBalance(accId, balId, totalReq, dcaExecTarget.currency, state);
    }, [dcaExecTarget, dcaExecDraft.deductFromBank, dcaExecDraft.bankKey, dcaExecDraft.amount, dcaExecDraft.fee, state]);

    // Unified Broker & Policy JSON Sync Live Parse & Diff Preview
    const syncAnalysis = useMemo(() => {
      if (!syncOpen || !syncJsonText.trim()) return { kind: null, parsed: null, preview: null, error: null };
      try {
        const parsed = Store.parseStatementSyncPayload(syncJsonText);
        if (parsed.kind === 'POLICY') {
          const preview = Store.previewPolicySync(parsed, state);
          return { kind: 'POLICY', parsed, preview, error: null };
        }
        const preview = Store.previewBrokerSync(parsed, syncBrokerAccId, state);
        return { kind: 'BROKER', parsed, preview, error: null };
      } catch (err) {
        return { kind: null, parsed: null, preview: null, error: err && err.message ? err.message : 'JSON 格式解析失敗' };
      }
    }, [syncOpen, syncJsonText, syncBrokerAccId, state]);

    // ---- Handlers ----
    const openAddSheet = (presetType) => {
      const t = presetType || (filterTab === 'POLICY' ? 'INSURANCE' : filterTab === 'INVEST' ? 'STOCK_ETF' : 'FIXED_DEPOSIT');
      const cur = (t === 'STOCK_ETF' || t === 'TBILL' || t === 'INSURANCE') ? 'USD' : state.meta.baseCurrency;
      const today = Store.todayISO();
      setEntryMode(t === 'INSURANCE' ? 'EXISTING' : 'NEW_OPEN');
      setNewInv({
        type: t,
        name: '',
        ticker: '',
        currency: cur,
        principal: t === 'FIXED_DEPOSIT' ? 50000 : 1000,
        fee: (t === 'FIXED_DEPOSIT' || t === 'INSURANCE') ? 0 : 1,
        currentValue: t === 'FIXED_DEPOSIT' ? 50000 : 1000,
        faceValue: t === 'TBILL' ? 10200 : 0,
        shares: 0,
        apr: t === 'FIXED_DEPOSIT' ? 3.5 : (t === 'TBILL' ? 4.3 : 0),
        startDate: today,
        maturityDate: addMonthsISO(today, 6),
        insurer: t === 'INSURANCE' ? 'AIA' : '',
        policyNo: '',
        policyKind: 'ILAS',
        surrenderValue: t === 'INSURANCE' ? 1000 : 0,
        fpdaBalance: 0,
        cumulativeDividends: 0,
        cumulativeCharges: 0,
        linkedKey: findBestBankKey(t, cur),
        note: ''
      });
      setAddOpen(true);
    };

    const handleCreateInvestment = () => {
      if (!newInv.name.trim()) {
        showToast('請輸入項目名稱');
        return;
      }
      const pri = Number(newInv.principal || 0);
      if (pri <= 0) {
        showToast('本金／投入成本須大於 0');
        return;
      }

      const isNewOpen = entryMode === 'NEW_OPEN';
      if (isNewOpen && !addBalanceCheck.ok) {
        if (addBalanceCheck.missingAccount) {
          showToast('請先選擇扣款帳戶（或切換至「補錄既有持倉」）');
        } else {
          showToast(`扣款帳戶餘額不足，尚缺 ${Store.formatMoney(addBalanceCheck.shortfall, addBalanceCheck.bankCurrency)}`);
        }
        return;
      }

      const [linkedAccountId, linkedBalanceId] = newInv.linkedKey ? newInv.linkedKey.split('::') : [null, null];

      const created = Store.addInvestment({
        name: newInv.name,
        ticker: newInv.ticker,
        type: newInv.type,
        currency: newInv.currency,
        principal: pri,
        fee: (isNewOpen && newInv.type !== 'FIXED_DEPOSIT') ? Number(newInv.fee || 0) : 0,
        currentValue: newInv.type === 'FIXED_DEPOSIT' ? pri : Number(newInv.currentValue || pri),
        faceValue: newInv.type === 'TBILL' ? Number(newInv.faceValue || 0) : null,
        shares: newInv.type === 'STOCK_ETF' ? Number(newInv.shares || 0) : null,
        apr: (newInv.type === 'FIXED_DEPOSIT' || newInv.type === 'TBILL') ? Number(newInv.apr || 0) : null,
        startDate: newInv.startDate,
        maturityDate: (newInv.type === 'FIXED_DEPOSIT' || newInv.type === 'TBILL') ? newInv.maturityDate : null,
        insurer: newInv.type === 'INSURANCE' ? newInv.insurer : '',
        policyNo: newInv.type === 'INSURANCE' ? newInv.policyNo : '',
        policyKind: newInv.type === 'INSURANCE' ? newInv.policyKind : null,
        surrenderValue: newInv.type === 'INSURANCE' ? Number(newInv.surrenderValue || 0) : null,
        fpdaBalance: newInv.type === 'INSURANCE' ? Number(newInv.fpdaBalance || 0) : 0,
        cumulativeDividends: newInv.type === 'INSURANCE' ? Number(newInv.cumulativeDividends || 0) : 0,
        cumulativeCharges: newInv.type === 'INSURANCE' ? Number(newInv.cumulativeCharges || 0) : 0,
        linkedAccountId,
        linkedBalanceId,
        note: newInv.note
      }, {
        deductFromBank: isNewOpen,
        fromAccountId: linkedAccountId,
        fromBalanceId: linkedBalanceId
      });

      setAddOpen(false);
      setFocusedInvId(created.id);
      showToast(isNewOpen ? `已開立「${created.name}」並扣除帳戶活期` : `已補錄既有持倉「${created.name}」`);
    };

    const handleSaveEdit = () => {
      if (!focusedInv) return;
      const [linkedAccountId, linkedBalanceId] = editDraft.linkedKey ? editDraft.linkedKey.split('::') : [null, null];
      Store.updateInvestment(focusedInv.id, {
        name: editDraft.name,
        ticker: editDraft.ticker,
        type: editDraft.type,
        currency: editDraft.currency,
        principal: Number(editDraft.principal || 0),
        currentValue: editDraft.type === 'FIXED_DEPOSIT' ? Number(editDraft.principal || 0) : Number(editDraft.currentValue || 0),
        faceValue: editDraft.type === 'TBILL' ? Number(editDraft.faceValue || 0) : null,
        shares: editDraft.type === 'STOCK_ETF' ? Number(editDraft.shares || 0) : null,
        apr: (editDraft.type === 'FIXED_DEPOSIT' || editDraft.type === 'TBILL') ? Number(editDraft.apr || 0) : null,
        startDate: editDraft.startDate,
        maturityDate: (editDraft.type === 'FIXED_DEPOSIT' || editDraft.type === 'TBILL') ? editDraft.maturityDate : null,
        insurer: editDraft.type === 'INSURANCE' ? editDraft.insurer : '',
        policyNo: editDraft.type === 'INSURANCE' ? editDraft.policyNo : '',
        premiumAddsValue: editDraft.premiumAddsValue,
        policyKind: editDraft.type === 'INSURANCE' ? editDraft.policyKind : null,
        surrenderValue: editDraft.type === 'INSURANCE' ? Number(editDraft.surrenderValue || 0) : null,
        fpdaBalance: editDraft.type === 'INSURANCE' ? Number(editDraft.fpdaBalance || 0) : 0,
        cumulativeDividends: editDraft.type === 'INSURANCE' ? Number(editDraft.cumulativeDividends || 0) : focusedInv.cumulativeDividends,
        cumulativeCharges: editDraft.type === 'INSURANCE' ? Number(editDraft.cumulativeCharges || 0) : 0,
        linkedAccountId,
        linkedBalanceId,
        note: editDraft.note
      });
      setFlipped(false);
      showToast('項目設定已更新');
    };

    const openDeleteDialog = (inv) => {
      const wasDeducted = Boolean(inv.fundingSource && inv.fundingSource.deductedFromBank) || inv.entryMode === 'NEW_OPEN';
      const fsKey = inv.fundingSource && inv.fundingSource.accountId
        ? `${inv.fundingSource.accountId}::${inv.fundingSource.balanceId || ''}`
        : (inv.linkedAccountId
            ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId && (!inv.linkedBalanceId || b.balanceId === inv.linkedBalanceId))?.key || findBestBankKey(inv.type, inv.currency))
            : findBestBankKey(inv.type, inv.currency));
      setDeleteTarget(inv);
      setDeleteRefund(inv.status !== 'CLOSED' && wasDeducted);
      setDeleteRefundKey(fsKey);
    };

    const handleConfirmDelete = () => {
      if (!deleteTarget) return;
      const [toAccId, toBalId] = deleteRefundKey ? deleteRefundKey.split('::') : [null, null];
      const res = Store.deleteInvestment(deleteTarget.id, {
        refundToBank: deleteRefund,
        toAccountId: deleteRefund ? toAccId : null,
        toBalanceId: deleteRefund ? toBalId : null
      });
      setDeleteTarget(null);
      setFocusedInvId(null);
      if (res && res.refunded) {
        showToast(`已刪除並退回本金 ${Store.formatMoney(res.refundAmount, res.currency)}`);
      } else {
        showToast('已刪除項目紀錄');
      }
    };

    const openSettleSheet = (inv) => {
      const m = Store.getInvestmentMetrics(inv);
      const lKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId && (!inv.linkedBalanceId || b.balanceId === inv.linkedBalanceId))?.key || findBestBankKey(inv.type, inv.currency))
        : findBestBankKey(inv.type, inv.currency);
      setSettleDraft({
        mode: 'CASH_OUT',
        actualInterest: m.expectedInterest,
        toKey: lKey,
        newApr: inv.apr || 3.5,
        newMaturityDate: addMonthsISO(Store.todayISO(), 6)
      });
      setSettleOpen(true);
    };

    const handleConfirmSettle = () => {
      if (!focusedInv) return;
      const [toAccountId, toBalanceId] = settleDraft.toKey ? settleDraft.toKey.split('::') : [null, null];
      if ((settleDraft.mode === 'CASH_OUT' || settleDraft.mode === 'ROLLOVER_PRINCIPAL') && !toAccountId) {
        showToast('請選擇入帳銀行戶口');
        return;
      }
      Store.settleTermInvestment(focusedInv.id, {
        mode: settleDraft.mode,
        actualInterest: Number(settleDraft.actualInterest || 0),
        toAccountId,
        toBalanceId,
        newApr: Number(settleDraft.newApr || focusedInv.apr || 0),
        newMaturityDate: settleDraft.newMaturityDate
      });
      setSettleOpen(false);
      if (settleDraft.mode === 'CASH_OUT') {
        setFocusedInvId(null);
        showToast('本金已退回活期，利息已計入收入明細');
      } else if (settleDraft.mode === 'ROLLOVER_PRINCIPAL') {
        showToast('已續存本金，利息已計入收入明細');
      } else {
        showToast('已將本息全額滾存續期');
      }
    };

    const openValSheet = (inv) => {
      const curVal = inv.currentValue != null ? inv.currentValue : (inv.principal || 0);
      const sh = inv.shares || 0;
      setValMode('TOTAL');
      setValTotal(curVal);
      setValShares(sh);
      setValUnitPrice(sh > 0 ? Store.round2(curVal / sh) : 0);
      setValOpen(true);
    };

    const handleSaveValuation = () => {
      if (!focusedInv) return;
      const nextVal = valMode === 'PRICE'
        ? Store.round2(Number(valShares || 0) * Number(valUnitPrice || 0))
        : Store.round2(Number(valTotal || 0));
      if (nextVal < 0) return;
      const patch = { currentValue: nextVal };
      if (valMode === 'PRICE' && Number(valShares || 0) > 0) {
        patch.shares = Number(valShares);
      }
      Store.updateInvestment(focusedInv.id, patch);
      setValOpen(false);
      showToast(`已更新市值為 ${Store.formatMoney(nextVal, focusedInv.currency)}`);
    };

    const openCashEvent = (inv, mode) => {
      const lKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId && (!inv.linkedBalanceId || b.balanceId === inv.linkedBalanceId))?.key || findBestBankKey(inv.type, inv.currency))
        : findBestBankKey(inv.type, inv.currency);
      setCashEventMode(mode);
      setCashDraft({
        amount: mode === 'SELL' ? (inv.currentValue || inv.principal || 0) : 0,
        fee: (mode === 'TOPUP' || mode === 'SELL') && inv.type !== 'FIXED_DEPOSIT' ? 1 : 0,
        sharesDelta: mode === 'SELL' ? (inv.shares || 0) : 0,
        costReduce: mode === 'SELL' ? (inv.principal || 0) : 0,
        fullClose: mode === 'SELL',
        linkCash: true,
        bankKey: lKey,
        note: ''
      });
      setCashEventOpen(true);
    };

    const handleConfirmCashEvent = () => {
      if (!focusedInv) return;
      const amt = Number(cashDraft.amount || 0);
      if (amt <= 0) {
        showToast('金額須大於 0');
        return;
      }
      const [accId, balId] = cashDraft.bankKey ? cashDraft.bankKey.split('::') : [null, null];

      if (cashEventMode === 'TOPUP') {
        if (cashDraft.linkCash && !topUpBalanceCheck.ok) {
          showToast(topUpBalanceCheck.missingAccount
            ? '請先選擇扣款帳戶'
            : `餘額不足，尚缺 ${Store.formatMoney(topUpBalanceCheck.shortfall, topUpBalanceCheck.bankCurrency)}`);
          return;
        }
        const feeVal = Math.max(0, Number(cashDraft.fee || 0));
        Store.topUpInvestment(focusedInv.id, {
          addAmount: amt,
          fee: feeVal,
          addShares: Number(cashDraft.sharesDelta || 0),
          deductFromBank: cashDraft.linkCash,
          fromAccountId: accId,
          fromBalanceId: balId,
          note: cashDraft.note
        });
        setCashEventOpen(false);
        showToast(`已追加投入 ${Store.formatMoney(Store.round2(amt + feeVal), focusedInv.currency)}`);
      } else if (cashEventMode === 'DIVIDEND') {
        const feeVal = Math.max(0, Number(cashDraft.fee || 0));
        const netDiv = Math.max(0, Store.round2(amt - feeVal));
        Store.recordInvestmentCashEvent(focusedInv.id, {
          mode: 'DIVIDEND',
          amount: amt,
          fee: feeVal,
          creditToBank: cashDraft.linkCash,
          toAccountId: accId,
          toBalanceId: balId,
          note: cashDraft.note
        });
        setCashEventOpen(false);
        showToast(`已入帳實收配息 ${Store.formatMoney(netDiv, focusedInv.currency)}`);
      } else {
        const feeVal = Math.max(0, Number(cashDraft.fee || 0));
        Store.recordInvestmentCashEvent(focusedInv.id, {
          mode: 'SELL',
          amount: amt,
          fee: feeVal,
          sellShares: Number(cashDraft.sharesDelta || 0),
          costBasisReduced: cashDraft.fullClose ? focusedInv.principal : Number(cashDraft.costReduce || 0),
          fullClose: cashDraft.fullClose,
          creditToBank: cashDraft.linkCash,
          toAccountId: accId,
          toBalanceId: balId,
          note: cashDraft.note
        });
        setCashEventOpen(false);
        if (cashDraft.fullClose) setFocusedInvId(null);
        showToast(cashDraft.fullClose ? '已全額賣出並結清' : `已賣出回款 ${Store.formatMoney(amt, focusedInv.currency)}`);
      }
    };

    // DCA Handlers
    const openDcaConfig = (inv) => {
      const cur = inv.dca || { enabled: false, frequency: 'MONTHLY', dayOfMonth: 15, amount: 500, defaultFee: 1 };
      setDcaConfigDraft({
        enabled: cur.enabled !== false,
        frequency: cur.frequency || 'MONTHLY',
        dayOfMonth: cur.dayOfMonth || 15,
        amount: cur.amount || 500,
        defaultFee: cur.defaultFee != null ? cur.defaultFee : 1
      });
      setDcaConfigOpen(true);
    };

    const handleSaveDcaConfig = () => {
      if (!focusedInv) return;
      if (dcaConfigDraft.enabled && Number(dcaConfigDraft.amount || 0) <= 0) {
        showToast('每期定投金額須大於 0');
        return;
      }
      const nextDca = Object.assign({}, focusedInv.dca || {}, {
        enabled: Boolean(dcaConfigDraft.enabled),
        frequency: dcaConfigDraft.frequency,
        dayOfMonth: Math.min(28, Math.max(1, Number(dcaConfigDraft.dayOfMonth || 15))),
        amount: Store.round2(dcaConfigDraft.amount || 0),
        defaultFee: Math.max(0, Store.round2(dcaConfigDraft.defaultFee || 0))
      });
      Store.updateInvestment(focusedInv.id, { dca: nextDca });
      setDcaConfigOpen(false);
      showToast(nextDca.enabled ? '已儲存定投計劃' : '已暫停定投計劃');
    };

    const openDcaExecute = (inv) => {
      const lKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId && (!inv.linkedBalanceId || b.balanceId === inv.linkedBalanceId))?.key || findBestBankKey(inv.type, inv.currency))
        : findBestBankKey(inv.type, inv.currency);
      const dcaAmt = (inv.dca && inv.dca.amount) || 500;
      const dcaFee = inv.dca && inv.dca.defaultFee != null ? inv.dca.defaultFee : 1;
      const estUnit = inv.shares && inv.shares > 0 && inv.currentValue > 0 ? (inv.currentValue / inv.shares) : 0;
      const estShares = estUnit > 0 ? Store.round2(dcaAmt / estUnit) : 0;
      setDcaExecTarget(inv);
      setDcaExecDraft({
        amount: dcaAmt,
        fee: dcaFee,
        shares: estShares,
        bankKey: lKey,
        deductFromBank: true,
        date: Store.todayISO(),
        note: ''
      });
    };

    const handleConfirmDcaExecute = () => {
      if (!dcaExecTarget) return;
      const amt = Number(dcaExecDraft.amount || 0);
      if (amt <= 0) {
        showToast('定投金額須大於 0');
        return;
      }
      if (dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok) {
        showToast(dcaBalanceCheck.missingAccount
          ? '請先選擇扣款券商帳戶'
          : `帳戶餘額不足，尚缺 ${Store.formatMoney(dcaBalanceCheck.shortfall, dcaBalanceCheck.bankCurrency)}`);
        return;
      }
      const [accId, balId] = dcaExecDraft.bankKey ? dcaExecDraft.bankKey.split('::') : [null, null];
      Store.executeDcaInstallment(dcaExecTarget.id, {
        amount: amt,
        fee: Math.max(0, Number(dcaExecDraft.fee || 0)),
        shares: Number(dcaExecDraft.shares || 0),
        deductFromBank: dcaExecDraft.deductFromBank,
        fromAccountId: accId,
        fromBalanceId: balId,
        date: dcaExecDraft.date,
        note: dcaExecDraft.note
      });
      const label = dcaExecTarget.ticker || dcaExecTarget.name;
      setDcaExecTarget(null);
      showToast(`已完成「${label}」定投 ${Store.formatMoney(amt, dcaExecTarget.currency)}`);
    };

    // Broker JSON Sync Handlers
    const openSyncSheet = (initialTab) => {
      setSyncBrokerAccId(defaultBrokerAccountId);
      setSyncCashEnabled(true);
      setSyncSchemaHintOpen(false);
      setSyncTab(initialTab || 'IMPORT');
      setSyncOpen(true);
    };

    const handleSyncFileUpload = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        setSyncJsonText(String(reader.result || ''));
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    const openPolicyPaySheet = (inv) => {
      const ps = inv.policySchedule || {};
      const matchPay = allPayOptions.find((o) => o.kind === 'ACCOUNT' && o.accountId === inv.linkedAccountId)
        || allPayOptions.find((o) => o.kind === 'ACCOUNT' && o.currency === inv.currency)
        || allPayOptions[0];
      setPolPayDraft({
        savingsAmount: ps.totalPremium || 0,
        medicalAmount: ps.medicalRiderAmount || 0,
        payKey: matchPay ? matchPay.key : '',
        poolId: 'pool_invest',
        medicalPoolId: 'pool_reserve',
        budgetScope: ps.frequency === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH',
        fpdaSourcePolicyId: '',
        fpdaRedeemAmount: 0,
        addValueEqualSavings: inv.premiumAddsValue !== false,
        note: ''
      });
      setPolPayOpen(true);
    };

    const handleConfirmPolicyPay = () => {
      if (!focusedInv) return;
      const sav = Math.max(0, Number(polPayDraft.savingsAmount || 0));
      const med = Math.max(0, Number(polPayDraft.medicalAmount || 0));
      if (sav + med <= 0) {
        showToast('儲蓄或醫療金額至少一項須大於 0');
        return;
      }
      const picked = allPayOptions.find((o) => o.key === polPayDraft.payKey);
      Store.payPolicyPremium({
        policyId: focusedInv.id,
        savingsAmount: sav,
        medicalAmount: med,
        accountKind: picked ? picked.kind : 'ACCOUNT',
        fromAccountId: picked ? picked.accountId : null,
        fromBalanceId: picked ? picked.balanceId : null,
        poolId: polPayDraft.poolId,
        medicalPoolId: polPayDraft.medicalPoolId,
        budgetScope: polPayDraft.budgetScope,
        fpdaSourcePolicyId: polPayDraft.fpdaSourcePolicyId || null,
        fpdaRedeemAmount: Number(polPayDraft.fpdaRedeemAmount || 0),
        addValueEqualSavings: polPayDraft.addValueEqualSavings,
        note: polPayDraft.note
      });
      setPolPayOpen(false);
      showToast(med > 0 ? '已完成保費拆單入帳（儲蓄＋醫療）' : '已記錄保單供款並更新本金');
    };

    const openPolicyFpdaSheet = (inv, initialTab) => {
      const bKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId)?.key || findBestBankKey('INSURANCE', inv.currency))
        : findBestBankKey('INSURANCE', inv.currency);
      setPolFpdaTab(initialTab || (Number(inv.fpdaBalance || 0) > 0 ? 'REDEEM' : 'DIVIDEND'));
      setPolFpdaDraft({
        redeemMode: 'OFFSET_ONLY',
        redeemAmount: Store.round2(inv.fpdaBalance || 0),
        divTarget: 'FPDA',
        divAmount: 0,
        bankKey: bKey,
        note: ''
      });
      setPolFpdaOpen(true);
    };

    const handleConfirmPolicyFpda = () => {
      if (!focusedInv) return;
      const [accId, balId] = polFpdaDraft.bankKey ? polFpdaDraft.bankKey.split('::') : [null, null];
      if (polFpdaTab === 'REDEEM') {
        const amt = Math.max(0, Number(polFpdaDraft.redeemAmount || 0));
        if (amt <= 0) {
          showToast('提領／抵扣金額須大於 0');
          return;
        }
        Store.redeemPolicyFpda(focusedInv.id, {
          mode: polFpdaDraft.redeemMode,
          amount: amt,
          toAccountId: polFpdaDraft.redeemMode === 'TO_BANK' ? accId : null,
          toBalanceId: polFpdaDraft.redeemMode === 'TO_BANK' ? balId : null
        });
        setPolFpdaOpen(false);
        showToast(polFpdaDraft.redeemMode === 'TO_BANK'
          ? `已提領 FPDA ${Store.formatMoney(amt, focusedInv.currency)} 至銀行（累計派息完整保留）`
          : `已標記抵扣 FPDA ${Store.formatMoney(amt, focusedInv.currency)}（累計派息完整保留）`);
      } else {
        const amt = Math.max(0, Number(polFpdaDraft.divAmount || 0));
        if (amt <= 0) {
          showToast('派息金額須大於 0');
          return;
        }
        Store.recordPolicyDividend(focusedInv.id, {
          target: polFpdaDraft.divTarget,
          amount: amt,
          toAccountId: polFpdaDraft.divTarget === 'BANK' ? accId : null,
          toBalanceId: polFpdaDraft.divTarget === 'BANK' ? balId : null,
          note: polFpdaDraft.note
        });
        setPolFpdaOpen(false);
        showToast(polFpdaDraft.divTarget === 'FPDA'
          ? `已計入 FPDA 派息 ${Store.formatMoney(amt, focusedInv.currency)}`
          : `已入帳銀行派息 ${Store.formatMoney(amt, focusedInv.currency)}`);
      }
    };

    const openPolicyCloseSheet = (inv) => {
      const m = Store.getInvestmentMetrics(inv, state);
      const bKey = inv.linkedAccountId
        ? (bankOptions.find((b) => b.accountId === inv.linkedAccountId)?.key || findBestBankKey('INSURANCE', inv.currency))
        : findBestBankKey('INSURANCE', inv.currency);
      setPolCloseDraft({
        mode: 'MATURED',
        payoutAmount: m.accountValue,
        includeFpda: m.fpdaBalance > 0,
        creditToBank: true,
        bankKey: bKey,
        disableLinkedRules: true,
        closedDate: Store.todayISO(),
        note: ''
      });
      setPolCloseOpen(true);
    };

    const handleConfirmPolicyClose = () => {
      if (!focusedInv) return;
      const [accId, balId] = polCloseDraft.bankKey ? polCloseDraft.bankKey.split('::') : [null, null];
      if (polCloseDraft.creditToBank && (Number(polCloseDraft.payoutAmount || 0) > 0 || (polCloseDraft.includeFpda && Number(focusedInv.fpdaBalance || 0) > 0)) && !accId) {
        showToast('請選擇入帳銀行戶口（或關閉同步入帳）');
        return;
      }
      const res = Store.closePolicy(focusedInv.id, {
        mode: polCloseDraft.mode,
        payoutAmount: Number(polCloseDraft.payoutAmount || 0),
        includeFpda: polCloseDraft.includeFpda,
        creditToBank: polCloseDraft.creditToBank,
        toAccountId: polCloseDraft.creditToBank ? accId : null,
        toBalanceId: polCloseDraft.creditToBank ? balId : null,
        disableLinkedRules: polCloseDraft.disableLinkedRules,
        closedDate: polCloseDraft.closedDate,
        note: polCloseDraft.note
      });
      setPolCloseOpen(false);
      setFocusedInvId(null);
      if (res) {
        const extra = res.disabledRules > 0 ? `，並已停用 ${res.disabledRules} 項預約` : '';
        showToast(`已完結保單「${focusedInv.name}」${extra}`);
      }
    };

    const handleCopyPolicyPrompt = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(UNIFIED_AI_PROMPT).then(() => {
          showToast('已複製最新 AI 結單提示詞（支援股票＋保單）');
        }).catch(() => {
          showToast('複製失敗，請手動展開查看格式');
        });
      }
    };

    const handleApplyBrokerSync = () => {
      if (!syncAnalysis.parsed) {
        showToast('請先貼上或上傳有效的結單 JSON');
        return;
      }
      if (syncAnalysis.kind === 'POLICY') {
        const res = Store.applyPolicySync(syncAnalysis.parsed);
        setSyncJsonText('');
        setSyncTab('HISTORY');
        showToast(`保單同步完成：新增 ${res.createdCnt} 份、更新 ${res.updatedCnt} 份`);
        return;
      }
      const res = Store.applyBrokerSync(syncAnalysis.parsed, {
        brokerAccountId: syncBrokerAccId || null,
        syncCash: syncCashEnabled,
        syncPositions: true
      });
      setSyncJsonText('');
      setSyncTab('HISTORY');
      showToast(`同步完成：新增 ${res.createdCnt}、更新 ${res.updatedCnt}、現金 ${res.cashUpdated} 幣種`);
    };

    const snapList = state.wealthSnapshots || [];

    return (
      <div className="space-y-4 pb-6">
        {/* ================= MODE A: WEALTH OVERVIEW ================= */}
        {!focusedInv && (
          <div className="space-y-4">
            {/* Luminous Portfolio Summary Card (Zero Wrapping, Zero Truncation) */}
            {(() => {
              const totalText = Store.formatMoney(portfolio.totalValueBase, state.meta.baseCurrency);
              const totalSizeCls = totalText.length >= 18 ? 'text-[22px]' : totalText.length >= 15 ? 'text-[25px]' : 'text-[28px]';
              return (
                <div className="relative rounded-[22px] bg-[#13141A] border border-white/[0.11] p-4 space-y-3 overflow-hidden shadow-lg">
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ background: 'radial-gradient(circle at 90% 8%, rgba(251,191,36,0.16) 0%, rgba(56,189,248,0.08) 45%, transparent 72%)' }}
                  />
                  <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-300/40 to-transparent pointer-events-none" />

                  <div className="relative space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-amber-200/90 whitespace-nowrap">
                        定存與投資總值 ({state.meta.baseCurrency})
                      </span>
                      <button
                        type="button"
                        onClick={() => openSyncSheet('IMPORT')}
                        className="px-3 py-1 rounded-full bg-white/[0.10] border border-white/15 text-[11.5px] font-semibold text-zinc-100 active:bg-white/20 transition shrink-0 whitespace-nowrap"
                      >
                        結單同步{snapList.length > 0 ? ` · ${snapList.length}` : ''}
                      </button>
                    </div>
                    <div className={`${totalSizeCls} font-bold text-white tabular-nums tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis`}>
                      {totalText}
                    </div>
                  </div>

                  {/* 4-Asset-Class Ratio Bar */}
                  {portfolio.totalValueBase > 0 && (
                    <div className="relative space-y-1.5">
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex gap-[1.5px]">
                        {portfolio.fdPct > 0 && <div className="h-full bg-amber-400" style={{ width: `${portfolio.fdPct}%` }} />}
                        {portfolio.tbillPct > 0 && <div className="h-full bg-sky-400" style={{ width: `${portfolio.tbillPct}%` }} />}
                        {portfolio.equityPct > 0 && <div className="h-full bg-emerald-400" style={{ width: `${portfolio.equityPct}%` }} />}
                        {portfolio.policyPct > 0 && <div className="h-full bg-violet-400" style={{ width: `${portfolio.policyPct}%` }} />}
                      </div>
                      <div className="flex items-center gap-3 flex-wrap text-[10.5px] text-zinc-400 tabular-nums">
                        {portfolio.fdBase > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            定期 {portfolio.fdPct}%
                          </span>
                        )}
                        {portfolio.tbillBase > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                            美債 {portfolio.tbillPct}%
                          </span>
                        )}
                        {portfolio.equityBase > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            股/ETF {portfolio.equityPct}%
                          </span>
                        )}
                        {portfolio.policyBase > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                            保單 {portfolio.policyPct}%
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="relative pt-2 border-t border-white/[0.06] space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500">總投入本金</div>
                        <div className="text-[13.5px] font-semibold text-zinc-200 tabular-nums mt-0.5 whitespace-nowrap">
                          {Store.formatMoney(portfolio.totalPrincipalBase, state.meta.baseCurrency)}
                        </div>
                      </div>
                      <div className="min-w-0 text-right">
                        <div className="text-[11px] text-zinc-500">帳面總盈虧</div>
                        <div className={`text-[13.5px] font-semibold tabular-nums mt-0.5 whitespace-nowrap ${
                          portfolio.combinedPnlBase >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {Store.formatMoney(portfolio.combinedPnlBase, state.meta.baseCurrency, { showPlus: true })}
                        </div>
                      </div>
                    </div>
                    {portfolio.expectedTermIntBase > 0 && (
                      <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/20 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                        <span className="text-zinc-400">預計定存／美債到期息</span>
                        <span className="font-bold text-amber-300 whitespace-nowrap">
                          {Store.formatMoney(portfolio.expectedTermIntBase, state.meta.baseCurrency, { showPlus: true })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Upcoming / Matured Term Reminders */}
            {portfolio.upcomingMaturities.length > 0 && (
              <div className="space-y-2">
                {portfolio.upcomingMaturities.map(({ inv, m }) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setFocusedInvId(inv.id)}
                    className={`w-full px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition active:opacity-85 ${
                      m.isMatured
                        ? 'bg-emerald-500/15 border-emerald-400/45'
                        : 'bg-amber-500/15 border-amber-400/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[12.5px] font-bold truncate ${m.isMatured ? 'text-emerald-200' : 'text-amber-200'}`}>
                        {m.isMatured ? `已到期 · ${inv.name}` : `即將到期 · ${inv.name}`}
                      </div>
                      <div className="text-[11px] text-zinc-300 tabular-nums mt-0.5">
                        {m.isMatured ? '點此結清本息或續存' : `${m.remainingDays} 天後 (${inv.maturityDate}) 到期 · 預計本息 ${Store.formatMoney(m.maturityTotal, inv.currency)}`}
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-xl text-[11.5px] font-bold shrink-0 whitespace-nowrap ${
                      m.isMatured ? 'bg-emerald-400 text-black' : 'bg-amber-400 text-black'
                    }`}>
                      處理 ›
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Due / Upcoming DCA Reminders */}
            {portfolio.dueDcaList.length > 0 && (
              <div className="space-y-2">
                {portfolio.dueDcaList.map(({ inv, dcaSt }) => (
                  <div
                    key={`dca_${inv.id}`}
                    className={`px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                      dcaSt.isDue
                        ? 'bg-sky-500/15 border-sky-400/40'
                        : 'bg-white/[0.04] border-white/[0.10]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold text-sky-200 truncate">
                        {dcaSt.isDue ? '定投待執行' : '即將定投'} · {inv.ticker || inv.name}
                      </div>
                      <div className="text-[11px] text-zinc-300 tabular-nums mt-0.5">
                        {dcaSt.freqLabel} · 計劃投入 {Store.formatMoney(inv.dca.amount, inv.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDcaExecute(inv)}
                      className="px-3 py-1.5 rounded-xl bg-sky-400 text-black text-[12px] font-bold active:scale-95 transition shrink-0 whitespace-nowrap"
                    >
                      執行定投
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Category Filter (All / Term / Equity / Insurance Policies) */}
            <SegmentedControl
              value={filterTab}
              onChange={setFilterTab}
              options={[
                { value: 'ALL', label: `全部 (${activeInvestments.length})` },
                { value: 'FD', label: `定期債 (${activeInvestments.filter((x) => x.type === 'FIXED_DEPOSIT' || x.type === 'TBILL').length})` },
                { value: 'INVEST', label: `股/ETF (${activeInvestments.filter((x) => x.type !== 'FIXED_DEPOSIT' && x.type !== 'TBILL' && x.type !== 'INSURANCE').length})` },
                { value: 'POLICY', label: `保單 (${activeInvestments.filter((x) => x.type === 'INSURANCE').length})` }
              ]}
            />

            {/* Active Holdings List (Collapsible Grouped Accordions in ALL Tab + High-Contrast Cards) */}
            {filteredActive.length === 0 ? (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 text-center text-[13px] text-zinc-500">
                此分類尚無持倉項目，點擊下方按鈕新增或匯入結單 JSON。
              </div>
            ) : (() => {
              const renderHoldingCard = (inv) => {
                const tMeta = getTypeMeta(inv.type);
                const theme = getThemeObj(tMeta.theme);
                const m = Store.getInvestmentMetrics(inv, state);
                const dcaSt = Store.getDcaStatus(inv);
                const bankName = getBankShortLabel(inv.linkedAccountId, inv.linkedBalanceId);
                const isForeign = inv.currency !== state.meta.baseCurrency;
                const baseEq = isForeign ? Store.convertToBase(m.marketValue, inv.currency, state) : null;
                const showTicker = inv.ticker && (!m.isInsurance || String(inv.ticker).toUpperCase() !== String(inv.policyNo || '').toUpperCase());
                const polKindLabel = m.isInsurance ? (Store.inferPolicyKind(inv) === 'SAVINGS' ? '儲蓄保單' : '投資相連') : tMeta.shortLabel;

                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setFocusedInvId(inv.id)}
                    data-card-surface="dark"
                    style={{ background: theme.bg }}
                    className="relative block w-full rounded-[20px] border border-white/20 p-3.5 text-left shadow-md overflow-hidden active:scale-[0.985] transition space-y-2.5"
                  >
                    <WealthCardAura theme={theme} />

                    <div className="relative flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-black/45 border border-white/25 text-white shrink-0 whitespace-nowrap">
                            {polKindLabel}
                          </span>
                          <span className="text-[15px] font-bold text-white truncate drop-shadow-sm">{inv.name}</span>
                          {showTicker && (
                            <span className="text-[11px] font-semibold text-white/80 shrink-0">{inv.ticker}</span>
                          )}
                          {dcaSt.enabled && (
                            <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold bg-black/45 border border-sky-200/50 text-sky-100 shrink-0">
                              定投
                            </span>
                          )}
                        </div>

                        <div className="text-[11.5px] text-white/90 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                          {bankName && <span className="font-medium">{bankName}</span>}
                          {m.isTerm ? (
                            <>
                              {bankName && <span className="opacity-60">·</span>}
                              <span>{m.impliedApr > 0 ? `年化 ${m.impliedApr}%` : inv.currency}</span>
                              {!inv.maturityDate && <span>到期日待核對</span>}
                              {inv.maturityDate && (
                                <>
                                  <span className="opacity-60">·</span>
                                  <span className={m.isMatured ? 'px-1.5 py-0.5 rounded bg-emerald-500/40 text-white font-bold' : 'font-medium'}>
                                    {m.isMatured ? '已到期' : `${m.remainingDays}天後到期`}
                                  </span>
                                </>
                              )}
                            </>
                          ) : m.isInsurance ? (
                            <>
                              {inv.insurer && <span>{inv.insurer}</span>}
                              {inv.policyNo && <><span className="opacity-60">·</span><span>{inv.policyNo}</span></>}
                              {m.fpdaBalance > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-black/35 text-emerald-200 font-semibold text-[10.5px]">
                                  FPDA {Store.formatMoney(m.fpdaBalance, inv.currency)}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              {bankName && <span className="opacity-60">·</span>}
                              {inv.shares ? <span>{inv.shares} 股</span> : <span>{inv.currency}</span>}
                              {inv.lastUpdated && (
                                <>
                                  <span className="opacity-60">·</span>
                                  <span>估值 {inv.lastUpdated.slice(5)}</span>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[16.5px] font-bold text-white tabular-nums whitespace-nowrap drop-shadow-sm">
                          {Store.formatMoney(m.marketValue, inv.currency)}
                        </div>
                        <div className="mt-1 flex justify-end">
                          {m.isFD ? (
                            <span className="px-2 py-0.5 rounded-lg bg-black/40 border border-white/15 text-[10.5px] text-amber-100 font-semibold tabular-nums whitespace-nowrap">
                              息 {Store.formatMoney(m.expectedInterest, inv.currency, { showPlus: true })}
                            </span>
                          ) : (
                            <span className={`px-2 py-0.5 rounded-lg bg-black/40 border border-white/15 text-[10.5px] font-bold tabular-nums whitespace-nowrap ${
                              m.pnl >= 0 ? 'text-emerald-200' : 'text-rose-200'
                            }`}>
                              {Store.formatMoney(m.pnl, inv.currency, { showPlus: true })} ({m.pnl >= 0 ? '+' : ''}{m.pnlPct}%)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {m.isTerm && inv.maturityDate ? (
                      <div className="relative space-y-1">
                        <div className="h-1.5 rounded-full bg-black/45 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all bg-white/90"
                            style={{ width: `${m.progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/90 tabular-nums">
                          {inv.startDate && <span className="whitespace-nowrap">{inv.startDate} 起 ({m.progressPct}%)</span>}
                          <span className="whitespace-nowrap truncate">
                            到期 {inv.maturityDate}{m.isTBill && !inv.faceValue ? ' · 面值待核對' : ' · 本息 ' + Store.formatMoney(m.maturityTotal, inv.currency)}
                          </span>
                        </div>
                      </div>
                    ) : m.isInsurance ? (
                      <div className="relative pt-2 border-t border-white/20 flex items-center justify-between gap-2 text-[11px] text-white/90 tabular-nums">
                        <span className="truncate">
                          {Math.abs(m.accountValue - m.surrenderValue) > 1
                            ? `退保參考 ${Store.formatMoney(m.surrenderValue, inv.currency)}`
                            : `本金 ${Store.formatMoney(m.principal, inv.currency)}`}
                        </span>
                        <span className="whitespace-nowrap shrink-0">
                          {m.cumulativeDividends > 0
                            ? `累計派息 ${Store.formatMoney(m.cumulativeDividends, inv.currency)}`
                            : (baseEq != null ? `≈ ${Store.formatMoney(baseEq, state.meta.baseCurrency)}` : `更新 ${inv.lastUpdated || '-'}`)}
                        </span>
                      </div>
                    ) : baseEq != null ? (
                      <div className="relative pt-2 border-t border-white/20 flex items-center justify-between text-[11px] text-white/90 tabular-nums">
                        <span>成本 {Store.formatMoney(m.principal, inv.currency)}</span>
                        <span>折合 ≈ {Store.formatMoney(baseEq, state.meta.baseCurrency)}</span>
                      </div>
                    ) : null}
                  </button>
                );
              };

              if (filterTab !== 'ALL') {
                return <div className="space-y-2.5">{filteredActive.map(renderHoldingCard)}</div>;
              }

              const groups = Store.INVESTMENT_TYPES.map((t) => {
                const items = filteredActive.filter((inv) => {
                  const norm = (inv.type === 'ETF' || inv.type === 'STOCK') ? 'STOCK_ETF' : inv.type;
                  return norm === t.id;
                });
                const sumBase = Store.round2(items.reduce((s, inv) => {
                  const m = Store.getInvestmentMetrics(inv, state);
                  return s + Store.convertToBase(m.marketValue, inv.currency, state);
                }, 0));
                return { type: t, items, sumBase };
              }).filter((g) => g.items.length > 0);

              const anyOpen = groups.some((g) => Boolean(openGroups[g.type.id]));

              return (
                <div className="space-y-2.5">
                  {groups.length > 1 && (
                    <div className="flex items-center justify-between px-1 text-[11.5px]">
                      <span className="text-zinc-500">按資產類別摺疊顯示（點擊展開）</span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextState = {};
                          groups.forEach((g) => { nextState[g.type.id] = !anyOpen; });
                          setOpenGroups((prev) => Object.assign({}, prev, nextState));
                        }}
                        className="text-sky-300 font-semibold"
                      >
                        {anyOpen ? '全部收合' : '全部展開'}
                      </button>
                    </div>
                  )}

                  {groups.map((g) => {
                    const isOpen = Boolean(openGroups[g.type.id]);
                    return (
                      <div key={g.type.id} className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setOpenGroups((prev) => Object.assign({}, prev, { [g.type.id]: !isOpen }))}
                          className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left active:bg-white/[0.04]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: g.type.color }} />
                            <span className="text-[14px] font-bold text-white truncate">{g.type.label}</span>
                            <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[10.5px] font-semibold text-zinc-300 tabular-nums shrink-0">
                              {g.items.length} 筆
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[13.5px] font-bold text-white tabular-nums whitespace-nowrap">
                              {Store.formatMoney(g.sumBase, state.meta.baseCurrency)}
                            </span>
                            <Icon name="chevronDown" size={14} className={`text-zinc-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </div>
                        </button>
                        {isOpen && (
                          <div className="px-3 pb-3 pt-1 border-t border-white/[0.06] space-y-2.5">
                            {g.items.map(renderHoldingCard)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Add New Holding Button */}
            <button
              type="button"
              onClick={() => openAddSheet()}
              className="w-full py-3.5 rounded-2xl border border-dashed border-white/20 bg-white/[0.02] text-[13.5px] font-medium text-zinc-300 flex items-center justify-center gap-1.5 active:bg-white/[0.06]"
            >
              <Icon name="plus" size={16} /> 新增定存 / 投資項目
            </button>

            {/* Collapsible Closed / Matured Archive (Hideable Without Affecting Stats) */}
            {closedInvestments.length > 0 && (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setClosedExpanded((p) => !p)}
                  className="w-full px-4 py-3 flex items-center justify-between text-[12.5px] text-zinc-400 active:bg-white/[0.04]"
                >
                  <span>
                    已結清紀錄 ({visibleClosedInvestments.length})
                    {hiddenClosedInvestments.length > 0 && (
                      <span className="text-zinc-500 ml-1">· 已隱藏 {hiddenClosedInvestments.length}</span>
                    )}
                  </span>
                  <Icon name="chevronDown" size={14} className={`transition-transform ${closedExpanded ? 'rotate-180' : ''}`} />
                </button>
                {closedExpanded && (
                  <div className="border-t border-white/[0.06]">
                    {visibleClosedInvestments.length === 0 ? (
                      <div className="px-4 py-4 text-[12px] text-zinc-500 text-center">
                        目前所有已結清項目皆已封存隱藏。
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {visibleClosedInvestments.map((inv) => {
                          const tMeta = getTypeMeta(inv.type);
                          return (
                            <div key={inv.id} className="px-4 py-3 flex items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="text-[13.5px] font-semibold text-zinc-300 truncate">{inv.name}</div>
                                <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                                  {tMeta.shortLabel}
                                  {inv.closeReason === 'MATURED' ? ' (滿期)' : inv.closeReason === 'SURRENDER' ? ' (退保)' : inv.closeReason === 'STOPPED' ? ' (停保)' : ''}
                                  {' · 結清於 '}{inv.closedDate || inv.lastUpdated}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className={`text-[12.5px] font-semibold tabular-nums mr-1 ${(inv.realizedPnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {Store.formatMoney(inv.realizedPnl || 0, inv.currency, { showPlus: true })}
                                </span>
                                {inv.type === 'INSURANCE' && (
                                  <button
                                    type="button"
                                    title="恢復生效"
                                    onClick={() => {
                                      if (window.confirm(`確定將保單「${inv.name}」恢復為生效中？（不會自動扣回已退銀行款項）`)) {
                                        Store.reopenPolicy(inv.id);
                                        showToast(`已恢復保單「${inv.name}」`);
                                      }
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white/[0.08] text-[10.5px] font-semibold text-sky-300"
                                  >
                                    恢復
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="隱藏"
                                  onClick={() => {
                                    Store.setInvestmentArchiveHidden(inv.id, true);
                                    showToast(`已隱藏「${inv.name}」`);
                                  }}
                                  className="p-1.5 rounded-lg bg-white/[0.06] text-zinc-300 active:bg-white/15"
                                >
                                  <Icon name="eyeOff" size={13} />
                                </button>
                                <button
                                  type="button"
                                  title="刪除"
                                  onClick={() => openDeleteDialog(inv)}
                                  className="p-1.5 rounded-lg bg-white/[0.06] text-zinc-500 active:text-rose-400"
                                >
                                  <Icon name="trash" size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {hiddenClosedInvestments.length > 0 && (
                      <div className="border-t border-white/[0.06] bg-black/30">
                        <button
                          type="button"
                          onClick={() => setShowHiddenClosed((p) => !p)}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-[11.5px] text-zinc-500 active:text-zinc-300"
                        >
                          <span>{showHiddenClosed ? '收起已封存隱藏項目' : `查看已隱藏項目 (${hiddenClosedInvestments.length} · 均保留於報表統計)`}</span>
                          <Icon name="chevronDown" size={12} className={`transition-transform ${showHiddenClosed ? 'rotate-180' : ''}`} />
                        </button>
                        {showHiddenClosed && (
                          <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
                            {hiddenClosedInvestments.map((inv) => {
                              const tMeta = getTypeMeta(inv.type);
                              return (
                                <div key={inv.id} className="px-4 py-2.5 flex items-center justify-between gap-2 opacity-75">
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-medium text-zinc-400 truncate">{inv.name}</div>
                                    <div className="text-[10.5px] text-zinc-600 tabular-nums">
                                      {tMeta.shortLabel} · {inv.closedDate || inv.lastUpdated} · {Store.formatMoney(inv.realizedPnl || 0, inv.currency, { showPlus: true })}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        Store.setInvestmentArchiveHidden(inv.id, false);
                                        showToast(`已恢復顯示「${inv.name}」`);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-white/[0.08] text-[11px] text-zinc-200"
                                    >
                                      恢復
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openDeleteDialog(inv)}
                                      className="p-1.5 rounded-lg bg-white/[0.05] text-zinc-500"
                                    >
                                      <Icon name="trash" size={12} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= MODE B: FOCUSED HOLDING DETAIL ================= */}
        {focusedInv && (() => {
          const tMeta = getTypeMeta(focusedInv.type);
          const theme = getThemeObj(tMeta.theme);
          const m = Store.getInvestmentMetrics(focusedInv);
          const dcaSt = Store.getDcaStatus(focusedInv);
          const bankName = getBankShortLabel(focusedInv.linkedAccountId, focusedInv.linkedBalanceId);
          const isForeign = focusedInv.currency !== state.meta.baseCurrency;
          const baseEq = isForeign ? Store.convertToBase(m.marketValue, focusedInv.currency, state) : null;
          const avgCost = focusedInv.shares && focusedInv.shares > 0 ? Store.round2(m.principal / focusedInv.shares) : null;
          const unitPrice = focusedInv.shares && focusedInv.shares > 0 ? Store.round2(m.marketValue / focusedInv.shares) : null;

          return (
            <div className="space-y-4" {...invDetailSwipeHandlers}>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setFocusedInvId(null)}
                  className="inline-flex items-center gap-1 text-[13.5px] text-zinc-400 active:text-white"
                >
                  <Icon name="chevronLeft" size={16} /> 全部定存與投資
                </button>
                <button
                  type="button"
                  onClick={() => {
                    syncEditDraft(focusedInv);
                    setFlipped((p) => !p);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#1C1C22] border border-white/10 text-[12px] font-medium text-zinc-200 active:bg-white/15"
                >
                  {flipped ? '返回' : '編輯設定'}
                </button>
              </div>

              {!flipped ? (
                <div
                  className="rounded-[22px] p-4 border border-white/20 shadow-[0_18px_40px_rgba(0,0,0,0.65)] relative overflow-hidden space-y-3"
                  data-card-surface="dark"
                  style={{ background: theme.bg }}
                >
                  <WealthCardAura theme={theme} />

                  <div className="relative flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-black/35 border border-white/15 shrink-0"
                          style={{ color: tMeta.color }}
                        >
                          {tMeta.label}
                        </span>
                        {focusedInv.ticker && (
                          <span className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-white/15 text-white shrink-0">
                            {focusedInv.ticker}
                          </span>
                        )}
                      </div>
                      <div className="text-[20px] font-bold text-white mt-1.5 leading-snug break-words">
                        {focusedInv.name}
                      </div>
                      {bankName && (
                        <div className="text-[11.5px] text-white/75 mt-0.5">
                          關聯戶口：{bankName}
                        </div>
                      )}
                    </div>

                    {m.isTerm && focusedInv.maturityDate && (
                      <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold whitespace-nowrap shrink-0 tabular-nums ${
                        m.isMatured
                          ? 'bg-emerald-400/25 border-emerald-300/60 text-emerald-100'
                          : 'bg-black/35 border-white/15 text-amber-200'
                      }`}>
                        {m.isMatured ? '已到期' : `${m.remainingDays} 天後到期`}
                      </span>
                    )}
                  </div>

                  <div className="relative flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11.5px] text-white/70 mb-0.5">
                        {m.isFD
                          ? `定期本金 (${focusedInv.currency})`
                          : m.isInsurance
                          ? `${m.valuationMode === 'SURRENDER' ? '退保值＋FPDA' : '保單帳面＋FPDA'} (${focusedInv.currency})`
                          : `最新市值 (${focusedInv.currency})`}
                        {baseEq != null && (
                          <span className="ml-1.5 text-white/80 tabular-nums">≈ {Store.formatMoney(baseEq, state.meta.baseCurrency)}</span>
                        )}
                      </div>
                      <div className="text-[28px] font-bold text-white tabular-nums tracking-tight leading-tight whitespace-nowrap overflow-hidden text-ellipsis">
                        {Store.formatMoney(m.marketValue, focusedInv.currency)}
                      </div>
                    </div>

                    {m.isTerm && (
                      <div className="text-right shrink-0 pb-0.5">
                        <div className="text-[10.5px] text-white/60">{m.isTBill ? '到期面值' : '預計本息'}</div>
                        <div className="text-[14.5px] font-bold text-amber-200 tabular-nums whitespace-nowrap">
                          {Store.formatMoney(m.maturityTotal, focusedInv.currency)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="relative grid grid-cols-2 gap-2">
                    {m.isTerm ? (
                      <>
                        <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                          <div className="text-[10.5px] text-white/65">{m.isTBill ? '買入成本 / 年化' : '年利率 (APR)'}</div>
                          <div className="text-[15px] font-bold text-white tabular-nums mt-0.5">
                            {m.isTBill
                              ? `${Store.formatMoney(m.principal, focusedInv.currency)} · ${m.impliedApr}%`
                              : `${m.impliedApr || 0}%`}
                          </div>
                        </div>
                        <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                          <div className="text-[10.5px] text-white/65">預計到期收益</div>
                          <div className="text-[15px] font-bold text-emerald-300 tabular-nums mt-0.5">
                            {Store.formatMoney(m.expectedInterest, focusedInv.currency, { showPlus: true })}
                          </div>
                        </div>
                      </>
                    ) : (
                      m.isInsurance ? (
                        <>
                          <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                            <div className="text-[10.5px] text-white/65">累計投入本金</div>
                            <div className="text-[14.5px] font-bold text-white tabular-nums mt-0.5">
                              {Store.formatMoney(m.principal, focusedInv.currency)}
                            </div>
                          </div>
                          <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                            <div className="text-[10.5px] text-white/80 whitespace-nowrap">總回報（含累計派息）</div>
                            <div className={`text-[14px] font-bold tabular-nums mt-0.5 whitespace-nowrap ${m.pnl >= 0 ? 'text-emerald-200' : 'text-rose-200'}`}>
                              {Store.formatMoney(m.pnl, focusedInv.currency, { showPlus: true })}
                            </div>
                            <div className={`text-[10.5px] font-semibold tabular-nums ${m.pnl >= 0 ? 'text-emerald-200/90' : 'text-rose-200/90'}`}>
                              ({m.pnl >= 0 ? '+' : ''}{m.pnlPct}%)
                            </div>
                          </div>
                          <div className="px-3 py-2 rounded-2xl bg-black/25 border border-white/10">
                            <div className="text-[10px] text-white/65">帳面 / 退保參考值</div>
                            <div className="text-[12.5px] font-semibold text-white tabular-nums mt-0.5">
                              {Store.formatMoney(m.accountValue, focusedInv.currency)}
                              {Math.abs(m.accountValue - m.surrenderValue) > 1 && (
                                <span className="text-amber-200/90 text-[11px] block">退保 {Store.formatMoney(m.surrenderValue, focusedInv.currency)}</span>
                              )}
                            </div>
                          </div>
                          <div className="px-3 py-2 rounded-2xl bg-black/25 border border-white/10">
                            <div className="text-[10px] text-white/65">現有 FPDA / 累計總派息</div>
                            <div className="text-[12.5px] font-semibold text-emerald-200 tabular-nums mt-0.5">
                              {Store.formatMoney(m.fpdaBalance, focusedInv.currency)}
                              <span className="text-white/75 text-[11px] block">
                                累計息 {Store.formatMoney(m.cumulativeDividends, focusedInv.currency)}
                                {m.cumulativeRedeemed > 0 ? `（已提 ${Store.formatMoney(m.cumulativeRedeemed, focusedInv.currency)}）` : ''}
                              </span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                            <div className="text-[10.5px] text-white/65">投入成本</div>
                            <div className="text-[15px] font-bold text-white tabular-nums mt-0.5">
                              {Store.formatMoney(m.principal, focusedInv.currency)}
                            </div>
                          </div>
                          <div className="px-3 py-2.5 rounded-2xl bg-black/30 border border-white/10">
                            <div className="text-[10.5px] text-white/65">未實現損益</div>
                            <div className={`text-[15px] font-bold tabular-nums mt-0.5 ${m.pnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                              {Store.formatMoney(m.pnl, focusedInv.currency, { showPlus: true })} ({m.pnl >= 0 ? '+' : ''}{m.pnlPct}%)
                            </div>
                          </div>
                        </>
                      )
                    )}
                  </div>

                  {m.isTerm && focusedInv.maturityDate && (
                    <div className="relative space-y-1">
                      <div className="h-1.5 rounded-full bg-black/40 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${m.progressPct}%`, background: tMeta.color }} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-white/75 tabular-nums">
                        <span>起息 {focusedInv.startDate || '待核對'}</span>
                        <span>到期 {focusedInv.maturityDate}{focusedInv.startDate && ' (' + m.progressPct + '%)'}</span>
                      </div>
                    </div>
                  )}

                  {!m.isTerm && (avgCost != null || focusedInv.lastUpdated) && (
                    <div className="relative flex items-center justify-between text-[11px] text-white/85 tabular-nums gap-2">
                      <span className="truncate">
                        {m.isInsurance
                          ? `${Store.inferPolicyKind(focusedInv) === 'SAVINGS' ? '傳統儲蓄保單' : '投資相連保單'}${focusedInv.startDate ? ` · 起保 ${focusedInv.startDate}` : ''}`
                          : (focusedInv.shares ? `${focusedInv.shares} 股 · 均價 ${Store.formatMoney(avgCost, focusedInv.currency)} · 現價 ${Store.formatMoney(unitPrice, focusedInv.currency)}` : '未記錄股數')}
                      </span>
                      <span className="shrink-0">結單 {focusedInv.lastUpdated}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Card Back: Edit Settings + Safe Delete Trigger */
                <div className="rounded-[24px] p-4 bg-[#191920] border border-white/15 shadow-2xl space-y-3.5">
                  <div className="text-[15px] font-semibold text-white">編輯項目設定</div>

                  <div className="grid grid-cols-12 gap-2.5">
                    <div className="col-span-8">
                      <label className="text-[11px] text-zinc-400 block mb-1">項目名稱</label>
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={(e) => setEditDraft((p) => Object.assign({}, p, { name: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="text-[11px] text-zinc-400 block mb-1">代號</label>
                      <input
                        type="text"
                        placeholder="VOO"
                        value={editDraft.ticker}
                        onChange={(e) => setEditDraft((p) => Object.assign({}, p, { ticker: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white uppercase outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-zinc-400 block mb-1">類型</label>
                      <select
                        value={editDraft.type}
                        onChange={(e) => setEditDraft((p) => Object.assign({}, p, { type: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                      >
                        {Store.INVESTMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400 block mb-1">幣種</label>
                      <select
                        value={editDraft.currency}
                        onChange={(e) => setEditDraft((p) => Object.assign({}, p, { currency: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                      >
                        {Store.CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">關聯銀行 / 券商戶口</label>
                    <select
                      value={editDraft.linkedKey}
                      onChange={(e) => setEditDraft((p) => Object.assign({}, p, { linkedKey: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                    >
                      <option value="">不綁定戶口</option>
                      {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-zinc-400 block mb-1">投入本金</label>
                      <NumericInput
                        size="sm"
                        value={editDraft.principal}
                        currency={editDraft.currency}
                        label="修改投入本金"
                        onChange={(val) => setEditDraft((p) => Object.assign({}, p, { principal: val }))}
                      />
                    </div>
                    {editDraft.type === 'FIXED_DEPOSIT' ? (
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">年利率 (%)</label>
                        <NumericInput
                          size="sm"
                          value={editDraft.apr}
                          label="修改年利率 (%)"
                          onChange={(val) => setEditDraft((p) => Object.assign({}, p, { apr: val }))}
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">最新市值</label>
                        <NumericInput
                          size="sm"
                          value={editDraft.currentValue}
                          currency={editDraft.currency}
                          label="修改最新市值"
                          onChange={(val) => setEditDraft((p) => Object.assign({}, p, { currentValue: val }))}
                        />
                      </div>
                    )}
                  </div>

                  {editDraft.type === 'TBILL' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">到期面值</label>
                        <NumericInput
                          size="sm"
                          value={editDraft.faceValue}
                          currency={editDraft.currency}
                          label="設定到期面值"
                          onChange={(val) => setEditDraft((p) => Object.assign({}, p, { faceValue: val }))}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-zinc-400 block mb-1">參考年化 (%)</label>
                        <NumericInput
                          size="sm"
                          value={editDraft.apr}
                          label="參考年化 (%)"
                          onChange={(val) => setEditDraft((p) => Object.assign({}, p, { apr: val }))}
                        />
                      </div>
                    </div>
                  )}

                  {editDraft.type === 'STOCK_ETF' && (
                    <div>
                      <label className="text-[11px] text-zinc-400 block mb-1">持有股數</label>
                      <NumericInput
                        size="sm"
                        value={editDraft.shares}
                        label="修改持有股數"
                        onChange={(val) => setEditDraft((p) => Object.assign({}, p, { shares: val }))}
                      />
                    </div>
                  )}

                  {(editDraft.type === 'FIXED_DEPOSIT' || editDraft.type === 'TBILL') && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="min-w-0">
                        <label className="text-[11px] text-zinc-400 block mb-1">起息日</label>
                        <div className="relative h-[42px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between overflow-hidden">
                          <span className="text-[13px] font-semibold text-white tabular-nums truncate">{formatDisplayDate(editDraft.startDate)}</span>
                          <input
                            type="date"
                            value={editDraft.startDate || ''}
                            onChange={(e) => setEditDraft((p) => Object.assign({}, p, { startDate: e.target.value }))}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <label className="text-[11px] text-zinc-400 block mb-1">到期日</label>
                        <div className="relative h-[42px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between overflow-hidden">
                          <span className="text-[13px] font-semibold text-white tabular-nums truncate">{formatDisplayDate(editDraft.maturityDate)}</span>
                          <input
                            type="date"
                            value={editDraft.maturityDate || ''}
                            onChange={(e) => setEditDraft((p) => Object.assign({}, p, { maturityDate: e.target.value }))}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {editDraft.type === 'INSURANCE' && (
                    <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-400/25 space-y-2.5">
                      <div className="text-[11.5px] font-semibold text-violet-200">保單進階參數</div>
                      <label className="flex items-center gap-2 text-[12px]">
                        <input type="checkbox" checked={editDraft.premiumAddsValue !== false}
                          onChange={e => setEditDraft(p => ({ ...p, premiumAddsValue: e.target.checked }))} />
                        主約供款同步增加保單估值
                      </label>
                      <div>
                        <label className="text-[10.5px] text-zinc-400 block mb-1">保單屬性分類（用於報表分開統計）</label>
                        <select
                          value={editDraft.policyKind || 'ILAS'}
                          onChange={(e) => setEditDraft((p) => Object.assign({}, p, { policyKind: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                        >
                          <option value="ILAS">投資相連保單（如 AIA 您想、宏利傲峰）</option>
                          <option value="SAVINGS">傳統儲蓄保單（如 AIA 愛無憂5）</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">保險公司</label>
                          <input
                            type="text"
                            placeholder="AIA / Manulife"
                            value={editDraft.insurer}
                            onChange={(e) => setEditDraft((p) => Object.assign({}, p, { insurer: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">保單號碼</label>
                          <input
                            type="text"
                            placeholder="DEMO-POLICY-A"
                            value={editDraft.policyNo}
                            onChange={(e) => setEditDraft((p) => Object.assign({}, p, { policyNo: e.target.value.toUpperCase() }))}
                            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white uppercase outline-none"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">退保參考價值</label>
                          <NumericInput
                            size="sm"
                            value={editDraft.surrenderValue}
                            currency={editDraft.currency}
                            label="修改退保參考價值"
                            onChange={(val) => setEditDraft((p) => Object.assign({}, p, { surrenderValue: val }))}
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">現有 FPDA 結餘</label>
                          <NumericInput
                            size="sm"
                            value={editDraft.fpdaBalance}
                            currency={editDraft.currency}
                            label="修改現有 FPDA 儲備金"
                            onChange={(val) => setEditDraft((p) => Object.assign({}, p, { fpdaBalance: val }))}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">歷史累計總派息</label>
                          <NumericInput
                            size="sm"
                            value={editDraft.cumulativeDividends}
                            currency={editDraft.currency}
                            label="修改歷史累計總派息"
                            onChange={(val) => setEditDraft((p) => Object.assign({}, p, { cumulativeDividends: val }))}
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] text-zinc-400 block mb-1">累計內扣費用</label>
                          <NumericInput
                            size="sm"
                            value={editDraft.cumulativeCharges}
                            currency={editDraft.currency}
                            label="修改累計保單內扣費用"
                            onChange={(val) => setEditDraft((p) => Object.assign({}, p, { cumulativeCharges: val }))}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">備註</label>
                    <input
                      type="text"
                      value={editDraft.note}
                      onChange={(e) => setEditDraft((p) => Object.assign({}, p, { note: e.target.value }))}
                      placeholder="備註"
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    />
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/[0.06] text-[11px] text-zinc-400 flex items-center justify-between gap-2 tabular-nums">
                    <span>{focusedInv.entryMode === 'NEW_OPEN' ? '活期扣款開立' : '既有項目登記'}</span>
                    <span>更新 {focusedInv.lastUpdated || '-'}</span>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={handleSaveEdit} className="flex-1 py-3 rounded-xl bg-white text-black text-[13.5px] font-bold">
                      儲存設定
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteDialog(focusedInv)}
                      className="px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[13.5px] font-medium"
                    >
                      刪除
                    </button>
                  </div>
                </div>
              )}

              {/* Elevated Action Tray */}
              <div
                className="rounded-[22px] bg-[#17171D] border border-white/[0.12] shadow-[0_10px_28px_rgba(0,0,0,0.45)] overflow-hidden"
                style={{ borderTop: `2px solid ${tMeta.color}88` }}
              >
                <div className="p-4 space-y-3.5">
                  {m.isTerm ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => openSettleSheet(focusedInv)}
                        className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[14.5px] font-bold active:scale-[0.99] transition"
                      >
                        {m.isFD ? '到期結清 / 續存操作' : '到期贖回 / 續買處理'}
                      </button>
                      {m.isTBill && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openValSheet(focusedInv)}
                            className="py-2.5 rounded-xl bg-white/[0.08] text-white text-[13px] font-semibold active:bg-white/15"
                          >
                            更新市值
                          </button>
                          <button
                            type="button"
                            onClick={() => openCashEvent(focusedInv, 'DIVIDEND')}
                            className="py-2.5 rounded-xl bg-white/[0.08] text-emerald-300 text-[13px] font-semibold active:bg-white/15"
                          >
                            登記派息
                          </button>
                        </div>
                      )}
                    </div>
                  ) : m.isInsurance ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openPolicyPaySheet(focusedInv)}
                          className="py-3 rounded-2xl bg-emerald-400 text-black text-[13.5px] font-bold active:scale-[0.99] transition"
                        >
                          繳付保費 / 拆單
                        </button>
                        <button
                          type="button"
                          onClick={() => openPolicyFpdaSheet(focusedInv, Number(focusedInv.fpdaBalance || 0) > 0 ? 'REDEEM' : 'DIVIDEND')}
                          className="py-3 rounded-2xl bg-violet-500/20 border border-violet-400/35 text-violet-200 text-[13.5px] font-bold active:bg-violet-500/30 transition"
                        >
                          FPDA 抵扣 / 派息
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openValSheet(focusedInv)}
                          className="py-2.5 rounded-xl bg-white/[0.08] text-white text-[12.5px] font-semibold active:bg-white/15"
                        >
                          手動更新帳面值
                        </button>
                        <button
                          type="button"
                          onClick={() => openPolicyCloseSheet(focusedInv)}
                          className="py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[12.5px] font-semibold active:bg-amber-500/25"
                        >
                          完結 / 停止保單
                        </button>
                      </div>

                      {m.cumulativeCharges > 0 && (
                        <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/[0.06] flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                          <span className="text-zinc-400 truncate">累計內扣費用（保費費＋COI＋月費）</span>
                          <span className="text-amber-300 font-semibold whitespace-nowrap shrink-0">{Store.formatMoney(m.cumulativeCharges, focusedInv.currency)}</span>
                        </div>
                      )}

                      {/* Collapsible Underlying Fund Holdings */}
                      {Array.isArray(focusedInv.subHoldings) && focusedInv.subHoldings.length > 0 && (
                        <div className="rounded-2xl bg-[#111116] border border-white/[0.08] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setSubHoldingsOpen((p) => !p)}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between text-left active:bg-white/[0.04]"
                          >
                            <span className="text-[12.5px] font-semibold text-white">
                              底層基金持倉明細 ({focusedInv.subHoldings.length} 隻)
                            </span>
                            <Icon name="chevronDown" size={14} className={`text-zinc-400 transition-transform ${subHoldingsOpen ? 'rotate-180' : ''}`} />
                          </button>
                          {subHoldingsOpen && (
                            <div className="border-t border-white/[0.06] divide-y divide-white/[0.05]">
                              {focusedInv.subHoldings.map((sh, i) => (
                                <div key={`${sh.code}_${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      {sh.code && <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold text-violet-200 shrink-0">{sh.code}</span>}
                                      <span className="text-zinc-200 font-medium truncate">{sh.name}</span>
                                    </div>
                                    <div className="text-[10.5px] text-zinc-500 mt-0.5">
                                      {sh.group ? `${sh.group} · ` : ''}
                                      {sh.units != null ? `${sh.units} 單位` : ''}
                                      {sh.weightPct != null ? ` · 佔 ${sh.weightPct}%` : ''}
                                    </div>
                                  </div>
                                  <span className="font-semibold text-white shrink-0 whitespace-nowrap">
                                    {Store.formatMoney(sh.value, sh.currency || focusedInv.currency)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => openValSheet(focusedInv)}
                        className="w-full py-3.5 rounded-2xl bg-white text-black text-[14.5px] font-bold active:scale-[0.99] transition"
                      >
                        更新最新市值
                      </button>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => openCashEvent(focusedInv, 'TOPUP')}
                          className="py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[12.5px] font-semibold active:bg-emerald-500/25"
                        >
                          追加買入
                        </button>
                        <button
                          type="button"
                          onClick={() => openCashEvent(focusedInv, 'DIVIDEND')}
                          className="py-2.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[12.5px] font-semibold active:bg-sky-500/25"
                        >
                          股息入帳
                        </button>
                        <button
                          type="button"
                          onClick={() => openCashEvent(focusedInv, 'SELL')}
                          className="py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[12.5px] font-semibold active:bg-amber-500/25"
                        >
                          賣出回款
                        </button>
                      </div>

                      {/* DCA (定投計劃) Card */}
                      <div className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        dcaSt.enabled
                          ? 'bg-sky-500/10 border-sky-400/30'
                          : 'bg-[#111116] border-white/[0.08]'
                      }`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-white flex items-center gap-1.5">
                              <span>定投計劃 (DCA)</span>
                              {dcaSt.enabled && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-200 text-[10px] font-bold">
                                  啟用中
                                </span>
                              )}
                            </div>
                            <div className="text-[11.5px] text-zinc-400 mt-0.5 tabular-nums">
                              {dcaSt.enabled
                                ? `${dcaSt.freqLabel} · 每期 ${Store.formatMoney(focusedInv.dca.amount, focusedInv.currency)} · 下期 ${dcaSt.nextDueDate}`
                                : '尚未設定定期定額買入計劃'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openDcaConfig(focusedInv)}
                            className="px-3 py-1.5 rounded-xl bg-white/[0.08] text-zinc-200 text-[12px] font-semibold active:bg-white/15 shrink-0"
                          >
                            {dcaSt.enabled ? '修改' : '設定定投'}
                          </button>
                        </div>

                        {dcaSt.enabled && (
                          <button
                            type="button"
                            onClick={() => openDcaExecute(focusedInv)}
                            className="w-full py-2.5 rounded-xl bg-sky-400 text-black text-[13px] font-bold active:scale-[0.99] transition"
                          >
                            一鍵執行本期定投（{Store.formatMoney(focusedInv.dca.amount, focusedInv.currency)}）
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Compact Cumulative Stats (Only Shown When Present — Keeps Front Single-Screen) */}
                  {((focusedInv.cumulativeDividends || 0) > 0 || (focusedInv.realizedPnl || 0) !== 0 || (focusedInv.cumulativeFees || 0) > 0 || focusedInv.note) && (
                    <div className="rounded-2xl bg-[#111116] border border-white/[0.08] px-3.5 py-2.5 space-y-1.5 text-[12px]">
                      {(focusedInv.cumulativeDividends || 0) > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">累計已收息 / 股息</span>
                          <span className="text-emerald-300 font-semibold tabular-nums">
                            {Store.formatMoney(focusedInv.cumulativeDividends, focusedInv.currency, { showPlus: true })}
                          </span>
                        </div>
                      )}
                      {(focusedInv.realizedPnl || 0) !== 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">累計已實現收益</span>
                          <span className={`font-semibold tabular-nums ${focusedInv.realizedPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {Store.formatMoney(focusedInv.realizedPnl, focusedInv.currency, { showPlus: true })}
                          </span>
                        </div>
                      )}
                      {(focusedInv.cumulativeFees || 0) > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">累計手續費 / 稅費</span>
                          <span className="text-zinc-300 tabular-nums">
                            -{Store.formatMoney(focusedInv.cumulativeFees, focusedInv.currency)}
                          </span>
                        </div>
                      )}
                      {focusedInv.note && (
                        <div className="pt-1 border-t border-white/[0.06] text-zinc-400 text-[11.5px] leading-relaxed break-words">
                          {focusedInv.note}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= SHEET 1: ADD NEW INVESTMENT (HARD GUARD + EXISTING MODE) ================= */}
        <BottomSheet
          open={addOpen}
          title="新增定存 / 投資項目"
          onClose={() => setAddOpen(false)}
          footer={
            <button
              type="button"
              disabled={entryMode === 'NEW_OPEN' && !addBalanceCheck.ok}
              onClick={handleCreateInvestment}
              className={`w-full py-3.5 rounded-2xl text-[15px] font-bold transition active:scale-[0.99] ${
                entryMode === 'NEW_OPEN' && !addBalanceCheck.ok
                  ? 'bg-white/10 text-zinc-500 cursor-not-allowed'
                  : 'bg-white text-black'
              }`}
            >
              {entryMode === 'NEW_OPEN'
                ? (addBalanceCheck.ok ? '確認開立項目' : '帳戶餘額不足，無法扣款開立')
                : '確認補錄持倉'}
            </button>
          }
        >
          <div className="space-y-3.5">
            {/* Top Mode Switcher: NEW_OPEN (Hard Balance Check) vs EXISTING (Onboarding Existing Holdings) */}
            <div className="space-y-1.5">
              <SegmentedControl
                value={entryMode}
                onChange={setEntryMode}
                options={[
                  { value: 'NEW_OPEN', label: '新開立（扣款）' },
                  { value: 'EXISTING', label: '補錄既有持倉' }
                ]}
              />
              <div className="text-[11px] text-zinc-400 px-1">
                {entryMode === 'NEW_OPEN'
                  ? '從選定銀行／券商戶扣除對應資金。'
                  : '登記已持有的定期存款或股票，不會扣除活期餘額。'}
              </div>
            </div>

            {/* 3 Merged Asset Types */}
            <div className="grid grid-cols-3 gap-2">
              {Store.INVESTMENT_TYPES.map((t) => {
                const active = newInv.type === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      const nextCur = (t.id === 'STOCK_ETF' || t.id === 'TBILL') ? 'USD' : state.meta.baseCurrency;
                      setNewInv((p) => Object.assign({}, p, {
                        type: t.id,
                        currency: nextCur,
                        linkedKey: findBestBankKey(t.id, nextCur),
                        apr: t.id === 'FIXED_DEPOSIT' ? 3.5 : (t.id === 'TBILL' ? 4.3 : 0)
                      }));
                    }}
                    className={`py-2.5 rounded-xl text-[12.5px] font-semibold border transition ${
                      active ? 'bg-white text-black border-white' : 'bg-black/45 text-zinc-300 border-white/10'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className={newInv.type === 'FIXED_DEPOSIT' ? 'col-span-12' : 'col-span-8'}>
                <label className="text-[12px] text-zinc-400 block mb-1">項目名稱</label>
                <input
                  type="text"
                  placeholder={newInv.type === 'FIXED_DEPOSIT' ? '例如：6個月高息定期' : newInv.type === 'TBILL' ? '例如：6個月美國國債' : '例如：VANGUARD S&P 500 ETF'}
                  value={newInv.name}
                  onChange={(e) => setNewInv((p) => Object.assign({}, p, { name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                />
              </div>
              {newInv.type !== 'FIXED_DEPOSIT' && (
                <div className="col-span-4">
                  <label className="text-[12px] text-zinc-400 block mb-1">代號</label>
                  <input
                    type="text"
                    placeholder={newInv.type === 'TBILL' ? 'T-Bill' : 'VOO'}
                    value={newInv.ticker}
                    onChange={(e) => setNewInv((p) => Object.assign({}, p, { ticker: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white uppercase outline-none"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[12px] text-zinc-400 block mb-1">計價幣種</label>
                <select
                  value={newInv.currency}
                  onChange={(e) => {
                    const c = e.target.value;
                    setNewInv((p) => Object.assign({}, p, { currency: c, linkedKey: findBestBankKey(p.type, c) }));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                >
                  {Store.CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[12px] text-zinc-400 block mb-1">
                  {newInv.type === 'FIXED_DEPOSIT' ? '存入本金' : (entryMode === 'NEW_OPEN' ? '成交金額' : '投入成本')}
                </label>
                <NumericInput
                  size="sm"
                  value={newInv.principal}
                  currency={newInv.currency}
                  label="輸入投入本金"
                  quickAdds={[5000, 10000, 50000]}
                  onChange={(val) => setNewInv((p) => Object.assign({}, p, {
                    principal: val,
                    currentValue: p.type === 'FIXED_DEPOSIT' || p.currentValue === p.principal ? val : p.currentValue
                  }))}
                />
              </div>
            </div>

            {entryMode === 'NEW_OPEN' && newInv.type !== 'FIXED_DEPOSIT' && (
              <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12px] text-zinc-300 font-medium">手續費 / 佣金 ({newInv.currency})</label>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    總扣款 {Store.formatMoney(Store.round2(Number(newInv.principal || 0) + Number(newInv.fee || 0)), newInv.currency)}
                  </span>
                </div>
                <NumericInput
                  size="sm"
                  value={newInv.fee}
                  currency={newInv.currency}
                  label="手續費 / 佣金"
                  quickAdds={[0.35, 1, 2, 5]}
                  onChange={(val) => setNewInv((p) => Object.assign({}, p, { fee: val }))}
                />
              </div>
            )}

            {/* Linked Bank/Broker Account + Real-Time Balance Guard */}
            <div className={`p-3 rounded-2xl border space-y-2 ${
              entryMode === 'NEW_OPEN' && !addBalanceCheck.ok
                ? 'bg-rose-500/10 border-rose-400/40'
                : 'bg-black/45 border-white/[0.08]'
            }`}>
              <label className="text-[12px] text-zinc-300 font-medium block">
                {entryMode === 'NEW_OPEN' ? '扣款銀行 / 券商現金戶（必填）' : '關聯銀行 / 券商戶口'}
              </label>
              <select
                value={newInv.linkedKey}
                onChange={(e) => setNewInv((p) => Object.assign({}, p, { linkedKey: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
              >
                {entryMode === 'EXISTING' && <option value="">不綁定戶口</option>}
                {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>

              {entryMode === 'NEW_OPEN' && !addBalanceCheck.ok && (
                <div className="text-[11.5px] text-rose-300 font-semibold tabular-nums">
                  {addBalanceCheck.missingAccount
                    ? '⚠ 請選擇扣款帳戶，或改用上方「補錄既有持倉」。'
                    : `⚠ ${addBalanceCheck.accountLabel} 餘額不足（現有 ${Store.formatMoney(addBalanceCheck.available, addBalanceCheck.bankCurrency)}，尚缺 ${Store.formatMoney(addBalanceCheck.shortfall, addBalanceCheck.bankCurrency)}）。若是已開立的舊定期，請切換上方「補錄既有持倉」。`}
                </div>
              )}
            </div>

            {newInv.type === 'FIXED_DEPOSIT' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">年利率 (%)</label>
                  <NumericInput
                    size="sm"
                    value={newInv.apr}
                    label="輸入年利率 (%)"
                    onChange={(val) => setNewInv((p) => Object.assign({}, p, { apr: val }))}
                  />
                </div>
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">快捷存期</label>
                  <div className="grid grid-cols-3 gap-1 h-[40px]">
                    {[3, 6, 12].map((mo) => (
                      <button
                        key={mo}
                        type="button"
                        onClick={() => setNewInv((p) => Object.assign({}, p, { maturityDate: addMonthsISO(p.startDate || Store.todayISO(), mo) }))}
                        className="rounded-xl bg-white/[0.08] text-[12px] font-semibold text-zinc-200 active:bg-white/20"
                      >
                        {mo}月
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {newInv.type === 'TBILL' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">到期面值 (Par)</label>
                  <NumericInput
                    size="sm"
                    value={newInv.faceValue}
                    currency={newInv.currency}
                    label="輸入到期面值"
                    onChange={(val) => setNewInv((p) => Object.assign({}, p, { faceValue: val }))}
                  />
                </div>
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">目前估值</label>
                  <NumericInput
                    size="sm"
                    value={newInv.currentValue}
                    currency={newInv.currency}
                    label="輸入目前估值"
                    onChange={(val) => setNewInv((p) => Object.assign({}, p, { currentValue: val }))}
                  />
                </div>
              </div>
            )}

            {newInv.type === 'STOCK_ETF' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">目前市值</label>
                  <NumericInput
                    size="sm"
                    value={newInv.currentValue}
                    currency={newInv.currency}
                    label="輸入最新總市值"
                    onChange={(val) => setNewInv((p) => Object.assign({}, p, { currentValue: val }))}
                  />
                </div>
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">持有股數</label>
                  <NumericInput
                    size="sm"
                    value={newInv.shares}
                    label="輸入股數"
                    onChange={(val) => setNewInv((p) => Object.assign({}, p, { shares: val }))}
                  />
                </div>
              </div>
            )}

            {(newInv.type === 'FIXED_DEPOSIT' || newInv.type === 'TBILL') && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className="text-[12px] text-zinc-400 block mb-1">起息日</label>
                    <div className="relative h-[44px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between overflow-hidden">
                      <span className="text-[13.5px] font-semibold text-white tabular-nums truncate">{formatDisplayDate(newInv.startDate)}</span>
                      <Icon name="calendar" size={14} className="text-zinc-400 shrink-0" />
                      <input
                        type="date"
                        value={newInv.startDate}
                        onChange={(e) => { if (e.target.value) setNewInv((p) => Object.assign({}, p, { startDate: e.target.value })); }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label className="text-[12px] text-zinc-400 block mb-1">到期日</label>
                    <div className="relative h-[44px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between overflow-hidden">
                      <span className="text-[13.5px] font-semibold text-white tabular-nums truncate">{formatDisplayDate(newInv.maturityDate)}</span>
                      <Icon name="calendar" size={14} className="text-zinc-400 shrink-0" />
                      <input
                        type="date"
                        value={newInv.maturityDate}
                        onChange={(e) => { if (e.target.value) setNewInv((p) => Object.assign({}, p, { maturityDate: e.target.value })); }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between text-[12px] tabular-nums">
                  <span className="text-amber-200/90">
                    存期 {newInvPreview.totalDays} 天 · 預估年化 {newInvPreview.impliedApr}%
                  </span>
                  <span className="font-bold text-amber-200">
                    預計利息 {Store.formatMoney(newInvPreview.expectedInterest, newInv.currency, { showPlus: true })}
                  </span>
                </div>
              </>
            )}

            <div>
              <label className="text-[12px] text-zinc-400 block mb-1">備註</label>
              <input
                type="text"
                placeholder="例如：新資金優惠利率、IBKR 核心持倉"
                value={newInv.note}
                onChange={(e) => setNewInv((p) => Object.assign({}, p, { note: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
              />
            </div>
          </div>
        </BottomSheet>

        {/* ================= SHEET: SAFE DELETE WITH REFUND CHOICE (FIX 3) ================= */}
        <BottomSheet
          open={Boolean(deleteTarget)}
          title={deleteTarget ? `刪除「${deleteTarget.name}」` : '刪除項目'}
          subtitle={deleteTarget ? `目前本金 ${Store.formatMoney(deleteTarget.principal || 0, deleteTarget.currency)}` : ''}
          onClose={() => setDeleteTarget(null)}
          footer={
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="w-full py-3.5 rounded-2xl bg-rose-500 text-white text-[15px] font-bold active:scale-[0.99] transition"
            >
              {deleteRefund ? '確認刪除並退回本金' : '確認僅刪除紀錄'}
            </button>
          }
        >
          {deleteTarget && (
            <div className="space-y-4">
              {deleteTarget.status !== 'CLOSED' && (deleteTarget.principal || 0) > 0 ? (
                <>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setDeleteRefund(true)}
                      className={`w-full p-3.5 rounded-2xl border text-left transition ${
                        deleteRefund ? 'bg-emerald-500/15 border-emerald-400/50' : 'bg-black/45 border-white/10'
                      }`}
                    >
                      <div className="text-[14px] font-bold text-white">刪除並退回本金至活期帳戶</div>
                      <div className="text-[11.5px] text-zinc-400 mt-0.5 tabular-nums">
                        將本金 {Store.formatMoney(deleteTarget.principal, deleteTarget.currency)} 全額退回下列帳戶，避免資金消失。
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteRefund(false)}
                      className={`w-full p-3.5 rounded-2xl border text-left transition ${
                        !deleteRefund ? 'bg-rose-500/15 border-rose-400/50' : 'bg-black/45 border-white/10'
                      }`}
                    >
                      <div className="text-[14px] font-bold text-white">僅刪除紀錄，不變動活期餘額</div>
                      <div className="text-[11.5px] text-zinc-400 mt-0.5">
                        適用於「補錄既有持倉」誤填想直接移除的情況。
                      </div>
                    </button>
                  </div>

                  {deleteRefund && (
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1.5">本金退回帳戶</label>
                      <select
                        value={deleteRefundKey}
                        onChange={(e) => setDeleteRefundKey(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                      >
                        {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                      </select>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="text-[13px] text-zinc-300 leading-relaxed">
                    若僅想讓列表更清爽，建議使用<strong className="text-white">「封存隱藏」</strong>——列表不再顯示，但「報表」頁仍保留其歷史收益統計。若按下下方紅色永久刪除，將會從歷年投資統計中徹底移除。
                  </div>
                  {!deleteTarget.hiddenFromArchive && (
                    <button
                      type="button"
                      onClick={() => {
                        Store.setInvestmentArchiveHidden(deleteTarget.id, true);
                        setDeleteTarget(null);
                        showToast(`已封存隱藏「${deleteTarget.name}」`);
                      }}
                      className="w-full py-3 rounded-2xl bg-white/[0.10] border border-white/15 text-white text-[14px] font-semibold"
                    >
                      改為封存隱藏
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 2: TERM SETTLEMENT / ROLLOVER (PLAN A) ================= */}
        <BottomSheet
          open={settleOpen && Boolean(focusedInv)}
          title={focusedInv ? `到期處理 · ${focusedInv.name}` : '到期處理'}
          subtitle={focusedInv ? `本金 ${Store.formatMoney(focusedInv.principal, focusedInv.currency)}` : ''}
          onClose={() => setSettleOpen(false)}
          footer={
            <button
              type="button"
              onClick={handleConfirmSettle}
              className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
            >
              {settleDraft.mode === 'CASH_OUT'
                ? '確認本金回活期、利息記收入'
                : settleDraft.mode === 'ROLLOVER_PRINCIPAL'
                ? '確認續存本金並領息'
                : '確認本息全額滾存'}
            </button>
          }
        >
          {focusedInv && (
            <div className="space-y-4">
              <SegmentedControl
                value={settleDraft.mode}
                onChange={(v) => setSettleDraft((p) => Object.assign({}, p, { mode: v }))}
                options={[
                  { value: 'CASH_OUT', label: '本息入活期' },
                  { value: 'ROLLOVER_PRINCIPAL', label: '本金續存' },
                  { value: 'ROLLOVER_ALL', label: '本息滾存' }
                ]}
              />

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">
                  實收利息 / 到期收益 ({focusedInv.currency})
                </label>
                <NumericInput
                  size="lg"
                  value={settleDraft.actualInterest}
                  currency={focusedInv.currency}
                  label="輸入實際收到利息"
                  onChange={(val) => setSettleDraft((p) => Object.assign({}, p, { actualInterest: val }))}
                  className="!text-emerald-400"
                />
              </div>

              {(settleDraft.mode === 'CASH_OUT' || settleDraft.mode === 'ROLLOVER_PRINCIPAL') && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">
                    {settleDraft.mode === 'CASH_OUT' ? '本息回款帳戶' : '利息入帳帳戶'}
                  </label>
                  <select
                    value={settleDraft.toKey}
                    onChange={(e) => setSettleDraft((p) => Object.assign({}, p, { toKey: e.target.value }))}
                    className="w-full px-3.5 py-3 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                  >
                    {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                  </select>
                </div>
              )}

              {settleDraft.mode !== 'CASH_OUT' && (
                <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-3">
                  <div className="text-[12px] font-semibold text-amber-300">
                    續期條件 {settleDraft.mode === 'ROLLOVER_ALL' && `（新本金 ${Store.formatMoney(Store.round2((focusedInv.principal || 0) + Number(settleDraft.actualInterest || 0)), focusedInv.currency)}）`}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-zinc-400 block mb-1">新期年利率 (%)</label>
                      <NumericInput
                        size="sm"
                        value={settleDraft.newApr}
                        label="設定續存年利率 (%)"
                        onChange={(val) => setSettleDraft((p) => Object.assign({}, p, { newApr: val }))}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="text-[11px] text-zinc-400 block mb-1">新到期日</label>
                      <div className="relative h-[40px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between overflow-hidden">
                        <span className="text-[13px] font-semibold text-white tabular-nums truncate">{formatDisplayDate(settleDraft.newMaturityDate)}</span>
                        <input
                          type="date"
                          value={settleDraft.newMaturityDate}
                          onChange={(e) => { if (e.target.value) setSettleDraft((p) => Object.assign({}, p, { newMaturityDate: e.target.value })); }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[3, 6, 12].map((mo) => (
                      <button
                        key={mo}
                        type="button"
                        onClick={() => setSettleDraft((p) => Object.assign({}, p, { newMaturityDate: addMonthsISO(Store.todayISO(), mo) }))}
                        className="py-2 rounded-xl bg-white/[0.08] text-[12px] font-semibold text-zinc-200 active:bg-white/20"
                      >
                        +{mo} 個月
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 3: MARKET VALUE CALIBRATION ================= */}
        <BottomSheet
          open={valOpen && Boolean(focusedInv)}
          title={focusedInv ? `更新市值 · ${focusedInv.name}` : '更新市值'}
          subtitle={focusedInv ? `投入成本 ${Store.formatMoney(focusedInv.principal, focusedInv.currency)}` : ''}
          onClose={() => setValOpen(false)}
          footer={
            <button
              type="button"
              onClick={handleSaveValuation}
              className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold"
            >
              儲存最新市值
            </button>
          }
        >
          {focusedInv && (() => {
            const previewVal = valMode === 'PRICE'
              ? Store.round2(Number(valShares || 0) * Number(valUnitPrice || 0))
              : Store.round2(Number(valTotal || 0));
            const previewPnl = Store.round2(previewVal - (focusedInv.principal || 0));
            const previewPct = (focusedInv.principal || 0) > 0 ? Store.round2((previewPnl / focusedInv.principal) * 100) : 0;

            return (
              <div className="space-y-4">
                <SegmentedControl
                  value={valMode}
                  onChange={setValMode}
                  options={[
                    { value: 'TOTAL', label: '直接填總市值' },
                    { value: 'PRICE', label: '股數 × 單價' }
                  ]}
                />

                {valMode === 'TOTAL' ? (
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1.5">最新總市值 ({focusedInv.currency})</label>
                    <NumericInput
                      size="lg"
                      value={valTotal}
                      currency={focusedInv.currency}
                      label={`輸入最新市值 (${focusedInv.currency})`}
                      onChange={(val) => setValTotal(val)}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1.5">最新持股數</label>
                      <NumericInput
                        size="md"
                        value={valShares}
                        label="輸入持有股數"
                        onChange={(val) => setValShares(val)}
                      />
                    </div>
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1.5">最新單價 ({focusedInv.currency})</label>
                      <NumericInput
                        size="md"
                        value={valUnitPrice}
                        currency={focusedInv.currency}
                        label="輸入最新市價"
                        onChange={(val) => setValUnitPrice(val)}
                      />
                    </div>
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between text-[13px] tabular-nums">
                  <span className="text-zinc-400">更新後未實現損益</span>
                  <span className={`font-bold ${previewPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {Store.formatMoney(previewPnl, focusedInv.currency, { showPlus: true })} ({previewPnl >= 0 ? '+' : ''}{previewPct}%)
                  </span>
                </div>
              </div>
            );
          })()}
        </BottomSheet>

        {/* ================= SHEET 4: TOPUP / DIVIDEND / SELL ================= */}
        <BottomSheet
          open={cashEventOpen && Boolean(focusedInv)}
          title={
            cashEventMode === 'TOPUP'
              ? `追加買入 · ${focusedInv ? focusedInv.name : ''}`
              : cashEventMode === 'DIVIDEND'
              ? `配息收益 · ${focusedInv ? focusedInv.name : ''}`
              : `賣出回款 · ${focusedInv ? focusedInv.name : ''}`
          }
          onClose={() => setCashEventOpen(false)}
          footer={
            <button
              type="button"
              disabled={cashEventMode === 'TOPUP' && cashDraft.linkCash && !topUpBalanceCheck.ok}
              onClick={handleConfirmCashEvent}
              className={`w-full py-3.5 rounded-2xl text-[15px] font-bold transition ${
                cashEventMode === 'TOPUP' && cashDraft.linkCash && !topUpBalanceCheck.ok
                  ? 'bg-white/10 text-zinc-500 cursor-not-allowed'
                  : 'bg-emerald-400 text-black'
              }`}
            >
              {cashEventMode === 'TOPUP'
                ? (cashDraft.linkCash && !topUpBalanceCheck.ok ? '扣款帳戶餘額不足' : '確認追加投入')
                : cashEventMode === 'DIVIDEND'
                ? '確認入帳'
                : '確認賣出結算'}
            </button>
          }
        >
          {focusedInv && (
            <div className="space-y-4">
              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">
                  {cashEventMode === 'TOPUP' ? '成交買入金額' : cashEventMode === 'DIVIDEND' ? '配息毛額' : '成交賣出金額'} ({focusedInv.currency})
                </label>
                <NumericInput
                  size="lg"
                  value={cashDraft.amount}
                  currency={focusedInv.currency}
                  label="輸入金額"
                  onChange={(val) => setCashDraft((p) => Object.assign({}, p, { amount: val }))}
                  className="!text-emerald-400"
                />
              </div>

              {focusedInv.type !== 'FIXED_DEPOSIT' && (
                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[12px] text-zinc-300 font-medium">
                      {cashEventMode === 'DIVIDEND' ? '預扣稅 / 手續費' : '手續費 / 佣金'} ({focusedInv.currency})
                    </label>
                    <span className="text-[11.5px] font-semibold tabular-nums text-emerald-300">
                      {cashEventMode === 'TOPUP'
                        ? `總扣款 ${Store.formatMoney(Store.round2(Number(cashDraft.amount || 0) + Number(cashDraft.fee || 0)), focusedInv.currency)}`
                        : `實收淨額 ${Store.formatMoney(Math.max(0, Store.round2(Number(cashDraft.amount || 0) - Number(cashDraft.fee || 0))), focusedInv.currency)}`}
                    </span>
                  </div>
                  <NumericInput
                    size="sm"
                    value={cashDraft.fee}
                    currency={focusedInv.currency}
                    label={cashEventMode === 'DIVIDEND' ? '輸入預扣稅／手續費' : '輸入交易手續費／佣金'}
                    quickAdds={cashEventMode === 'DIVIDEND' ? [1, 5, 10, 15] : [0.35, 1, 2, 5]}
                    onChange={(val) => setCashDraft((p) => Object.assign({}, p, { fee: val }))}
                  />
                </div>
              )}

              {(cashEventMode === 'TOPUP' || cashEventMode === 'SELL') && focusedInv.type === 'STOCK_ETF' && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">
                    {cashEventMode === 'TOPUP' ? '新增股數' : '賣出股數'}
                  </label>
                  <NumericInput
                    size="sm"
                    value={cashDraft.sharesDelta}
                    label="輸入股數"
                    onChange={(val) => setCashDraft((p) => Object.assign({}, p, { sharesDelta: val }))}
                  />
                </div>
              )}

              {cashEventMode === 'SELL' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setCashDraft((p) => Object.assign({}, p, { fullClose: !p.fullClose }))}
                    className="w-full px-3.5 py-3 rounded-xl bg-black/45 border border-white/[0.1] flex items-center justify-between"
                  >
                    <span className="text-[13px] text-zinc-200">全額清倉並結清</span>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${cashDraft.fullClose ? 'bg-amber-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
                      {cashDraft.fullClose ? '全額清倉' : '部分賣出'}
                    </span>
                  </button>

                  {!cashDraft.fullClose && (
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1.5">
                        對應扣減成本（留空自動按比例扣減）
                      </label>
                      <NumericInput
                        size="sm"
                        value={cashDraft.costReduce}
                        currency={focusedInv.currency}
                        label="輸入扣減成本"
                        onChange={(val) => setCashDraft((p) => Object.assign({}, p, { costReduce: val }))}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className={`p-3 rounded-2xl border space-y-2.5 ${
                cashEventMode === 'TOPUP' && cashDraft.linkCash && !topUpBalanceCheck.ok
                  ? 'bg-rose-500/10 border-rose-400/40'
                  : 'bg-black/45 border-white/[0.08]'
              }`}>
                <button
                  type="button"
                  onClick={() => setCashDraft((p) => Object.assign({}, p, { linkCash: !p.linkCash }))}
                  className="w-full flex items-center justify-between text-left"
                >
                  <span className="text-[13px] font-medium text-white">
                    {cashEventMode === 'TOPUP' ? '同步從現金戶扣款' : '同步入帳至現金戶'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${cashDraft.linkCash ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
                    {cashDraft.linkCash ? '同步連動' : '僅改持倉'}
                  </span>
                </button>
                {cashDraft.linkCash && (
                  <select
                    value={cashDraft.bankKey}
                    onChange={(e) => setCashDraft((p) => Object.assign({}, p, { bankKey: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  >
                    {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                  </select>
                )}
                {cashEventMode === 'TOPUP' && cashDraft.linkCash && !topUpBalanceCheck.ok && (
                  <div className="text-[11.5px] text-rose-300 font-semibold tabular-nums">
                    ⚠ 餘額不足，尚缺 {Store.formatMoney(topUpBalanceCheck.shortfall, topUpBalanceCheck.bankCurrency)}
                  </div>
                )}
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1">備註</label>
                <input
                  type="text"
                  value={cashDraft.note}
                  onChange={(e) => setCashDraft((p) => Object.assign({}, p, { note: e.target.value }))}
                  placeholder="備註"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                />
              </div>
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 5A: DCA CONFIG ================= */}
        <BottomSheet
          open={dcaConfigOpen && Boolean(focusedInv)}
          title={focusedInv ? `定投計劃 · ${focusedInv.ticker || focusedInv.name}` : '定投計劃'}
          onClose={() => setDcaConfigOpen(false)}
          footer={
            <button
              type="button"
              onClick={handleSaveDcaConfig}
              className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold"
            >
              儲存定投設定
            </button>
          }
        >
          {focusedInv && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setDcaConfigDraft((p) => Object.assign({}, p, { enabled: !p.enabled }))}
                className="w-full px-4 py-3 rounded-2xl bg-black/45 border border-white/[0.1] flex items-center justify-between"
              >
                <span className="text-[14px] font-semibold text-white">啟用定期定額提醒</span>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${dcaConfigDraft.enabled ? 'bg-sky-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
                  {dcaConfigDraft.enabled ? '已啟用' : '暫停'}
                </span>
              </button>

              {dcaConfigDraft.enabled && (
                <>
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1.5">定投頻率</label>
                    <SegmentedControl
                      value={dcaConfigDraft.frequency}
                      onChange={(v) => setDcaConfigDraft((p) => Object.assign({}, p, { frequency: v }))}
                      options={[
                        { value: 'MONTHLY', label: '每月' },
                        { value: 'BIWEEKLY', label: '每兩週' },
                        { value: 'WEEKLY', label: '每週' }
                      ]}
                    />
                  </div>

                  {dcaConfigDraft.frequency === 'MONTHLY' && (
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1.5">每月扣款日 (1–28)</label>
                      <select
                        value={dcaConfigDraft.dayOfMonth}
                        onChange={(e) => setDcaConfigDraft((p) => Object.assign({}, p, { dayOfMonth: Number(e.target.value) }))}
                        className="w-full px-3.5 py-3 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                      >
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>每月 {d} 日</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1.5">每期定投金額 ({focusedInv.currency})</label>
                    <NumericInput
                      size="lg"
                      value={dcaConfigDraft.amount}
                      currency={focusedInv.currency}
                      label="設定每期定投金額"
                      quickAdds={[200, 500, 1000, 2000]}
                      onChange={(val) => setDcaConfigDraft((p) => Object.assign({}, p, { amount: val }))}
                    />
                  </div>

                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1.5">每期預設手續費 ({focusedInv.currency})</label>
                    <NumericInput
                      size="sm"
                      value={dcaConfigDraft.defaultFee}
                      currency={focusedInv.currency}
                      label="設定每次定投預設手續費"
                      quickAdds={[0.35, 1, 2]}
                      onChange={(val) => setDcaConfigDraft((p) => Object.assign({}, p, { defaultFee: val }))}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 5B: EXECUTE DCA INSTALLMENT ================= */}
        <BottomSheet
          open={Boolean(dcaExecTarget)}
          title={dcaExecTarget ? `執行定投 · ${dcaExecTarget.ticker || dcaExecTarget.name}` : '執行定投'}
          subtitle="確認當次成交金額與股數，自動扣減交割現金並重算均價"
          onClose={() => setDcaExecTarget(null)}
          footer={
            <button
              type="button"
              disabled={dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok}
              onClick={handleConfirmDcaExecute}
              className={`w-full py-3.5 rounded-2xl text-[15px] font-bold transition ${
                dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok
                  ? 'bg-white/10 text-zinc-500 cursor-not-allowed'
                  : 'bg-sky-400 text-black'
              }`}
            >
              {dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok ? '交割戶餘額不足' : '確認完成本期定投'}
            </button>
          }
        >
          {dcaExecTarget && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">成交金額 ({dcaExecTarget.currency})</label>
                  <NumericInput
                    size="md"
                    value={dcaExecDraft.amount}
                    currency={dcaExecTarget.currency}
                    label="本次定投成交金額"
                    onChange={(val) => setDcaExecDraft((p) => Object.assign({}, p, { amount: val }))}
                  />
                </div>
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">成交股數</label>
                  <NumericInput
                    size="md"
                    value={dcaExecDraft.shares}
                    label="本次買入股數"
                    onChange={(val) => setDcaExecDraft((p) => Object.assign({}, p, { shares: val }))}
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12px] text-zinc-300 font-medium">手續費 / 佣金 ({dcaExecTarget.currency})</label>
                  <span className="text-[11.5px] font-semibold text-sky-300 tabular-nums">
                    總扣款 {Store.formatMoney(Store.round2(Number(dcaExecDraft.amount || 0) + Number(dcaExecDraft.fee || 0)), dcaExecTarget.currency)}
                  </span>
                </div>
                <NumericInput
                  size="sm"
                  value={dcaExecDraft.fee}
                  currency={dcaExecTarget.currency}
                  label="本次定投手續費"
                  quickAdds={[0.35, 1, 2]}
                  onChange={(val) => setDcaExecDraft((p) => Object.assign({}, p, { fee: val }))}
                />
              </div>

              <div className={`p-3 rounded-2xl border space-y-2.5 ${
                dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok
                  ? 'bg-rose-500/10 border-rose-400/40'
                  : 'bg-black/45 border-white/[0.08]'
              }`}>
                <button
                  type="button"
                  onClick={() => setDcaExecDraft((p) => Object.assign({}, p, { deductFromBank: !p.deductFromBank }))}
                  className="w-full flex items-center justify-between text-left"
                >
                  <span className="text-[13px] font-medium text-white">同步從券商／銀行現金戶扣款</span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${dcaExecDraft.deductFromBank ? 'bg-sky-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
                    {dcaExecDraft.deductFromBank ? '同步扣款' : '僅記持倉'}
                  </span>
                </button>
                {dcaExecDraft.deductFromBank && (
                  <select
                    value={dcaExecDraft.bankKey}
                    onChange={(e) => setDcaExecDraft((p) => Object.assign({}, p, { bankKey: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  >
                    {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                  </select>
                )}
                {dcaExecDraft.deductFromBank && !dcaBalanceCheck.ok && (
                  <div className="text-[11.5px] text-rose-300 font-semibold tabular-nums">
                    ⚠ 餘額不足，尚缺 {Store.formatMoney(dcaBalanceCheck.shortfall, dcaBalanceCheck.bankCurrency)}
                  </div>
                )}
              </div>
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 6: UNIFIED STATEMENT JSON SYNC (IBKR + POLICY) ================= */}
        <BottomSheet
          open={syncOpen}
          title="結單 JSON 同步（券商／保單）"
          subtitle="自動識別 IBKR 券商結單或 AIA／宏利保單 JSON"
          maxHeight="90dvh"
          onClose={() => setSyncOpen(false)}
          footer={
            syncTab === 'IMPORT' && syncAnalysis.parsed ? (
              <button
                type="button"
                onClick={handleApplyBrokerSync}
                className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
              >
                確認匯入{syncAnalysis.kind === 'POLICY' ? '保單' : '券商'}同步 ({syncAnalysis.preview.counts.create} 新增 · {syncAnalysis.preview.counts.update} 更新)
              </button>
            ) : null
          }
        >
          <div className="space-y-4">
            <SegmentedControl
              value={syncTab}
              onChange={setSyncTab}
              options={[
                { value: 'IMPORT', label: '匯入 JSON 同步' },
                { value: 'HISTORY', label: `同步紀錄 (${snapList.length})` }
              ]}
            />

            {syncTab === 'IMPORT' && (
              <div className="space-y-3.5">
                {/* Target Broker Cash Account */}
                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2.5">
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">對應券商現金帳戶（如 IBKR）</label>
                    <select
                      value={syncBrokerAccId}
                      onChange={(e) => setSyncBrokerAccId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                    >
                      <option value="">僅更新持倉（不同步現金）</option>
                      {(state.accounts || []).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({(a.balances || []).map((b) => b.currency).join('/')})
                        </option>
                      ))}
                    </select>
                  </div>
                  {syncBrokerAccId && (
                    <button
                      type="button"
                      onClick={() => setSyncCashEnabled((p) => !p)}
                      className="w-full flex items-center justify-between text-left"
                    >
                      <span className="text-[12.5px] text-zinc-200">同步覆寫該券商各幣種現金餘額</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${syncCashEnabled ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
                        {syncCashEnabled ? '同步現金' : '略過現金'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Upload .json File OR Paste Raw JSON */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-zinc-400">貼上結單 JSON 或上傳檔案</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyPolicyPrompt}
                        className="px-2 py-1 rounded-lg bg-violet-500/20 text-violet-200 text-[11px] font-semibold"
                      >
                        複製 AI 提示詞
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncSchemaHintOpen((p) => !p)}
                        className="text-[11.5px] text-sky-300 underline underline-offset-2"
                      >
                        {syncSchemaHintOpen ? '收起' : '範例'}
                      </button>
                      <button
                        type="button"
                        onClick={() => syncFileInputRef.current && syncFileInputRef.current.click()}
                        className="px-2.5 py-1 rounded-lg bg-white/10 text-white text-[11.5px] font-semibold flex items-center gap-1"
                      >
                        <Icon name="upload" size={12} /> 上傳 .json
                      </button>
                      <input
                        ref={syncFileInputRef}
                        type="file"
                        accept="application/json,.json,.txt"
                        onChange={handleSyncFileUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {syncSchemaHintOpen && (
                    <pre className="p-3 rounded-xl bg-black/75 border border-white/10 text-[10.5px] text-emerald-300 overflow-x-auto leading-relaxed">
                      {SAMPLE_SYNC_SCHEMA}
                    </pre>
                  )}

                  <textarea
                    rows={5}
                    placeholder="貼上結單 JSON…"
                    value={syncJsonText}
                    onChange={(e) => setSyncJsonText(e.target.value)}
                    className="w-full p-3 rounded-2xl bg-black/60 border border-white/[0.12] text-[12px] font-mono text-zinc-100 outline-none resize-none"
                  />
                </div>

                {/* Parse Error Banner */}
                {syncAnalysis.error && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-[12px] text-rose-300">
                    解析錯誤：{syncAnalysis.error}
                  </div>
                )}

                {/* Live Policy Sync Diff Preview */}
                {syncAnalysis.kind === 'POLICY' && syncAnalysis.parsed && syncAnalysis.preview && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-violet-500/15 border border-violet-400/35 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-bold text-violet-200 truncate">{syncAnalysis.parsed.label}</span>
                        <span className="text-[11px] text-violet-200/80 tabular-nums shrink-0">{syncAnalysis.parsed.statementDate}</span>
                      </div>
                      <div className="text-[11.5px] text-zinc-300 tabular-nums">
                        保單同步：新增 {syncAnalysis.preview.counts.create} 份 · 更新 {syncAnalysis.preview.counts.update} 份
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#111116] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                      {syncAnalysis.preview.diffs.map((d, i) => (
                        <div key={`${d.policyNo}_${i}`} className="px-3.5 py-2.5 space-y-1.5 text-[12px] tabular-nums">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
                                d.action === 'CREATE' ? 'bg-sky-500/20 text-sky-300' : 'bg-emerald-500/20 text-emerald-300'
                              }`}>
                                {d.action === 'CREATE' ? '新增保單' : '更新估值'}
                              </span>
                              <span className="font-bold text-white truncate">{d.name}</span>
                            </div>
                            <span className="font-bold text-white shrink-0">
                              {Store.formatMoney(d.after.accountValue, d.currency)}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2 flex-wrap">
                            <span>{d.insurer} · {d.policyNo || '-'}</span>
                            <span>退保參考 {Store.formatMoney(d.after.surrenderValue, d.currency)}</span>
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2 flex-wrap">
                            <span>FPDA {Store.formatMoney(d.after.fpdaBalance, d.currency)}</span>
                            <span>
                              {d.after.periodDividends > 0 ? `本期息 +${Store.formatMoney(d.after.periodDividends, d.currency)} ` : ''}
                              {d.after.periodCharges > 0 ? `· 扣費 ${Store.formatMoney(d.after.periodCharges, d.currency)}` : ''}
                              {d.after.subCount > 0 ? ` · ${d.after.subCount} 隻基金` : ''}
                            </span>
                          </div>
                          {d.dupStmt && (
                            <div className="text-[10.5px] text-amber-300">
                              提示：此結單日期與上次同步相同，不會重複累加本期派息與費用。
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live Broker Diff Preview */}
                {syncAnalysis.kind === 'BROKER' && syncAnalysis.parsed && syncAnalysis.preview && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-bold text-emerald-200 truncate">{syncAnalysis.parsed.label}</span>
                        <span className="text-[11px] text-emerald-300/80 tabular-nums shrink-0">{syncAnalysis.parsed.statementDate}</span>
                      </div>
                      <div className="text-[11.5px] text-zinc-300 tabular-nums">
                        偵測到：新增 {syncAnalysis.preview.counts.create} · 更新 {syncAnalysis.preview.counts.update} · 清倉 {syncAnalysis.preview.counts.close}
                        {syncAnalysis.preview.cashDiffs.length > 0 && ` · 現金 ${syncAnalysis.preview.cashDiffs.length} 幣種`}
                      </div>
                    </div>

                    {/* Cash Diffs */}
                    {syncCashEnabled && syncBrokerAccId && syncAnalysis.preview.cashDiffs.length > 0 && (
                      <div className="rounded-2xl bg-[#111116] border border-white/[0.08] overflow-hidden">
                        <div className="px-3.5 py-2 border-b border-white/[0.06] text-[11.5px] font-semibold text-zinc-400">
                          券商現金同步（{syncAnalysis.preview.brokerAccountName}）
                        </div>
                        <div className="divide-y divide-white/[0.06]">
                          {syncAnalysis.preview.cashDiffs.map((cd) => (
                            <div key={cd.currency} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px] tabular-nums">
                              <span className="font-semibold text-white">{cd.currency} 現金</span>
                              <span>
                                {cd.action === 'CREATE_CUR' ? (
                                  <span className="text-sky-300 font-semibold">
                                    新增 {Store.formatMoney(cd.afterAmount, cd.currency)}
                                  </span>
                                ) : (
                                  <span>
                                    <span className="text-zinc-500 line-through mr-1.5">{Store.formatMoney(cd.beforeAmount, cd.currency)}</span>
                                    <span className="text-amber-400 mr-1.5">➔</span>
                                    <span className="text-emerald-300 font-bold">{Store.formatMoney(cd.afterAmount, cd.currency)}</span>
                                  </span>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Position Diffs */}
                    {syncAnalysis.preview.positionDiffs.length > 0 && (
                      <div className="rounded-2xl bg-[#111116] border border-white/[0.08] overflow-hidden">
                        <div className="px-3.5 py-2 border-b border-white/[0.06] text-[11.5px] font-semibold text-zinc-400">
                          持倉差異預覽 ({syncAnalysis.preview.positionDiffs.length})
                        </div>
                        <div className="divide-y divide-white/[0.06]">
                          {syncAnalysis.preview.positionDiffs.map((d, i) => (
                            <div key={`${d.ticker}_${i}`} className="px-3.5 py-2.5 space-y-1 text-[12px] tabular-nums">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold shrink-0 ${
                                    d.action === 'CREATE'
                                      ? 'bg-sky-500/20 text-sky-300'
                                      : (d.action === 'CLOSE' || d.action === 'LEDGER_SETTLEMENT')
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}>
                                    {d.action === 'CREATE' ? '新增' : d.action === 'CLOSE' ? '清倉' : d.action === 'LEDGER_SETTLEMENT' ? '結算入流水' : '更新'}
                                  </span>
                                  <span className="font-bold text-white shrink-0">{d.ticker || d.name}</span>
                                  {d.ticker && d.name !== d.ticker && (
                                    <span className="text-zinc-500 truncate text-[11px]">{d.name}</span>
                                  )}
                                </div>
                                <span className="font-bold text-white shrink-0">
                                  {(d.action === 'CLOSE' || d.action === 'LEDGER_SETTLEMENT')
                                    ? `已實現 ${Store.formatMoney(d.realizedPnl || 0, d.currency, { showPlus: true })}`
                                    : Store.formatMoney(d.after.marketValue, d.currency)}
                                </span>
                              </div>

                              {d.type === 'TBILL' && (
                                <div className={d.maturityDate ? 'text-[11px] text-zinc-400' : 'text-[11px] text-amber-300'}>
                                  {d.startDate && d.startDate + ' 起 · '}
                                  {d.maturityDate ? '到期日 ' + d.maturityDate : '到期日待核對，可在持倉編輯中補填'}
                                  {d.faceValue && ' · 面值 ' + Store.formatMoney(d.faceValue, d.currency)}
                                </div>
                              )}
                              {d.action === 'UPDATE' && d.before && (
                                <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2">
                                  <span>
                                    股數 {d.before.shares || '-'} ➔ <strong className="text-zinc-200">{d.after.shares || '-'}</strong>
                                  </span>
                                  <span>
                                    市值 {Store.formatMoney(d.before.marketValue, d.currency)} ➔ <strong className="text-emerald-300">{Store.formatMoney(d.after.marketValue, d.currency)}</strong>
                                  </span>
                                </div>
                              )}
                              {d.action === 'CREATE' && (
                                <div className="text-[11px] text-zinc-400 flex items-center justify-between gap-2">
                                  <span>{d.after.shares ? `${d.after.shares} 股` : d.currency}</span>
                                  <span>成本 {Store.formatMoney(d.after.costBasis, d.currency)}</span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {syncTab === 'HISTORY' && (
              <div className="space-y-3">
                {snapList.length === 0 ? (
                  <div className="py-10 text-center text-[13px] text-zinc-500">尚無結單同步紀錄</div>
                ) : (
                  snapList.map((sn, idx) => {
                    const curGKey = Store.getSnapshotGroupKey(sn);
                    const prev = snapList.slice(idx + 1).find((p) => Store.getSnapshotGroupKey(p) === curGKey) || null;
                    const delta = prev ? Store.round2(sn.totalValueBase - Store.convertBetweenCurrencies(prev.totalValueBase, prev.baseCurrency || sn.baseCurrency, sn.baseCurrency, state)) : null;
                    const isExp = expandedSnapId === sn.id;
                    return (
                      <div key={sn.id} className="rounded-2xl bg-black/45 border border-white/[0.09] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setExpandedSnapId(isExp ? null : sn.id)}
                          className="w-full p-3.5 text-left space-y-1.5 active:bg-white/[0.04]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-white leading-snug break-words flex-1 min-w-0">{sn.label}</span>
                            <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">{sn.date}</span>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 flex-wrap tabular-nums">
                            <span className="text-[15.5px] font-bold text-white whitespace-nowrap">
                              {Store.formatMoney(sn.totalValueBase, sn.baseCurrency)}
                            </span>
                            <span className={`text-[11.5px] font-semibold whitespace-nowrap ${sn.totalPnlBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              損益 {Store.formatMoney(sn.totalPnlBase, sn.baseCurrency, { showPlus: true })}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                            <span>本結單 {(sn.items || []).length} 項</span>
                            {delta != null && (
                              <span>
                                較同戶上期：
                                <span className={`font-semibold ${delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                                  {Store.formatMoney(delta, sn.baseCurrency, { showPlus: true })}
                                </span>
                              </span>
                            )}
                          </div>
                        </button>

                        {isExp && (
                          <div className="px-3.5 pb-3.5 pt-2 border-t border-white/[0.06] space-y-2">
                            {(sn.items || []).map((it) => (
                              <div key={it.id} className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                                <span className="text-zinc-300 truncate">{it.name}{it.ticker ? ` (${it.ticker})` : ''}</span>
                                <span className="text-white font-semibold shrink-0">{Store.formatMoney(it.currentValue, it.currency)}</span>
                              </div>
                            ))}
                            {sn.note && <div className="text-[11.5px] text-zinc-500 pt-1">{sn.note}</div>}
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`確定刪除紀錄「${sn.label}」？`)) {
                                    Store.deleteWealthSnapshot(sn.id);
                                    showToast('已刪除歷史紀錄');
                                  }
                                }}
                                className="text-[11.5px] text-rose-400 flex items-center gap-1"
                              >
                                <Icon name="trash" size={12} /> 刪除此紀錄
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </BottomSheet>

        {/* ================= SHEET 7: POLICY PREMIUM PAYMENT (SPLIT + FPDA REDEEM) ================= */}
        <BottomSheet
          open={polPayOpen && Boolean(focusedInv)}
          title={focusedInv ? `繳付保費 · ${focusedInv.name}` : '繳付保費'}
          subtitle="支援儲蓄主約與醫療附加自動拆單，及跨單抵扣 FPDA 股息"
          onClose={() => setPolPayOpen(false)}
          footer={
            focusedInv ? (() => {
              const gross = Store.round2(Number(polPayDraft.savingsAmount || 0) + Number(polPayDraft.medicalAmount || 0));
              const netCash = Math.max(0, Store.round2(gross - Number(polPayDraft.fpdaRedeemAmount || 0)));
              return (
                <button
                  type="button"
                  onClick={handleConfirmPolicyPay}
                  className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
                >
                  確認入帳（帳戶實付 {Store.formatMoney(netCash, focusedInv.currency)}）
                </button>
              );
            })() : null
          }
        >
          {focusedInv && (() => {
            const polCur = focusedInv.currency;
            const gross = Store.round2(Number(polPayDraft.savingsAmount || 0) + Number(polPayDraft.medicalAmount || 0));
            const fpdaSources = activePolicies.filter((x) => Number(x.fpdaBalance || 0) > 0);
            const srcObj = fpdaSources.find((x) => x.id === polPayDraft.fpdaSourcePolicyId) || null;
            const maxFpda = srcObj
              ? Math.min(gross, Store.convertBetweenCurrencies(srcObj.fpdaBalance, srcObj.currency, polCur, state))
              : 0;
            const netCash = Math.max(0, Store.round2(gross - Number(polPayDraft.fpdaRedeemAmount || 0)));

            return (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">儲蓄／基金主約 ({polCur})</label>
                    <NumericInput
                      size="sm"
                      value={polPayDraft.savingsAmount}
                      currency={polCur}
                      label="輸入保單儲蓄／基金本金"
                      onChange={(val) => setPolPayDraft((p) => Object.assign({}, p, { savingsAmount: val }))}
                    />
                  </div>
                  <div>
                    <label className="text-[12px] text-rose-300 block mb-1">醫療保障拆單 ({polCur})</label>
                    <NumericInput
                      size="sm"
                      value={polPayDraft.medicalAmount}
                      currency={polCur}
                      label="輸入純消費醫療保費（無則填 0）"
                      onChange={(val) => setPolPayDraft((p) => Object.assign({}, p, { medicalAmount: val }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">扣款銀行或信用卡</label>
                  <select
                    value={polPayDraft.payKey}
                    onChange={(e) => setPolPayDraft((p) => Object.assign({}, p, { payKey: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  >
                    {allPayOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </div>

                {fpdaSources.length > 0 && (
                  <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-400/25 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-violet-200">使用 FPDA 股息儲備抵扣（選填）</span>
                      {srcObj && maxFpda > 0 && (
                        <button
                          type="button"
                          onClick={() => setPolPayDraft((p) => Object.assign({}, p, { fpdaRedeemAmount: Store.round2(maxFpda) }))}
                          className="px-2 py-0.5 rounded-lg bg-violet-500/25 text-[11px] font-bold text-violet-100"
                        >
                          全額抵扣
                        </button>
                      )}
                    </div>
                    <select
                      value={polPayDraft.fpdaSourcePolicyId}
                      onChange={(e) => {
                        const nid = e.target.value;
                        const s = fpdaSources.find((x) => x.id === nid);
                        const autoAmt = s ? Math.min(gross, Store.convertBetweenCurrencies(s.fpdaBalance, s.currency, polCur, state)) : 0;
                        setPolPayDraft((p) => Object.assign({}, p, { fpdaSourcePolicyId: nid, fpdaRedeemAmount: Store.round2(autoAmt) }));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      <option value="">不抵扣 FPDA</option>
                      {fpdaSources.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}（現有 FPDA {Store.formatMoney(s.fpdaBalance, s.currency)}）</option>
                      ))}
                    </select>
                    {srcObj && (
                      <NumericInput
                        size="sm"
                        value={polPayDraft.fpdaRedeemAmount}
                        currency={polCur}
                        label={`輸入抵扣額（上限 ${Store.formatMoney(maxFpda, polCur)}）`}
                        onChange={(val) => setPolPayDraft((p) => Object.assign({}, p, { fpdaRedeemAmount: Math.min(maxFpda, Math.max(0, val)) }))}
                      />
                    )}
                    <p className="text-[11px] text-violet-200/75">
                      抵扣後來源保單 FPDA 結餘會相應扣除，但歷史累計總派息與整體收益紀錄將完整保留。
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">保單資金池</label>
                    <select
                      value={polPayDraft.poolId}
                      onChange={(e) => setPolPayDraft((p) => Object.assign({}, p, { poolId: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">進度條計入方式</label>
                    <select
                      value={polPayDraft.budgetScope}
                      onChange={(e) => setPolPayDraft((p) => Object.assign({}, p, { budgetScope: e.target.value }))}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[12.5px] text-white outline-none"
                    >
                      <option value="BOTH">月與年皆計入</option>
                      <option value="YEARLY_ONLY">僅計入年度進度</option>
                      <option value="EXCLUDE">不計入限值進度</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between text-[12.5px] tabular-nums">
                  <span className="text-zinc-400">應繳 {Store.formatMoney(gross, polCur)}</span>
                  <span className="font-bold text-emerald-300">帳戶實付 {Store.formatMoney(netCash, polCur)}</span>
                </div>
              </div>
            );
          })()}
        </BottomSheet>

        {/* ================= SHEET 8: POLICY FPDA REDEEM & DIVIDEND ================= */}
        <BottomSheet
          open={polFpdaOpen && Boolean(focusedInv)}
          title={focusedInv ? `FPDA 與派息 · ${focusedInv.name}` : 'FPDA 與派息'}
          subtitle={focusedInv ? `現有 FPDA ${Store.formatMoney(focusedInv.fpdaBalance || 0, focusedInv.currency)} · 累計派息 ${Store.formatMoney(focusedInv.cumulativeDividends || 0, focusedInv.currency)}` : ''}
          onClose={() => setPolFpdaOpen(false)}
          footer={
            <button
              type="button"
              onClick={handleConfirmPolicyFpda}
              className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
            >
              {polFpdaTab === 'REDEEM' ? '確認提取／抵扣 FPDA' : '確認登記派息'}
            </button>
          }
        >
          {focusedInv && (
            <div className="space-y-4">
              <SegmentedControl
                value={polFpdaTab}
                onChange={setPolFpdaTab}
                options={[
                  { value: 'REDEEM', label: '提取 / 清零 FPDA' },
                  { value: 'DIVIDEND', label: '手動登記派息' }
                ]}
              />

              {polFpdaTab === 'REDEEM' ? (
                <div className="space-y-3.5">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-[11.5px] text-emerald-200 leading-relaxed">
                    提取或清零 FPDA <strong>不會減少</strong>本保單的「歷史累計總派息」與整體投資回報計算，僅清減留在保險公司內尚未動用的現金結餘。
                  </div>

                  <SegmentedControl
                    value={polFpdaDraft.redeemMode}
                    onChange={(v) => setPolFpdaDraft((p) => Object.assign({}, p, { redeemMode: v }))}
                    options={[
                      { value: 'OFFSET_ONLY', label: '已抵扣別單保費（清零）' },
                      { value: 'TO_BANK', label: '提款入銀行活期' }
                    ]}
                  />

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[12px] text-zinc-400">提取／抵扣金額 ({focusedInv.currency})</label>
                      <button
                        type="button"
                        onClick={() => setPolFpdaDraft((p) => Object.assign({}, p, { redeemAmount: Store.round2(focusedInv.fpdaBalance || 0) }))}
                        className="text-[11.5px] font-semibold text-emerald-300"
                      >
                        全部清零
                      </button>
                    </div>
                    <NumericInput
                      size="lg"
                      value={polFpdaDraft.redeemAmount}
                      currency={focusedInv.currency}
                      label="輸入 FPDA 提取／抵扣金額"
                      onChange={(val) => setPolFpdaDraft((p) => Object.assign({}, p, { redeemAmount: Math.min(Number(focusedInv.fpdaBalance || 0), Math.max(0, val)) }))}
                    />
                  </div>

                  {polFpdaDraft.redeemMode === 'TO_BANK' && (
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1">入帳銀行戶口</label>
                      <select
                        value={polFpdaDraft.bankKey}
                        onChange={(e) => setPolFpdaDraft((p) => Object.assign({}, p, { bankKey: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                      >
                        {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  <SegmentedControl
                    value={polFpdaDraft.divTarget}
                    onChange={(v) => setPolFpdaDraft((p) => Object.assign({}, p, { divTarget: v }))}
                    options={[
                      { value: 'FPDA', label: '存入保單 FPDA 儲備金' },
                      { value: 'BANK', label: '直接派入銀行活期' }
                    ]}
                  />
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">派息金額 ({focusedInv.currency})</label>
                    <NumericInput
                      size="lg"
                      value={polFpdaDraft.divAmount}
                      currency={focusedInv.currency}
                      label="輸入本次派息金額"
                      onChange={(val) => setPolFpdaDraft((p) => Object.assign({}, p, { divAmount: val }))}
                    />
                  </div>
                  {polFpdaDraft.divTarget === 'BANK' && (
                    <div>
                      <label className="text-[12px] text-zinc-400 block mb-1">入帳銀行戶口</label>
                      <select
                        value={polFpdaDraft.bankKey}
                        onChange={(e) => setPolFpdaDraft((p) => Object.assign({}, p, { bankKey: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                      >
                        {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET 9: CLOSE / STOP / MATURE INSURANCE POLICY ================= */}
        <BottomSheet
          open={polCloseOpen && Boolean(focusedInv)}
          title={focusedInv ? `完結 / 停止保單 · ${focusedInv.name}` : '完結保單'}
          subtitle="結算退回金額並自動停用預約提醒，完整保留歷史紀錄"
          onClose={() => setPolCloseOpen(false)}
          footer={
            <button
              type="button"
              onClick={handleConfirmPolicyClose}
              className="w-full py-3.5 rounded-2xl bg-amber-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
            >
              確認完結此保單
            </button>
          }
        >
          {focusedInv && (() => {
            const m = Store.getInvestmentMetrics(focusedInv, state);
            const cur = focusedInv.currency;
            const fpdaAdd = polCloseDraft.includeFpda ? m.fpdaBalance : 0;
            const totalOut = Store.round2(Number(polCloseDraft.payoutAmount || 0) + fpdaAdd);
            const lifetimeNet = Store.round2((Number(polCloseDraft.payoutAmount || 0) - m.principal) + m.cumulativeDividends);

            return (
              <div className="space-y-4">
                <SegmentedControl
                  value={polCloseDraft.mode}
                  onChange={(v) => {
                    const nextPayout = v === 'SURRENDER' ? m.surrenderValue : v === 'STOPPED' ? 0 : m.accountValue;
                    setPolCloseDraft((p) => Object.assign({}, p, { mode: v, payoutAmount: nextPayout }));
                  }}
                  options={[
                    { value: 'MATURED', label: '滿期結清' },
                    { value: 'SURRENDER', label: '退保提現' },
                    { value: 'STOPPED', label: '停保結案' }
                  ]}
                />

                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">
                    保單實際取回金額 ({cur})
                  </label>
                  <NumericInput
                    size="lg"
                    value={polCloseDraft.payoutAmount}
                    currency={cur}
                    label={`輸入實際取回金額 (${cur})`}
                    onChange={(val) => setPolCloseDraft((p) => Object.assign({}, p, { payoutAmount: val }))}
                    className="!text-emerald-400"
                  />
                  <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                    帳面參考 {Store.formatMoney(m.accountValue, cur)} · 退保參考 {Store.formatMoney(m.surrenderValue, cur)}
                  </div>
                </div>

                {m.fpdaBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setPolCloseDraft((p) => Object.assign({}, p, { includeFpda: !p.includeFpda }))}
                    className="w-full px-3.5 py-3 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-white">一併提領剩餘 FPDA 儲備金</div>
                      <div className="text-[11px] text-zinc-400 tabular-nums">
                        現有結餘 {Store.formatMoney(m.fpdaBalance, cur)}（清零但保留歷史總派息）
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      polCloseDraft.includeFpda ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'
                    }`}>
                      {polCloseDraft.includeFpda ? '同步提領' : '略過'}
                    </span>
                  </button>
                )}

                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setPolCloseDraft((p) => Object.assign({}, p, { creditToBank: !p.creditToBank }))}
                    className="w-full flex items-center justify-between text-left"
                  >
                    <span className="text-[13px] font-semibold text-white">將取回總額退入銀行活期</span>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      polCloseDraft.creditToBank ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'
                    }`}>
                      {polCloseDraft.creditToBank ? '同步入帳' : '僅結案'}
                    </span>
                  </button>
                  {polCloseDraft.creditToBank && (
                    <select
                      value={polCloseDraft.bankKey}
                      onChange={(e) => setPolCloseDraft((p) => Object.assign({}, p, { bankKey: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                    >
                      {bankOptions.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPolCloseDraft((p) => Object.assign({}, p, { disableLinkedRules: !p.disableLinkedRules }))}
                  className="w-full px-3.5 py-3 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-white">自動停用關聯預約提醒</div>
                    <div className="text-[11px] text-zinc-400">停止「明細 ➔ 預約」內與此保單綁定的供款項目</div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    polCloseDraft.disableLinkedRules ? 'bg-sky-400 text-black' : 'bg-white/10 text-zinc-400'
                  }`}>
                    {polCloseDraft.disableLinkedRules ? '自動停用' : '維持原狀'}
                  </span>
                </button>

                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-1.5 text-[12px] tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">本次總取回（含 FPDA）</span>
                    <span className="font-bold text-white">{Store.formatMoney(totalOut, cur)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">全期累計總淨盈虧（含歷史派息）</span>
                    <span className={`font-bold ${lifetimeNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {Store.formatMoney(lifetimeNet, cur, { showPlus: true })}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">完結備註（選填）</label>
                  <input
                    type="text"
                    placeholder="例如：6年供滿結清、提前退保"
                    value={polCloseDraft.note}
                    onChange={(e) => setPolCloseDraft((p) => Object.assign({}, p, { note: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  />
                </div>
              </div>
            );
          })()}
        </BottomSheet>
      </div>
    );
  }

  window.WealthInvest = { WealthView };
})();
