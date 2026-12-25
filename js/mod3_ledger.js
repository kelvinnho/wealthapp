(function () {
  'use strict';

  const { useState, useMemo, useEffect, useRef, useCallback } = React;
  const { createPortal } = ReactDOM;

  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const TX_TYPES = [
    { value: 'EXPENSE', label: '支出' },
    { value: 'INCOME', label: '收入' },
    { value: 'TRANSFER', label: '轉帳' },
    { value: 'RECEIVABLE', label: '應收' },
    { value: 'PAYABLE', label: '借貸' }
  ];

  function parseYMD(iso) {
    const parts = String(iso || '').split('-').map(Number);
    return new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
  }

  function fmtYMD(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function shiftDaysISO(deltaDays) {
    const d = new Date();
    d.setDate(d.getDate() + deltaDays);
    return fmtYMD(d);
  }

  function formatGroupDate(iso) {
    const d = parseYMD(iso);
    return `${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEKDAYS[d.getDay()]}`;
  }

  function formatShortDate(iso) {
    const parts = String(iso || '').split('-');
    if (parts.length !== 3) return iso || '';
    return `${Number(parts[1])}/${Number(parts[2])}`;
  }

  function formatDisplayDate(iso) {
    const parts = String(iso || '').split('-');
    if (parts.length !== 3) return iso || '';
    return `${parts[0]} / ${parts[1]} / ${parts[2]}`;
  }

  function buildAccountOptions(state, includeCards) {
    const Store = window.WealthStore;
    const list = [];
    (state.accounts || []).forEach((acc) => {
      const th = Store.CARD_THEMES.find((t) => t.id === acc.theme) || Store.CARD_THEMES[0];
      (acc.balances || []).forEach((bal) => {
        list.push({
          key: `ACCOUNT::${acc.id}::${bal.id}`,
          kind: 'ACCOUNT',
          accountType: acc.type || 'BANK',
          accountId: acc.id,
          balanceId: bal.id,
          currency: bal.currency,
          amount: bal.amount,
          poolId: bal.poolId,
          accent: th.accent,
          bg: th.bg,
          label: acc.balances.length > 1 ? `${acc.name} (${bal.currency})` : acc.name,
          shortLabel: acc.name,
          sublabel: acc.subtitle || bal.currency,
          statementDay: null
        });
      });
    });
    if (includeCards) {
      (state.cards || []).forEach((c) => {
        const th = Store.CARD_THEMES.find((t) => t.id === c.theme) || Store.CARD_THEMES[1];
        list.push({
          key: `CARD::${c.id}::`,
          kind: 'CARD',
          accountType: 'CARD',
          accountId: c.id,
          balanceId: null,
          currency: c.currency,
          amount: -((c.unbilled || 0) + (c.billed || 0)),
          poolId: null,
          accent: th.accent,
          bg: th.bg,
          label: c.name,
          shortLabel: c.name,
          sublabel: `尾號 ${c.last4 || '****'} · ${c.statementDay || 15}日截`,
          statementDay: c.statementDay || 15
        });
      });
    }
    return list;
  }

  // ---- Zero-Scroll Balanced Compact Transaction Editor (iPhone 14 Proportioned, Full 4x5 Calc, Portal z-[60]) ----
  function TransactionEditorSheet({ open, initialType, editingTx, prefillToCardId, state, onClose, showToast }) {
    const { Icon, BottomSheet, useKeypad, useConfirm, useHorizontalSwipe, evalCalcExpr, hasCalcOp, canClearEntry, applyCalcKey } = window.WealthUI;
    const { openKeypad } = useKeypad();
    const { confirmDeductions } = useConfirm();
    const Store = window.WealthStore;

    const allSources = useMemo(() => buildAccountOptions(state, true), [state]);
    const bankSources = useMemo(() => buildAccountOptions(state, false), [state]);
    const cardSources = useMemo(() => allSources.filter((s) => s.kind === 'CARD'), [allSources]);

    const defaultBankKey = useMemo(() => {
      for (let i = 0; i < state.accounts.length; i++) {
        const a = state.accounts[i];
        const defB = (a.balances || []).find((b) => b.isDefaultPayment);
        if (defB) return `ACCOUNT::${a.id}::${defB.id}`;
      }
      return bankSources[0] ? bankSources[0].key : '';
    }, [state.accounts, bankSources]);

    const [txType, setTxType] = useState('EXPENSE');
    const [expr, setExpr] = useState('0');
    const [currency, setCurrency] = useState(state.meta.baseCurrency);
    const [settledAmount, setSettledAmount] = useState(0);
    const [manualSettled, setManualSettled] = useState(false);

    const [categoryId, setCategoryId] = useState('');
    const [subCategoryId, setSubCategoryId] = useState('');
    const manualExpenseCategory = useRef(null);
    const [title, setTitle] = useState('');
    const [fromKey, setFromKey] = useState('');
    const [toKey, setToKey] = useState('');
    const [poolId, setPoolId] = useState((state.pools[0] && state.pools[0].id) || 'pool_liquid');
    const [poolAutoLinked, setPoolAutoLinked] = useState(true);

    const [selectedStatement, setSelectedStatement] = useState(null);
    const [reviewBilling, setReviewBilling] = useState(false);

    const [counterparty, setCounterparty] = useState('');
    const [date, setDate] = useState(Store.todayISO());
    const [time, setTime] = useState(Store.nowTimeHM());
    const [note, setNote] = useState('');

    // Dynamic Bottom Panel: KEYPAD | CATEGORY | ACCOUNT | POOL | BILLING | CURRENCY | DATETIME | NOTE
    const [panel, setPanel] = useState('KEYPAD');
    const [accountTab, setAccountTab] = useState('CARD');
    const [transferSlot, setTransferSlot] = useState('FROM');

    // Ref for horizontally scrollable amount display (always shows rightmost typed digits)
    const exprScrollRef = useRef(null);
    // Refs for native iOS pull-down-to-cancel gesture
    const sheetRef = useRef(null);
    const middleScrollRef = useRef(null);
    const pullStateRef = useRef({ active: false, locked: null, startX: 0, startY: 0, startTime: 0, lastY: 0, canPull: false });
    const pullCloseTimerRef = useRef(null);

    // Quick add sub-category mini-sheet
    const [quickSubOpen, setQuickSubOpen] = useState(false);
    const [quickSubName, setQuickSubName] = useState('');
    const [quickSubPool, setQuickSubPool] = useState('');

    function applyCategoryChoice(choice, linkPool) {
      setCategoryId(choice.categoryId);
      setSubCategoryId(choice.subCategoryId);
      if (linkPool) {
        setPoolId(Store.resolveEffectivePoolId(choice.categoryId, choice.subCategoryId, state));
        setPoolAutoLinked(true);
      }
    }

    useEffect(() => {
      return () => {
        if (pullCloseTimerRef.current) clearTimeout(pullCloseTimerRef.current);
      };
    }, []);

    useEffect(() => {
      if (!open) return;
      if (pullCloseTimerRef.current) {
        clearTimeout(pullCloseTimerRef.current);
        pullCloseTimerRef.current = null;
      }
      if (sheetRef.current) {
        sheetRef.current.style.transition = '';
        sheetRef.current.style.transform = '';
        sheetRef.current.style.opacity = '';
        sheetRef.current.style.borderRadius = '';
      }
      setPanel('KEYPAD');
      setManualSettled(false);
      manualExpenseCategory.current = null;
      setReviewBilling(Boolean(editingTx?.billingReview));

      if (editingTx) {
        const nextType = editingTx.type === 'LOAN_SETTLEMENT' ? 'INCOME' : editingTx.type;
        setTxType(nextType);
        setExpr(String(editingTx.amount || 0));
        setCurrency(editingTx.currency || state.meta.baseCurrency);
        setSettledAmount(editingTx.settledAmount != null ? editingTx.settledAmount : (editingTx.amount || 0));
        const isAutoSubTitle = (nextType === 'EXPENSE' || nextType === 'INCOME') &&
          editingTx.title && (
            editingTx.title === editingTx.subCategoryName ||
            (!editingTx.subCategoryName && state.categories.some((c) => c.id === editingTx.categoryId && c.name === editingTx.title))
          );
        setTitle(isAutoSubTitle ? '' : (editingTx.title || ''));
        setCategoryId(editingTx.categoryId || '');
        setSubCategoryId(editingTx.subCategoryId || '');

        const fKey = editingTx.accountKind === 'CARD'
          ? `CARD::${editingTx.accountId}::`
          : `ACCOUNT::${editingTx.accountId}::${editingTx.balanceId || ''}`;
        setFromKey(fKey);
        setAccountTab(editingTx.accountKind === 'CARD' ? 'CARD' : 'ACCOUNT');

        if (editingTx.toAccountId) {
          const tKey = editingTx.toAccountKind === 'CARD'
            ? `CARD::${editingTx.toAccountId}::`
            : `ACCOUNT::${editingTx.toAccountId}::${editingTx.toBalanceId || ''}`;
          setToKey(tKey);
        } else {
          const alt = bankSources.find((b) => b.key !== fKey);
          setToKey(alt ? alt.key : fKey);
        }

        const effPool = Store.resolveEffectivePoolId(editingTx.categoryId, editingTx.subCategoryId, state);
        setPoolId(editingTx.poolId || effPool);
        setPoolAutoLinked(!editingTx.poolId || editingTx.poolId === effPool);

        const txD = editingTx.date || Store.todayISO();
        setDate(txD);
        setTime(editingTx.time || Store.nowTimeHM());

        setManualSettled(editingTx.settledAmount != null && editingTx.settledCurrency !== editingTx.currency);
        const card = state.cards.find(c => c.id === editingTx.accountId);
        const savedEnd = editingTx.billingStatement;
        const keepSelection = savedEnd && (editingTx.billingManual || savedEnd !== Store.autoStatementDate(card, txD));
        setSelectedStatement(keepSelection ? savedEnd : null);

        setCounterparty(editingTx.counterparty || '');
        setNote(editingTx.note || '');
      } else {
        const nextType = initialType || 'EXPENSE';
        setTxType(nextType);
        setExpr('0');
        setTitle('');
        const todayD = Store.todayISO();
        const currentTime = Store.nowTimeHM();
        const firstCat = state.categories.find(c => c.type === (nextType === 'INCOME' ? 'INCOME' : 'EXPENSE'));
        const choice = nextType === 'EXPENSE' ? Store.suggestExpenseCategory(todayD, currentTime, state)
          : {categoryId: firstCat?.id || '', subCategoryId: firstCat?.subcategories?.[0]?.id || ''};
        applyCategoryChoice(choice, true);

        const allowCard = nextType === 'EXPENSE' || nextType === 'RECEIVABLE';
        const prefKey = Store.getDefaultExpenseSourceKey(state);
        const initialFrom = allowCard && prefKey && allSources.some((s) => s.key === prefKey)
          ? prefKey
          : (!allowCard && prefKey && prefKey.startsWith('ACCOUNT::') && bankSources.some((b) => b.key === prefKey)
              ? prefKey
              : (allowCard && cardSources.length > 0 && !defaultBankKey ? cardSources[0].key : defaultBankKey));
        setFromKey(initialFrom);
        setAccountTab(initialFrom.startsWith('CARD::') ? 'CARD' : 'ACCOUNT');

        const fromObj = allSources.find((s) => s.key === initialFrom);
        setCurrency(fromObj ? fromObj.currency : state.meta.baseCurrency);
        setSettledAmount(0);

        const altBank = bankSources.find((b) => b.key !== initialFrom);
        setToKey(altBank ? altBank.key : initialFrom);

        setDate(todayD);
        setTime(currentTime);
        setSelectedStatement(null);
        setCounterparty('');
        setNote('');
      }
    }, [open, editingTx, initialType, prefillToCardId]);

    const allowCardsForType = txType === 'EXPENSE' || txType === 'RECEIVABLE';
    const showPoolForType = txType === 'EXPENSE' || txType === 'RECEIVABLE';

    const filteredCats = useMemo(() => {
      const targetType = txType === 'INCOME' ? 'INCOME' : 'EXPENSE';
      return state.categories.filter((c) => c.type === targetType);
    }, [state.categories, txType]);

    const selectedCat = useMemo(
      () => filteredCats.find((c) => c.id === categoryId) || filteredCats[0] || null,
      [filteredCats, categoryId]
    );
    const activeSubs = useMemo(
      () => (selectedCat && Array.isArray(selectedCat.subcategories) ? selectedCat.subcategories : []),
      [selectedCat]
    );
    const selectedSub = useMemo(
      () => activeSubs.find((s) => s.id === subCategoryId) || null,
      [activeSubs, subCategoryId]
    );

    const eligibleSources = allowCardsForType ? allSources : bankSources;
    const fromOpt = useMemo(
      () => eligibleSources.find((s) => s.key === fromKey) || eligibleSources[0] || null,
      [eligibleSources, fromKey]
    );
    const toOpt = useMemo(
      () => bankSources.find((s) => s.key === toKey) || bankSources.find((s) => fromOpt && s.key !== fromOpt.key) || bankSources[0] || null,
      [bankSources, toKey, fromOpt]
    );

    const isCardSelected = Boolean(allowCardsForType && fromOpt && fromOpt.kind === 'CARD');
    const selectedCardObj = useMemo(
      () => (isCardSelected ? state.cards.find((c) => c.id === fromOpt.accountId) || null : null),
      [isCardSelected, state.cards, fromOpt]
    );

    const billingAuto = !selectedStatement;
    const autoEnd = selectedCardObj ? Store.autoStatementDate(selectedCardObj, date) : null;
    const billingStatement = selectedCardObj ? selectedStatement || autoEnd : null;
    const savedDue = selectedCardObj && editingTx?.accountId === selectedCardObj.id ? editingTx.billingDue : null;
    const statement = billingStatement ? Store.statementInfo(selectedCardObj, billingStatement, Store.todayISO(),
      billingStatement === editingTx?.billingStatement ? savedDue : null) : null;
    const billingBucket = statement?.kind;
    const statementChoices = useMemo(() => {
      if (!selectedCardObj || !autoEnd) return [];
      const cycle = Store.getCardCalendar(selectedCardObj);
      const ends = new Set([cycle.billed.end, cycle.unbilled.end, autoEnd, billingStatement,
        Store.cardMonthEnd(selectedCardObj,autoEnd,-1), Store.cardMonthEnd(selectedCardObj,autoEnd,1)]);
      return [...ends].sort().map(end => Store.statementInfo(selectedCardObj, end, Store.todayISO(),
        end === editingTx?.billingStatement ? savedDue : null));
    }, [selectedCardObj, autoEnd, billingStatement, editingTx, savedDue]);

    const numericAmount = useMemo(() => Math.max(0, evalCalcExpr(expr)), [expr, evalCalcExpr]);
    const hasOperator = hasCalcOp(expr);

    useEffect(() => {
      if (exprScrollRef.current) {
        exprScrollRef.current.scrollLeft = exprScrollRef.current.scrollWidth;
      }
    }, [expr]);

    const targetSettlementCurrency = txType === 'TRANSFER'
      ? (toOpt ? toOpt.currency : currency)
      : (fromOpt ? fromOpt.currency : currency);
    const isCrossCurrency = Boolean(targetSettlementCurrency && currency !== targetSettlementCurrency);

    useEffect(() => {
      if (!isCrossCurrency) {
        setSettledAmount(numericAmount);
        setManualSettled(false);
      } else if (!manualSettled) {
        if (numericAmount > 0) {
          const inBase = Store.convertToBase(numericAmount, currency, state);
          const targetRate = (state.meta.fxRates && state.meta.fxRates[targetSettlementCurrency]) || 1;
          setSettledAmount(Store.round2(inBase / targetRate));
        } else {
          setSettledAmount(0);
        }
      }
    }, [numericAmount, currency, targetSettlementCurrency, isCrossCurrency, manualSettled]);

    const selectedPoolObj = useMemo(
      () => state.pools.find((p) => p.id === poolId) || state.pools[0] || null,
      [state.pools, poolId]
    );
    const settlementAccLabel = useMemo(
      () => Store.getPoolSettlementLabel(poolId, state),
      [poolId, state]
    );

    const isCrossPoolBank = Boolean(
      showPoolForType &&
      fromOpt &&
      fromOpt.kind === 'ACCOUNT' &&
      selectedPoolObj &&
      selectedPoolObj.settlementAccountId &&
      selectedPoolObj.settlementAccountId !== fromOpt.accountId
    );

    const handleTypeSwitchRef = useRef(null);
    const editorSwipeHandlers = useHorizontalSwipe(
      useCallback(() => {
        const idx = TX_TYPES.findIndex((t) => t.value === txType);
        if (idx >= 0 && idx < TX_TYPES.length - 1 && handleTypeSwitchRef.current) {
          handleTypeSwitchRef.current(TX_TYPES[idx + 1].value);
        }
      }, [txType]),
      useCallback(() => {
        const idx = TX_TYPES.findIndex((t) => t.value === txType);
        if (idx > 0 && handleTypeSwitchRef.current) {
          handleTypeSwitchRef.current(TX_TYPES[idx - 1].value);
        }
      }, [txType])
    );

    const handlePullStart = useCallback((e, fromHeader) => {
      if (!e.touches || e.touches.length !== 1) return;
      const target = e.target;
      if (target && target.closest && target.closest('input, textarea, select, [data-no-swipe]')) return;
      const t = e.touches[0];
      const scrolledTop = middleScrollRef.current ? middleScrollRef.current.scrollTop : 0;
      pullStateRef.current = {
        active: false,
        locked: null,
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        lastY: 0,
        canPull: Boolean(fromHeader || scrolledTop <= 2)
      };
      if (!fromHeader && editorSwipeHandlers.onTouchStart) {
        editorSwipeHandlers.onTouchStart(e);
      }
    }, [editorSwipeHandlers]);

    const handlePullMove = useCallback((e) => {
      const p = pullStateRef.current;
      if (!p.canPull || !e.touches || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - p.startX;
      const dy = t.clientY - p.startY;
      if (!p.locked) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy > 0 && dy > Math.abs(dx) * 1.2) {
          p.locked = 'V';
          p.active = true;
          if (sheetRef.current) {
            sheetRef.current.style.transition = 'none';
          }
        } else {
          p.locked = 'H';
          return;
        }
      }
      if (p.active && sheetRef.current) {
        const offset = Math.max(0, dy);
        p.lastY = offset;
        sheetRef.current.style.transform = `translateY(${offset}px)`;
        sheetRef.current.style.borderRadius = offset > 6 ? '24px 24px 0 0' : '';
        sheetRef.current.style.opacity = String(Math.max(0.72, 1 - offset / 1100));
      }
    }, []);

    const handlePullEnd = useCallback((e, fromHeader) => {
      const p = pullStateRef.current;
      const wasPulling = p.active;
      const movedY = p.lastY;
      const elapsed = Math.max(1, Date.now() - p.startTime);
      pullStateRef.current = { active: false, locked: null, startX: 0, startY: 0, startTime: 0, lastY: 0, canPull: false };

      if (wasPulling && sheetRef.current) {
        const velocity = movedY / elapsed;
        if (movedY >= 85 || (movedY >= 42 && velocity >= 0.38)) {
          sheetRef.current.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';
          sheetRef.current.style.transform = 'translateY(100%)';
          sheetRef.current.style.opacity = '0.45';
          pullCloseTimerRef.current = setTimeout(() => {
            pullCloseTimerRef.current = null;
            onClose();
          }, 175);
        } else {
          sheetRef.current.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.22s, opacity 0.22s';
          sheetRef.current.style.transform = 'translateY(0px)';
          sheetRef.current.style.borderRadius = '';
          sheetRef.current.style.opacity = '1';
        }
        return;
      }

      if (!fromHeader && editorSwipeHandlers.onTouchEnd) {
        editorSwipeHandlers.onTouchEnd(e);
      }
    }, [editorSwipeHandlers, onClose]);

    if (!open) return null;

    const handleTypeSwitch = (nextType) => {
      if (nextType === txType) return;
      setTxType(nextType);
      setManualSettled(false);
      if (!editingTx) setTitle('');

      const nextAllowsCard = nextType === 'EXPENSE' || nextType === 'RECEIVABLE';
      if (!nextAllowsCard && fromKey.startsWith('CARD::')) {
        const fallback = defaultBankKey || (bankSources[0] ? bankSources[0].key : '');
        setFromKey(fallback);
        setAccountTab('ACCOUNT');
        const obj = bankSources.find((b) => b.key === fallback);
        if (obj) setCurrency(obj.currency);
      }

      if (nextType === 'TRANSFER') {
        const fKey = fromKey.startsWith('CARD::') ? defaultBankKey : fromKey;
        const safeFrom = bankSources.some((b) => b.key === fKey) ? fKey : (bankSources[0] ? bankSources[0].key : '');
        const safeTo = bankSources.some((b) => b.key === toKey && b.key !== safeFrom)
          ? toKey
          : (bankSources.find((b) => b.key !== safeFrom) || bankSources[0] || { key: '' }).key;
        setFromKey(safeFrom);
        setToKey(safeTo);
        if (panel === 'CATEGORY' || panel === 'POOL' || panel === 'BILLING') setPanel('KEYPAD');
      } else if (nextType === 'EXPENSE' && !editingTx) {
        applyCategoryChoice(manualExpenseCategory.current || Store.suggestExpenseCategory(date, time, state), true);
      } else {
        const cats = state.categories.filter((c) => c.type === (nextType === 'INCOME' ? 'INCOME' : 'EXPENSE'));
        const nextCat = cats.find((c) => c.id === categoryId) || cats[0] || null;
        if (nextCat) {
          setCategoryId(nextCat.id);
          const firstSub = (nextCat.subcategories || [])[0] || null;
          setSubCategoryId(firstSub ? firstSub.id : '');
          if (nextType !== 'INCOME') {
            const effPool = Store.resolveEffectivePoolId(nextCat.id, firstSub ? firstSub.id : null, state);
            setPoolId(effPool);
            setPoolAutoLinked(true);
          }
        }
        if (nextType === 'INCOME' && (panel === 'POOL' || panel === 'BILLING')) setPanel('KEYPAD');
        if (nextType === 'PAYABLE' && (panel === 'CATEGORY' || panel === 'POOL' || panel === 'BILLING')) setPanel('KEYPAD');
      }
    };
    handleTypeSwitchRef.current = handleTypeSwitch;

    const updateDraftDateTime = (nextDate, nextTime) => {
      if (date !== nextDate && isCardSelected && (selectedStatement || reviewBilling)) {
        const keep = window.confirm(`日期已改為 ${nextDate}。按「確定」保留手動帳期（${billingStatement} 截數），按「取消」恢復按新日期自動選期。`);
        setSelectedStatement(keep ? billingStatement : null);
        setReviewBilling(false);
      }
      setDate(nextDate);
      setTime(nextTime);
      if (!editingTx && txType === 'EXPENSE' && !manualExpenseCategory.current) {
        applyCategoryChoice(Store.suggestExpenseCategory(nextDate, nextTime, state), poolAutoLinked);
      }
    };

    const handleSelectCategory = (cat) => {
      setCategoryId(cat.id);
      const firstSub = (cat.subcategories || [])[0] || null;
      if (txType === 'EXPENSE') manualExpenseCategory.current = {categoryId: cat.id, subCategoryId: firstSub?.id || ''};
      setSubCategoryId(firstSub ? firstSub.id : '');
      if (showPoolForType) {
        const effPool = Store.resolveEffectivePoolId(cat.id, firstSub ? firstSub.id : null, state);
        setPoolId(effPool);
        setPoolAutoLinked(true);
      }
    };

    const handleSelectSubcategory = (sub) => {
      if (txType === 'EXPENSE') manualExpenseCategory.current = {categoryId: selectedCat.id, subCategoryId: sub.id};
      setSubCategoryId(sub.id);
      if (showPoolForType) {
        const effPool = Store.resolveEffectivePoolId(selectedCat ? selectedCat.id : categoryId, sub.id, state);
        setPoolId(effPool);
        setPoolAutoLinked(true);
      }
      setPanel('KEYPAD');
    };

    const handlePickAccount = (opt) => {
      if (txType === 'TRANSFER') {
        if (transferSlot === 'FROM') {
          if (opt.key === toKey) setToKey(fromKey);
          setFromKey(opt.key);
          setCurrency(opt.currency);
        } else {
          if (opt.key === fromKey) {
            setFromKey(toKey);
            const swappedFrom = bankSources.find((b) => b.key === toKey);
            if (swappedFrom) setCurrency(swappedFrom.currency);
          }
          setToKey(opt.key);
        }
        setManualSettled(false);
        setPanel('KEYPAD');
        return;
      }

      setFromKey(opt.key);
      setCurrency(opt.currency);
      setManualSettled(false);
      if (opt.kind === 'CARD') {
        setReviewBilling(false);
        setSelectedStatement(null);
      } else if (panel === 'BILLING') {
        setPanel('KEYPAD');
      }
      setPanel('KEYPAD');
    };

    const handleSwapTransfer = () => {
      if (!fromOpt || !toOpt || fromOpt.key === toOpt.key) return;
      const prevFrom = fromOpt.key;
      const prevTo = toOpt.key;
      setFromKey(prevTo);
      setToKey(prevFrom);
      setCurrency(toOpt.currency);
      setManualSettled(false);
    };

    const handleKeyPress = (k) => {
      setManualSettled(false);
      setExpr((prev) => applyCalcKey(prev, k));
    };

    const handleSave = async () => {
      const amt = Math.max(0, evalCalcExpr(expr));
      if (!Number.isFinite(amt) || amt <= 0) {
        showToast('請輸入大於 0 的金額');
        setPanel('KEYPAD');
        return;
      }
      if (!fromOpt) {
        showToast('請先在資產頁建立帳戶');
        return;
      }
      if (txType === 'TRANSFER') {
        if (bankSources.length < 2 || !toOpt || fromOpt.key === toOpt.key) {
          showToast('轉帳需要兩個不同的銀行或電子錢包帳戶');
          return;
        }
      }

      // Option 1A: Check if this bank deduction breaches locked reserve or overdrafts balance
      const isBankOutflow = fromOpt.kind === 'ACCOUNT' && (txType === 'EXPENSE' || txType === 'RECEIVABLE' || txType === 'TRANSFER');
      if (isBankOutflow) {
        const simEvents = [];
        // When editing an existing record, add back its previous deduction on bank account first
        if (editingTx && editingTx.accountKind !== 'CARD' && editingTx.accountId) {
          const prevAmt = Store.round2(editingTx.settledAmount != null ? editingTx.settledAmount : editingTx.amount);
          if (editingTx.type === 'EXPENSE' || editingTx.type === 'RECEIVABLE') {
            simEvents.push({ accountId: editingTx.accountId, balanceId: editingTx.balanceId, delta: prevAmt });
          } else if (editingTx.type === 'TRANSFER') {
            simEvents.push({ accountId: editingTx.accountId, balanceId: editingTx.balanceId, delta: Store.round2(editingTx.amount) });
          }
        }
        const deductVal = txType === 'TRANSFER'
          ? amt
          : (isCrossCurrency ? Number(settledAmount || amt) : amt);
        simEvents.push({ accountId: fromOpt.accountId, balanceId: fromOpt.balanceId, delta: -deductVal });

        const ok = await confirmDeductions(simEvents);
        if (!ok) return;
      }

      const finalTitle = title.trim() || (
        txType === 'TRANSFER'
          ? `${fromOpt.shortLabel} ➔ ${toOpt ? toOpt.shortLabel : ''}`
          : txType === 'RECEIVABLE'
          ? `代墊 · ${counterparty.trim() || (selectedSub ? selectedSub.name : (selectedCat ? selectedCat.name : '應收款項'))}`
          : txType === 'PAYABLE'
          ? (counterparty.trim() ? `借入 · ${counterparty.trim()}` : '借貸款項')
          : (selectedSub ? selectedSub.name : (selectedCat ? selectedCat.name : '日常紀錄'))
      );

      const payload = {
        type: txType,
        title: finalTitle,
        amount: amt,
        currency,
        settledAmount: isCrossCurrency ? Number(settledAmount || amt) : amt,
        settledCurrency: targetSettlementCurrency || currency,
        accountKind: fromOpt.kind,
        accountId: fromOpt.accountId,
        balanceId: fromOpt.balanceId,
        toAccountKind: txType === 'TRANSFER' && toOpt ? 'ACCOUNT' : null,
        toAccountId: txType === 'TRANSFER' && toOpt ? toOpt.accountId : null,
        toBalanceId: txType === 'TRANSFER' && toOpt ? toOpt.balanceId : null,
        categoryId: (txType === 'TRANSFER' || txType === 'PAYABLE') ? null : (selectedCat ? selectedCat.id : null),
        subCategoryId: (txType === 'TRANSFER' || txType === 'PAYABLE') ? null : (selectedSub ? selectedSub.id : null),
        subCategoryName: (txType === 'TRANSFER' || txType === 'PAYABLE') ? '' : (selectedSub ? selectedSub.name : ''),
        poolId: showPoolForType ? poolId : null,
        billingBucket: isCardSelected ? billingBucket : null,
        ...(isCardSelected ? { billingStatement, billingManual: !billingAuto && !reviewBilling, billingReview: reviewBilling } : {}),
        counterparty: (txType === 'RECEIVABLE' || txType === 'PAYABLE') ? counterparty.trim() : '',
        date,
        time,
        note: note.trim()
      };

      if (editingTx) {
        try {
          if (!Store.updateTransaction(editingTx.id, payload)) {
            showToast('找不到原有紀錄，請重新開啟');
            return;
          }
        } catch (error) {
          window.alert(error.message);
          return;
        }
        showToast('已更新帳目並同步帳戶餘額');
      } else {
        Store.addTransaction(payload);
        showToast('已入帳並即時更新餘額');
      }
      onClose();
    };

    const togglePanel = (target) => {
      setPanel((cur) => (cur === target ? 'KEYPAD' : target));
    };

    const openAccountPanel = (slot) => {
      if (txType === 'TRANSFER') {
        setTransferSlot(slot || 'FROM');
        setPanel('ACCOUNT');
      } else {
        if (allowCardsForType) {
          setAccountTab(fromOpt && fromOpt.kind === 'CARD' ? 'CARD' : 'ACCOUNT');
        } else {
          setAccountTab('ACCOUNT');
        }
        togglePanel('ACCOUNT');
      }
    };

    const accountRoleLabel = txType === 'INCOME'
      ? '入帳帳戶'
      : txType === 'RECEIVABLE'
      ? '代墊付款'
      : txType === 'PAYABLE'
      ? '借入帳戶'
      : (isCardSelected ? '信用卡' : '付款帳戶');

    const keypadKeys = [
      ['÷', '×', '-', '+'],
      ['7', '8', '9', 'AC'],
      ['4', '5', '6', 'BACK'],
      ['1', '2', '3', '='],
      ['00', '0', '.', 'OK']
    ];

    const sym = Store.getCurrencySymbol(currency);
    const activeCellClass = 'bg-white/[0.08]';

    return createPortal(
      <div
        ref={sheetRef}
        className="fixed inset-0 z-[60] bg-[#0B0B0D] flex flex-col overflow-hidden anim-sheet-up"
        style={{ height: 'var(--app-height, 100dvh)', willChange: 'transform' }}
      >
        {/* Top Action Bar & 5-Type Selector (Pull Down to Cancel & Dismiss) */}
        <div
          onTouchStart={(e) => handlePullStart(e, true)}
          onTouchMove={handlePullMove}
          onTouchEnd={(e) => handlePullEnd(e, true)}
          onTouchCancel={(e) => handlePullEnd(e, true)}
          className="shrink-0 safe-top bg-[#0B0B0D] border-b border-white/[0.08]"
        >
          <div className="pt-1 pb-0.5 flex justify-center">
            <div className="w-9 h-1 rounded-full bg-white/20" />
          </div>
          <div className="px-4 h-10 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="text-[15px] text-zinc-400 active:text-white py-1 pr-3"
            >
              取消
            </button>
            <span className="text-[16px] font-semibold text-white">
              {editingTx ? '編輯紀錄' : '記一筆'}
            </span>
            <button
              type="button"
              onClick={handleSave}
              className="text-[15px] font-bold text-emerald-400 active:opacity-70 py-1 pl-3"
            >
              儲存
            </button>
          </div>

          <div className="px-3.5 pb-3 pt-0.5">
            <div className="p-1 rounded-2xl bg-[#16161A] border border-white/[0.08] grid grid-cols-5 gap-1">
              {TX_TYPES.map((t) => {
                const active = txType === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => handleTypeSwitch(t.value)}
                    className={`py-2 rounded-xl text-[13.5px] font-semibold transition whitespace-nowrap ${
                      active ? 'bg-white text-black shadow-sm' : 'text-zinc-400'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Balanced Middle Section: Spacious Upper Grid + Docked Amount Bar (Horizontal Swipe TX_TYPES + Pull Down to Cancel!) */}
        <div
          ref={middleScrollRef}
          onTouchStart={(e) => handlePullStart(e, false)}
          onTouchMove={handlePullMove}
          onTouchEnd={(e) => handlePullEnd(e, false)}
          onTouchCancel={(e) => handlePullEnd(e, false)}
          className="flex-1 min-h-0 flex flex-col justify-between overflow-y-auto px-3.5 pt-3.5 pb-3 max-w-[480px] w-full mx-auto"
        >
          <div className="space-y-2.5">
            {txType === 'TRANSFER' ? (
              /* === TRANSFER Dedicated Dual-Card Flow Layout === */
              <div className="space-y-2.5">
                <div className="relative grid grid-cols-2 gap-3 items-stretch">
                  <button
                    type="button"
                    onClick={() => openAccountPanel('FROM')}
                    className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between min-h-[96px] ${
                      panel === 'ACCOUNT' && transferSlot === 'FROM'
                        ? 'bg-[#1D1D24] border-white'
                        : 'bg-[#141417] border-white/[0.09] active:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold tracking-wider text-rose-400">轉出 FROM</span>
                      <span className="text-[11px] text-zinc-500">切換</span>
                    </div>
                    <div className="text-[16px] font-bold text-white truncate mt-1.5 pr-3">
                      {fromOpt ? fromOpt.label : '選擇帳戶'}
                    </div>
                    <div className="text-[12.5px] text-zinc-400 tabular-nums truncate mt-1">
                      {fromOpt ? (
                        numericAmount > 0
                          ? `➔ ${Store.formatMoney(Store.round2(fromOpt.amount - numericAmount), fromOpt.currency)}`
                          : `餘額 ${Store.formatMoney(fromOpt.amount, fromOpt.currency)}`
                      ) : '-'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openAccountPanel('TO')}
                    className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between min-h-[96px] pl-4 ${
                      panel === 'ACCOUNT' && transferSlot === 'TO'
                        ? 'bg-[#14251F] border-emerald-400'
                        : 'bg-[#141417] border-white/[0.09] active:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold tracking-wider text-emerald-400">轉入 TO</span>
                      <span className="text-[11px] text-zinc-500">切換</span>
                    </div>
                    <div className="text-[16px] font-bold text-white truncate mt-1.5">
                      {toOpt ? toOpt.label : '選擇帳戶'}
                    </div>
                    <div className="text-[12.5px] text-zinc-400 tabular-nums truncate mt-1">
                      {toOpt ? (
                        numericAmount > 0
                          ? `➔ ${Store.formatMoney(Store.round2(toOpt.amount + (isCrossCurrency ? settledAmount : numericAmount)), toOpt.currency)}`
                          : `餘額 ${Store.formatMoney(toOpt.amount, toOpt.currency)}`
                      ) : '-'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleSwapTransfer}
                    aria-label="對調轉出與轉入帳戶"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#24242B] border-2 border-[#0B0B0D] text-white shadow-xl flex items-center justify-center active:scale-90 transition z-10"
                  >
                    <Icon name="swap" size={18} />
                  </button>
                </div>

                <div className="rounded-2xl bg-[#141417] border border-white/[0.09] grid grid-cols-2 divide-x divide-white/[0.08] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => togglePanel('DATETIME')}
                    className={`h-[54px] px-3.5 flex items-center justify-between gap-2 text-left transition ${panel === 'DATETIME' ? activeCellClass : ''}`}
                  >
                    <span className="text-[14.5px] font-semibold text-emerald-300 tabular-nums truncate">
                      {formatShortDate(date)} · {time}
                    </span>
                    <Icon name="calendar" size={16} className="text-zinc-400 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePanel('NOTE')}
                    className={`h-[54px] px-3.5 flex items-center justify-between gap-2 text-left transition ${panel === 'NOTE' ? activeCellClass : ''}`}
                  >
                    <span className={`text-[14px] truncate ${note ? 'text-white font-medium' : 'text-zinc-500'}`}>
                      {note || '轉帳備註'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>
                </div>
              </div>
            ) : txType === 'PAYABLE' ? (
              /* === PAYABLE (借貸) Dedicated 2-Row Inflow Layout (No Category, No Pool) === */
              <div className="rounded-2xl bg-[#141417] border border-white/[0.09] divide-y divide-white/[0.08] overflow-hidden">
                <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => togglePanel('NOTE')}
                    className={`h-[58px] px-3.5 flex items-center gap-2.5 text-left transition min-w-0 ${panel === 'NOTE' ? activeCellClass : ''}`}
                  >
                    <span className="shrink-0 text-amber-400">
                      <Icon name="users" size={19} />
                    </span>
                    <span className={`text-[15.5px] truncate flex-1 ${counterparty ? 'text-amber-300 font-semibold' : 'text-amber-400/80 font-medium'}`}>
                      {counterparty ? `待還 · ${counterparty}` : '借貸對象'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePanel('DATETIME')}
                    className={`h-[58px] px-3.5 flex items-center justify-between gap-2 text-left transition min-w-0 ${panel === 'DATETIME' ? activeCellClass : ''}`}
                  >
                    <span className="text-[15px] font-semibold text-emerald-300 tabular-nums truncate">
                      {formatShortDate(date)} · {time}
                    </span>
                    <Icon name="calendar" size={16} className="text-zinc-400 shrink-0" />
                  </button>
                </div>

                <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => togglePanel('NOTE')}
                    className={`h-[58px] px-3.5 flex items-center gap-2 text-left transition min-w-0 ${panel === 'NOTE' ? activeCellClass : ''}`}
                  >
                    <span className="text-zinc-500 text-[14px] shrink-0">↳</span>
                    <span className={`text-[15px] truncate flex-1 ${title ? 'text-white font-medium' : 'text-zinc-400'}`}>
                      {title || '借貸款項'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePanel('NOTE')}
                    className={`h-[58px] px-3.5 flex items-center justify-between gap-2 text-left transition min-w-0 ${panel === 'NOTE' ? activeCellClass : ''}`}
                  >
                    <span className={`text-[14px] truncate ${note ? 'text-white font-medium' : 'text-zinc-500'}`}>
                      {note || '備註說明'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>
                </div>
              </div>
            ) : (
              /* === EXPENSE / INCOME / RECEIVABLE Larger & Clearer Info Grid === */
              <div className="rounded-2xl bg-[#141417] border border-white/[0.09] divide-y divide-white/[0.08] overflow-hidden">
                {/* Row 1: Major Category | Date & Time */}
                <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => togglePanel('CATEGORY')}
                    className={`h-[58px] px-3.5 flex items-center gap-2.5 text-left transition min-w-0 ${panel === 'CATEGORY' ? activeCellClass : ''}`}
                  >
                    <span className="shrink-0" style={{ color: selectedCat ? selectedCat.color : '#9CA3AF' }}>
                      <Icon name={selectedCat ? selectedCat.icon : 'tag'} size={19} />
                    </span>
                    <span className="text-[16px] font-semibold text-white truncate flex-1">
                      {selectedCat ? selectedCat.name : '選擇分類'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePanel('DATETIME')}
                    className={`h-[58px] px-3.5 flex items-center justify-between gap-2 text-left transition min-w-0 ${panel === 'DATETIME' ? activeCellClass : ''}`}
                  >
                    <span className="text-[15px] font-semibold text-emerald-300 tabular-nums truncate">
                      {formatShortDate(date)} · {time}
                    </span>
                    <Icon name="calendar" size={16} className="text-zinc-400 shrink-0" />
                  </button>
                </div>

                {/* Row 2: Sub-Category | Note (or Counterparty) */}
                <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => togglePanel('CATEGORY')}
                    className={`h-[58px] px-3.5 flex items-center gap-2 text-left transition min-w-0 ${panel === 'CATEGORY' ? activeCellClass : ''}`}
                  >
                    <span className="text-zinc-500 text-[14px] shrink-0">↳</span>
                    <span className={`text-[15px] truncate flex-1 ${selectedSub ? 'text-white font-medium' : 'text-zinc-400'}`}>
                      {selectedSub ? selectedSub.name : '點擊小類'}
                    </span>
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePanel('NOTE')}
                    className={`h-[58px] px-3.5 flex items-center justify-between gap-2 text-left transition min-w-0 ${panel === 'NOTE' ? activeCellClass : ''}`}
                  >
                    {txType === 'RECEIVABLE' || txType === 'PAYABLE' ? (
                      <span className={`text-[14px] truncate ${counterparty ? 'text-amber-300 font-semibold' : 'text-amber-400/80'}`}>
                        {counterparty
                          ? `${txType === 'RECEIVABLE' ? '待收' : '待還'}·${counterparty}`
                          : (txType === 'RECEIVABLE' ? '代墊對象 / 備註' : '借款對象 / 備註')}
                      </span>
                    ) : (
                      <span className={`text-[14px] truncate ${(note || (title && title !== (selectedSub && selectedSub.name))) ? 'text-white font-medium' : 'text-zinc-500'}`}>
                        {note || (title && title !== (selectedSub && selectedSub.name) ? title : '備註 / 自訂名')}
                      </span>
                    )}
                    <span className="text-[11px] text-zinc-500 shrink-0">▾</span>
                  </button>
                </div>

                {/* Row 3: EXPENSE / RECEIVABLE / PAYABLE */}
                {showPoolForType && (
                  isCardSelected ? (
                    <div className="grid grid-cols-2 divide-x divide-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => togglePanel('POOL')}
                        className={`h-[58px] px-3.5 flex items-center gap-2 text-left transition min-w-0 ${panel === 'POOL' ? activeCellClass : ''}`}
                      >
                        <span className="text-zinc-500 text-[14px] shrink-0">↳</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: selectedPoolObj ? selectedPoolObj.color : '#34D399' }}
                        />
                        <span className="text-[15px] font-semibold text-white truncate flex-1">
                          {selectedPoolObj ? selectedPoolObj.name : '用途分類'}
                        </span>
                        <span className={`text-[10.5px] px-1.5 py-0.5 rounded shrink-0 ${
                          poolAutoLinked ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                        }`}>
                          {poolAutoLinked ? '自動' : '手動'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePanel('BILLING')}
                        className={`h-[58px] px-2 flex items-center justify-between gap-1 text-left transition min-w-0 ${panel === 'BILLING' ? activeCellClass : ''}`}
                      >
                        <span className={`text-[14px] font-semibold min-w-0 ${
                          billingBucket === 'BILLED' ? 'text-amber-300' : 'text-sky-300'
                        }`}>
                          <span className="block text-[13px]">{statement?.label}</span>
                          <span className="block text-[10.5px] font-normal leading-tight whitespace-normal">{statement?.stmtDateLabel} · {statement?.shortDueLabel} 到期</span>
                        </span>
                        <span className={`text-[10.5px] px-1.5 py-0.5 rounded shrink-0 ${
                          billingAuto ? 'bg-white/10 text-zinc-300' : 'bg-amber-500/20 text-amber-300'
                        }`}>
                          {reviewBilling ? '核對' : billingAuto ? '自動' : '手動'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => togglePanel('POOL')}
                      className={`w-full h-[58px] px-3.5 flex items-center justify-between gap-2 text-left transition ${panel === 'POOL' ? activeCellClass : ''}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-zinc-500 text-[14px] shrink-0">↳</span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: selectedPoolObj ? selectedPoolObj.color : '#34D399' }}
                        />
                        <span className="text-[15px] font-semibold text-white truncate">
                          {selectedPoolObj ? selectedPoolObj.name : '用途分類'}
                        </span>
                        {poolAutoLinked && (
                          <span className="text-[10.5px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 shrink-0">
                            自動
                          </span>
                        )}
                      </div>
                      <span className={`text-[13px] font-medium truncate shrink-0 max-w-[55%] ${
                        isCrossPoolBank ? 'text-amber-300' : 'text-zinc-400'
                      }`}>
                        {isCrossPoolBank
                          ? `跨池墊付 · ${settlementAccLabel}歸墊 ▾`
                          : '本戶直扣 ▾'}
                      </span>
                    </button>
                  )
                )}
              </div>
            )}

            {/* Contextual Status Strips (Compact Non-Truncating) */}
            {isCardSelected && (
              <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-zinc-400 truncate min-w-0">
                  <strong className="text-zinc-100">{fromOpt ? fromOpt.shortLabel : ''}</strong>
                  {' · '}
                  <strong className="text-zinc-100">{selectedPoolObj ? selectedPoolObj.name : ''}</strong>
                </span>
                <span className={`font-semibold whitespace-nowrap shrink-0 ${settlementAccLabel ? 'text-emerald-300' : 'text-zinc-500'}`}>
                  {settlementAccLabel ? `${settlementAccLabel.replace(/\s*\([^)]+\)$/, '')}找數` : '未綁找數戶'}
                </span>
              </div>
            )}

            {txType === 'INCOME' && fromOpt && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/20 flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-emerald-200/85 truncate">
                  入帳：<strong className="text-white">{fromOpt.label}</strong>
                </span>
                <span className="text-emerald-300 font-semibold tabular-nums whitespace-nowrap shrink-0">
                  入帳後 {Store.formatMoney(Store.round2(fromOpt.amount + (isCrossCurrency ? settledAmount : numericAmount)), fromOpt.currency)}
                </span>
              </div>
            )}

            {txType === 'PAYABLE' && fromOpt && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-amber-200/90 truncate">
                  借入至：<strong className="text-white">{fromOpt.label}</strong>（待償還）
                </span>
                <span className="text-emerald-300 font-semibold tabular-nums whitespace-nowrap shrink-0">
                  借入後 {Store.formatMoney(Store.round2(fromOpt.amount + (isCrossCurrency ? settledAmount : numericAmount)), fromOpt.currency)}
                </span>
              </div>
            )}

            {isCrossCurrency && (
              <button
                type="button"
                onClick={() => openKeypad({
                  value: settledAmount,
                  currency: targetSettlementCurrency,
                  label: `調整實扣／實收金額 (${targetSettlementCurrency})`,
                  onConfirm: (val) => {
                    setSettledAmount(val);
                    setManualSettled(true);
                  }
                })}
                className="w-full px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-between gap-2 text-[12.5px] text-amber-200"
              >
                <span className="truncate">跨幣種折算 ({currency} ➔ {targetSettlementCurrency})</span>
                <span className="font-bold tabular-nums whitespace-nowrap shrink-0">
                  實算 {Store.formatMoney(settledAmount, targetSettlementCurrency)} · 微調
                </span>
              </button>
            )}
          </div>

          {/* Docked Unified Amount & Account Strip (Extra-Wide Zero-Truncation Input Display) */}
          <div className="pt-2">
            <div className="h-[62px] rounded-2xl bg-[#16161B] border border-white/[0.12] flex items-stretch overflow-hidden shadow-lg">
              {txType !== 'TRANSFER' && (
                <button
                  type="button"
                  onClick={() => openAccountPanel()}
                  className="w-[90px] px-2 flex flex-col justify-center text-left border-r border-white/[0.1] active:opacity-80 transition shrink-0"
                  data-card-surface="dark"
                  style={{ background: fromOpt ? fromOpt.bg : '#1E1F24' }}
                >
                  <span className="text-[9.5px] text-white/75 leading-none truncate">{accountRoleLabel}</span>
                  <div className="flex items-center gap-0.5 mt-1.5 min-w-0">
                    <span className="text-[12px] font-bold text-white truncate">
                      {fromOpt ? fromOpt.shortLabel : '選帳戶'}
                    </span>
                    <span className="text-[10px] text-white/75 shrink-0">▾</span>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => togglePanel('CURRENCY')}
                className={`px-2 flex flex-col items-center justify-center border-r border-white/[0.08] shrink-0 transition ${
                  panel === 'CURRENCY' ? 'bg-white/15' : 'active:bg-white/10'
                }`}
              >
                <span className="text-[11.5px] font-bold text-zinc-100 leading-none">{currency}</span>
                <span className="text-[9.5px] text-zinc-400 mt-1 leading-none">{sym}▾</span>
              </button>

              <div
                onClick={() => setPanel('KEYPAD')}
                className="flex-1 min-w-0 px-3 flex flex-col items-end justify-center cursor-pointer"
              >
                <div
                  ref={exprScrollRef}
                  data-no-swipe="true"
                  className="w-full overflow-x-auto no-scrollbar text-right"
                >
                  <span
                    className={`inline-block font-bold tabular-nums tracking-tight leading-none whitespace-nowrap ${
                      expr.length > 17
                        ? 'text-[15px]'
                        : expr.length > 13
                        ? 'text-[17px]'
                        : expr.length > 10
                        ? 'text-[20px]'
                        : expr.length > 7
                        ? 'text-[23px]'
                        : 'text-[26px]'
                    } ${
                      (txType === 'INCOME' || txType === 'PAYABLE') ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {expr}
                  </span>
                </div>
                {hasOperator && (
                  <div className="w-full overflow-x-auto no-scrollbar text-right mt-1">
                    <span className="inline-block text-[11.5px] text-emerald-400 font-semibold tabular-nums leading-none whitespace-nowrap">
                      = {sym} {numericAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sleek Proportioned Bottom Operation Area (No Oversized Stretched Keys) */}
        <div
          className="shrink-0 flex flex-col bg-[#111114] border-t border-white/[0.08] max-w-[480px] w-full mx-auto"
          style={{ paddingBottom: 'max(14px, calc(env(safe-area-inset-bottom) + 4px))' }}
        >
          {/* PANEL 1: Ergonomic 4x5 Calculator (Tight Gaps, Larger Keys; Top: ÷ × − +, Right: + AC ⌫ = 入帳) */}
          {panel === 'KEYPAD' && (
            <div className="p-1.5 grid grid-cols-4 gap-1.5">
              {keypadKeys.flat().map((k) => {
                const isConfirm = k === 'OK';
                const isEquals = k === '=';
                const isOp = k === '+' || k === '-' || k === '×' || k === '÷';
                const isClear = k === 'AC';
                const isBack = k === 'BACK';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (isConfirm) {
                        handleSave();
                      } else {
                        handleKeyPress(k);
                      }
                    }}
                    className={`h-[56px] rounded-xl font-semibold flex items-center justify-center transition active:scale-95 tabular-nums ${
                      isConfirm
                        ? 'bg-white text-black font-bold text-[16px]'
                        : isEquals
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[22px] font-bold'
                        : isOp
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[22px]'
                        : isClear
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[16px] font-bold'
                        : isBack
                        ? 'bg-[#2C2D38] text-sky-200 border border-sky-400/20 text-[18px]'
                        : 'bg-[#1A1A1F] text-white border border-white/[0.06] text-[21px]'
                    }`}
                  >
                    {isBack ? '⌫' : isConfirm ? (editingTx ? '儲存' : '入帳') : k === '-' ? '−' : k}
                  </button>
                );
              })}
            </div>
          )}

          {/* PANEL 2: Horizontal-Scroll Category Picker (Major Cats Max 2 Rows + Sub-Cats Max 2 Rows, Zero Vertical Clip, Height-Matched 316px) */}
          {panel === 'CATEGORY' && (() => {
            const catSplitIdx = filteredCats.length > 3 ? Math.ceil(filteredCats.length / 2) : filteredCats.length;
            const catRows = filteredCats.length > 3
              ? [filteredCats.slice(0, catSplitIdx), filteredCats.slice(catSplitIdx)]
              : [filteredCats];

            const subEntries = activeSubs.concat([{ id: '__add_sub__', __isAdd: true }]);
            const subRowCount = subEntries.length <= 3 ? 1 : 2;
            const subPerRow = Math.ceil(subEntries.length / subRowCount);
            const subRows = [];
            for (let r = 0; r < subRowCount; r++) {
              const slice = subEntries.slice(r * subPerRow, (r + 1) * subPerRow);
              if (slice.length > 0) subRows.push(slice);
            }

            return (
              <div className="h-[316px] flex flex-col">
                <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-zinc-400">左右滑動選類別 · 點小類即套用</span>
                  <button
                    type="button"
                    onClick={() => setPanel('KEYPAD')}
                    className="text-[12px] font-semibold text-emerald-400"
                  >
                    返回鍵盤
                  </button>
                </div>

                {/* Top: Major Categories (Horizontal Scroll, Max 2 Rows) */}
                <div className="shrink-0 border-b border-white/[0.06] px-2.5 py-2">
                  <div data-no-swipe="true" className="overflow-x-auto overscroll-x-contain no-scrollbar">
                    <div className="inline-flex flex-col gap-1.5 min-w-full pr-1">
                      {catRows.map((row, rIdx) => (
                        <div key={`cat_r_${rIdx}`} className="flex items-center gap-1.5">
                          {row.map((cat) => {
                            const sel = selectedCat && cat.id === selectedCat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => handleSelectCategory(cat)}
                                className={`h-[40px] px-3 rounded-xl flex items-center gap-1.5 text-left transition shrink-0 whitespace-nowrap border ${
                                  sel
                                    ? 'bg-white text-black border-white font-semibold shadow-sm'
                                    : 'bg-black/40 text-zinc-300 border-white/[0.07] active:bg-white/10'
                                }`}
                              >
                                <span className="shrink-0" style={{ color: sel ? '#000000' : cat.color }}>
                                  <Icon name={cat.icon} size={15} />
                                </span>
                                <span className="text-[13px]">{cat.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom: Sub-Categories (Horizontal Scroll, Strictly Max 2 Rows -> Zero Vertical Overflow!) */}
                <div className="flex-1 min-h-0 flex flex-col px-2.5 pt-2 pb-2">
                  <div className="shrink-0 px-1 pb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-medium truncate">
                      {selectedCat ? `${selectedCat.name} · 小類別` : '小類別'}
                    </span>
                    <span className="text-zinc-500 shrink-0">{activeSubs.length} 項</span>
                  </div>

                  <div data-no-swipe="true" className="flex-1 min-h-0 overflow-x-auto overscroll-x-contain no-scrollbar flex items-center">
                    <div className="inline-flex flex-col gap-2 min-w-full pr-1">
                      {subRows.map((row, rIdx) => (
                        <div key={`sub_r_${rIdx}`} className="flex items-center gap-2">
                          {row.map((item) => {
                            if (item.__isAdd) {
                              return (
                                <button
                                  key="__add_sub__"
                                  type="button"
                                  onClick={() => {
                                    setQuickSubName('');
                                    setQuickSubPool('');
                                    setQuickSubOpen(true);
                                  }}
                                  className="h-[46px] px-3.5 min-w-[100px] rounded-xl text-[12.5px] text-zinc-400 border border-dashed border-white/20 active:bg-white/10 flex items-center justify-center shrink-0 whitespace-nowrap"
                                >
                                  + 自訂小類
                                </button>
                              );
                            }
                            const sel = item.id === subCategoryId;
                            const overridePool = showPoolForType && item.defaultPoolId
                              ? state.pools.find((p) => p.id === item.defaultPoolId)
                              : null;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleSelectSubcategory(item)}
                                className={`h-[46px] px-3.5 min-w-[100px] rounded-xl text-[13.5px] font-medium border flex items-center justify-between gap-2 text-left transition shrink-0 whitespace-nowrap ${
                                  sel
                                    ? 'bg-emerald-400 text-black border-emerald-300 font-semibold shadow-sm'
                                    : 'bg-black/45 text-zinc-200 border-white/[0.08] active:bg-white/15'
                                }`}
                              >
                                <span>{item.name}</span>
                                {overridePool && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ background: sel ? '#FFFFFF' : overridePool.color }}
                                    title={`獨立用途：${overridePool.name}`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* PANEL 3: Separated Multi-Card / Bank-EWallet Account Selector */}
          {panel === 'ACCOUNT' && (
            <div className="h-[316px] flex flex-col">
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2">
                {txType === 'TRANSFER' ? (
                  <div className="p-0.5 rounded-xl bg-black/60 border border-white/[0.08] flex gap-0.5">
                    <button
                      type="button"
                      onClick={() => setTransferSlot('FROM')}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold ${
                        transferSlot === 'FROM' ? 'bg-white text-black' : 'text-zinc-400'
                      }`}
                    >
                      選轉出帳戶
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferSlot('TO')}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold ${
                        transferSlot === 'TO' ? 'bg-emerald-400 text-black' : 'text-zinc-400'
                      }`}
                    >
                      選轉入帳戶
                    </button>
                  </div>
                ) : allowCardsForType ? (
                  <div className="p-0.5 rounded-xl bg-black/60 border border-white/[0.08] flex gap-0.5">
                    <button
                      type="button"
                      onClick={() => setAccountTab('CARD')}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold ${
                        accountTab === 'CARD' ? 'bg-white text-black' : 'text-zinc-400'
                      }`}
                    >
                      信用卡 ({cardSources.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccountTab('ACCOUNT')}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold ${
                        accountTab === 'ACCOUNT' ? 'bg-white text-black' : 'text-zinc-400'
                      }`}
                    >
                      銀行・錢包 ({bankSources.length})
                    </button>
                  </div>
                ) : (
                  <span className="text-[12.5px] font-medium text-zinc-400">
                    選擇銀行・電子錢包 ({bankSources.length})
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setPanel('KEYPAD')}
                  className="text-[12.5px] font-semibold text-emerald-400 shrink-0"
                >
                  返回鍵盤
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3">
                {(() => {
                  const list = txType === 'TRANSFER' || !allowCardsForType
                    ? bankSources
                    : (accountTab === 'CARD' ? cardSources : bankSources);
                  const activeKey = txType === 'TRANSFER' && transferSlot === 'TO'
                    ? (toOpt ? toOpt.key : '')
                    : (fromOpt ? fromOpt.key : '');

                  if (list.length === 0) {
                    return (
                      <div className="py-10 text-center text-[13.5px] text-zinc-500">
                        {accountTab === 'CARD' && allowCardsForType
                          ? '尚未建立信用卡，請切換至「銀行・錢包」或於資產頁設定。'
                          : '尚無可用銀行或電子錢包帳戶。'}
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-2 gap-2">
                      {list.map((opt) => {
                        const sel = opt.key === activeKey;
                        const isOpposite = txType === 'TRANSFER' && (
                          (transferSlot === 'FROM' && toOpt && opt.key === toOpt.key) ||
                          (transferSlot === 'TO' && fromOpt && opt.key === fromOpt.key)
                        );
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => handlePickAccount(opt)}
                            className={`px-3 py-2.5 rounded-xl border text-left transition ${
                              sel
                                ? (txType === 'TRANSFER' && transferSlot === 'TO'
                                    ? 'bg-emerald-400 text-black border-emerald-300'
                                    : 'bg-white text-black border-white')
                                : 'bg-black/45 text-zinc-100 border-white/[0.08] active:bg-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ background: sel ? '#000000' : opt.accent }}
                                />
                                <span className="text-[13.5px] font-semibold truncate">{opt.label}</span>
                              </div>
                              {isOpposite && (
                                <span className="text-[9.5px] px-1 py-0.5 rounded bg-white/10 text-zinc-400 shrink-0">
                                  對調
                                </span>
                              )}
                            </div>
                            <div className={`text-[11.5px] tabular-nums truncate mt-1 ${sel ? 'text-black/70' : 'text-zinc-400'}`}>
                              {opt.kind === 'CARD'
                                ? `${opt.sublabel} · ${Store.formatMoney(-opt.amount, opt.currency)}`
                                : Store.formatMoney(opt.amount, opt.currency)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* PANEL 4: Funding Pool Selector */}
          {panel === 'POOL' && showPoolForType && (
            <div className="h-[316px] flex flex-col">
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-zinc-400">選擇用途分類</span>
                <div className="flex items-center gap-2.5">
                  {!poolAutoLinked && (
                    <button
                      type="button"
                      onClick={() => {
                        const eff = Store.resolveEffectivePoolId(selectedCat ? selectedCat.id : categoryId, subCategoryId, state);
                        setPoolId(eff);
                        setPoolAutoLinked(true);
                        setPanel('KEYPAD');
                      }}
                      className="text-[11.5px] text-amber-300 font-medium"
                    >
                      還原分類預設
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPanel('KEYPAD')}
                    className="text-[12.5px] font-semibold text-emerald-400"
                  >
                    完成
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2">
                {state.pools.map((p) => {
                  const sel = p.id === poolId;
                  const sLabel = Store.getPoolSettlementLabel(p.id, state);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPoolId(p.id);
                        const eff = Store.resolveEffectivePoolId(selectedCat ? selectedCat.id : categoryId, subCategoryId, state);
                        setPoolAutoLinked(p.id === eff);
                        setPanel('KEYPAD');
                      }}
                      className={`w-full px-3.5 py-3 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                        sel ? 'bg-white text-black border-white' : 'bg-black/45 text-white border-white/[0.08] active:bg-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                          <span className="text-[14.5px] font-semibold truncate">{p.name}</span>
                        </div>
                        {p.note && (
                          <div className={`text-[11.5px] truncate mt-0.5 ${sel ? 'text-black/65' : 'text-zinc-500'}`}>
                            {p.note}
                          </div>
                        )}
                      </div>
                      <span className={`text-[12px] font-medium whitespace-nowrap shrink-0 ${
                        sel ? 'text-black/80' : (sLabel ? 'text-emerald-300' : 'text-zinc-500')
                      }`}>
                        {sLabel ? `${sLabel}找數` : '未綁定戶口'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL 5: Credit Card Billing Bucket Selector */}
          {panel === 'BILLING' && isCardSelected && (
            <div className="h-[316px] flex flex-col" style={{maxHeight:'calc(var(--app-height, 100dvh) - 210px)'}}>
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-zinc-400">
                  {selectedCardObj ? `${selectedCardObj.name} · 每月 ${selectedCardObj.statementDay || 15} 日截數` : '帳期歸分'}
                </span>
                <button type="button" onClick={() => setPanel('KEYPAD')} className="text-[12.5px] font-semibold text-emerald-400">
                  完成
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-2.5" data-no-swipe="true">
                <div className="grid grid-cols-2 gap-2.5">
                  {statementChoices.map(info => (
                    <button key={info.end} type="button" aria-pressed={billingStatement === info.end}
                      onClick={() => { setReviewBilling(false); setSelectedStatement(info.end); setPanel('KEYPAD'); }}
                      className={`p-3 rounded-2xl border text-left transition ${billingStatement === info.end
                        ? 'bg-emerald-400/10 border-emerald-400 text-white' : 'bg-black/45 border-white/[0.08] text-zinc-300'}`}>
                      <div className="text-[14px] font-bold">{info.label}</div>
                      <div className="text-[12px] mt-1">{info.periodLabel}</div>
                      <div className="text-[11px] text-zinc-400 mt-1">{info.kind === 'BILLED' ? '已出帳' : '未出帳'} · {info.shortDueLabel} 到期</div>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => { setReviewBilling(false); setSelectedStatement(null); setPanel('KEYPAD'); }}
                  className="w-full py-2.5 rounded-xl bg-white/[0.08] text-[12.5px] font-semibold text-emerald-300">
                  按簽帳日期自動歸入 {Store.statementInfo(selectedCardObj, autoEnd).label}
                </button>
                <p className="text-[11.5px] text-zinc-400">截數日當天計入該期。若銀行入帳日期不同，可按銀行月結單選擇帳期。</p>
              </div>
            </div>
          )}

          {/* PANEL 6: Currency Picker */}
          {panel === 'CURRENCY' && (
            <div className="h-[316px] flex flex-col">
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-zinc-400">選擇交易幣種</span>
                <button type="button" onClick={() => setPanel('KEYPAD')} className="text-[12.5px] font-semibold text-emerald-400">
                  返回鍵盤
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-3 gap-2 content-start">
                {Store.CURRENCIES.map((c) => {
                  const sel = c.code === currency;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setCurrency(c.code);
                        setManualSettled(false);
                        setPanel('KEYPAD');
                      }}
                      className={`p-3 rounded-xl border text-left transition ${
                        sel ? 'bg-white text-black border-white' : 'bg-black/45 text-white border-white/[0.08] active:bg-white/10'
                      }`}
                    >
                      <div className="text-[15px] font-bold">{c.code}</div>
                      <div className={`text-[11.5px] mt-0.5 ${sel ? 'text-black/70' : 'text-zinc-400'}`}>
                        {c.name} ({c.symbol})
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL 7: Date & Time Quick Picker */}
          {panel === 'DATETIME' && (
            <div className="h-[316px] flex flex-col">
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-zinc-400">交易日期與時間</span>
                <button type="button" onClick={() => setPanel('KEYPAD')} className="text-[12.5px] font-semibold text-emerald-400">
                  完成
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: '今天', iso: shiftDaysISO(0) },
                    { label: '昨天', iso: shiftDaysISO(-1) },
                    { label: '前天', iso: shiftDaysISO(-2) }
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        updateDraftDateTime(q.iso, time);
                      }}
                      className={`py-2.5 rounded-xl text-[13.5px] font-semibold border transition ${
                        date === q.iso ? 'bg-white text-black border-white' : 'bg-black/45 text-zinc-200 border-white/[0.08]'
                      }`}
                    >
                      {q.label} ({formatShortDate(q.iso)})
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7 min-w-0">
                    <label className="text-[11.5px] text-zinc-400 block mb-1.5">自訂日期</label>
                    <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-2 overflow-hidden active:border-white/40 transition">
                      <span className="text-[14.5px] font-semibold text-white tabular-nums truncate">
                        {formatDisplayDate(date)}
                      </span>
                      <Icon name="calendar" size={16} className="text-zinc-400 shrink-0" />
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => {
                          if (e.target.value) {
                            updateDraftDateTime(e.target.value, time);
                          }
                        }}
                        aria-label="選擇日期"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="col-span-5 min-w-0">
                    <label className="text-[11.5px] text-zinc-400 block mb-1.5">時間</label>
                    <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-1.5 overflow-hidden active:border-white/40 transition">
                      <span className="text-[14.5px] font-semibold text-white tabular-nums truncate">
                        {time}
                      </span>
                      <span className="text-[11px] text-zinc-400 shrink-0">▾</span>
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => {
                          if (e.target.value) updateDraftDateTime(date, e.target.value);
                        }}
                        aria-label="選擇時間"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PANEL 8: Note / Custom Title / Counterparty */}
          {panel === 'NOTE' && (
            <div className="h-[316px] flex flex-col">
              <div className="shrink-0 px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-zinc-400">
                  {txType === 'RECEIVABLE' || txType === 'PAYABLE' ? '對象與備註' : '備註與自訂標題'}
                </span>
                <button type="button" onClick={() => setPanel('KEYPAD')} className="text-[12.5px] font-semibold text-emerald-400">
                  完成
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
                {(txType === 'RECEIVABLE' || txType === 'PAYABLE') && (
                  <div>
                    <label className="text-[11.5px] text-amber-300 block mb-1">
                      {txType === 'RECEIVABLE' ? '代墊對象（待收回）' : '借貸對象（待償還）'}
                    </label>
                    <input
                      type="text"
                      placeholder="例如：同事 A、朋友名稱"
                      value={counterparty}
                      onChange={(e) => setCounterparty(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-amber-400/30 text-[14px] text-white outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="text-[11.5px] text-zinc-400 block mb-1">備註說明</label>
                  <input
                    type="text"
                    placeholder="輸入備註內容…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                  />
                </div>
                {txType !== 'TRANSFER' && (
                  <div>
                    <label className="text-[11.5px] text-zinc-400 block mb-1">
                      {txType === 'PAYABLE'
                        ? '借貸名稱／事由（留空自動帶入：借貸款項）'
                        : `自訂項目標題（留空自動帶入：${selectedSub ? selectedSub.name : (selectedCat ? selectedCat.name : '類別名')}）`}
                    </label>
                    <input
                      type="text"
                      placeholder="選填覆蓋預設名稱"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Quick Add Sub-Category Sub-Sheet */}
        <BottomSheet
          open={quickSubOpen && Boolean(selectedCat)}
          title={selectedCat ? `新增「${selectedCat.name}」小類別` : '新增小類別'}
          onClose={() => setQuickSubOpen(false)}
          footer={
            <button
              type="button"
              onClick={() => {
                if (!quickSubName.trim() || !selectedCat) return;
                const created = Store.addSubcategory(selectedCat.id, {
                  name: quickSubName,
                  defaultPoolId: showPoolForType ? (quickSubPool || null) : null
                });
                if (created) {
                  if (txType === 'EXPENSE') manualExpenseCategory.current = {categoryId: selectedCat.id, subCategoryId: created.id};
                  setSubCategoryId(created.id);
                  if (showPoolForType) {
                    const eff = Store.resolveEffectivePoolId(selectedCat.id, created.id, Store.getState());
                    setPoolId(eff);
                    setPoolAutoLinked(true);
                  }
                  setPanel('KEYPAD');
                  showToast(`已新增小類別「${created.name}」`);
                }
                setQuickSubOpen(false);
              }}
              className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold"
            >
              確認新增並套用
            </button>
          }
        >
          <div className="space-y-4">
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">小類別名稱</label>
              <input
                type="text"
                placeholder="例如：下午茶、外賣午餐"
                value={quickSubName}
                onChange={(e) => setQuickSubName(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                autoFocus
              />
            </div>
            {showPoolForType && (
              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">指定用途分類</label>
                <select
                  value={quickSubPool}
                  onChange={(e) => setQuickSubPool(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                >
                  <option value="">沿用大類預設用途</option>
                  {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}
          </div>
        </BottomSheet>
      </div>,
      document.body
    );
  }

  // ---- Scheduled & Recurring Center (預約與週期帳務: Income / Transfer / Expense / Policy Split + FPDA Redeem) ----
  function SplitRulesSheet({ open, state, onClose, showToast }) {
    const { Icon, BottomSheet, NumericInput, SegmentedControl, useConfirm } = window.WealthUI;
    const { confirmDeductions } = useConfirm();
    const Store = window.WealthStore;

    const bankOpts = useMemo(() => buildAccountOptions(state, false), [state]);
    const allPayOpts = useMemo(() => buildAccountOptions(state, true), [state]);
    const policies = useMemo(() => (state.investments || []).filter((x) => x.type === 'INSURANCE' && x.status !== 'CLOSED'), [state.investments]);
    const fpdaPolicies = useMemo(() => policies.filter((x) => Number(x.fpdaBalance || 0) > 0), [policies]);
    const expenseCats = useMemo(() => (state.categories || []).filter((c) => c.type === 'EXPENSE'), [state.categories]);
    const incomeCats = useMemo(() => (state.categories || []).filter((c) => c.type === 'INCOME'), [state.categories]);

    const [tab, setTab] = useState('RUN');
    const [checkedMap, setCheckedMap] = useState({});
    const [amountMap, setAmountMap] = useState({});
    const [settledMap, setSettledMap] = useState({});
    const [medMap, setMedMap] = useState({});
    const [fpdaSrcMap, setFpdaSrcMap] = useState({});
    const [fpdaAmtMap, setFpdaAmtMap] = useState({});

    const [editingRuleId, setEditingRuleId] = useState(null);
    const [draft, setDraft] = useState({
      name: '',
      type: 'EXPENSE',
      frequency: 'MONTHLY',
      dueDay: 1,
      dueMonth: 1,
      budgetScope: 'BOTH',
      amount: 0,
      settledAmount: 0,
      manualFx: false,
      fromKey: '',
      toKey: '',
      categoryId: 'cat_home',
      subCategoryId: '',
      poolId: 'pool_liquid',
      policyId: '',
      medicalRiderAmount: 0,
      medicalPoolId: 'pool_reserve',
      savingsEndYear: '',
      fpdaSourcePolicyId: ''
    });

    const today = Store.todayISO();
    const curYear = Number(today.slice(0, 4));

    const findOpt = (opts, accId, balId, kind) => {
      if (kind === 'CARD') {
        return opts.find((o) => o.kind === 'CARD' && o.accountId === accId) || opts[0];
      }
      return opts.find((o) => o.kind === 'ACCOUNT' && o.accountId === accId && (!balId || o.balanceId === balId))
        || opts.find((o) => o.kind === 'ACCOUNT' && o.accountId === accId)
        || opts[0];
    };

    const parseKey = (key, opts) => {
      const list = opts || allPayOpts;
      const found = list.find((o) => o.key === key);
      return found || { kind: 'ACCOUNT', accountId: null, balanceId: null, currency: state.meta.baseCurrency, label: '' };
    };

    const getPolicyObj = (pid) => policies.find((p) => p.id === pid) || null;

    useEffect(() => {
      if (!open) return;
      const cm = {};
      const am = {};
      const sm = {};
      const mm = {};
      const fSrc = {};
      const fAmt = {};
      (state.splitRules || []).forEach((r) => {
        cm[r.id] = false;
        am[r.id] = r.amount;
        mm[r.id] = r.medicalRiderAmount || 0;
        if (r.type === 'TRANSFER') {
          const fOpt = findOpt(bankOpts, r.fromAccountId, r.fromBalanceId, 'ACCOUNT');
          const tOpt = findOpt(bankOpts, r.toAccountId, r.toBalanceId, 'ACCOUNT');
          const fCur = (fOpt && fOpt.currency) || r.currency || state.meta.baseCurrency;
          const tCur = (tOpt && tOpt.currency) || r.toCurrency || fCur;
          if (fCur !== tCur) {
            sm[r.id] = r.settledAmount != null && r.settledAmount > 0
              ? r.settledAmount
              : Store.convertBetweenCurrencies(r.amount, fCur, tCur, state);
          }
        }
        if (r.type === 'POLICY') {
          const defSrc = r.fpdaSourcePolicyId || '';
          fSrc[r.id] = defSrc;
          fAmt[r.id] = 0;
        }
      });
      setCheckedMap(cm);
      setAmountMap(am);
      setSettledMap(sm);
      setMedMap(mm);
      setFpdaSrcMap(fSrc);
      setFpdaAmtMap(fAmt);
      setEditingRuleId(null);
    }, [open, state.splitRules, bankOpts, today]);

    const openNewRule = (presetType) => {
      const t = presetType || 'EXPENSE';
      const firstBank = bankOpts[0];
      const secondBank = bankOpts[1] || firstBank;
      const firstPol = policies[0] || null;
      setEditingRuleId('NEW');
      setDraft({
        name: t === 'POLICY' && firstPol ? `${firstPol.name} 供款` : '',
        type: t,
        frequency: t === 'POLICY' && firstPol && firstPol.policySchedule && firstPol.policySchedule.frequency ? firstPol.policySchedule.frequency : 'MONTHLY',
        dueDay: 1,
        dueMonth: Number(today.slice(5, 7)) || 1,
        budgetScope: (t === 'POLICY' && firstPol && firstPol.policySchedule && firstPol.policySchedule.frequency === 'YEARLY') ? 'YEARLY_ONLY' : 'BOTH',
        amount: t === 'POLICY' && firstPol && firstPol.policySchedule ? (firstPol.policySchedule.totalPremium || 0) : 1000,
        settledAmount: 0,
        manualFx: false,
        fromKey: firstBank ? firstBank.key : '',
        toKey: secondBank ? secondBank.key : '',
        categoryId: t === 'INCOME' ? ((incomeCats[0] && incomeCats[0].id) || 'cat_salary') : ((expenseCats[0] && expenseCats[0].id) || 'cat_home'),
        subCategoryId: '',
        poolId: t === 'POLICY' ? 'pool_invest' : ((state.pools[0] && state.pools[0].id) || 'pool_liquid'),
        policyId: firstPol ? firstPol.id : '',
        medicalRiderAmount: t === 'POLICY' && firstPol && firstPol.policySchedule ? (firstPol.policySchedule.medicalRiderAmount || 0) : 0,
        medicalPoolId: 'pool_reserve',
        savingsEndYear: t === 'POLICY' && firstPol && firstPol.policySchedule && firstPol.policySchedule.savingsEndYear ? String(firstPol.policySchedule.savingsEndYear) : '',
        fpdaSourcePolicyId: ''
      });
    };

    const openEditRule = (r) => {
      const fOpt = findOpt(allPayOpts, r.fromAccountId, r.fromBalanceId, r.accountKind || 'ACCOUNT');
      const tOpt = findOpt(bankOpts, r.toAccountId, r.toBalanceId, 'ACCOUNT');
      const fCur = (fOpt && fOpt.currency) || r.currency || state.meta.baseCurrency;
      const tCur = (tOpt && tOpt.currency) || r.toCurrency || fCur;
      const isFx = r.type === 'TRANSFER' && fCur !== tCur;
      const calcSettled = isFx
        ? (r.settledAmount != null && r.settledAmount > 0 ? r.settledAmount : Store.convertBetweenCurrencies(r.amount, fCur, tCur, state))
        : 0;
      setEditingRuleId(r.id);
      setDraft({
        name: r.name,
        type: r.type,
        frequency: r.frequency || 'MONTHLY',
        dueDay: r.dueDay || 1,
        dueMonth: r.dueMonth || 1,
        budgetScope: r.budgetScope || (r.frequency === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH'),
        amount: r.amount,
        settledAmount: calcSettled,
        manualFx: Boolean(isFx && r.settledAmount != null && r.settledAmount > 0),
        fromKey: fOpt ? fOpt.key : '',
        toKey: tOpt ? tOpt.key : '',
        categoryId: r.categoryId || (r.type === 'INCOME' ? 'cat_salary' : 'cat_home'),
        subCategoryId: r.subCategoryId || '',
        poolId: r.poolId || 'pool_liquid',
        policyId: r.policyId || (policies[0] ? policies[0].id : ''),
        medicalRiderAmount: r.medicalRiderAmount || 0,
        medicalPoolId: r.medicalPoolId || 'pool_reserve',
        savingsEndYear: r.savingsEndYear ? String(r.savingsEndYear) : '',
        fpdaSourcePolicyId: r.fpdaSourcePolicyId || ''
      });
    };

    const handleDraftPolicyPick = (polId) => {
      const pol = getPolicyObj(polId);
      setDraft((p) => {
        const next = Object.assign({}, p, { policyId: polId });
        if (pol && pol.policySchedule) {
          const ps = pol.policySchedule;
          if (!p.name || p.name.endsWith(' 供款')) next.name = `${pol.name} 供款`;
          if (ps.frequency) {
            next.frequency = ps.frequency;
            next.budgetScope = ps.frequency === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH';
          }
          if (ps.totalPremium != null) next.amount = ps.totalPremium;
          if (ps.medicalRiderAmount != null) next.medicalRiderAmount = ps.medicalRiderAmount;
          if (ps.savingsEndYear) next.savingsEndYear = String(ps.savingsEndYear);
          if (ps.nextDueDate && ps.nextDueDate.length >= 10) {
            next.dueMonth = Number(ps.nextDueDate.slice(5, 7)) || next.dueMonth;
            next.dueDay = Math.min(28, Number(ps.nextDueDate.slice(8, 10)) || next.dueDay);
          }
        }
        return next;
      });
    };

    const saveRule = () => {
      if (!draft.name.trim()) {
        showToast('請輸入預約項目名稱');
        return;
      }
      const fromP = parseKey(draft.fromKey, allPayOpts);
      const toP = parseKey(draft.toKey, bankOpts);
      if (draft.type === 'TRANSFER' && draft.fromKey === draft.toKey) {
        showToast('來源與目標帳戶／幣種不可相同');
        return;
      }
      if (draft.type === 'POLICY' && !draft.policyId) {
        showToast('請先於「資產 ➔ 定存投資」建立或匯入保單');
        return;
      }
      const polObj = draft.type === 'POLICY' ? getPolicyObj(draft.policyId) : null;
      const isFx = draft.type === 'TRANSFER' && fromP.currency !== toP.currency;
      const pickedCat = (state.categories || []).find((c) => c.id === draft.categoryId);
      const pickedSub = pickedCat && draft.subCategoryId
        ? (pickedCat.subcategories || []).find((s) => s.id === draft.subCategoryId)
        : null;

      const resolvedCur = draft.type === 'POLICY'
        ? ((polObj && polObj.currency) || state.meta.baseCurrency)
        : draft.type === 'INCOME'
        ? toP.currency
        : fromP.currency;

      const payload = {
        name: draft.name.trim(),
        type: draft.type,
        frequency: draft.frequency || 'MONTHLY',
        dueDay: Math.min(28, Math.max(1, Number(draft.dueDay || 1))),
        dueMonth: Math.min(12, Math.max(1, Number(draft.dueMonth || 1))),
        budgetScope: draft.budgetScope || 'BOTH',
        amount: Math.max(0, Number(draft.amount || 0)),
        currency: resolvedCur,
        settledAmount: isFx && Number(draft.settledAmount) > 0 ? Number(draft.settledAmount) : null,
        toCurrency: isFx ? toP.currency : null,
        accountKind: (draft.type === 'EXPENSE' || draft.type === 'POLICY') ? fromP.kind : 'ACCOUNT',
        fromAccountId: draft.type === 'INCOME' ? null : fromP.accountId,
        fromBalanceId: (draft.type === 'INCOME' || fromP.kind === 'CARD') ? null : fromP.balanceId,
        toAccountId: (draft.type === 'EXPENSE' || draft.type === 'POLICY') ? null : toP.accountId,
        toBalanceId: (draft.type === 'EXPENSE' || draft.type === 'POLICY') ? null : toP.balanceId,
        categoryId: (draft.type === 'INCOME' || draft.type === 'EXPENSE') ? draft.categoryId : null,
        subCategoryId: pickedSub ? pickedSub.id : null,
        subCategoryName: pickedSub ? pickedSub.name : '',
        poolId: draft.poolId,
        policyId: draft.type === 'POLICY' ? draft.policyId : null,
        medicalRiderAmount: draft.type === 'POLICY' ? Math.max(0, Number(draft.medicalRiderAmount || 0)) : 0,
        medicalCategoryId: 'cat_health',
        medicalPoolId: draft.type === 'POLICY' ? (draft.medicalPoolId || draft.poolId) : null,
        savingsEndYear: draft.type === 'POLICY' && draft.savingsEndYear ? Number(draft.savingsEndYear) : null,
        fpdaSourcePolicyId: draft.type === 'POLICY' ? (draft.fpdaSourcePolicyId || null) : null
      };

      if (editingRuleId === 'NEW') {
        Store.addSplitRule(payload);
        showToast('已新增預約項目');
      } else if (editingRuleId) {
        Store.updateSplitRule(editingRuleId, payload);
        showToast('已更新預約項目');
      }
      setEditingRuleId(null);
    };

    const handleExecute = async () => {
      const items = (state.splitRules || [])
        .filter((r) => checkedMap[r.id] && !Store.getScheduledRuleStatus(r, today).isDone)
        .map((r) => ({
          ruleId: r.id,
          amount: Number(amountMap[r.id] != null ? amountMap[r.id] : r.amount),
          settledAmount: settledMap[r.id] != null ? Number(settledMap[r.id]) : null,
          medicalRiderAmount: medMap[r.id] != null ? Number(medMap[r.id]) : (r.medicalRiderAmount || 0),
          fpdaSourcePolicyId: fpdaSrcMap[r.id] || null,
          fpdaRedeemAmount: Number(fpdaAmtMap[r.id] || 0)
        }))
        .filter((x) => {
          const rule = (state.splitRules || []).find((r) => r.id === x.ruleId);
          if (rule && rule.type === 'POLICY') return (x.amount + x.medicalRiderAmount) > 0;
          return x.amount > 0;
        });

      if (items.length === 0) {
        showToast('請至少勾選一項金額大於 0 的預約項目');
        return;
      }

      // Simulate net impact on bank accounts (overdraft protection)
      const simEvents = [];
      items.forEach((it) => {
        const rule = (state.splitRules || []).find((r) => r.id === it.ruleId);
        if (!rule) return;
        if (rule.type === 'INCOME' && rule.toAccountId) {
          simEvents.push({ accountId: rule.toAccountId, balanceId: rule.toBalanceId, delta: it.amount });
        } else if (rule.type === 'EXPENSE' && rule.accountKind !== 'CARD' && rule.fromAccountId) {
          simEvents.push({ accountId: rule.fromAccountId, balanceId: rule.fromBalanceId, delta: -it.amount });
        } else if (rule.type === 'POLICY' && rule.accountKind !== 'CARD' && rule.fromAccountId) {
          const pol = getPolicyObj(rule.policyId);
          const polCur = (pol && pol.currency) || rule.currency || state.meta.baseCurrency;
          const savingsEnded = Boolean(rule.savingsEndYear && curYear > Number(rule.savingsEndYear));
          const gross = Store.round2((savingsEnded ? 0 : it.amount) + it.medicalRiderAmount);
          const cashNet = Math.max(0, Store.round2(gross - (it.fpdaRedeemAmount || 0)));
          const fOpt = findOpt(bankOpts, rule.fromAccountId, rule.fromBalanceId, 'ACCOUNT');
          const bankCur = (fOpt && fOpt.currency) || polCur;
          const deduct = Store.convertBetweenCurrencies(cashNet, polCur, bankCur, state);
          if (deduct > 0) {
            simEvents.push({ accountId: rule.fromAccountId, balanceId: rule.fromBalanceId, delta: -deduct });
          }
        } else if (rule.type === 'TRANSFER') {
          if (rule.fromAccountId) simEvents.push({ accountId: rule.fromAccountId, balanceId: rule.fromBalanceId, delta: -it.amount });
          if (rule.toAccountId) {
            const fOpt = findOpt(bankOpts, rule.fromAccountId, rule.fromBalanceId, 'ACCOUNT');
            const tOpt = findOpt(bankOpts, rule.toAccountId, rule.toBalanceId, 'ACCOUNT');
            const fCur = (fOpt && fOpt.currency) || rule.currency || state.meta.baseCurrency;
            const tCur = (tOpt && tOpt.currency) || rule.toCurrency || fCur;
            const creditAmt = fCur !== tCur
              ? (it.settledAmount > 0 ? it.settledAmount : Store.convertBetweenCurrencies(it.amount, fCur, tCur, state))
              : it.amount;
            simEvents.push({ accountId: rule.toAccountId, balanceId: rule.toBalanceId, delta: creditAmt });
          }
        }
      });

      const ok = await confirmDeductions(simEvents);
      if (!ok) return;

      const count = Store.executeSplitRules(items);
      if (count > 0) {
        onClose();
        showToast(`已批次入帳 ${count} 筆預約紀錄`);
      }
    };

    const { dueRules, doneRules, sortedManageRules } = useMemo(() => {
      const due = [];
      const done = [];
      const allSorted = (state.splitRules || []).map((r) => ({
        rule: r,
        stInfo: Store.getScheduledRuleStatus(r, today)
      })).sort((a, b) => {
        const diff = (a.stInfo.sortKey || 0) - (b.stInfo.sortKey || 0);
        if (diff !== 0) return diff;
        return String(a.rule.name || '').localeCompare(String(b.rule.name || ''), 'zh-Hant');
      });

      allSorted.forEach((entry) => {
        if (entry.stInfo.isDone) done.push(entry);
        else due.push(entry);
      });
      return { dueRules: due, doneRules: done, sortedManageRules: allSorted };
    }, [state.splitRules, today]);

    const selectedCount = dueRules.filter(({ rule }) => Boolean(checkedMap[rule.id])).length;

    const getTypeBadge = (t) => {
      if (t === 'INCOME') return { label: '收入', cls: 'bg-emerald-500/20 text-emerald-300' };
      if (t === 'EXPENSE') return { label: '支出', cls: 'bg-rose-500/20 text-rose-300' };
      if (t === 'POLICY') return { label: '保單', cls: 'bg-violet-500/20 text-violet-300' };
      return { label: '轉撥', cls: 'bg-sky-500/20 text-sky-300' };
    };

    const renderRunRow = ({ rule: r, stInfo }) => {
      const checked = Boolean(checkedMap[r.id]);
      const badge = getTypeBadge(r.type);
      const fromOpt = r.fromAccountId ? findOpt(allPayOpts, r.fromAccountId, r.fromBalanceId, r.accountKind || 'ACCOUNT') : null;
      const toOpt = r.toAccountId ? findOpt(bankOpts, r.toAccountId, r.toBalanceId, 'ACCOUNT') : null;
      const polObj = r.type === 'POLICY' ? getPolicyObj(r.policyId) : null;
      const fCur = r.type === 'POLICY'
        ? ((polObj && polObj.currency) || r.currency || state.meta.baseCurrency)
        : r.type === 'INCOME'
        ? ((toOpt && toOpt.currency) || r.currency || state.meta.baseCurrency)
        : ((fromOpt && fromOpt.currency) || r.currency || state.meta.baseCurrency);
      const tCur = (toOpt && toOpt.currency) || r.toCurrency || fCur;
      const isFx = r.type === 'TRANSFER' && fCur !== tCur;
      const isPolicy = r.type === 'POLICY';
      const curAmt = Number(amountMap[r.id] != null ? amountMap[r.id] : r.amount);
      const curMed = Number(medMap[r.id] != null ? medMap[r.id] : (r.medicalRiderAmount || 0));
      const savingsEnded = Boolean(isPolicy && r.savingsEndYear && curYear > Number(r.savingsEndYear));
      const grossPolicy = Store.round2((savingsEnded ? 0 : curAmt) + curMed);
      const pickedFpdaSrcId = fpdaSrcMap[r.id] || '';
      const pickedFpdaSrc = fpdaPolicies.find((x) => x.id === pickedFpdaSrcId) || null;
      const maxFpdaInTarget = pickedFpdaSrc
        ? Math.min(grossPolicy, Store.convertBetweenCurrencies(pickedFpdaSrc.fpdaBalance, pickedFpdaSrc.currency, fCur, state))
        : 0;
      const fpdaRedeemVal = Math.min(maxFpdaInTarget, Math.max(0, Number(fpdaAmtMap[r.id] || 0)));
      const netCashPay = Math.max(0, Store.round2(grossPolicy - fpdaRedeemVal));

      const isDisabled = Boolean(stInfo.isDone);
      const isOverdue = !isDisabled && stInfo.alertLevel === 'OVERDUE';
      const isUrgentSoon = !isDisabled && stInfo.alertLevel === 'URGENT';

      const toggleSelect = () => {
        if (isDisabled) return;
        setCheckedMap((p) => Object.assign({}, p, { [r.id]: !checked }));
      };

      const rowCardCls = isDisabled
        ? 'bg-black/30 border-white/[0.06] opacity-55 cursor-not-allowed'
        : checked
        ? 'bg-[#14251F] border-emerald-400/70 ring-1 ring-emerald-400/35 cursor-pointer active:scale-[0.99]'
        : isOverdue
        ? 'bg-rose-500/15 border-rose-500/60 cursor-pointer active:scale-[0.99]'
        : isUrgentSoon
        ? 'bg-amber-500/15 border-amber-500/60 cursor-pointer active:scale-[0.99]'
        : 'bg-black/40 border-white/[0.10] cursor-pointer active:scale-[0.99]';

      const duePillCls = isDisabled
        ? 'bg-emerald-500/15 text-emerald-300'
        : isOverdue
        ? 'bg-rose-500 text-white font-bold'
        : isUrgentSoon
        ? 'bg-amber-400 text-black font-bold'
        : 'bg-white/[0.07] text-zinc-400';

      return (
        <div
          key={r.id}
          role={isDisabled ? undefined : 'button'}
          tabIndex={isDisabled ? -1 : 0}
          aria-pressed={isDisabled ? undefined : checked}
          aria-disabled={isDisabled ? 'true' : undefined}
          onClick={toggleSelect}
          onKeyDown={(e) => {
            if (isDisabled) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleSelect();
            }
          }}
          className={`p-3 rounded-2xl border transition space-y-2.5 select-none ${rowCardCls}`}
        >
          <div className="flex items-center gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {!isDisabled && checked && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-400 text-black text-[10px] font-bold shrink-0">
                    <Icon name="check" size={11} strokeWidth={2.8} />
                    <span>已選</span>
                  </span>
                )}
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${badge.cls}`}>{badge.label}</span>
                <span className={`text-[14px] font-semibold truncate ${isDisabled ? 'text-zinc-400 line-through' : 'text-white'}`}>{r.name}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 tabular-nums ${duePillCls}`}>
                  {isDisabled ? `✓ ${stInfo.dueBadge}` : stInfo.dueBadge}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-1 truncate">
                {r.type === 'INCOME' && `入帳 ➔ ${toOpt ? toOpt.label : '帳戶'}`}
                {r.type === 'TRANSFER' && `${fromOpt ? fromOpt.label : ''} ➔ ${toOpt ? toOpt.label : ''}`}
                {r.type === 'EXPENSE' && `${fromOpt ? fromOpt.label : '帳戶'} 扣款`}
                {r.type === 'POLICY' && `${fromOpt ? fromOpt.label : '銀行'} ➔ ${polObj ? polObj.name : '保單'}`}
              </div>
            </div>
            {isDisabled ? (
              <div className="shrink-0 text-right">
                <div className="text-[12.5px] font-semibold text-zinc-400 tabular-nums whitespace-nowrap">
                  {Store.formatMoney(isPolicy ? grossPolicy : curAmt, fCur)}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5">
                  已執行（停用）
                </div>
              </div>
            ) : !isPolicy && (
              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                <NumericInput
                  size="sm"
                  value={curAmt}
                  currency={fCur}
                  label={`微調「${r.name}」本次金額`}
                  onChange={(val) => {
                    setAmountMap((p) => Object.assign({}, p, { [r.id]: val }));
                    if (isFx) {
                      const conv = Store.convertBetweenCurrencies(val, fCur, tCur, state);
                      setSettledMap((p) => Object.assign({}, p, { [r.id]: conv }));
                    }
                  }}
                  className="!w-[132px]"
                />
              </div>
            )}
          </div>

          {isFx && checked && !isDisabled && (
            <div onClick={(e) => e.stopPropagation()} className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
              <span className="text-[11px] text-amber-300 shrink-0">
                實收 ({tCur})
              </span>
              <NumericInput
                size="sm"
                value={settledMap[r.id] != null ? settledMap[r.id] : Store.convertBetweenCurrencies(curAmt, fCur, tCur, state)}
                currency={tCur}
                label={`微調實收金額 (${tCur})`}
                onChange={(val) => setSettledMap((p) => Object.assign({}, p, { [r.id]: val }))}
                className="!w-[140px] !text-emerald-400"
              />
            </div>
          )}

          {isPolicy && checked && !isDisabled && (
            <div onClick={(e) => e.stopPropagation()} className="pt-2 border-t border-white/[0.08] space-y-2.5 text-[11.5px]">
              {savingsEnded && (
                <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-medium">
                  儲蓄主約已於 {r.savingsEndYear} 年供滿，本次僅繳醫療保障。
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {!savingsEnded && (
                  <div>
                    <div className="text-[10.5px] text-zinc-400 mb-1">儲蓄／基金主約 ({fCur})</div>
                    <NumericInput
                      size="sm"
                      value={curAmt}
                      currency={fCur}
                      label="儲蓄／基金金額"
                      onChange={(val) => setAmountMap((p) => Object.assign({}, p, { [r.id]: val }))}
                    />
                  </div>
                )}
                {(curMed > 0 || r.medicalRiderAmount > 0 || savingsEnded) && (
                  <div className={savingsEnded ? 'col-span-2' : ''}>
                    <div className="text-[10.5px] text-rose-300 mb-1">醫療附加支出 ({fCur})</div>
                    <NumericInput
                      size="sm"
                      value={curMed}
                      currency={fCur}
                      label="醫療保障支出金額"
                      onChange={(val) => setMedMap((p) => Object.assign({}, p, { [r.id]: val }))}
                    />
                  </div>
                )}
              </div>

              {/* Cross-Policy FPDA Redeem Section */}
              {fpdaPolicies.length > 0 && (
                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-400/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-violet-200">抵扣 FPDA 股息儲備（選填）</span>
                    {pickedFpdaSrc && maxFpdaInTarget > 0 && (
                      <button
                        type="button"
                        onClick={() => setFpdaAmtMap((p) => Object.assign({}, p, { [r.id]: Store.round2(maxFpdaInTarget) }))}
                        className="px-2 py-0.5 rounded-lg bg-violet-500/25 text-[10.5px] font-bold text-violet-100"
                      >
                        全額抵扣 ({Store.formatMoney(maxFpdaInTarget, fCur)})
                      </button>
                    )}
                  </div>
                  <select
                    value={pickedFpdaSrcId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setFpdaSrcMap((p) => Object.assign({}, p, { [r.id]: nextId }));
                      if (!nextId) {
                        setFpdaAmtMap((p) => Object.assign({}, p, { [r.id]: 0 }));
                      } else {
                        const src = fpdaPolicies.find((x) => x.id === nextId);
                        if (src) {
                          const maxA = Math.min(grossPolicy, Store.convertBetweenCurrencies(src.fpdaBalance, src.currency, fCur, state));
                          setFpdaAmtMap((p) => Object.assign({}, p, { [r.id]: Store.round2(maxA) }));
                        }
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-black/55 border border-white/10 text-[12px] text-white outline-none"
                  >
                    <option value="">不抵扣 FPDA（全額由帳戶實付）</option>
                    {fpdaPolicies.map((fp) => (
                      <option key={fp.id} value={fp.id}>
                        {fp.name}（現有 FPDA {Store.formatMoney(fp.fpdaBalance, fp.currency)}）
                      </option>
                    ))}
                  </select>
                  {pickedFpdaSrc && (
                    <NumericInput
                      size="sm"
                      value={fpdaRedeemVal}
                      currency={fCur}
                      label={`抵扣金額（上限 ${Store.formatMoney(maxFpdaInTarget, fCur)}）`}
                      onChange={(val) => setFpdaAmtMap((p) => Object.assign({}, p, { [r.id]: Math.min(maxFpdaInTarget, Math.max(0, val)) }))}
                    />
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11.5px] pt-1 tabular-nums">
                <span className="text-zinc-400">
                  總額 {Store.formatMoney(grossPolicy, fCur)}
                  {fpdaRedeemVal > 0 ? ` − FPDA ${Store.formatMoney(fpdaRedeemVal, fCur)}` : ''}
                </span>
                <span className="font-bold text-emerald-300">
                  實付 {Store.formatMoney(netCashPay, fCur)}
                </span>
              </div>
            </div>
          )}
        </div>
      );
    };

    const footerContent = editingRuleId ? (
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditingRuleId(null)} className="px-5 py-3 rounded-2xl bg-white/10 text-zinc-200 text-[14px]">返回</button>
        <button type="button" onClick={saveRule} className="flex-1 py-3 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold">儲存預約項目</button>
      </div>
    ) : tab === 'RUN' ? (
      <button
        type="button"
        onClick={handleExecute}
        className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
      >
        一鍵批次執行 ({selectedCount} 項)
      </button>
    ) : (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => openNewRule('EXPENSE')}
          className="py-3 rounded-2xl bg-white text-black text-[13.5px] font-bold flex items-center justify-center gap-1"
        >
          <Icon name="plus" size={15} /> 新增支出／轉帳
        </button>
        <button
          type="button"
          onClick={() => openNewRule('POLICY')}
          className="py-3 rounded-2xl bg-violet-500/20 border border-violet-400/35 text-violet-200 text-[13.5px] font-bold flex items-center justify-center gap-1"
        >
          <Icon name="shield" size={15} /> 新增保單預約
        </button>
      </div>
    );

    const activeCatObj = (state.categories || []).find((c) => c.id === draft.categoryId);
    const activeSubList = activeCatObj && Array.isArray(activeCatObj.subcategories) ? activeCatObj.subcategories : [];

    return (
      <BottomSheet
        open={open}
        title="預約與週期帳務"
        subtitle="月度／年度固定收支、轉撥與保單供款預約"
        maxHeight="90dvh"
        onClose={onClose}
        footer={footerContent}
      >
        <div className="space-y-4">
          {!editingRuleId && (
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: 'RUN', label: `批次執行 (${dueRules.length} 待辦)` },
                { value: 'MANAGE', label: `管理項目 (${(state.splitRules || []).length})` }
              ]}
            />
          )}

          {!editingRuleId && tab === 'RUN' && (
            <div className="space-y-3">
              {(state.splitRules || []).length === 0 ? (
                <div className="py-8 text-center text-[13px] text-zinc-500">尚未建立預約項目，請切至「管理項目」新增。</div>
              ) : (
                <>
                  {dueRules.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11.5px] font-semibold text-amber-300">
                          待執行 ({dueRules.length} · 按截期日排序)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const allDueChecked = dueRules.every(({ rule }) => Boolean(checkedMap[rule.id]));
                            setCheckedMap((prev) => {
                              const next = Object.assign({}, prev);
                              dueRules.forEach(({ rule }) => {
                                next[rule.id] = !allDueChecked;
                              });
                              return next;
                            });
                          }}
                          className="text-[11px] font-semibold text-sky-300 active:opacity-70"
                        >
                          {dueRules.every(({ rule }) => Boolean(checkedMap[rule.id])) ? '全部取消勾選' : '全選待執行'}
                        </button>
                      </div>
                      {dueRules.map(renderRunRow)}
                    </div>
                  )}

                  {doneRules.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="text-[11.5px] font-semibold text-zinc-500 px-1">
                        本期已完成 · 已停用 ({doneRules.length})
                      </div>
                      {doneRules.map(renderRunRow)}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {!editingRuleId && tab === 'MANAGE' && (
            <div className="space-y-2.5">
              {(state.splitRules || []).length === 0 ? (
                <div className="py-8 text-center text-[13px] text-zinc-500">暫無預約規則，點擊下方按鈕新增。</div>
              ) : sortedManageRules.map(({ rule: r, stInfo }) => {
                const badge = getTypeBadge(r.type);
                const polObj = r.type === 'POLICY' ? getPolicyObj(r.policyId) : null;
                const amtDisplay = r.type === 'POLICY'
                  ? Store.formatMoney(Store.round2((r.amount || 0) + (r.medicalRiderAmount || 0)), (polObj && polObj.currency) || r.currency)
                  : Store.formatMoney(r.amount, r.currency);
                const scopeText = r.budgetScope === 'YEARLY_ONLY' ? '僅計年度進度' : r.budgetScope === 'EXCLUDE' ? '不計限值' : '月與年皆計';

                return (
                  <div key={r.id} className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${badge.cls}`}>{badge.label}</span>
                        <span className="text-[14px] font-semibold text-white truncate">{r.name}</span>
                      </div>
                      <div className="text-[11.5px] text-zinc-400 mt-1 tabular-nums flex items-center flex-wrap gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-zinc-200">{amtDisplay}</span>
                        <span>· {stInfo.freqLabel}</span>
                        {(r.type === 'EXPENSE' || r.type === 'POLICY') && (
                          <span className="text-sky-300">· {scopeText}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => openEditRule(r)} className="p-2 rounded-xl bg-white/[0.06] text-zinc-200">
                        <Icon name="edit" size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          Store.deleteSplitRule(r.id);
                          showToast('已刪除預約項目');
                        }}
                        className="p-2 rounded-xl bg-rose-500/15 text-rose-400"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {editingRuleId && (
            <div className="space-y-3.5">
              <div>
                <label className="text-[12px] text-zinc-400 block mb-1">預約類型</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { v: 'EXPENSE', l: '支出' },
                    { v: 'POLICY', l: '保單' },
                    { v: 'TRANSFER', l: '轉撥' },
                    { v: 'INCOME', l: '收入' }
                  ].map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      onClick={() => {
                        setDraft((p) => Object.assign({}, p, {
                          type: o.v,
                          categoryId: o.v === 'INCOME' ? ((incomeCats[0] && incomeCats[0].id) || 'cat_salary') : ((expenseCats[0] && expenseCats[0].id) || 'cat_home'),
                          subCategoryId: ''
                        }));
                      }}
                      className={`py-2 rounded-xl text-[12.5px] font-semibold border transition ${
                        draft.type === o.v ? 'bg-white text-black border-white' : 'bg-black/45 text-zinc-300 border-white/10'
                      }`}
                    >
                      {o.l}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1">項目名稱</label>
                <input
                  type="text"
                  placeholder={draft.type === 'EXPENSE' ? '例如：大廈管理費、家傭薪金、寬頻月費' : draft.type === 'POLICY' ? '例如：宏利基金月供、AIA儲蓄＋醫療年繳' : '例如：每月薪資、撥入家庭戶'}
                  value={draft.name}
                  onChange={(e) => setDraft((p) => Object.assign({}, p, { name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                />
              </div>

              {/* Frequency & Schedule Date */}
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5">
                  <label className="text-[12px] text-zinc-400 block mb-1">週期頻率</label>
                  <select
                    value={draft.frequency}
                    onChange={(e) => {
                      const nextF = e.target.value;
                      setDraft((p) => Object.assign({}, p, {
                        frequency: nextF,
                        budgetScope: nextF === 'YEARLY' ? 'YEARLY_ONLY' : 'BOTH'
                      }));
                    }}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                  >
                    <option value="MONTHLY">每月</option>
                    <option value="YEARLY">每年</option>
                    <option value="MANUAL">手動不限期</option>
                  </select>
                </div>
                {draft.frequency === 'YEARLY' && (
                  <div className="col-span-3">
                    <label className="text-[12px] text-zinc-400 block mb-1">月份</label>
                    <select
                      value={draft.dueMonth}
                      onChange={(e) => setDraft((p) => Object.assign({}, p, { dueMonth: Number(e.target.value) }))}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}月</option>)}
                    </select>
                  </div>
                )}
                {draft.frequency !== 'MANUAL' && (
                  <div className={draft.frequency === 'YEARLY' ? 'col-span-4' : 'col-span-7'}>
                    <label className="text-[12px] text-zinc-400 block mb-1">到期日期</label>
                    <select
                      value={draft.dueDay}
                      onChange={(e) => setDraft((p) => Object.assign({}, p, { dueDay: Number(e.target.value) }))}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d} 日</option>)}
                    </select>
                  </div>
                )}
              </div>

              {/* POLICY-specific fields */}
              {draft.type === 'POLICY' && (
                <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-400/25 space-y-3">
                  <div>
                    <label className="text-[12px] text-violet-200 font-semibold block mb-1">對應保單</label>
                    {policies.length === 0 ? (
                      <div className="text-[12px] text-amber-300">尚未建立保單，請先至「資產 ➔ 定存投資 ➔ 結單同步」匯入保單。</div>
                    ) : (
                      <select
                        value={draft.policyId}
                        onChange={(e) => handleDraftPolicyPick(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                      >
                        <option value="">請選擇保單</option>
                        {policies.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({p.currency})</option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11.5px] text-zinc-300 block mb-1">儲蓄／基金金額</label>
                      <NumericInput
                        size="sm"
                        value={draft.amount}
                        currency={(getPolicyObj(draft.policyId) && getPolicyObj(draft.policyId).currency) || state.meta.baseCurrency}
                        label="保單儲蓄／基金供款額"
                        onChange={(val) => setDraft((p) => Object.assign({}, p, { amount: val }))}
                      />
                    </div>
                    <div>
                      <label className="text-[11.5px] text-rose-300 block mb-1">附加醫療拆單 (選填)</label>
                      <NumericInput
                        size="sm"
                        value={draft.medicalRiderAmount}
                        currency={(getPolicyObj(draft.policyId) && getPolicyObj(draft.policyId).currency) || state.meta.baseCurrency}
                        label="純消費醫療附加保費"
                        onChange={(val) => setDraft((p) => Object.assign({}, p, { medicalRiderAmount: val }))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11.5px] text-zinc-400 block mb-1">儲蓄供滿年份 (選填)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="如 2029（留空持續）"
                        value={draft.savingsEndYear}
                        onChange={(e) => setDraft((p) => Object.assign({}, p, { savingsEndYear: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white tabular-nums outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11.5px] text-zinc-400 block mb-1">預選 FPDA 抵扣來源</label>
                      <select
                        value={draft.fpdaSourcePolicyId}
                        onChange={(e) => setDraft((p) => Object.assign({}, p, { fpdaSourcePolicyId: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[12.5px] text-white outline-none"
                      >
                        <option value="">不預選</option>
                        {policies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Source Account (for TRANSFER / EXPENSE / POLICY) */}
              {draft.type !== 'INCOME' && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">
                    {draft.type === 'TRANSFER' ? '扣款來源帳戶' : '扣款銀行／信用卡'}
                  </label>
                  <select
                    value={draft.fromKey}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      const fP = parseKey(nextFrom, allPayOpts);
                      const tP = parseKey(draft.toKey, bankOpts);
                      const nextSettled = (draft.type === 'TRANSFER' && fP.currency !== tP.currency)
                        ? Store.convertBetweenCurrencies(draft.amount, fP.currency, tP.currency, state)
                        : 0;
                      setDraft((p) => Object.assign({}, p, { fromKey: nextFrom, settledAmount: nextSettled, manualFx: false }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  >
                    {(draft.type === 'TRANSFER' ? bankOpts : allPayOpts).map((o) => (
                      <option key={o.key} value={o.key}>{o.label} ({o.currency})</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Target Account (for INCOME / TRANSFER) */}
              {(draft.type === 'INCOME' || draft.type === 'TRANSFER') && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">目標入帳帳戶</label>
                  <select
                    value={draft.toKey}
                    onChange={(e) => {
                      const nextTo = e.target.value;
                      const fP = parseKey(draft.fromKey, bankOpts);
                      const tP = parseKey(nextTo, bankOpts);
                      const nextSettled = (draft.type === 'TRANSFER' && fP.currency !== tP.currency)
                        ? Store.convertBetweenCurrencies(draft.amount, fP.currency, tP.currency, state)
                        : 0;
                      setDraft((p) => Object.assign({}, p, { toKey: nextTo, settledAmount: nextSettled, manualFx: false }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  >
                    {bankOpts.map((o) => <option key={o.key} value={o.key}>{o.label} ({o.currency})</option>)}
                  </select>
                </div>
              )}

              {/* Amount Input for non-POLICY */}
              {draft.type !== 'POLICY' && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">預設金額</label>
                  <NumericInput
                    value={draft.amount}
                    currency={draft.type === 'INCOME' ? parseKey(draft.toKey, bankOpts).currency : parseKey(draft.fromKey, allPayOpts).currency}
                    label="輸入預設預約金額"
                    quickAdds={[500, 1000, 5000]}
                    onChange={(val) => {
                      const fP = parseKey(draft.fromKey, bankOpts);
                      const tP = parseKey(draft.toKey, bankOpts);
                      const isFx = draft.type === 'TRANSFER' && fP.currency !== tP.currency;
                      const conv = isFx ? Store.convertBetweenCurrencies(val, fP.currency, tP.currency, state) : 0;
                      setDraft((p) => Object.assign({}, p, { amount: val, settledAmount: conv, manualFx: false }));
                    }}
                  />
                </div>
              )}

              {/* Cross-Currency Transfer Target Amount */}
              {draft.type === 'TRANSFER' && (() => {
                const fP = parseKey(draft.fromKey, bankOpts);
                const tP = parseKey(draft.toKey, bankOpts);
                if (!fP.currency || !tP.currency || fP.currency === tP.currency) return null;
                return (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/25 space-y-2">
                    <div className="text-[11.5px] font-semibold text-amber-300">
                      跨幣種實收 ({fP.currency} ➔ {tP.currency})
                    </div>
                    <NumericInput
                      size="sm"
                      value={draft.settledAmount || Store.convertBetweenCurrencies(draft.amount, fP.currency, tP.currency, state)}
                      currency={tP.currency}
                      label={`輸入實收金額 (${tP.currency})`}
                      onChange={(val) => setDraft((p) => Object.assign({}, p, { settledAmount: val, manualFx: true }))}
                      className="!text-emerald-400"
                    />
                  </div>
                );
              })()}

              {/* Category & Sub-Category for EXPENSE / INCOME */}
              {(draft.type === 'EXPENSE' || draft.type === 'INCOME') && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">分類大類</label>
                    <select
                      value={draft.categoryId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const effPool = Store.resolveEffectivePoolId(cid, null, state);
                        setDraft((p) => Object.assign({}, p, { categoryId: cid, subCategoryId: '', poolId: effPool }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      {(draft.type === 'INCOME' ? incomeCats : expenseCats).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">小類別 (選填)</label>
                    <select
                      value={draft.subCategoryId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const effPool = Store.resolveEffectivePoolId(draft.categoryId, sid || null, state);
                        setDraft((p) => Object.assign({}, p, { subCategoryId: sid, poolId: effPool }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      <option value="">不指定</option>
                      {activeSubList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {/* Funding Pool + Budget Progress Scope (for EXPENSE / POLICY) */}
              {(draft.type === 'EXPENSE' || draft.type === 'POLICY') && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">
                      {draft.type === 'POLICY' ? '保單資金池' : '用途資金池'}
                    </label>
                    <select
                      value={draft.poolId}
                      onChange={(e) => setDraft((p) => Object.assign({}, p, { poolId: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                    >
                      {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[12px] text-zinc-400 block mb-1">進度條計入方式</label>
                    <select
                      value={draft.budgetScope}
                      onChange={(e) => setDraft((p) => Object.assign({}, p, { budgetScope: e.target.value }))}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[12.5px] text-white outline-none"
                    >
                      <option value="BOTH">月與年皆計入</option>
                      <option value="YEARLY_ONLY">僅計入年度進度</option>
                      <option value="EXCLUDE">不計入限值進度</option>
                    </select>
                  </div>
                </div>
              )}

              {draft.type === 'POLICY' && Number(draft.medicalRiderAmount || 0) > 0 && (
                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1">醫療附加拆單歸屬資金池</label>
                  <select
                    value={draft.medicalPoolId}
                    onChange={(e) => setDraft((p) => Object.assign({}, p, { medicalPoolId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                  >
                    {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  // ---- Main Ledger View ----
  function LedgerView({ state, onEditTx, showToast }) {
    const { Icon, BottomSheet, NumericInput, useConfirm, useHorizontalSwipe } = window.WealthUI;
    const { confirmDeductions } = useConfirm();
    const Store = window.WealthStore;

    const now = new Date();
    const [viewYear, setViewYear] = useState(now.getFullYear());
    const [viewMonth, setViewMonth] = useState(now.getMonth());
    const [selectedDate, setSelectedDate] = useState(null);
    const [monthExpanded, setMonthExpanded] = useState(false);
    const [filterPendingLoans, setFilterPendingLoans] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedTxId, setExpandedTxId] = useState(null);
    const [splitOpen, setSplitOpen] = useState(false);
    const [scrollSyncedDate, setScrollSyncedDate] = useState(null);
    const [visibleLimit, setVisibleLimit] = useState(60);
    const listScrollRef = useRef(null);
    const scrollRafRef = useRef(null);

    const [settlingTx, setSettlingTx] = useState(null);
    const [settleTargetKey, setSettleTargetKey] = useState('');

    // Dedicated safe editor for Card Bill Payment (主戶找數) & Card Reimbursement (找數歸墊)
    const [editingCardTx, setEditingCardTx] = useState(null);
    const [cardTxDraft, setCardTxDraft] = useState({ amount: 0, date: '', time: '', note: '' });

    const allAccounts = useMemo(() => buildAccountOptions(state, true), [state]);

    const pendingLoans = useMemo(() => {
      return state.transactions.filter(
        (t) => (t.type === 'RECEIVABLE' || t.type === 'PAYABLE') && !t.isLoanSettled
      );
    }, [state.transactions]);

    const scheduledSummary = useMemo(
      () => Store.getScheduledSummary(state),
      [state.splitRules]
    );

    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

    const dayMarkers = useMemo(() => {
      const map = {};
      state.transactions.forEach((tx) => {
        if (!tx.date || !tx.date.startsWith(monthPrefix)) return;
        if (!map[tx.date]) map[tx.date] = { inc: false, exp: false };
        if (tx.type === 'INCOME' || tx.type === 'PAYABLE' || (tx.type === 'LOAN_SETTLEMENT' && tx.settlementDirection === 'IN') || (tx.type === 'INVEST_FLOW' && tx.flowDirection === 'IN') || (tx.type === 'INVEST_SETTLEMENT' && (tx.realizedPnl || 0) >= 0)) {
          map[tx.date].inc = true;
        } else {
          map[tx.date].exp = true;
        }
      });
      return map;
    }, [state.transactions, monthPrefix]);

    const calendarCells = useMemo(() => {
      if (monthExpanded) {
        const firstDay = new Date(viewYear, viewMonth, 1);
        const startPad = firstDay.getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < startPad; i++) cells.push(null);
        for (let d = 1; d <= daysInMonth; d++) {
          cells.push(fmtYMD(new Date(viewYear, viewMonth, d)));
        }
        return cells;
      }
      const focusISO = selectedDate || scrollSyncedDate;
      const anchor = focusISO && (focusISO.startsWith(monthPrefix) || searchQuery.trim() || filterPendingLoans)
        ? parseYMD(focusISO)
        : (viewYear === now.getFullYear() && viewMonth === now.getMonth()
            ? now
            : new Date(viewYear, viewMonth, 1));
      const sunday = new Date(anchor);
      sunday.setDate(anchor.getDate() - anchor.getDay());
      const week = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(sunday);
        d.setDate(sunday.getDate() + i);
        week.push(fmtYMD(d));
      }
      return week;
    }, [viewYear, viewMonth, monthExpanded, selectedDate, scrollSyncedDate, monthPrefix, searchQuery, filterPendingLoans]);

    const visibleTransactions = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return state.transactions.filter((tx) => {
        if (filterPendingLoans) {
          if (!((tx.type === 'RECEIVABLE' || tx.type === 'PAYABLE') && !tx.isLoanSettled)) return false;
        } else if (selectedDate) {
          if (tx.date !== selectedDate) return false;
        } else if (!q) {
          if (!tx.date || !tx.date.startsWith(monthPrefix)) return false;
        }
        if (q) {
          const hay = `${tx.title || ''} ${tx.subCategoryName || ''} ${tx.note || ''} ${tx.counterparty || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }, [state.transactions, filterPendingLoans, selectedDate, monthPrefix, searchQuery]);

    const hasMoreTx = visibleTransactions.length > visibleLimit;
    const displayedTransactions = useMemo(
      () => (hasMoreTx ? visibleTransactions.slice(0, visibleLimit) : visibleTransactions),
      [visibleTransactions, visibleLimit, hasMoreTx]
    );

    const groupedByDate = useMemo(() => {
      const map = new Map();
      displayedTransactions.forEach((tx) => {
        const d = tx.date || Store.todayISO();
        if (!map.has(d)) map.set(d, []);
        map.get(d).push(tx);
      });
      return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    }, [displayedTransactions]);

    const firstGroupDate = groupedByDate.length > 0 ? groupedByDate[0][0] : null;

    // Reset pagination & scroll-synced date cleanly when month/filter/search changes
    useEffect(() => {
      setVisibleLimit(60);
      setScrollSyncedDate(firstGroupDate);
      if (listScrollRef.current) {
        listScrollRef.current.scrollTop = 0;
      }
    }, [viewYear, viewMonth, selectedDate, filterPendingLoans, searchQuery]);

    // Keep scrollSyncedDate valid if transactions list updates
    useEffect(() => {
      if (!selectedDate && !scrollSyncedDate && firstGroupDate) {
        setScrollSyncedDate(firstGroupDate);
      }
    }, [selectedDate, scrollSyncedDate, firstGroupDate]);

    useEffect(() => {
      return () => {
        if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      };
    }, []);

    const handleListScroll = useCallback(() => {
      if (selectedDate) return;
      if (scrollRafRef.current) return;
      scrollRafRef.current = requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const el = listScrollRef.current;
        if (!el) return;
        const containerTop = el.getBoundingClientRect().top;
        const nodes = el.querySelectorAll('[data-ledger-date]');
        if (!nodes.length) return;
        let currentDate = nodes[0].getAttribute('data-ledger-date');
        for (let i = 0; i < nodes.length; i++) {
          const rect = nodes[i].getBoundingClientRect();
          if (rect.top - containerTop <= 28) {
            currentDate = nodes[i].getAttribute('data-ledger-date');
          } else {
            break;
          }
        }
        if (currentDate) {
          setScrollSyncedDate((prev) => (prev === currentDate ? prev : currentDate));
        }
      });
    }, [selectedDate]);

    const shiftMonth = (delta) => {
      const d = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
      setSelectedDate(null);
      setScrollSyncedDate(null);
    };

    const ledgerSwipeHandlers = useHorizontalSwipe(
      () => { if (!searchQuery.trim() && !filterPendingLoans) shiftMonth(1); },
      () => { if (!searchQuery.trim() && !filterPendingLoans) shiftMonth(-1); }
    );

    const getAccountLabel = (tx) => {
      if (tx.accountKind === 'CARD') {
        const c = state.cards.find((x) => x.id === tx.accountId);
        return c ? c.name : '信用卡';
      }
      const a = state.accounts.find((x) => x.id === tx.accountId);
      if (!a) return '帳戶';
      if (a.balances && a.balances.length > 1 && tx.balanceId) {
        const b = a.balances.find((x) => x.id === tx.balanceId);
        if (b) return `${a.name} (${b.currency})`;
      }
      return a.name;
    };

    const getToAccountLabel = (tx) => {
      if (!tx.toAccountId) return null;
      if (tx.toAccountKind === 'CARD') {
        const c = state.cards.find((x) => x.id === tx.toAccountId);
        return c ? c.name : '信用卡';
      }
      const a = state.accounts.find((x) => x.id === tx.toAccountId);
      if (!a) return '目標帳戶';
      if (a.balances && a.balances.length > 1 && tx.toBalanceId) {
        const b = a.balances.find((x) => x.id === tx.toBalanceId);
        if (b) return `${a.name} (${b.currency})`;
      }
      return a.name;
    };

    const getTxTypeMeta = (tx) => {
      if (tx.cardReimbursement) return { label: '跨戶歸墊', cls: 'bg-amber-500/20 text-amber-300' };
      if (tx.type === 'TRANSFER' && tx.toAccountKind === 'CARD') return { label: '主戶找數', cls: 'bg-emerald-500/15 text-emerald-300' };
      if (tx.type === 'TRANSFER') return { label: '帳戶轉帳', cls: 'bg-sky-500/15 text-sky-300' };
      if (tx.type === 'INCOME') return { label: '收入', cls: 'bg-emerald-500/15 text-emerald-300' };
      if (tx.type === 'RECEIVABLE') return { label: '應收代墊', cls: 'bg-amber-500/20 text-amber-300' };
      if (tx.type === 'PAYABLE') return { label: '借貸入帳', cls: 'bg-violet-500/20 text-violet-300' };
      if (tx.type === 'LOAN_SETTLEMENT') return { label: '結清紀錄', cls: 'bg-emerald-500/15 text-emerald-300' };
      if (tx.type === 'INVEST_FLOW') return { label: tx.flowDirection === 'IN' ? '投資回籠' : '定存 / 投資', cls: 'bg-violet-500/20 text-violet-300' };
      if (tx.type === 'INVEST_SETTLEMENT') return { label: '投資結算', cls: 'bg-amber-500/20 text-amber-300' };
      if (tx.type === 'POLICY_CONTRIB') return { label: '保單供款', cls: 'bg-violet-500/20 text-violet-300' };
      return { label: '支出', cls: 'bg-white/10 text-zinc-300' };
    };

    const getCategoryObj = (catId) => state.categories.find((c) => c.id === catId);
    const getPoolObj = (pid) => (pid ? state.pools.find((p) => p.id === pid) : null);

    const openSettleSheet = (tx) => {
      setSettlingTx(tx);
      const match = allAccounts.find((a) => a.kind === 'ACCOUNT' && a.accountId === tx.accountId)
        || allAccounts.find((a) => a.kind === 'ACCOUNT')
        || allAccounts[0];
      setSettleTargetKey(match ? match.key : '');
    };

    const confirmSettleLoan = async () => {
      if (!settlingTx || !settleTargetKey) return;
      const picked = allAccounts.find((a) => a.key === settleTargetKey);
      if (!picked) return;
      if (settlingTx.type === 'PAYABLE' && picked.kind === 'ACCOUNT') {
        const ok = await confirmDeductions([{ accountId: picked.accountId, balanceId: picked.balanceId, delta: -Store.convertBetweenCurrencies(settlingTx.amount, settlingTx.currency, picked.currency, state) }]);
        if (!ok) return;
      }
      Store.settleLoan(settlingTx.id, picked.kind, picked.accountId, picked.balanceId);
      setSettlingTx(null);
      showToast(settlingTx.type === 'RECEIVABLE' ? '已確認收回並更新餘額' : '已確認還款並更新餘額');
    };

    const openCardSettlementEdit = (tx) => {
      const cardAmt = tx.cardReimbursement
        ? (tx.cardReimbursement.amountInCardCur != null ? tx.cardReimbursement.amountInCardCur : tx.settledAmount)
        : (tx.settledAmount != null ? tx.settledAmount : tx.amount);
      setCardTxDraft({
        amount: cardAmt || 0,
        date: tx.date || Store.todayISO(),
        time: tx.time || Store.nowTimeHM(),
        note: tx.note || ''
      });
      setEditingCardTx(tx);
    };

    const handleSaveCardSettlementEdit = () => {
      if (!editingCardTx) return;
      if (Number(cardTxDraft.amount) <= 0) {
        showToast('金額須大於 0');
        return;
      }
      Store.updateCardSettlementTx(editingCardTx.id, {
        amount: Number(cardTxDraft.amount),
        date: cardTxDraft.date,
        time: cardTxDraft.time,
        note: cardTxDraft.note
      });
      setEditingCardTx(null);
      showToast(editingCardTx.cardReimbursement ? '已更新歸墊轉帳並同步餘額' : '已更新信用卡找數並同步餘額');
    };

    const handleDeleteTx = (tx) => {
      const isCardPay = tx.type === 'TRANSFER' && tx.toAccountKind === 'CARD';
      const isReimb = Boolean(tx.cardReimbursement);
      const res = Store.deleteTransaction(tx.id);
      setExpandedTxId(null);
      if (res.mode === 'PAIRED_DELETE') {
        showToast('已刪除紀錄並還原帳戶餘額');
      } else if (res.mode === 'PAIRED_POLICY_DELETE') {
        showToast('已成對撤銷保單供款與醫療拆單，並還原餘額與 FPDA');
      } else if (res.mode === 'REOPEN_LOAN') {
        showToast('已刪除結清紀錄，原單已回復為待收／待還狀態');
      } else if (isCardPay) {
        showToast('已取消找數並還原餘額及卡數');
      } else if (isReimb) {
        showToast('已取消歸墊轉帳');
      } else {
        showToast('已刪除並還原餘額');
      }
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Frozen Top Section: Month Nav, Banners & Scroll-Synced Calendar */}
        <div className="shrink-0 space-y-2.5 pb-2.5 border-b border-white/[0.06] bg-black z-10">
        {/* Row 1: Un-Truncated Month Nav & Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="w-8 h-8 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15 shrink-0"
            >
              <Icon name="chevronLeft" size={15} />
            </button>
            <button
              type="button"
              onClick={() => setMonthExpanded(!monthExpanded)}
              className="px-2.5 h-8 rounded-full bg-[#141417] border border-white/[0.08] flex items-center gap-1 text-[13px] font-semibold text-white whitespace-nowrap shrink-0"
            >
              <span>{viewYear}年{viewMonth + 1}月</span>
              <Icon name="chevronDown" size={13} className={`transition-transform ${monthExpanded ? 'rotate-180' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="w-8 h-8 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15 shrink-0"
            >
              <Icon name="chevronRight" size={15} />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSplitOpen(true)}
              className={`px-2.5 h-8 rounded-full border flex items-center gap-1 text-[12px] whitespace-nowrap transition active:opacity-80 ${
                scheduledSummary.level === 'OVERDUE'
                  ? 'bg-rose-500/15 border-rose-500/50 text-rose-300 font-semibold'
                  : scheduledSummary.level === 'URGENT'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 font-semibold'
                  : 'bg-[#141417] border-white/[0.08] text-zinc-200 font-medium'
              }`}
            >
              <Icon name="calendar" size={13} />
              <span>預約</span>
              {scheduledSummary.pendingCount > 0 && (
                <span
                  className={`ml-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center tabular-nums ${
                    scheduledSummary.level === 'OVERDUE'
                      ? 'bg-rose-500 text-white'
                      : scheduledSummary.level === 'URGENT'
                      ? 'bg-amber-400 text-black'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {scheduledSummary.pendingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setSearchQuery(''); }}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                searchOpen ? 'bg-white text-black border-white' : 'bg-[#141417] border-white/[0.08] text-zinc-300'
              }`}
            >
              <Icon name="search" size={14} />
            </button>
            <button
              type="button"
              onClick={() => Store.togglePrivacy()}
              className="w-8 h-8 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15"
            >
              <Icon name={state.meta.privacyMode ? 'eyeOff' : 'eye'} size={14} />
            </button>
          </div>
        </div>

        {/* Row 2: Slim Pending Loans Banner */}
        {pendingLoans.length > 0 && (
          <button
            type="button"
            onClick={() => setFilterPendingLoans(!filterPendingLoans)}
            className={`w-full px-3.5 py-2 rounded-2xl border flex items-center justify-between text-[12px] font-medium transition whitespace-nowrap ${
              filterPendingLoans
                ? 'bg-amber-400 text-black border-amber-300 font-semibold'
                : 'bg-amber-500/10 text-amber-300 border-amber-400/25'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Icon name="users" size={14} />
              待收 / 待還 {pendingLoans.length} 筆
            </span>
            <span className="text-[11px] opacity-80">{filterPendingLoans ? '顯示全部' : '只看未結清'}</span>
          </button>
        )}

        {/* Search Bar */}
        {searchOpen && (
          <div className="relative">
            <input
              type="text"
              placeholder="搜尋標題、小類別、對象或備註…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#141417] border border-white/[0.12] text-[14px] text-white outline-none"
              autoFocus
            />
          </div>
        )}

        {/* Calendar Strip */}
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] px-2.5 py-2">
          <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[10.5px] text-zinc-500">
            {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((iso, idx) => {
              if (!iso) return <div key={`empty_${idx}`} className="h-9" />;
              const dNum = Number(iso.slice(8, 10));
              const isToday = iso === Store.todayISO();
              const isSelected = iso === selectedDate;
              const isScrollActive = !selectedDate && iso === scrollSyncedDate;
              const inCurrentMonth = iso.startsWith(monthPrefix);
              const mark = dayMarkers[iso];
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(isSelected ? null : iso)}
                  className={`h-9 rounded-xl flex flex-col items-center justify-center relative transition ${
                    isSelected
                      ? 'bg-white text-black font-bold shadow-sm'
                      : isScrollActive
                      ? 'bg-sky-400/20 text-sky-200 font-bold border border-sky-300/55'
                      : isToday
                      ? 'bg-white/[0.09] text-white font-semibold border border-white/15'
                      : inCurrentMonth
                      ? 'text-zinc-200 active:bg-white/10'
                      : 'text-zinc-600'
                  }`}
                >
                  <span className="text-[13px] tabular-nums leading-none">{dNum}</span>
                  <div className="flex gap-0.5 mt-1 h-1">
                    {mark && mark.exp && <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-rose-600' : 'bg-rose-400'}`} />}
                    {mark && mark.inc && <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-emerald-600' : 'bg-emerald-400'}`} />}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedDate && (
            <div className="mt-2 pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11.5px]">
              <span className="text-zinc-400 tabular-nums">已篩選 {formatGroupDate(selectedDate)}</span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-sky-300 font-semibold"
              >
                顯示全月
              </button>
            </div>
          )}
        </div>
        </div>

        {/* Scrollable Transaction List (Syncs Frozen Calendar on Scroll) */}
        <div
          ref={listScrollRef}
          onScroll={handleListScroll}
          {...ledgerSwipeHandlers}
          className="flex-1 min-h-0 overflow-y-auto app-scroll-main pt-3 pb-6"
        >
        {groupedByDate.length === 0 ? (
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] py-12 text-center text-[13px] text-zinc-500">
            {selectedDate ? `${selectedDate} 尚無收支紀錄` : '本月尚無紀錄，點擊底部 ＋ 快速記帳'}
          </div>
        ) : (
          <div className="space-y-3.5">
            {groupedByDate.map(([dateIso, list]) => (
              <div key={dateIso} data-ledger-date={dateIso} className="space-y-1.5">
                <div className="px-1 flex items-center justify-between text-[12px] text-zinc-400">
                  <span className="font-medium">{formatGroupDate(dateIso)}</span>
                  <span className="tabular-nums text-zinc-500">{list.length} 筆</span>
                </div>

                <div className="rounded-2xl bg-[#111114] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                  {list.map((tx) => {
                    const isExpanded = expandedTxId === tx.id;
                    const cat = getCategoryObj(tx.categoryId);
                    const isLoan = tx.type === 'RECEIVABLE' || tx.type === 'PAYABLE';
                    const isSettlement = tx.type === 'LOAN_SETTLEMENT';
                    const isInvestFlow = tx.type === 'INVEST_FLOW';
                    const isInvestSettle = tx.type === 'INVEST_SETTLEMENT';
                    const isPolicyContrib = tx.type === 'POLICY_CONTRIB';
                    const isPositive = tx.type === 'INCOME' || tx.type === 'PAYABLE' || (isSettlement && tx.settlementDirection === 'IN') || (isInvestFlow && tx.flowDirection === 'IN') || (isInvestSettle && (tx.realizedPnl || 0) >= 0);
                    const isTransfer = tx.type === 'TRANSFER';
                    const isReimb = Boolean(tx.cardReimbursement);
                    const isCardPay = isTransfer && tx.toAccountKind === 'CARD';
                    const showPoolTag = tx.type === 'EXPENSE' || tx.type === 'RECEIVABLE' || isPolicyContrib;
                    const pool = showPoolTag ? getPoolObj(tx.poolId) : null;
                    const fromLabel = getAccountLabel(tx);
                    const toLabel = isTransfer ? getToAccountLabel(tx) : null;
                    const typeMeta = getTxTypeMeta(tx);
                    const poolSettleBank = pool ? Store.getPoolSettlementLabel(pool.id, state) : null;
                    const reimbCardObj = isReimb && tx.cardReimbursement.cardId
                      ? state.cards.find((c) => c.id === tx.cardReimbursement.cardId)
                      : null;
                    const isCrossCurTx = Boolean(tx.settledCurrency && tx.currency && tx.settledCurrency !== tx.currency);

                    const iconName = isPolicyContrib
                      ? 'shield'
                      : isTransfer
                      ? 'swap'
                      : (isInvestFlow || isInvestSettle)
                      ? 'trend'
                      : isLoan || isSettlement
                      ? 'users'
                      : (cat ? cat.icon : 'tag');
                    const iconColor = isPolicyContrib
                      ? '#8B5CF6'
                      : isReimb
                      ? '#FBBF24'
                      : isCardPay
                      ? '#34D399'
                      : isTransfer
                      ? '#38BDF8'
                      : isInvestSettle
                      ? ((tx.realizedPnl || 0) >= 0 ? '#34D399' : '#FB7185')
                      : isInvestFlow
                      ? '#A78BFA'
                      : isLoan
                      ? '#FBBF24'
                      : isSettlement
                      ? '#34D399'
                      : (cat ? cat.color : '#9CA3AF');

                    return (
                      <div key={tx.id}>
                        <button
                          type="button"
                          onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                          className={`w-full px-3.5 py-3 flex items-start justify-between gap-3 text-left transition ${
                            isExpanded ? 'bg-[#1B1B23]' : 'active:bg-white/[0.03]'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center shrink-0 mt-0.5" style={{ color: iconColor }}>
                              <Icon name={iconName} size={17} />
                            </div>
                            <div className="min-w-0 flex-1">
                              {/* Full Un-Truncated Title (Wraps cleanly up to 2 lines) */}
                              <div className="flex items-start gap-1.5 flex-wrap">
                                <span className="text-[14px] font-semibold text-white leading-snug break-words">
                                  {tx.title}
                                </span>
                                {isReimb && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/20 text-amber-300 whitespace-nowrap shrink-0">
                                    {tx.cardReimbursement.cleared ? '已清帳' : '歸墊'}
                                  </span>
                                )}
                                {isCardPay && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 whitespace-nowrap shrink-0">
                                    找數
                                  </span>
                                )}
                                {isLoan && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                                      tx.isLoanSettled
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : 'bg-amber-500/20 text-amber-300'
                                    }`}
                                  >
                                    {tx.isLoanSettled
                                      ? '已結清'
                                      : `${tx.type === 'RECEIVABLE' ? '待收' : '待還'}${tx.counterparty ? '·' + tx.counterparty : ''}`}
                                  </span>
                                )}
                                {isPolicyContrib && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-violet-500/20 text-violet-300 whitespace-nowrap shrink-0">
                                    保單供款
                                  </span>
                                )}
                                {isSettlement && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-500/15 text-emerald-300 whitespace-nowrap shrink-0">
                                    結清
                                  </span>
                                )}
                                {!isTransfer && tx.accountKind === 'CARD' && tx.billingBucket && (
                                  <span className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold whitespace-nowrap shrink-0 ${
                                    tx.billingBucket === 'BILLED' ? 'bg-amber-500/15 text-amber-300' : 'bg-sky-500/15 text-sky-300'
                                  }`}>
                                    {Store.cardStatementLabel(tx)}{tx.billingReview ? ' · 核對' : ''}
                                  </span>
                                )}
                              </div>

                              {/* Line 2: Explicit Transfer Flow OR Account + Pool + Time */}
                              {isTransfer && toLabel ? (
                                <div className="text-[11.5px] text-zinc-300 mt-1 flex items-center flex-wrap gap-x-1 gap-y-0.5 leading-snug">
                                  <span>{fromLabel}</span>
                                  <span className={isReimb ? 'text-amber-400 font-bold' : 'text-sky-400 font-bold'}>➔</span>
                                  <span className={isCardPay || isReimb ? 'text-emerald-300 font-medium' : 'text-zinc-200'}>{toLabel}</span>
                                  <span className="text-zinc-500">· {tx.time || ''}</span>
                                </div>
                              ) : (
                                <div className="text-[11.5px] text-zinc-400 mt-0.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                                  <span>{fromLabel}</span>
                                  {pool && (
                                    <span className="inline-flex items-center gap-1 text-zinc-400">
                                      ·
                                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: pool.color }} />
                                      {pool.name}
                                    </span>
                                  )}
                                  <span className="text-zinc-500">· {tx.time || ''}</span>
                                </div>
                              )}

                              {/* Line 3: Compact Inline Note Preview (Collapsed View) */}
                              {!isExpanded && tx.note && (
                                <div className="text-[11px] text-zinc-500 mt-1 line-clamp-1 truncate">
                                  {tx.note}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0 pt-0.5">
                            <div
                              className={`text-[14.5px] font-semibold tabular-nums whitespace-nowrap ${
                                isPositive
                                  ? 'text-emerald-400'
                                  : isInvestSettle
                                  ? 'text-rose-400'
                                  : isReimb
                                  ? 'text-amber-300'
                                  : isTransfer
                                  ? 'text-sky-300'
                                  : 'text-white'
                              }`}
                            >
                              {isTransfer
                                ? Store.formatMoney(tx.amount, tx.currency)
                                : Store.formatMoney(isPositive ? tx.amount : -tx.amount, tx.currency, { showPlus: isPositive })}
                            </div>
                            {isCrossCurTx && (
                              <div className="text-[10px] text-amber-300/80 tabular-nums mt-0.5 whitespace-nowrap">
                                ➔ {Store.formatMoney(tx.settledAmount, tx.settledCurrency)}
                              </div>
                            )}
                          </div>
                        </button>

                        {/* Complete Elevated Detail Card on Single Tap (Zero Need to Open Edit) */}
                        {isExpanded && (
                          <div className="px-3.5 pb-3.5 pt-2.5 bg-[#1B1B23] border-t border-white/[0.08] space-y-3">
                            <div className="rounded-xl bg-[#111116] border border-white/[0.08] p-3 space-y-2 text-[12px]">
                              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.06]">
                                <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${typeMeta.cls}`}>
                                  {typeMeta.label}
                                </span>
                                <span className="text-[11.5px] text-zinc-400 tabular-nums">
                                  {tx.date} · {tx.time || '--:--'}
                                </span>
                              </div>

                              {/* Full Transfer Flow OR Account */}
                              {isTransfer && toLabel ? (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">資金流向</span>
                                  <span className="text-zinc-100 font-medium text-right break-words">
                                    {fromLabel} <span className="text-amber-400 font-bold">➔</span> {toLabel}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">{tx.accountKind === 'CARD' ? '刷卡卡片' : '關聯帳戶'}</span>
                                  <span className="text-zinc-100 font-medium text-right break-words">{fromLabel}</span>
                                </div>
                              )}

                              {/* Cross-Currency Exact Amounts */}
                              {isCrossCurTx && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">跨幣種折算</span>
                                  <span className="text-amber-300 font-medium tabular-nums text-right">
                                    {Store.formatMoney(tx.amount, tx.currency)} ➔ {Store.formatMoney(tx.settledAmount, tx.settledCurrency)}
                                  </span>
                                </div>
                              )}

                              {/* Category -> Sub-Category */}
                              {cat && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">分類項目</span>
                                  <span className="text-zinc-100 text-right">
                                    {cat.name}{tx.subCategoryName ? ` ▸ ${tx.subCategoryName}` : ''}
                                  </span>
                                </div>
                              )}

                              {/* Funding Pool + Bound Settlement Bank */}
                              {pool && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">用途分類</span>
                                  <span className="text-zinc-100 text-right inline-flex items-center justify-end gap-1.5 flex-wrap">
                                    <span className="inline-flex items-center gap-1 font-medium">
                                      <span className="w-2 h-2 rounded-full" style={{ background: pool.color }} />
                                      {pool.name}
                                    </span>
                                    {poolSettleBank && (
                                      <span className="text-[11px] text-emerald-300">（{poolSettleBank}找數）</span>
                                    )}
                                  </span>
                                </div>
                              )}

                              {/* Credit Card Billing Period */}
                              {!isTransfer && tx.accountKind === 'CARD' && tx.billingBucket && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">入帳帳期</span>
                                  <span className={`font-semibold ${tx.billingBucket === 'BILLED' ? 'text-amber-300' : 'text-sky-300'}`}>
                                    {Store.cardStatementLabel(tx)} · {tx.billingBucket === 'BILLED' ? '已出帳' : '未出帳'}
                                  </span>
                                </div>
                              )}

                              {/* Card Payment Applied Breakdown (Billed vs Unbilled) */}
                              {isCardPay && (tx.billedApplied > 0 || tx.unbilledApplied > 0) && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">抵扣明細</span>
                                  <span className="text-emerald-300 font-medium tabular-nums text-right">
                                    {[
                                      tx.billedApplied > 0 ? `已出帳 ${Store.formatMoney(tx.billedApplied, tx.settledCurrency || tx.currency)}` : null,
                                      tx.unbilledApplied > 0 ? `未出帳 ${Store.formatMoney(tx.unbilledApplied, tx.settledCurrency || tx.currency)}` : null
                                    ].filter(Boolean).join(' · ')}
                                  </span>
                                </div>
                              )}

                              {/* Policy Contribution Breakdown (FPDA Offset & Actual Cash Paid) */}
                              {isPolicyContrib && (
                                <div className="space-y-1.5">
                                  {tx.linkedPolicyName && (
                                    <div className="flex items-start justify-between gap-3">
                                      <span className="text-zinc-500 shrink-0">目標保單</span>
                                      <span className="text-violet-300 font-medium text-right">{tx.linkedPolicyName}</span>
                                    </div>
                                  )}
                                  {tx.fpdaRedeem && tx.fpdaRedeem.amountInTargetCur > 0 && (
                                    <div className="flex items-start justify-between gap-3">
                                      <span className="text-zinc-500 shrink-0">FPDA 抵扣</span>
                                      <span className="text-emerald-300 font-medium tabular-nums text-right">
                                        -{Store.formatMoney(tx.fpdaRedeem.amountInTargetCur, tx.currency)}（{tx.fpdaRedeem.sourcePolicyName}）
                                      </span>
                                    </div>
                                  )}
                                  {tx.cashPaidAmount != null && tx.cashPaidAmount !== tx.amount && (
                                    <div className="flex items-start justify-between gap-3">
                                      <span className="text-zinc-500 shrink-0">帳戶實付</span>
                                      <span className="text-white font-semibold tabular-nums text-right">
                                        {Store.formatMoney(tx.cashPaidAmount, tx.currency)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* One-Time Investment Settlement Note */}
                              {isInvestSettle && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">帳戶餘額影響</span>
                                  <span className="text-amber-300 font-medium text-right">僅作績效統計，不影響帳戶餘額</span>
                                </div>
                              )}

                              {/* Reimbursement Target Card Info */}
                              {isReimb && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">對應信用卡</span>
                                  <span className="text-amber-300 font-medium text-right">
                                    {reimbCardObj ? reimbCardObj.name : '信用卡'} · {tx.cardReimbursement.cleared ? '已隨主戶找數清帳' : '待主戶找數'}
                                  </span>
                                </div>
                              )}

                              {/* Loan Counterparty & Status */}
                              {(isLoan || isSettlement) && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-zinc-500 shrink-0">往來對象</span>
                                  <span className="text-amber-300 font-medium text-right">
                                    {tx.counterparty || '未指定對象'}
                                    {isLoan && `（${tx.isLoanSettled ? '已結清' : (tx.type === 'RECEIVABLE' ? '待收回' : '待償還')}）`}
                                  </span>
                                </div>
                              )}

                              {/* Full Un-Truncated Note */}
                              {tx.note && (
                                <div className="pt-1.5 border-t border-white/[0.06] space-y-0.5">
                                  <div className="text-[11px] text-zinc-500">備註說明</div>
                                  <div className="text-[12.5px] text-zinc-200 leading-relaxed break-words">
                                    {tx.note}
                                  </div>
                                </div>
                              )}
                            </div>

                            {isLoan && !tx.isLoanSettled && (
                              <button
                                type="button"
                                onClick={() => openSettleSheet(tx)}
                                className="w-full py-2.5 rounded-xl bg-emerald-400 text-black text-[13px] font-bold"
                              >
                                {tx.type === 'RECEIVABLE' ? '確認收回款項' : '確認已還款'}
                              </button>
                            )}

                            {isLoan && tx.isLoanSettled && (
                              <button
                                type="button"
                                onClick={() => {
                                  Store.unsettleLoan(tx.id);
                                  showToast('已撤銷結清並回復為待收／待還狀態');
                                }}
                                className="w-full py-2.5 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 text-[13px] font-semibold flex items-center justify-center gap-1.5"
                              >
                                <Icon name="undo" size={14} />
                                {tx.type === 'RECEIVABLE' ? '撤銷收回（回復待收狀態）' : '撤銷還款（回復待還狀態）'}
                              </button>
                            )}

                            <div className="flex gap-2">
                              {!isSettlement && (isCardPay || isReimb) && (
                                <button
                                  type="button"
                                  onClick={() => openCardSettlementEdit(tx)}
                                  className="flex-1 py-2.5 rounded-xl bg-white/[0.10] text-white text-[12.5px] font-medium flex items-center justify-center gap-1"
                                >
                                  <Icon name="edit" size={14} /> 調整金額 / 備註
                                </button>
                              )}
                              {!isSettlement && !isInvestFlow && !isInvestSettle && !isPolicyContrib && !isCardPay && !isReimb && (
                                <button
                                  type="button"
                                  onClick={() => onEditTx(tx)}
                                  className="flex-1 py-2.5 rounded-xl bg-white/[0.10] text-white text-[12.5px] font-medium flex items-center justify-center gap-1"
                                >
                                  <Icon name="edit" size={14} /> 編輯
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(tx)}
                                className="flex-1 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-400 text-[12.5px] font-medium flex items-center justify-center gap-1"
                              >
                                <Icon name={isCardPay || isReimb ? 'undo' : 'trash'} size={14} />
                                {isLoan && tx.isLoanSettled
                                  ? '成對刪除原單與結清'
                                  : isSettlement
                                  ? '刪除並回復原單待收'
                                  : isCardPay
                                  ? '撤銷找數'
                                  : isReimb
                                  ? '撤銷歸墊'
                                  : isPolicyContrib
                                  ? (tx.pairedTxId ? '成對撤銷保單與醫療' : '撤銷保單供款並還原')
                                  : '刪除並還原餘額'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {hasMoreTx && (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="w-full py-3 rounded-2xl bg-[#141417] border border-white/[0.08] text-[13px] font-medium text-zinc-300 active:bg-white/10"
              >
                顯示更多紀錄（尚餘 {visibleTransactions.length - visibleLimit} 筆）
              </button>
            )}
          </div>
        )}
        </div>

        <SplitRulesSheet
          open={splitOpen}
          state={state}
          onClose={() => setSplitOpen(false)}
          showToast={showToast}
        />

        <BottomSheet
          open={Boolean(settlingTx)}
          title={settlingTx && settlingTx.type === 'RECEIVABLE' ? '選擇收款入帳帳戶' : '選擇還款扣款帳戶'}
          subtitle={settlingTx ? `${settlingTx.title} · ${Store.formatMoney(settlingTx.amount, settlingTx.currency)}` : ''}
          onClose={() => setSettlingTx(null)}
          footer={
            <button
              type="button"
              onClick={confirmSettleLoan}
              className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold"
            >
              確認結清
            </button>
          }
        >
          <div className="space-y-2">
            {allAccounts.map((opt) => {
              const sel = opt.key === settleTargetKey;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSettleTargetKey(opt.key)}
                  className={`w-full px-4 py-3 rounded-2xl border flex items-center justify-between text-left ${
                    sel ? 'bg-white text-black border-white' : 'bg-black/45 text-white border-white/10'
                  }`}
                >
                  <div>
                    <div className="text-[14px] font-semibold">{opt.label}</div>
                    <div className={`text-[11px] ${sel ? 'text-zinc-600' : 'text-zinc-400'}`}>{opt.sublabel}</div>
                  </div>
                  <div className="text-[13px] font-semibold tabular-nums">
                    {settlingTx && Store.formatMoney(Store.convertBetweenCurrencies(settlingTx.amount, settlingTx.currency, opt.currency, state), opt.currency)}
                  </div>
                </button>
              );
            })}
          </div>
        </BottomSheet>

        {/* Dedicated Safe Editor Sheet for Card Bill Payment / Reimbursement (Never misroutes to Transfer Editor) */}
        <BottomSheet
          open={Boolean(editingCardTx)}
          title={editingCardTx && editingCardTx.cardReimbursement ? '調整跨戶歸墊轉帳' : '調整信用卡找數'}
          subtitle={editingCardTx ? `${getAccountLabel(editingCardTx)} ➔ ${getToAccountLabel(editingCardTx) || ''}` : ''}
          onClose={() => setEditingCardTx(null)}
          footer={
            <button
              type="button"
              onClick={handleSaveCardSettlementEdit}
              className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
            >
              儲存修改並同步餘額
            </button>
          }
        >
          {editingCardTx && (() => {
            const editCur = editingCardTx.cardReimbursement
              ? ((state.cards.find((c) => c.id === editingCardTx.cardReimbursement.cardId) || {}).currency || editingCardTx.settledCurrency || state.meta.baseCurrency)
              : (editingCardTx.settledCurrency || editingCardTx.currency);
            return (
              <div className="space-y-4">
                <div className="px-3.5 py-3 rounded-xl bg-black/50 border border-white/[0.08] flex items-center justify-between gap-2 text-[13px]">
                  <span className="text-zinc-400 shrink-0">固定流向</span>
                  <span className="font-semibold text-white truncate">
                    {getAccountLabel(editingCardTx)} <span className="text-amber-400">➔</span> <span className="text-emerald-300">{getToAccountLabel(editingCardTx)}</span>
                  </span>
                </div>

                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">
                    {editingCardTx.cardReimbursement ? '歸墊金額' : '找數金額'} ({editCur})
                  </label>
                  <NumericInput
                    size="lg"
                    value={cardTxDraft.amount}
                    currency={editCur}
                    label={editingCardTx.cardReimbursement ? `調整歸墊金額 (${editCur})` : `調整找數金額 (${editCur})`}
                    onChange={(val) => setCardTxDraft((p) => Object.assign({}, p, { amount: val }))}
                    className="!text-emerald-400"
                  />
                </div>

                <div className="grid grid-cols-12 gap-2.5">
                  <div className="col-span-7 min-w-0">
                    <label className="text-[11.5px] text-zinc-400 block mb-1.5">日期</label>
                    <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-2 overflow-hidden">
                      <span className="text-[14.5px] font-semibold text-white tabular-nums truncate">
                        {formatDisplayDate(cardTxDraft.date)}
                      </span>
                      <Icon name="calendar" size={16} className="text-zinc-400 shrink-0" />
                      <input
                        type="date"
                        value={cardTxDraft.date}
                        onChange={(e) => {
                          if (e.target.value) setCardTxDraft((p) => Object.assign({}, p, { date: e.target.value }));
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="col-span-5 min-w-0">
                    <label className="text-[11.5px] text-zinc-400 block mb-1.5">時間</label>
                    <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-1.5 overflow-hidden">
                      <span className="text-[14.5px] font-semibold text-white tabular-nums truncate">
                        {cardTxDraft.time}
                      </span>
                      <span className="text-[11px] text-zinc-400 shrink-0">▾</span>
                      <input
                        type="time"
                        value={cardTxDraft.time}
                        onChange={(e) => {
                          if (e.target.value) setCardTxDraft((p) => Object.assign({}, p, { time: e.target.value }));
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[12px] text-zinc-400 block mb-1.5">備註</label>
                  <input
                    type="text"
                    value={cardTxDraft.note}
                    onChange={(e) => setCardTxDraft((p) => Object.assign({}, p, { note: e.target.value }))}
                    placeholder="選填備註"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                  />
                </div>

                <p className="text-[11.5px] text-zinc-500">
                  如需更換扣款戶口或取消本筆紀錄，請直接使用「撤銷」並於信用卡頁重新操作。
                </p>
              </div>
            );
          })()}
        </BottomSheet>
      </div>
    );
  }

  window.WealthLedger = { LedgerView, TransactionEditorSheet };
})();
