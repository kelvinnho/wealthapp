(function () {
  'use strict';

  const { useState, useMemo, useCallback, useRef, useEffect } = React;

  function downloadLedger() {
    const store = window.WealthStore;
    const url = URL.createObjectURL(new Blob([store.exportJSON()], { type:'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `wealth-backup-${store.todayISO()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatSyncTimestamp(iso) {
    if (!iso) return '尚未同步';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatStorageBytes(bytes) {
    const kb = Math.max(1, Math.round((Number(bytes) || 0) / 1024));
    return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
  }

  // ---- 2-Step Minimal Onboarding Flow (+ One-Tap New-Device Cloud Restore) ----
  function OnboardingFlow({ onFinish, showToast }) {
    const { BottomSheet, Icon } = window.WealthUI;
    const Store = window.WealthStore;
    const Cloud = window.WealthCloud;
    const [step, setStep] = useState(1);
    const [currency, setCurrency] = useState('MOP');
    const [restoreOpen, setRestoreOpen] = useState(false);
    const [restoreToken, setRestoreToken] = useState('');
    const [restoreGistId, setRestoreGistId] = useState('');
    const [restorePass, setRestorePass] = useState('');
    const [restoreBusy, setRestoreBusy] = useState(false);
    const [restoreErr, setRestoreErr] = useState('');

    const handleCloudRestore = async () => {
      if (!restoreToken.trim()) {
        setRestoreErr('請先貼上 GitHub Token');
        return;
      }
      setRestoreBusy(true);
      setRestoreErr('');
      try {
        const res = await Cloud.pullFromCloud({
          token: restoreToken.trim(),
          gistId: restoreGistId.trim(),
          passphrase: restorePass
        });
        setRestoreOpen(false);
        if (showToast) showToast(`已從雲端還原 ${res.txCount} 筆紀錄（${res.yearsCount} 個年份檔）`);
      } catch (err) {
        setRestoreErr(err && err.message ? err.message : '雲端還原失敗');
      } finally {
        setRestoreBusy(false);
      }
    };

    return (
      <div className="h-full w-full bg-black text-white flex flex-col justify-between px-6 safe-top" style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}>
        <div className="pt-8 space-y-6">
          <div className="flex items-center gap-2">
            <span className={`h-1 flex-1 rounded-full ${step >= 1 ? 'bg-white' : 'bg-white/15'}`} />
            <span className={`h-1 flex-1 rounded-full ${step >= 2 ? 'bg-white' : 'bg-white/15'}`} />
          </div>

          {step === 1 ? (
            <div className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold tracking-tight">選擇主計價幣種</h1>
                <p className="text-[14px] text-zinc-400 mt-1.5">所有跨幣種總資產與報表將自動折算為此幣種，日後可隨時調整。</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {Store.CURRENCIES.map((c) => {
                  const sel = currency === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setCurrency(c.code)}
                      className={`p-4 rounded-2xl border text-left transition ${
                        sel ? 'bg-white text-black border-white' : 'bg-[#141417] text-white border-white/10'
                      }`}
                    >
                      <div className="text-[18px] font-bold">{c.code}</div>
                      <div className={`text-[12px] mt-0.5 ${sel ? 'text-zinc-600' : 'text-zinc-400'}`}>
                        {c.name} · {c.symbol}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold tracking-tight">選擇初始帳本</h1>
                <p className="text-[14px] text-zinc-400 mt-1.5">資料存於本機 IndexedDB，並可啟用 GitHub 加密雲端備份。</p>
              </div>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setRestoreOpen(true)}
                  className="w-full p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-white text-left active:scale-[0.99] transition"
                >
                  <div className="flex items-center gap-2 text-[16px] font-bold text-emerald-300">
                    <Icon name="cloud" size={18} />
                    <span>從 GitHub 雲端還原（換機專用）</span>
                  </div>
                  <div className="text-[12px] text-zinc-300 mt-1">輸入 Token（與加密密碼），自動拉回所有年份歷史帳目與設定</div>
                </button>
                <button
                  type="button"
                  onClick={() => onFinish(currency, true)}
                  className="w-full p-5 rounded-2xl bg-white text-black text-left active:scale-[0.99] transition"
                >
                  <div className="text-[16px] font-bold">載入通用範例體驗</div>
                  <div className="text-[12px] text-zinc-600 mt-1">含多幣種銀行卡、電子錢包、信用卡、分類小類與資金池設定</div>
                </button>
                <button
                  type="button"
                  onClick={() => onFinish(currency, false)}
                  className="w-full p-5 rounded-2xl bg-[#141417] border border-white/15 text-white text-left active:scale-[0.99] transition"
                >
                  <div className="text-[16px] font-bold">建立空白帳本</div>
                  <div className="text-[12px] text-zinc-400 mt-1">從零開始建立屬於你的銀包與記帳流程</div>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="pt-4">
          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-4 rounded-2xl bg-white text-black text-[15px] font-bold"
            >
              下一步
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full py-3.5 rounded-2xl bg-white/10 text-zinc-300 text-[14px] font-medium"
            >
              返回上一步
            </button>
          )}
        </div>

        <BottomSheet
          open={restoreOpen}
          title="從 GitHub 加密雲端還原"
          subtitle="留空 Gist ID 將自動尋找您帳號內的 Wealth 備份"
          onClose={() => setRestoreOpen(false)}
          footer={
            <button
              type="button"
              disabled={restoreBusy}
              onClick={handleCloudRestore}
              className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold disabled:opacity-50"
            >
              {restoreBusy ? '正在下載並解密還原…' : '立即還原全部帳本'}
            </button>
          }
        >
          <div className="space-y-3.5">
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">GitHub Personal Access Token（僅需 Gist 權限）</label>
              <input
                type="password"
                placeholder="ghp_... 或 github_pat_..."
                value={restoreToken}
                onChange={(e) => setRestoreToken(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none font-mono"
              />
            </div>
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">端對端加密密碼（若原機有設定請填寫）</label>
              <input
                type="password"
                placeholder="未啟用加密可留空"
                value={restorePass}
                onChange={(e) => setRestorePass(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
              />
            </div>
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">非公開列出的 Gist ID（留空自動搜尋）</label>
              <input
                type="text"
                placeholder="留空自動偵測帳號中的備份 Gist"
                value={restoreGistId}
                onChange={(e) => setRestoreGistId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none font-mono"
              />
            </div>
            {restoreErr && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-[12px] text-rose-300">
                {restoreErr}
              </div>
            )}
          </div>
        </BottomSheet>
      </div>
    );
  }

  // ---- Reusable Icon (25 Vector + Free Emoji) & 12-Color Picker ----
  function CategoryIconColorPicker({ icon, color, onChangeIcon, onChangeColor }) {
    const { Icon, SegmentedControl } = window.WealthUI;
    const Store = window.WealthStore;

    const isEmojiIcon = typeof icon === 'string' && (icon.startsWith('emoji:') || /[^\x00-\x7F]/.test(icon));
    const currentEmoji = isEmojiIcon ? (icon.startsWith('emoji:') ? icon.slice(6) : icon) : '';
    const [mode, setMode] = useState(isEmojiIcon ? 'EMOJI' : 'VECTOR');
    const [customEmoji, setCustomEmoji] = useState(currentEmoji);

    useEffect(() => {
      if (isEmojiIcon) {
        setCustomEmoji(currentEmoji);
      }
    }, [icon]);

    const applyCustomEmoji = (raw) => {
      const trimmed = String(raw || '').trim();
      setCustomEmoji(trimmed);
      if (trimmed) {
        // Take first grapheme/emoji cluster cleanly
        const chars = Array.from(trimmed);
        const picked = chars.slice(0, 2).join('');
        onChangeIcon(`emoji:${picked}`);
      }
    };

    return (
      <div className="space-y-3">
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: 'VECTOR', label: `精選圖示 (${Store.CATEGORY_ICONS.length})` },
            { value: 'EMOJI', label: '自由 Emoji' }
          ]}
        />

        {mode === 'VECTOR' ? (
          <div className="grid grid-cols-5 gap-1.5">
            {Store.CATEGORY_ICONS.map((ic) => {
              const sel = icon === ic.id;
              return (
                <button
                  key={ic.id}
                  type="button"
                  onClick={() => onChangeIcon(ic.id)}
                  className={`py-2 px-1 rounded-xl border flex flex-col items-center gap-1 transition ${
                    sel
                      ? 'bg-emerald-400 text-black border-emerald-400 font-bold shadow-sm'
                      : 'bg-black/45 text-zinc-300 border-white/10 active:bg-white/10'
                  }`}
                >
                  <Icon name={ic.id} size={17} />
                  <span className="text-[10.5px] leading-none">{ic.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">自由輸入任何 Emoji（可用 iPhone 鍵盤挑選）</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="輸入或貼上 Emoji，如 🧋⚽👶"
                  value={customEmoji}
                  onChange={(e) => applyCustomEmoji(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[15px] text-white outline-none"
                />
                {currentEmoji && (
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/15"
                    style={{ background: color + '22' }}
                  >
                    <Icon name={icon} size={22} />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {(Store.CATEGORY_EMOJIS || []).map((em) => {
                const val = `emoji:${em}`;
                const sel = icon === val || icon === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setCustomEmoji(em);
                      onChangeIcon(val);
                    }}
                    className={`h-10 rounded-xl border flex items-center justify-center text-[19px] transition ${
                      sel
                        ? 'bg-emerald-400/25 border-emerald-400 scale-105'
                        : 'bg-black/45 border-white/10 active:bg-white/10'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="text-[11.5px] text-zinc-400 block mb-1.5">識別顏色 ({Store.POOL_COLORS.length} 色)</label>
          <div className="grid grid-cols-6 gap-2 justify-items-center">
            {Store.POOL_COLORS.map((col) => {
              const sel = color === col;
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => onChangeColor(col)}
                  className={`w-8 h-8 rounded-full border-2 transition flex items-center justify-center ${
                    sel ? 'border-white scale-110 ring-2 ring-emerald-400/50' : 'border-transparent active:scale-95'
                  }`}
                  style={{ background: col }}
                  aria-label={`顏色 ${col}`}
                >
                  {sel && <Icon name="check" size={14} strokeWidth={3} className="text-white" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ---- Settings Sub-Sheet A: Categories & Sub-Categories Full Manager ----
  function CategoryManagerSheet({ open, state, onClose, showToast }) {
    const { Icon, BottomSheet, SegmentedControl } = window.WealthUI;
    const Store = window.WealthStore;

    const [catType, setCatType] = useState('EXPENSE');
    const [selectedCatId, setSelectedCatId] = useState(null);
    const [addingCat, setAddingCat] = useState(false);
    const [editStyleOpen, setEditStyleOpen] = useState(false);

    const [catDraft, setCatDraft] = useState({ name: '', icon: 'utensils', color: '#10B981', defaultPoolId: 'pool_liquid' });
    const [newSubName, setNewSubName] = useState('');
    const [newSubPool, setNewSubPool] = useState('');

    const list = useMemo(() => state.categories.filter((c) => c.type === catType), [state.categories, catType]);
    const activeCat = useMemo(() => list.find((c) => c.id === selectedCatId) || null, [list, selectedCatId]);

    const poolName = (pid) => {
      const p = state.pools.find((x) => x.id === pid);
      return p ? p.name : '未指定';
    };

    const startNewCat = () => {
      setSelectedCatId(null);
      setEditStyleOpen(false);
      setAddingCat(true);
      setCatDraft({
        name: '',
        icon: catType === 'INCOME' ? 'coins' : 'utensils',
        color: Store.POOL_COLORS[list.length % Store.POOL_COLORS.length],
        defaultPoolId: (state.pools[0] && state.pools[0].id) || 'pool_liquid'
      });
    };

    const handleAddCat = () => {
      if (!catDraft.name.trim()) {
        showToast('請輸入大類別名稱');
        return;
      }
      const created = Store.addCategory(Object.assign({}, catDraft, { type: catType }));
      setAddingCat(false);
      setSelectedCatId(created.id);
      setEditStyleOpen(false);
      showToast(`已新增分類「${created.name}」`);
    };

    const handleQuickAddSub = () => {
      const cleanName = newSubName.trim();
      if (!cleanName || !activeCat) return;
      Store.addSubcategory(activeCat.id, { name: cleanName, defaultPoolId: newSubPool || null });
      setNewSubName('');
      setNewSubPool('');
      showToast(`已新增小類別「${cleanName}」`);
    };

    const hasPendingSub = Boolean(activeCat && newSubName.trim().length > 0);

    const footerContent = addingCat ? (
      <div className="flex gap-2">
        <button type="button" onClick={() => setAddingCat(false)} className="px-5 py-3 rounded-2xl bg-white/10 text-zinc-200 text-[14px]">返回</button>
        <button type="button" onClick={handleAddCat} className="flex-1 py-3 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold">確認建立分類</button>
      </div>
    ) : activeCat ? (
      hasPendingSub ? (
        <button
          type="button"
          onClick={handleQuickAddSub}
          className="w-full py-3.5 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold active:scale-[0.99] transition"
        >
          確認新增小類別「{newSubName.trim()}」
        </button>
      ) : (
        <button type="button" onClick={() => { setSelectedCatId(null); setEditStyleOpen(false); }} className="w-full py-3 rounded-2xl bg-white text-black text-[14px] font-bold">完成並返回分類列表</button>
      )
    ) : (
      <button type="button" onClick={startNewCat} className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold flex items-center justify-center gap-1.5">
        <Icon name="plus" size={16} /> 新增{catType === 'INCOME' ? '收入' : '支出'}大類別
      </button>
    );

    return (
      <BottomSheet
        open={open}
        title={addingCat ? '新增分類與圖示' : '分類與用途設定'}
        subtitle={addingCat ? '自由配搭 25 款精選圖示、Emoji 與識別色' : '設定各分類的圖示、小類及預設用途'}
        onClose={() => { setSelectedCatId(null); setAddingCat(false); setEditStyleOpen(false); onClose(); }}
        footer={footerContent}
      >
        <div className="space-y-4">
          {!activeCat && !addingCat && (
            <>
              <SegmentedControl
                value={catType}
                onChange={(v) => { setCatType(v); setSelectedCatId(null); }}
                options={[
                  { value: 'EXPENSE', label: '支出分類' },
                  { value: 'INCOME', label: '收入分類' }
                ]}
              />
              <div className="space-y-2">
                {list.map((cat) => {
                  const pObj = state.pools.find((p) => p.id === cat.defaultPoolId);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => { setSelectedCatId(cat.id); setEditStyleOpen(false); setNewSubName(''); setNewSubPool(''); }}
                      className="w-full p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-3 text-left active:bg-white/[0.06]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0" style={{ color: cat.color }}>
                          <Icon name={cat.icon} size={19} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-white truncate">{cat.name}</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-1.5 truncate">
                            <span>{(cat.subcategories || []).length} 個小類</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              {pObj && <span className="w-1.5 h-1.5 rounded-full" style={{ background: pObj.color }} />}
                              用途：{poolName(cat.defaultPoolId)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Icon name="chevronRight" size={16} className="text-zinc-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {addingCat && (
            <div className="space-y-3.5">
              {/* Live Icon + Name Preview Pill */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-black/45 border border-white/[0.08]">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: catDraft.color + '24', color: catDraft.color }}
                >
                  <Icon name={catDraft.icon} size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-zinc-400">預覽效果</div>
                  <div className="text-[15px] font-bold text-white truncate">
                    {catDraft.name.trim() || '新分類名稱'}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">大類別名稱</label>
                <input
                  type="text"
                  placeholder="例如：日常飲食、子女教育、咖啡飲品"
                  value={catDraft.name}
                  onChange={(e) => setCatDraft((p) => Object.assign({}, p, { name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                />
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">預設用途分類</label>
                <select
                  value={catDraft.defaultPoolId}
                  onChange={(e) => setCatDraft((p) => Object.assign({}, p, { defaultPoolId: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                >
                  {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              <CategoryIconColorPicker
                icon={catDraft.icon}
                color={catDraft.color}
                onChangeIcon={(ic) => setCatDraft((p) => Object.assign({}, p, { icon: ic }))}
                onChangeColor={(col) => setCatDraft((p) => Object.assign({}, p, { color: col }))}
              />
            </div>
          )}

          {activeCat && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: (activeCat.color || '#60A5FA') + '24', color: activeCat.color || '#60A5FA' }}
                    >
                      <Icon name={activeCat.icon} size={20} />
                    </div>
                    <span className="text-[13px] font-semibold text-zinc-200 truncate">大類別基本設定</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditStyleOpen((p) => !p)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-[11.5px] font-semibold text-sky-300"
                    >
                      {editStyleOpen ? '收起圖示' : '換圖示／顏色'}
                    </button>
                    {list.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`確定刪除大類別「${activeCat.name}」？`)) {
                            Store.deleteCategory(activeCat.id);
                            setSelectedCatId(null);
                            setEditStyleOpen(false);
                            showToast('已刪除分類');
                          }
                        }}
                        className="text-[11.5px] text-rose-400"
                      >
                        刪除
                      </button>
                    )}
                  </div>
                </div>

                {editStyleOpen && (
                  <div className="pt-2 border-t border-white/[0.08]">
                    <CategoryIconColorPicker
                      icon={activeCat.icon}
                      color={activeCat.color || '#60A5FA'}
                      onChangeIcon={(ic) => Store.updateCategory(activeCat.id, { icon: ic })}
                      onChangeColor={(col) => Store.updateCategory(activeCat.id, { color: col })}
                    />
                  </div>
                )}

                <input
                  type="text"
                  value={activeCat.name}
                  onChange={(e) => Store.updateCategory(activeCat.id, { name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
                />
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">預設用途分類</label>
                  <select
                    value={activeCat.defaultPoolId || ''}
                    onChange={(e) => {
                      Store.updateCategory(activeCat.id, { defaultPoolId: e.target.value });
                      showToast('已更新預設用途');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
                  >
                    {state.pools.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Sub-categories: Quick-Add Placed at TOP (Never Covered by iOS Keyboard) */}
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold text-zinc-300">
                  預設小類別 ({(activeCat.subcategories || []).length})
                </div>

                {/* Add new sub-category inline box (TOP Position + Enter Submit + Smart Footer Sync) */}
                <div className="p-3 rounded-xl bg-white/[0.04] border border-dashed border-white/15 space-y-2.5">
                  <div className="text-[11px] font-semibold text-emerald-300">新增小類別快選項</div>
                  <input
                    type="text"
                    enterKeyHint="done"
                    placeholder="輸入小類別名稱（如：午餐、泊車）"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddSub();
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                  />
                  <div className="flex gap-2">
                    <select
                      value={newSubPool}
                      onChange={(e) => setNewSubPool(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/[0.12] text-[12px] text-zinc-200 outline-none"
                    >
                      <option value="">沿用大類預設</option>
                      {state.pools.map((p) => <option key={p.id} value={p.id}>指定：{p.name}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={handleQuickAddSub}
                      className="px-4 py-2 rounded-xl bg-emerald-400 text-black text-[12.5px] font-bold shrink-0"
                    >
                      新增
                    </button>
                  </div>
                </div>

                {(activeCat.subcategories || []).map((sub) => (
                  <div key={sub.id} className="p-3 rounded-xl bg-black/45 border border-white/[0.08] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-white truncate">{sub.name}</span>
                      <button
                        type="button"
                        onClick={() => Store.deleteSubcategory(activeCat.id, sub.id)}
                        className="p-1 text-zinc-500 active:text-rose-400"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                    <select
                      value={sub.defaultPoolId || ''}
                      onChange={(e) => {
                        Store.updateSubcategory(activeCat.id, sub.id, { defaultPoolId: e.target.value || null });
                        showToast(`已更新「${sub.name}」預設用途`);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-black/60 border border-white/10 text-[12px] text-zinc-200 outline-none"
                    >
                      <option value="">沿用大類預設（{poolName(activeCat.defaultPoolId)}）</option>
                      {state.pools.map((p) => <option key={p.id} value={p.id}>獨立指定：{p.name}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  // ---- Settings Sub-Sheet B: Funding Pools & Settlement Accounts Manager ----
  function PoolManagerSheet({ open, state, onClose, showToast }) {
    const { Icon, BottomSheet } = window.WealthUI;
    const Store = window.WealthStore;
    const baseCur = state.meta.baseCurrency || 'MOP';

    const [editingId, setEditingId] = useState(null);
    const [draft, setDraft] = useState({ name: '', color: '#34D399', limitPeriod: 'MONTH', monthlyLimit: '', annualLimit: '', settlementKey: '', note: '' });
    const limitField = draft.limitPeriod === 'YEAR' ? 'annualLimit' : 'monthlyLimit';

    const bankBalances = useMemo(() => {
      const list = [];
      state.accounts.forEach((a) => {
        (a.balances || []).forEach((b) => {
          list.push({
            key: `${a.id}::${b.id}`,
            accId: a.id,
            balId: b.id,
            label: `${a.name} · ${b.currency} (${Store.formatMoney(b.amount, b.currency)})`
          });
        });
      });
      return list;
    }, [state.accounts]);

    const startNew = () => {
      setEditingId('NEW');
      setDraft({
        name: '',
        color: Store.POOL_COLORS[state.pools.length % Store.POOL_COLORS.length],
        limitPeriod: 'MONTH',
        annualLimit: '',
        monthlyLimit: '',
        settlementKey: '',
        note: ''
      });
    };

    const startEdit = (p) => {
      setEditingId(p.id);
      setDraft({
        name: p.name,
        color: p.color || '#34D399',
        limitPeriod: p.limitPeriod || 'MONTH',
        annualLimit: p.annualLimit > 0 ? String(p.annualLimit) : '',
        monthlyLimit: p.monthlyLimit != null && Number(p.monthlyLimit) > 0 ? String(p.monthlyLimit) : '',
        settlementKey: p.settlementAccountId ? `${p.settlementAccountId}::${p.settlementBalanceId || ''}` : '',
        note: p.note || ''
      });
    };

    const handleSave = () => {
      if (!draft.name.trim()) {
        showToast('請輸入用途名稱');
        return;
      }
      const rawLim = draft[limitField].trim();
      let parsedLim = null;
      if (rawLim !== '') {
        const n = Number(rawLim);
        if (!Number.isFinite(n) || n < 0) {
          showToast('理想限值須為 0 或正數');
          return;
        }
        parsedLim = n > 0 ? Store.round2(n) : null;
      }
      const [accId, balId] = draft.settlementKey ? draft.settlementKey.split('::') : [null, null];
      const payload = {
        name: draft.name.trim(),
        color: draft.color,
        limitPeriod: draft.limitPeriod,
        [limitField]: parsedLim,
        note: draft.note.trim(),
        settlementAccountId: accId || null,
        settlementBalanceId: balId || null
      };
      if (editingId === 'NEW') {
        Store.addPool(payload);
        showToast('已新增用途分類');
      } else if (editingId) {
        Store.updatePool(editingId, payload);
        showToast('已更新用途、限值及找數設定');
      }
      setEditingId(null);
    };

    const footerContent = editingId ? (
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditingId(null)} className="px-5 py-3 rounded-2xl bg-white/10 text-zinc-200 text-[14px]">返回</button>
        <button type="button" onClick={handleSave} className="flex-1 py-3 rounded-2xl bg-emerald-400 text-black text-[15px] font-bold">儲存設定</button>
      </div>
    ) : (
      <button type="button" onClick={startNew} className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold flex items-center justify-center gap-1.5">
        <Icon name="plus" size={16} /> 新增用途分類
      </button>
    );

    return (
      <BottomSheet
        open={open}
        title="資金池與找數戶口管理"
        subtitle="設定各用途的限額週期、金額及找數戶口"
        onClose={() => { setEditingId(null); onClose(); }}
        footer={footerContent}
      >
        {!editingId ? (
          <div className="space-y-2.5">
            {state.pools.map((p) => {
              const settleLabel = Store.getPoolSettlementLabel(p.id, state);
              const annual = p.limitPeriod === 'YEAR';
              const limit = annual ? p.annualLimit : p.monthlyLimit;
              return (
                <div key={p.id} className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                      <span className="text-[14px] font-semibold text-white truncate">{p.name}</span>
                    </div>
                    <div className="text-[11.5px] text-zinc-400 mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 tabular-nums">
                      <span>
                        {annual ? '年度限額 ' : '每月限額 '}
                        <span className={limit > 0 ? 'text-sky-300 font-semibold' : 'text-zinc-500'}>
                          {limit > 0 ? Store.formatMoney(limit, baseCur) : '不設限'}
                        </span>
                      </span>
                      <span className="text-zinc-600">·</span>
                      <span className="truncate">
                        找數戶口：<span className={settleLabel ? 'text-emerald-300 font-medium' : 'text-zinc-500'}>{settleLabel || '未綁定'}</span>
                      </span>
                    </div>
                    {p.note && <div className="text-[11px] text-zinc-500 mt-0.5 truncate">{p.note}</div>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" aria-label={`編輯${p.name}`} onClick={() => startEdit(p)} className="p-2 rounded-xl bg-white/[0.06] text-zinc-200">
                      <Icon name="edit" size={15} />
                    </button>
                    {state.pools.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`確定刪除用途分類「${p.name}」？`)) {
                            Store.deletePool(p.id);
                            showToast('已刪除用途分類');
                          }
                        }}
                        className="p-2 rounded-xl bg-rose-500/15 text-rose-400"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">用途名稱</label>
              <input
                type="text"
                placeholder="例如：資金中樞、家庭日用、自由消費"
                value={draft.name}
                onChange={(e) => setDraft((p) => Object.assign({}, p, { name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
              />
            </div>
            <div>
              <label htmlFor="pool-limit-period" className="text-[12px] text-zinc-400 block mb-1.5">限額週期</label>
              <select id="pool-limit-period" value={draft.limitPeriod}
                onChange={e => setDraft({ ...draft, limitPeriod: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white">
                <option value="MONTH">每月限額</option>
                <option value="YEAR">只設年度限額</option>
              </select>
            </div>
            <div>
              <label htmlFor="pool-limit-amount" className="text-[12px] text-zinc-400 block mb-1.5">{draft.limitPeriod === 'YEAR' ? '全年' : '每月'}理想限值（{baseCur}）</label>
              <input
                id="pool-limit-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="留空或填 0 表示不設限"
                value={draft[limitField]}
                onChange={(e) => setDraft({ ...draft, [limitField]: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white tabular-nums outline-none"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                {draft.limitPeriod === 'YEAR' ? '全年共用這筆限額，只在年度報表計算剩餘及超支。' : '年度報表會以每月限額乘以 12 計算全年目標。'}
              </p>
            </div>
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">綁定預設找數銀行戶口</label>
              <select
                value={draft.settlementKey}
                onChange={(e) => setDraft((p) => Object.assign({}, p, { settlementKey: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[14px] text-white outline-none"
              >
                <option value="">不指定（手動結算）</option>
                {bankBalances.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
              <p className="text-[11px] text-zinc-500 mt-1.5">
                刷信用卡消費並歸屬至此池時，系統即可自動彙總此戶口應撥付的找數金額。
              </p>
            </div>
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">識別色</label>
              <div className="flex gap-2.5 flex-wrap">
                {Store.POOL_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setDraft((p) => Object.assign({}, p, { color: col }))}
                    className={`w-8 h-8 rounded-full border-2 ${draft.color === col ? 'border-white scale-110' : 'border-transparent'}`}
                    style={{ background: col }}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="text-[12px] text-zinc-400 block mb-1.5">備註</label>
              <input
                type="text"
                placeholder="例如：管理費、水電與超市買菜"
                value={draft.note}
                onChange={(e) => setDraft((p) => Object.assign({}, p, { note: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white outline-none"
              />
            </div>
          </div>
        )}
      </BottomSheet>
    );
  }

  // ---- Settings Sub-Sheet C: Cloud Sync (GitHub Private Gist + AES-256 E2EE + IndexedDB) ----
  function CloudSyncSheet({ open, state, onClose, showToast }) {
    const { Icon, BottomSheet, SegmentedControl } = window.WealthUI;
    const Store = window.WealthStore;
    const Cloud = window.WealthCloud;

    const [tab, setTab] = useState('SYNC'); // SYNC | CONFIG | GUIDE
    const [cloudStatus, setCloudStatus] = useState(() => Cloud.getStatus());

    const [tokenInput, setTokenInput] = useState('');
    const [gistIdInput, setGistIdInput] = useState('');
    const [passInput, setPassInput] = useState('');
    const [rememberInput, setRememberInput] = useState(false);
    const [showSecrets, setShowSecrets] = useState(false);

    const [conflictManifest, setConflictManifest] = useState(null);
    const [revisions, setRevisions] = useState([]);
    const [revLoading, setRevLoading] = useState(false);
    const [revOpen, setRevOpen] = useState(false);
    const [opError, setOpError] = useState('');

    useEffect(() => {
      return Cloud.subscribe((next) => setCloudStatus(next));
    }, []);

    useEffect(() => {
      if (!open || cloudStatus.restoring) return;
      const curCfg = Cloud.getConfig();
      setTokenInput(curCfg.token || '');
      setGistIdInput(curCfg.gistId || '');
      setPassInput(curCfg.passphrase || '');
      setRememberInput(Cloud.getStatus().remembered);
      setShowSecrets(false);
      setConflictManifest(null);
      setOpError('');
      setRevOpen(false);
      setTab(Cloud.getStatus().configured ? 'SYNC' : 'CONFIG');
    }, [open, cloudStatus.restoring]);

    const storageStats = useMemo(() => Store.getStorageStats(), [state, open]);

    const handleConnectSave = async () => {
      setOpError('');
      setConflictManifest(null);
      try {
        const prior = Cloud.getConfig();
        if (prior.passphrase && prior.gistId === gistIdInput.trim() && prior.passphrase !== passInput &&
            !window.confirm('更換同步密碼？下次成功上傳後，最新備份的所有年份將使用新密碼。舊版本仍須使用舊密碼。')) return;
        const res = await Cloud.testAndConnect({
          token: tokenInput,
          gistId: gistIdInput,
          passphrase: passInput,
          rememberDevice: rememberInput
        });
        setGistIdInput(res.gistId || '');
        if (res.mode === 'NEEDS_RECOVERY') {
          setOpError(res.recoveryReason + '。已暫停自動備份。請核對密碼，或從「還原舊版本」取回完整版本。');
          setTab('SYNC');
        } else if (res.mode === 'CREATED_NEW') {
          showToast(`已建立加密雲端備份（@${res.username}）`);
          setTab('SYNC');
        } else if (res.mode === 'FOUND_EXISTING') {
          showToast(`已自動尋獲帳號既有備份（@${res.username}）`);
          if (res.remoteManifest && res.remoteManifest.updatedAt) {
            setConflictManifest(res.remoteManifest);
          }
          setTab('SYNC');
        } else {
          showToast(`雲端連線驗證成功（@${res.username}）`);
          setTab('SYNC');
        }
      } catch (err) {
        setOpError(err && err.message ? err.message : '連線失敗');
      }
    };

    const handlePush = async (force) => {
      setOpError('');
      try {
        const res = await Cloud.pushToCloud({ force: Boolean(force), expectedVersion: conflictManifest?.expectedVersion, reason: 'MANUAL' });
        if (res && res.conflict) {
          setConflictManifest(res.remoteManifest);
          showToast('偵測到雲端有更新版本，請確認同步方向');
          return;
        }
        if (!res?.ok) return;
        setConflictManifest(null);
        showToast(
          `上雲成功：${res.accountCount} 帳戶 · ${res.cardCount} 卡 · ${res.txCount} 筆明細${res.encrypted ? ' · AES-256' : ''}`
        );
      } catch (err) {
        setOpError(err && err.message ? err.message : '上傳失敗');
      }
    };

    const handlePull = async (sha) => {
      setOpError('');
      const confirmMsg = sha
        ? '確定還原至此舊版本？本機尚未備份的改動將會被覆蓋。'
        : '確定從雲端還原最新版本覆蓋本機帳本？';
      if (!window.confirm(confirmMsg)) return;
      try {
        const res = await Cloud.pullFromCloud({ sha: sha || null });
        if (!res?.ok) return;
        setConflictManifest(null);
        showToast(`已還原 ${res.txCount} 筆紀錄（${res.yearsCount} 個年份檔）`);
      } catch (err) {
        setOpError(err && err.message ? err.message : '還原失敗');
      }
    };

    const handleLoadRevisions = async () => {
      if (revOpen) {
        setRevOpen(false);
        return;
      }
      setRevOpen(true);
      setRevLoading(true);
      setOpError('');
      try {
        const list = await Cloud.listRevisions();
        setRevisions(list);
      } catch (err) {
        setOpError(err && err.message ? err.message : '無法讀取歷史版本');
      } finally {
        setRevLoading(false);
      }
    };

    const handleCopyGistId = () => {
      if (!cloudStatus.gistId) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cloudStatus.gistId).then(() => showToast('已複製 Gist ID')).catch(() => {});
      }
    };

    return (
      <BottomSheet
        open={open}
        title="雲端自動同步與本機儲存"
        subtitle="IndexedDB 本機大容量 ＋ GitHub Private Gist 分年備份"
        maxHeight="90dvh"
        onClose={onClose}
      >
        <div className="space-y-4">
          <SegmentedControl
            value={tab}
            onChange={(v) => { setTab(v); setOpError(''); }}
            options={[
              { value: 'SYNC', label: '同步控制' },
              { value: 'CONFIG', label: '連線與加密' },
              { value: 'GUIDE', label: '設定教學' }
            ]}
          />

          {opError && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-[12px] text-rose-200 leading-relaxed">
              {opError}
            </div>
          )}

          {/* ================= TAB 1: SYNC STATUS & VERSION ROLLBACK ================= */}
          {tab === 'SYNC' && (
            <div className="space-y-3.5">
              {/* Local + Cloud Health Summary */}
              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">本機資料庫引擎</span>
                  <span className="font-semibold text-emerald-300 tabular-nums">
                    {storageStats.engine} · {formatStorageBytes(storageStats.approxBytes)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">資料分年結構</span>
                  <span className="text-zinc-200 tabular-nums">
                    {storageStats.txCount} 筆明細（{Math.max(1, storageStats.yearsCount)} 個年份檔）
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-zinc-400">雲端連線帳號</span>
                  <span className="font-semibold text-white">
                    {cloudStatus.configured ? `@${cloudStatus.username || 'GitHub'}` : (cloudStatus.locked ? '已綁定，待解鎖' : '尚未連線')}
                  </span>
                </div>
                {cloudStatus.configured && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">端對端加密保護</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        cloudStatus.encrypted
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        {cloudStatus.encrypted ? 'AES-256-GCM 已啟用' : '未設加密密碼'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">最近一次同步</span>
                      <span className="text-zinc-200 tabular-nums">
                        {formatSyncTimestamp(cloudStatus.lastSyncAt)}
                        {cloudStatus.lastSyncDirection ? ` (${cloudStatus.lastSyncDirection === 'PUSH' ? '上雲' : '還原'})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400 shrink-0">非公開列出的 Gist ID</span>
                      <button
                        type="button"
                        onClick={handleCopyGistId}
                        className="text-[11.5px] font-mono text-sky-300 truncate max-w-[190px] underline underline-offset-2"
                      >
                        {cloudStatus.gistId}
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Conflict Warning Banner (Anti-Overwrite Protection) */}
              {conflictManifest && (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/40 space-y-2.5">
                  <div className="text-[13px] font-bold text-amber-200">偵測到雲端已有更新（或既有）備份</div>
                  <div className="text-[11.5px] text-zinc-200 leading-relaxed tabular-nums">
                    雲端時間：{formatSyncTimestamp(conflictManifest.updatedAt)} · 共 {conflictManifest.txCount || 0} 筆紀錄。為避免誤覆蓋舊資料，請明確選擇方向：
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={cloudStatus.busy}
                      onClick={() => handlePull(null)}
                      className="py-2.5 rounded-xl bg-emerald-400 text-black text-[12.5px] font-bold"
                    >
                      以雲端還原本機
                    </button>
                    <button
                      type="button"
                      disabled={cloudStatus.busy}
                      onClick={() => handlePush(true)}
                      className="py-2.5 rounded-xl bg-white/10 border border-white/15 text-amber-200 text-[12.5px] font-semibold"
                    >
                      強制本機覆蓋雲端
                    </button>
                  </div>
                </div>
              )}

              {!cloudStatus.configured ? (
                <div className="p-5 rounded-2xl bg-white/[0.04] border border-dashed border-white/15 text-center space-y-3">
                  <div className="text-[13px] text-zinc-300">{cloudStatus.locked ? '已綁定，待解鎖' : '尚未連結 GitHub Gist 雲端備份'}</div>
                  <div className="flex gap-2 justify-center">
                    <button
                      type="button"
                      onClick={() => setTab('CONFIG')}
                      className="px-4 py-2 rounded-xl bg-white text-black text-[13px] font-bold"
                    >
                      {cloudStatus.locked ? '解鎖同步' : '前往設定連線'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('GUIDE')}
                      className="px-4 py-2 rounded-xl bg-white/10 text-zinc-200 text-[13px] font-medium"
                    >
                      查看申請步驟
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Manual Sync Action Buttons */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={cloudStatus.busy}
                      onClick={() => handlePush(false)}
                      className="py-3 rounded-2xl bg-emerald-400 text-black text-[13.5px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition disabled:opacity-50"
                    >
                      <Icon name="upload" size={15} />
                      <span>{cloudStatus.busy ? '同步中…' : '立即上傳備份'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={cloudStatus.busy}
                      onClick={() => handlePull(null)}
                      className="py-3 rounded-2xl bg-white/10 border border-white/15 text-white text-[13.5px] font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition disabled:opacity-50"
                    >
                      <Icon name="download" size={15} />
                      <span>從雲端還原</span>
                    </button>
                  </div>

                  {/* Automation Toggles */}
                  <div className="rounded-2xl bg-black/45 border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => Cloud.updatePreferences({ autoDaily: !cloudStatus.autoDaily })}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-white">每日自動上雲</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">每天首次開啟 App 時自動背景備份一次</div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        cloudStatus.autoDaily ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'
                      }`}>
                        {cloudStatus.autoDaily ? '已開啟' : '關閉'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => Cloud.updatePreferences({ autoOnChange: !cloudStatus.autoOnChange })}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-white">記帳變更後自動上雲</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">解鎖後，帳目變更 15 秒後自動備份</div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        cloudStatus.autoOnChange ? 'bg-sky-400 text-black' : 'bg-white/10 text-zinc-400'
                      }`}>
                        {cloudStatus.autoOnChange ? '已開啟' : '關閉'}
                      </span>
                    </button>
                  </div>

                  {/* Git Revision History Rollback (Version Upgrade Safety Net!) */}
                  <div className="rounded-2xl bg-black/45 border border-white/[0.08] overflow-hidden">
                    <button
                      type="button"
                      onClick={handleLoadRevisions}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-left active:bg-white/[0.04]"
                    >
                      <div>
                        <div className="text-[13.5px] font-semibold text-white">還原舊版本</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">可一鍵回復至過去 15 次任一雲端備份點</div>
                      </div>
                      <Icon name="chevronDown" size={15} className={`text-zinc-400 transition-transform ${revOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {revOpen && (
                      <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
                        {revLoading ? (
                          <div className="py-5 text-center text-[12px] text-zinc-400">正在載入 Git 版本紀錄…</div>
                        ) : revisions.length === 0 ? (
                          <div className="py-5 text-center text-[12px] text-zinc-500">尚無歷史版本</div>
                        ) : (
                          revisions.map((rv, idx) => (
                            <div key={rv.sha} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
                              <div className="min-w-0">
                                <div className="text-zinc-200 font-medium tabular-nums">
                                  {formatSyncTimestamp(rv.committedAt)}
                                  {idx === 0 && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">最新</span>}
                                </div>
                                <div className="text-[10.5px] text-zinc-500 font-mono">
                                  #{rv.sha.slice(0, 7)} · +{rv.additions} / -{rv.deletions}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={cloudStatus.busy}
                                onClick={() => handlePull(rv.sha)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/10 text-zinc-100 text-[11px] font-semibold active:bg-white/20 shrink-0"
                              >
                                還原此版
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================= TAB 2: CONNECTION & E2EE CONFIG ================= */}
          {tab === 'CONFIG' && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-[11.5px] text-emerald-200 leading-relaxed flex items-start gap-2">
                <Icon name="shield" size={16} className="shrink-0 mt-0.5 text-emerald-300" />
                <span>
                  {cloudStatus.locked && <strong>已綁定，待解鎖。 </strong>}
                  首次建立會立即上傳已加密帳本。有連結的人可讀取 Gist 的加密檔案。舊版曾上傳的明文仍可能保存在 GitHub 歷史版本。
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12px] text-zinc-400">GitHub Token（僅需 Gist 讀寫權限）</label>
                  <button
                    type="button"
                    onClick={() => setShowSecrets((p) => !p)}
                    className="text-[11px] text-sky-300"
                  >
                    {showSecrets ? '隱藏明文' : '顯示明文'}
                  </button>
                </div>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  placeholder="貼上 ghp_... 或 github_pat_..."
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white font-mono outline-none"
                />
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">端對端加密密碼（上傳必填）</label>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  placeholder="輸入同步密碼以上傳加密備份"
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13.5px] text-white outline-none"
                />
                <p className="text-[11px] text-amber-300/85 mt-1">
                  請務必妥善保存（如存於 iPhone 密碼 App），遺忘加密密碼將無法解密還原雲端備份。
                </p>
              </div>

              <div>
                <label className="text-[12px] text-zinc-400 block mb-1.5">非公開列出的 Gist ID（首次設定請留空）</label>
                <input
                  type="text"
                  placeholder="留空會自動尋找既有備份或建立全新非公開列出的 Gist"
                  value={gistIdInput}
                  onChange={(e) => setGistIdInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] text-white font-mono outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 text-[13px] text-white">
                <input type="checkbox" className="mt-1" checked={rememberInput}
                  disabled={cloudStatus.busy || cloudStatus.restoring}
                  onChange={e => {
                    const checked = e.target.checked;
                    try {
                      if (!checked && Cloud.getStatus().remembered) Cloud.forgetDevice();
                      setRememberInput(checked);
                    } catch (_) { setOpError('無法清除裝置憑證，請重試。'); }
                  }} />
                <span>記住此裝置
                  <small className="block text-zinc-400 mt-1">勾選並確認連線後，下次開啟會自動解鎖及依設定備份。只在自己的手機啟用，能使用此 App 的人也能使用同步憑證。</small>
                </span>
              </label>

              <button
                type="button"
                disabled={cloudStatus.busy || cloudStatus.restoring}
                onClick={handleConnectSave}
                className="w-full py-3.5 rounded-2xl bg-white text-black text-[14.5px] font-bold active:scale-[0.99] transition disabled:opacity-50"
              >
                {cloudStatus.busy ? '驗證連線中…' : (cloudStatus.locked ? '解鎖同步' : '連線並設定加密備份')}
              </button>

              {cloudStatus.gistId && (
                <button
                  type="button"
                  disabled={cloudStatus.busy || cloudStatus.restoring}
                  onClick={() => {
                    if (window.confirm('確定斷開此裝置的雲端連線？（不會刪除本機資料或雲端 Gist 備份）')) {
                      try { Cloud.disconnect(); }
                      catch (_) { setOpError('無法清除裝置連線設定，請重試。'); return; }
                      setTokenInput('');
                      setGistIdInput('');
                      setPassInput('');
                      setRememberInput(false);
                      showToast('已斷開雲端連線');
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[13px] font-semibold"
                >
                  斷開此裝置雲端連線
                </button>
              )}
            </div>
          )}

          {/* ================= TAB 3: STEP-BY-STEP SECURITY GUIDE ================= */}
          {tab === 'GUIDE' && (
            <div className="space-y-3 text-[12.5px] text-zinc-300 leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
                <div className="text-[13.5px] font-bold text-white">步驟 1：建立最小權限 GitHub Token（約 1 分鐘）</div>
                <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
                  <li>登入 GitHub ➔ 右上角頭像 ➔ <strong>Settings</strong> ➔ 左側最底 <strong>Developer settings</strong>。</li>
                  <li>點擊 <strong>Personal access tokens</strong> ➔ <strong>Fine-grained tokens</strong>（或 Tokens classic）➔ <strong>Generate new token</strong>。</li>
                  <li>名稱填 <code className="px-1 py-0.5 rounded bg-white/10 text-emerald-300">wealth-backup</code>，選擇適合的到期日，並定期更換。</li>
                  <li><strong>關鍵安全設定</strong>：Repository access 保持預設 <strong>Public repositories</strong>；僅在 Account permissions 裡把 <strong>Gists</strong> 設為 <strong>Read and write</strong>（Classic 則只勾選 <code className="px-1 py-0.5 rounded bg-white/10">gist</code> 一項）。</li>
                  <li>產生後立即複製這串 Token（存進 iPhone「密碼」App 備用）。</li>
                </ol>
              </div>

              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
                <div className="text-[13.5px] font-bold text-white">步驟 2：在 App 內啟用加密同步</div>
                <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
                  <li>切回上方「<strong>連線與加密</strong>」分頁，貼上 Token。</li>
                  <li>輸入一組你自訂的「<strong>端對端加密密碼</strong>」（Gist ID 留空）。</li>
                  <li>按「<strong>連線並設定加密備份</strong>」，系統會自動建立不公開列出的 Gist 並完成首次分年上雲。</li>
                </ol>
              </div>

              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-1.5">
                <div className="text-[13.5px] font-bold text-emerald-300">換新手機 / 更新版本防呆機制</div>
                <p>
                  • <strong>每日自動上雲</strong>：開啟 App 並解鎖後按設定備份。勾選「記住此裝置」可在重開時自動解鎖。<br />
                  • <strong>版本升級防寫壞</strong>：每次上雲均保留 Git 歷史紀錄，可隨時在「同步控制 ➔ 還原舊版本」一鍵回復。<br />
                  • <strong>換機 30 秒還原</strong>：新手機加入主畫面後，在引導頁點「從 GitHub 雲端還原」，貼上 Token 與加密密碼即可自動尋回所有年份帳目。
                </p>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    );
  }

  // ---- Settings View ----
  function SettingsView({ state, showToast }) {
    const { Icon, BottomSheet, NumericInput } = window.WealthUI;
    const Store = window.WealthStore;

    const Cloud = window.WealthCloud;
    const [cloudOpen, setCloudOpen] = useState(false);
    const [cloudStatus, setCloudStatus] = useState(() => Cloud.getStatus());
    const [catMgrOpen, setCatMgrOpen] = useState(false);
    const [poolMgrOpen, setPoolMgrOpen] = useState(false);
    const [diagOpen, setDiagOpen] = useState(false);
    const [fxOpen, setFxOpen] = useState(false);
    const fileInputRef = useRef(null);

    useEffect(() => {
      return Cloud.subscribe((next) => setCloudStatus(next));
    }, []);
    const storageStats = useMemo(() => Store.getStorageStats(), [state]);

    const diagnostics = useMemo(() => (diagOpen ? Store.runDiagnostics() : []), [diagOpen, state]);
    const vpDiag = typeof window !== 'undefined' ? (window.__VIEWPORT_DIAG__ || {}) : {};
    const totalSubCount = useMemo(() => state.categories.reduce((s, c) => s + ((c.subcategories || []).length), 0), [state.categories]);

    const handleExportJSON = () => {
      downloadLedger();
      showToast('已匯出 JSON 帳本備份');
    };

    const handleImportFile = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const text = String(reader.result || '');
          const backup = Store.validateBackup(JSON.parse(text));
          const current = Store.getState();
          if (!window.confirm(`還原帳本？\n目前：${current.accounts.length} 個戶口、${current.transactions.length} 筆交易\n備份：${backup.accounts.length} 個戶口、${backup.transactions.length} 筆交易\n目前帳本將保留為還原點。`)) return;
          await Store.importJSON(text);
          showToast('已成功還原帳本資料');
        } catch (err) {
          showToast(err.message || '匯入失敗');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    return (
      <div className="space-y-4 pb-6">
        {/* Group 0: Cloud Auto-Sync & IndexedDB Storage (Primary Safety Card) */}
        <button
          type="button"
          onClick={() => setCloudOpen(true)}
          className="w-full rounded-2xl bg-[#13141A] border border-white/[0.12] p-4 text-left active:bg-white/[0.06] transition space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                cloudStatus.configured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
              }`}>
                <Icon name="cloud" size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] font-bold text-white truncate">雲端自動同步與本機儲存</div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5 tabular-nums">
                  {cloudStatus.configured
                    ? `GitHub @${cloudStatus.username || 'Gist'} · ${cloudStatus.syncedToday ? '今日已備份' : (cloudStatus.lastSyncAt ? formatSyncTimestamp(cloudStatus.lastSyncAt) : '待同步')}`
                    : (cloudStatus.locked ? '輸入原有 Token 與同步密碼即可解鎖' : '點擊設定 GitHub 加密雲端備份（含加密教學）')}
                </div>
              </div>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500 shrink-0" />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[10.5px]">
            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-300 tabular-nums">
              {storageStats.engine} · {formatStorageBytes(storageStats.approxBytes)}
            </span>
            {cloudStatus.configured ? (
              <>
                <span className={`px-2 py-0.5 rounded-full font-semibold ${
                  cloudStatus.syncedToday ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                }`}>
                  {cloudStatus.syncedToday ? '今日已上雲' : '今日尚未上雲'}
                </span>
                {cloudStatus.encrypted && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-semibold">
                    AES-256 加密
                  </span>
                )}
              </>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                {cloudStatus.restoring ? '讀取裝置設定中…' : (cloudStatus.locked ? '已綁定，待解鎖' : '未設定雲端備份')}
              </span>
            )}
          </div>
        </button>

        {/* Group 1: Default Account, Categories & Attribution Pools */}
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-white">預設記帳帳戶</div>
              <div className="text-[11px] text-zinc-500">按 ＋ 記支出／應收時自動帶出的帳戶</div>
            </div>
            <select
              value={Store.getDefaultExpenseSourceKey(state)}
              onChange={(e) => {
                Store.setDefaultExpenseSource(e.target.value);
                showToast('已更新預設記帳帳戶');
              }}
              className="max-w-[165px] px-2.5 py-1.5 rounded-xl bg-black/60 border border-white/[0.12] text-[12.5px] font-semibold text-white outline-none truncate"
            >
              {state.cards.length > 0 && (
                <optgroup label="信用卡">
                  {state.cards.map((c) => (
                    <option key={c.id} value={`CARD::${c.id}::`}>
                      {c.name}{c.last4 ? ` (${c.last4})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {state.accounts.length > 0 && (
                <optgroup label="銀行・電子錢包">
                  {state.accounts.map((a) =>
                    (a.balances || []).map((b) => (
                      <option key={`${a.id}_${b.id}`} value={`ACCOUNT::${a.id}::${b.id}`}>
                        {a.balances.length > 1 ? `${a.name} (${b.currency})` : a.name}
                      </option>
                    ))
                  )}
                </optgroup>
              )}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setCatMgrOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div>
              <div className="text-[14px] font-medium text-white">分類與預設小類別管理</div>
              <div className="text-[11px] text-zinc-500">
                {state.categories.length} 個大類 · {totalSubCount} 個小類
              </div>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setPoolMgrOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div>
              <div className="text-[14px] font-medium text-white">資金池管理與找數戶口</div>
              <div className="text-[11px] text-zinc-500">
                管理 {state.pools.length} 個資金池的月度或年度限額及找數戶口
              </div>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500 shrink-0" />
          </button>
        </div>

        {/* Group 2: Theme, Currency & Privacy */}
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-white">外觀主題</div>
              <div className="text-[11px] text-zinc-500">自由切換淺色或深色介面</div>
            </div>
            <div data-segmented="true" className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
              {[
                { v: 'light', l: '淺色', ic: 'sun' },
                { v: 'dark', l: '深色', ic: 'moon' }
              ].map((opt) => {
                const active = (state.meta.theme || 'light') === opt.v;
                return (
                  <button
                    key={opt.v}
                    type="button"
                    data-seg-active={active ? 'true' : undefined}
                    onClick={() => {
                      Store.setTheme(opt.v);
                      showToast(opt.v === 'dark' ? '已切換為深色模式' : '已切換為淺色模式');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1 transition ${
                      active ? 'bg-[#26262C] text-white shadow-sm' : 'text-zinc-400'
                    }`}
                  >
                    <Icon name={opt.ic} size={13} />
                    <span>{opt.l}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-white">字體大小</div>
              <div className="text-[11px] text-zinc-500">微調全站文字尺寸，保持佈局完整</div>
            </div>
            <div data-segmented="true" className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
              {[
                { v: 'normal', l: '標準' },
                { v: 'large', l: '稍大' }
              ].map((opt) => {
                const active = (state.meta.fontScale || 'large') === opt.v;
                return (
                  <button
                    key={opt.v}
                    type="button"
                    data-seg-active={active ? 'true' : undefined}
                    onClick={() => {
                      Store.setFontScale(opt.v);
                      showToast(opt.v === 'large' ? '已切換為稍大字體' : '已切換為標準字體');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition ${
                      active ? 'bg-[#26262C] text-white shadow-sm' : 'text-zinc-400'
                    }`}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-white">保單估值口徑</div>
              <div className="text-[11px] text-zinc-500">決定保單計入總淨資產之基準</div>
            </div>
            <div data-segmented="true" className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
              {[
                { v: 'ACCOUNT', l: '帳面值' },
                { v: 'SURRENDER', l: '退保值' }
              ].map((opt) => {
                const active = (state.meta.policyValuationMode || 'ACCOUNT') === opt.v;
                return (
                  <button
                    key={opt.v}
                    type="button"
                    data-seg-active={active ? 'true' : undefined}
                    onClick={() => {
                      Store.setPolicyValuationMode(opt.v);
                      showToast(opt.v === 'SURRENDER' ? '保單改以退保參考值計入淨資產' : '保單改以帳面價值計入淨資產');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition whitespace-nowrap ${
                      active ? 'bg-[#26262C] text-white shadow-sm' : 'text-zinc-400'
                    }`}
                  >
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between">
            <div>
              <div className="text-[14px] font-medium text-white">主計價幣種</div>
              <div className="text-[11px] text-zinc-500">總資產及報表基準幣種</div>
            </div>
            <select
              value={state.meta.baseCurrency}
              onChange={(e) => { Store.setBaseCurrency(e.target.value); showToast(`主幣種已切換為 ${e.target.value}`); }}
              className="px-3 py-1.5 rounded-xl bg-black/60 border border-white/[0.12] text-[13px] font-semibold text-white outline-none"
            >
              {Store.CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setFxOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div>
              <div className="text-[14px] font-medium text-white">匯率換算表</div>
              <div className="text-[11px] text-zinc-500">自訂外幣對 {state.meta.baseCurrency} 匯率</div>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500" />
          </button>

          <button
            type="button"
            onClick={() => Store.togglePrivacy()}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div>
              <div className="text-[14px] font-medium text-white">隱私遮罩模式</div>
              <div className="text-[11px] text-zinc-500">隱藏畫面中所有金額數值</div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${state.meta.privacyMode ? 'bg-emerald-400 text-black' : 'bg-white/10 text-zinc-400'}`}>
              {state.meta.privacyMode ? '已開啟' : '關閉'}
            </span>
          </button>
        </div>

        {/* Group 3: Diagnostics & Backup */}
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          <button
            type="button"
            onClick={() => setDiagOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div>
              <div className="text-[14px] font-medium text-white">帳目檢查與畫面資訊</div>
              <div className="text-[11px] text-zinc-500">核對帳目資料及螢幕顯示狀態</div>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500" />
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div className="flex items-center gap-2.5">
              <Icon name="download" size={16} className="text-zinc-300" />
              <span className="text-[14px] font-medium text-white">匯出 JSON 帳本備份</span>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <div className="flex items-center gap-2.5">
              <Icon name="upload" size={16} className="text-zinc-300" />
              <span className="text-[14px] font-medium text-white">從 JSON 還原帳本</span>
            </div>
            <Icon name="chevronRight" size={16} className="text-zinc-500" />
          </button>
          <button type="button" className="w-full px-4 py-3 text-left text-[14px]" onClick={async () => {
            try {
              const previous = await Store.readRecovery();
              if (!previous) return showToast('尚未建立還原點');
              if (!window.confirm(`取回上次還原前的帳本？共 ${previous.accounts.length} 個戶口、${previous.transactions.length} 筆交易。`)) return;
              await Store.importJSON(JSON.stringify(previous));
              showToast('已取回上一份帳本');
            } catch (err) { showToast(err.message); }
          }}>取回上次還原前的帳本</button>
          <button type="button" className="w-full px-4 py-3 text-left text-[14px]" onClick={async () => {
            try {
              const previous = await Store.readCardUpgrade();
              if (!previous) return showToast('尚未建立信用卡升級快照');
              if (!window.confirm(`取回最近一次信用卡升級前的 ${previous.transactions.length} 筆交易及整份帳本？目前帳本會存入還原點。`)) return;
              await Store.importJSON(JSON.stringify(previous));
              showToast('已取回升級前帳本，請重新核對帳期');
            } catch (err) { showToast(err.message); }
          }}>取回信用卡升級前的帳本</button>
          <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />

          <button
            type="button"
            onClick={() => Store.resetOnboarding()}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left active:bg-white/[0.04]"
          >
            <span className="text-[14px] font-medium text-amber-300">重新執行初始引導（切換空白 / 範例）</span>
            <Icon name="chevronRight" size={16} className="text-zinc-500" />
          </button>
        </div>

        <div className="text-center text-[11px] text-zinc-600 pt-2">
          Wealth PWA · Schema v{Store.SCHEMA_VERSION} · {Store.APP_VERSION}
        </div>

        <CloudSyncSheet open={cloudOpen} state={state} onClose={() => setCloudOpen(false)} showToast={showToast} />
        <CategoryManagerSheet open={catMgrOpen} state={state} onClose={() => setCatMgrOpen(false)} showToast={showToast} />
        <PoolManagerSheet open={poolMgrOpen} state={state} onClose={() => setPoolMgrOpen(false)} showToast={showToast} />

        <BottomSheet open={fxOpen} title={`外幣對 ${state.meta.baseCurrency} 匯率`} onClose={() => setFxOpen(false)}>
          <div className="space-y-3">
            {Store.CURRENCIES.filter((c) => c.code !== state.meta.baseCurrency).map((c) => (
              <div key={c.code} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/45 border border-white/[0.06]">
                <div>
                  <div className="text-[14px] font-semibold text-white">1 {c.code}</div>
                  <div className="text-[11px] text-zinc-500">{c.name}</div>
                </div>
                <input type="number" min="0" step="any" inputMode="decimal"
                  key={c.code + ':' + state.meta.baseCurrency + ':' + state.meta.fxRates[c.code]}
                  aria-label={`1 ${c.code} 兌 ${state.meta.baseCurrency}`}
                  defaultValue={Number(state.meta.fxRates[c.code].toPrecision(10))}
                  onBlur={e => {
                    const rate = Number(e.target.value);
                    if (Number.isFinite(rate) && rate > 0 && rate !== Number(state.meta.fxRates[c.code].toPrecision(10))) Store.updateFxRate(c.code, rate);
                    else e.target.value = Number(state.meta.fxRates[c.code].toPrecision(10));
                  }}
                  className="w-[150px] rounded-xl bg-black/60 px-3 py-2 text-white" />
              </div>
            ))}
          </div>
        </BottomSheet>

        <BottomSheet open={diagOpen} title="帳目檢查與畫面資訊" onClose={() => setDiagOpen(false)}>
          <div className="space-y-3">
            {diagnostics.map((item, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-black/45 border border-white/[0.08] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold text-white">{item.label}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{item.detail}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${item.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {item.ok ? '通過' : '異常'}
                </span>
              </div>
            ))}
            <div className="p-3.5 rounded-xl bg-black/45 border border-white/[0.08] text-[12px] text-zinc-400 space-y-1 tabular-nums">
              <div className="text-white font-semibold mb-1">裝置顯示資訊</div>
              <div>模式：{vpDiag.isStandalone ? 'PWA 獨立主畫面' : '瀏覽器模式'} ({vpDiag.isIOS ? 'iOS' : 'Non-iOS'})</div>
              <div>innerHeight：{vpDiag.innerHeight || window.innerHeight}px · screen.height：{vpDiag.screenHeight || window.screen.height}px</div>
              <div>畫面高度：{vpDiag.appliedHeight || window.innerHeight}px</div>
            </div>
          </div>
        </BottomSheet>
      </div>
    );
  }

  // ---- Main App Shell ----
  function AppShell() {
    const {
      Icon,
      useWealthStore,
      useHorizontalSwipe,
      useLongPress,
      QuickPopoverMenu,
      SegmentedControl,
      Toast
    } = window.WealthUI;
    const Store = window.WealthStore;
    const { WalletView } = window.WealthWallet;
    const { CreditCardsView } = window.WealthCards;
    const { LedgerView, TransactionEditorSheet } = window.WealthLedger;
    const { WealthView } = window.WealthInvest;
    const { ReportsView } = window.WealthReports;

    const state = useWealthStore();
    const [saveStatus, setSaveStatus] = useState(() => Store.getStorageStats());
    useEffect(() => {
      const unsubscribe = Store.subscribeStorage(setSaveStatus);
      setSaveStatus(Store.getStorageStats());
      return unsubscribe;
    }, []);
    const [activeTab, setActiveTab] = useState('LEDGER');
    const [assetSubTab, setAssetSubTab] = useState('WALLET');
    const [reportSubTab, setReportSubTab] = useState('CASHFLOW');
    const [isAssetDetailFocused, setIsAssetDetailFocused] = useState(false);
    const [assetResetKey, setAssetResetKey] = useState(0);
    const [toastMsg, setToastMsg] = useState('');
    const toastTimerRef = useRef(null);
    const mainScrollRef = useRef(null);

    const [editorState, setEditorState] = useState({
      open: false,
      initialType: 'EXPENSE',
      editingTx: null,
      prefillToCardId: null
    });

    const [quickMenu, setQuickMenu] = useState(null);
    const [highlightedQuickKey, setHighlightedQuickKey] = useState(null);

    const showToast = useCallback((msg) => {
      setToastMsg(msg);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToastMsg(''), 2200);
    }, []);

    const editTransaction = tx => setEditorState({ open: true, initialType: tx.type, editingTx: tx, prefillToCardId: null });

    useEffect(() => {
      let timer;
      const refresh = () => {
        clearTimeout(timer);
        Store.syncCardCycles();
        const now = new Date();
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        timer = setTimeout(refresh, tomorrow.getTime() - now.getTime() + 100);
      };
      refresh();
      document.addEventListener('visibilitychange', refresh);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', refresh);
      };
    }, []);

    const ASSET_ORDER = ['WALLET', 'CARDS', 'WEALTH'];
    const REPORT_ORDER = ['CASHFLOW', 'NETWORTH', 'INVEST'];

    useEffect(() => {
      if (window.WealthCloud && window.WealthCloud.initAutoSync) {
        window.WealthCloud.initAutoSync(showToast);
      }
      const runDailyInterest = () => {
        if (!Store.getStorageStats().idbHydrated || !Store.getState().meta.onboardingDone) return;
        const res = Store.syncDailySavingsInterest();
        if (res && res.autoCreditedAccounts > 0) {
          showToast(`已自動計入活期高息 ${Store.formatMoney(res.totalAutoBase, Store.getState().meta.baseCurrency)}`);
        }
      };
      const t = setTimeout(runDailyInterest, 1500);
      const onVis = () => {
        if (document.visibilityState === 'visible') runDailyInterest();
      };
      document.addEventListener('visibilitychange', onVis);
      return () => {
        clearTimeout(t);
        document.removeEventListener('visibilitychange', onVis);
      };
    }, [showToast]);

    useEffect(() => {
      if (activeTab !== 'ASSETS') {
        setIsAssetDetailFocused(false);
      }
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop = 0;
      }
    }, [activeTab, assetSubTab]);

    const prevAssetFocusedRef = useRef(false);
    const handleAssetFocusChange = useCallback((focused) => {
      const next = Boolean(focused);
      setIsAssetDetailFocused(next);
      if (next !== prevAssetFocusedRef.current) {
        prevAssetFocusedRef.current = next;
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTop = 0;
        }
      }
    }, []);

    const swipeHandlers = useHorizontalSwipe(
      useCallback(() => {
        if (activeTab !== 'ASSETS' || isAssetDetailFocused) return;
        setAssetSubTab((cur) => {
          const idx = ASSET_ORDER.indexOf(cur);
          return ASSET_ORDER[Math.min(ASSET_ORDER.length - 1, idx + 1)];
        });
      }, [activeTab, isAssetDetailFocused]),
      useCallback(() => {
        if (activeTab !== 'ASSETS' || isAssetDetailFocused) return;
        setAssetSubTab((cur) => {
          const idx = ASSET_ORDER.indexOf(cur);
          return ASSET_ORDER[Math.max(0, idx - 1)];
        });
      }, [activeTab, isAssetDetailFocused])
    );

    const handleQuickSelect = useCallback((key) => {
      setQuickMenu(null);
      setHighlightedQuickKey(null);
      if (key === 'WALLET' || key === 'CARDS' || key === 'WEALTH') {
        setActiveTab('ASSETS');
        setAssetSubTab(key);
        return;
      }
      if (key === 'REP_CASHFLOW' || key === 'REP_NETWORTH' || key === 'REP_INVEST') {
        setActiveTab('REPORTS');
        setReportSubTab(key.replace('REP_', ''));
        return;
      }
      if (key === 'EXPENSE' || key === 'INCOME' || key === 'TRANSFER' || key === 'RECEIVABLE' || key === 'PAYABLE') {
        setEditorState({ open: true, initialType: key, editingTx: null, prefillToCardId: null });
      }
    }, []);

    const assetsBtnPress = useLongPress({
      onShortTap: () => {
        if (activeTab === 'ASSETS') {
          if (isAssetDetailFocused) {
            setAssetResetKey((k) => k + 1);
            setIsAssetDetailFocused(false);
          } else {
            setAssetSubTab((cur) => {
              const idx = ASSET_ORDER.indexOf(cur);
              return ASSET_ORDER[(idx + 1) % ASSET_ORDER.length];
            });
          }
        } else {
          setActiveTab('ASSETS');
        }
      },
      onLongPress: (anchorX) => {
        setHighlightedQuickKey(null);
        setQuickMenu({ type: 'ASSETS', anchorX });
      },
      onDragOverKey: (k) => setHighlightedQuickKey(k),
      onDragRelease: (k) => handleQuickSelect(k)
    });

    const addBtnPress = useLongPress({
      onShortTap: () => {
        setEditorState({ open: true, initialType: 'EXPENSE', editingTx: null, prefillToCardId: null });
      },
      onLongPress: (anchorX) => {
        setHighlightedQuickKey(null);
        setQuickMenu({ type: 'ADD', anchorX });
      },
      onDragOverKey: (k) => setHighlightedQuickKey(k),
      onDragRelease: (k) => handleQuickSelect(k)
    });

    const reportsBtnPress = useLongPress({
      onShortTap: () => {
        if (activeTab === 'REPORTS') {
          setReportSubTab((cur) => {
            const idx = REPORT_ORDER.indexOf(cur);
            return REPORT_ORDER[(idx + 1) % REPORT_ORDER.length];
          });
        } else {
          setActiveTab('REPORTS');
        }
      },
      onLongPress: (anchorX) => {
        setHighlightedQuickKey(null);
        setQuickMenu({ type: 'REPORTS', anchorX });
      },
      onDragOverKey: (k) => setHighlightedQuickKey(k),
      onDragRelease: (k) => handleQuickSelect(k)
    });

    if (!saveStatus.idbHydrated) return <div role="status" className="p-8 space-y-3">
      <div>{saveStatus.error || '正在讀取帳本…'}</div>
      {saveStatus.error && <>
        {state.meta.onboardingDone && <button onClick={downloadLedger}>匯出可讀取的帳本副本</button>}
        <button onClick={() => window.location.reload()}>重新載入</button>
      </>}
    </div>;
    if (!state.meta.onboardingDone) {
      return (
        <OnboardingFlow
          showToast={showToast}
          onFinish={(cur, useDemo) => {
            Store.completeOnboarding(cur, useDemo);
            showToast(useDemo ? '已載入通用範例帳本' : '空白帳本已就緒');
          }}
        />
      );
    }

    const hideAssetsChrome = activeTab === 'ASSETS' && isAssetDetailFocused;
    const pageTitle = hideAssetsChrome
      ? null
      : activeTab === 'SETTINGS'
      ? '設定'
      : null;

    return (
      <div className="fixed inset-0 flex flex-col bg-black text-white overflow-hidden" style={{ height: 'var(--app-height, 100dvh)' }}>
        {/* Dedicated Non-Scrolling iOS Status Bar Safe Shield (Clears iOS Liquid Glass Top Blur) */}
        <div className="shrink-0 w-full bg-black z-30" style={{ height: 'var(--safe-top-pad)' }} />

        {saveStatus.notice && <div role="status" className="px-4 py-2 text-sm">{saveStatus.notice}</div>}
        {saveStatus.phase === 'error' && <div role="alert" className="px-4 py-2 bg-rose-900 text-white text-sm">
          帳本尚未儲存。{saveStatus.error}
          <button className="ml-2 underline" onClick={() => Store.retrySave().catch(() => {})}>重試</button>
          <button className="ml-2 underline" onClick={downloadLedger}>匯出本頁帳本</button>
        </div>}
        {saveStatus.phase === 'pending' && <div role="status" className="text-center text-xs">正在儲存…</div>}
        <main
          ref={mainScrollRef}
          {...(activeTab === 'ASSETS' && !isAssetDetailFocused ? swipeHandlers : {})}
          className={
            activeTab === 'LEDGER' || activeTab === 'REPORTS'
              ? 'flex-1 min-h-0 flex flex-col overflow-hidden px-4 pt-1 max-w-[480px] w-full mx-auto'
              : 'app-scroll-main flex-1 overflow-y-auto px-4 pt-1 max-w-[480px] w-full mx-auto'
          }
        >
          {pageTitle && (
            <div className="pt-0.5 pb-3 flex items-center justify-between">
              <h1 className="text-[24px] font-bold tracking-tight text-white">{pageTitle}</h1>
              <button
                type="button"
                onClick={() => Store.togglePrivacy()}
                className="w-9 h-9 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15"
              >
                <Icon name={state.meta.privacyMode ? 'eyeOff' : 'eye'} size={16} />
              </button>
            </div>
          )}

          {activeTab === 'LEDGER' && (
            <div className="flex-1 min-h-0 flex flex-col pt-0.5">
              <LedgerView
                state={state}
                showToast={showToast}
                onEditTx={editTransaction}
              />
            </div>
          )}

          {activeTab === 'ASSETS' && (
            <div className={hideAssetsChrome ? '' : 'space-y-3.5'}>
              {!hideAssetsChrome && (
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 min-w-0">
                    <SegmentedControl
                      value={assetSubTab}
                      onChange={(next) => {
                        setIsAssetDetailFocused(false);
                        setAssetSubTab(next);
                      }}
                      options={[
                        { value: 'WALLET', label: '銀包' },
                        { value: 'CARDS', label: '信用卡' },
                        { value: 'WEALTH', label: '定存投資' }
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => Store.togglePrivacy()}
                    aria-label="切換隱私遮罩"
                    className="w-9 h-9 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15 shrink-0"
                  >
                    <Icon name={state.meta.privacyMode ? 'eyeOff' : 'eye'} size={15} />
                  </button>
                </div>
              )}
              {assetSubTab === 'WALLET' && (
                <WalletView
                  state={state}
                  showToast={showToast}
                  onFocusChange={handleAssetFocusChange}
                  resetSignal={assetResetKey}
                  onJumpToWealth={() => {
                    setIsAssetDetailFocused(false);
                    setAssetSubTab('WEALTH');
                  }}
                />
              )}
              {assetSubTab === 'CARDS' && (
                <CreditCardsView
                  onEditTx={editTransaction}
                  state={state}
                  showToast={showToast}
                  onFocusChange={handleAssetFocusChange}
                  resetSignal={assetResetKey}
                />
              )}
              {assetSubTab === 'WEALTH' && (
                <WealthView
                  state={state}
                  showToast={showToast}
                  onFocusChange={handleAssetFocusChange}
                  resetSignal={assetResetKey}
                />
              )}
            </div>
          )}

          {activeTab === 'REPORTS' && (
            <div className="flex-1 min-h-0 flex flex-col pt-0.5">
              <ReportsView
                state={state}
                reportTab={reportSubTab}
                onReportTabChange={setReportSubTab}
              />
            </div>
          )}
          {activeTab === 'SETTINGS' && <SettingsView state={state} showToast={showToast} />}
        </main>

        <nav className="shrink-0 z-40 bg-[#0B0B0D]/95 backdrop-blur-md border-t border-white/[0.08] safe-bottom-nav">
          <div className="max-w-[480px] mx-auto px-2 pt-2 grid grid-cols-5 items-center">
            <button
              type="button"
              onClick={() => setActiveTab('LEDGER')}
              className={`flex flex-col items-center justify-center gap-1 py-1 transition ${
                activeTab === 'LEDGER' ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon name="calendar" size={21} />
              <span className="text-[10px] font-medium">明細</span>
            </button>

            <button
              type="button"
              {...assetsBtnPress}
              className={`flex flex-col items-center justify-center gap-1 py-1 transition ${
                activeTab === 'ASSETS' ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon name="wallet" size={21} />
              <span className="text-[10px] font-medium">資產</span>
            </button>

            <div className="flex items-center justify-center">
              <button
                type="button"
                {...addBtnPress}
                aria-label="新增紀錄"
                className="w-[52px] h-[44px] rounded-[16px] bg-white text-black flex items-center justify-center shadow-[0_4px_18px_rgba(255,255,255,0.22)] active:scale-95 transition"
              >
                <Icon name="plus" size={24} strokeWidth={2.4} />
              </button>
            </div>

            <button
              type="button"
              {...reportsBtnPress}
              className={`flex flex-col items-center justify-center gap-1 py-1 transition ${
                activeTab === 'REPORTS' ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon name="pie" size={21} />
              <span className="text-[10px] font-medium">報表</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('SETTINGS')}
              className={`flex flex-col items-center justify-center gap-1 py-1 transition ${
                activeTab === 'SETTINGS' ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon name="settings" size={21} />
              <span className="text-[10px] font-medium">設定</span>
            </button>
          </div>
        </nav>

        <QuickPopoverMenu
          open={Boolean(quickMenu && quickMenu.type === 'ASSETS')}
          title="快速切換資產視角"
          anchorX={quickMenu ? quickMenu.anchorX : null}
          highlightedKey={highlightedQuickKey}
          onSelect={handleQuickSelect}
          onClose={() => { setQuickMenu(null); setHighlightedQuickKey(null); }}
          items={[
            { key: 'WALLET', label: '銀包卡包', icon: 'wallet', colorClass: 'text-emerald-400' },
            { key: 'CARDS', label: '信用卡', icon: 'card', colorClass: 'text-sky-400' },
            { key: 'WEALTH', label: '定存與投資', icon: 'trend', colorClass: 'text-amber-400' }
          ]}
        />

        <QuickPopoverMenu
          open={Boolean(quickMenu && quickMenu.type === 'REPORTS')}
          title="快速切換報表類別"
          anchorX={quickMenu ? quickMenu.anchorX : null}
          highlightedKey={highlightedQuickKey}
          onSelect={handleQuickSelect}
          onClose={() => { setQuickMenu(null); setHighlightedQuickKey(null); }}
          items={[
            { key: 'REP_CASHFLOW', label: '收支分析', icon: 'pie', colorClass: 'text-emerald-400' },
            { key: 'REP_NETWORTH', label: '資產負債', icon: 'wallet', colorClass: 'text-sky-400' },
            { key: 'REP_INVEST', label: '投資業績', icon: 'trend', colorClass: 'text-amber-400' }
          ]}
        />

        <QuickPopoverMenu
          open={Boolean(quickMenu && quickMenu.type === 'ADD')}
          title="快速記帳類型"
          anchorX={quickMenu ? quickMenu.anchorX : null}
          highlightedKey={highlightedQuickKey}
          onSelect={handleQuickSelect}
          onClose={() => { setQuickMenu(null); setHighlightedQuickKey(null); }}
          items={[
            { key: 'EXPENSE', label: '記支出', icon: 'arrowUpRight', colorClass: 'text-rose-400' },
            { key: 'INCOME', label: '記收入', icon: 'arrowDownLeft', colorClass: 'text-emerald-400' },
            { key: 'TRANSFER', label: '帳戶轉帳', icon: 'swap', colorClass: 'text-sky-400' },
            { key: 'RECEIVABLE', label: '應收代墊', icon: 'users', colorClass: 'text-amber-400' },
            { key: 'PAYABLE', label: '借貸款項', icon: 'coins', colorClass: 'text-violet-400' }
          ]}
        />

        <TransactionEditorSheet
          open={editorState.open}
          initialType={editorState.initialType}
          editingTx={editorState.editingTx}
          prefillToCardId={editorState.prefillToCardId}
          state={state}
          showToast={showToast}
          onClose={() => setEditorState({ open: false, initialType: 'EXPENSE', editingTx: null, prefillToCardId: null })}
        />

        <Toast message={toastMsg} />
      </div>
    );
  }

  function RootApp() {
    const { EmergencyRecoveryBoundary, KeypadProvider, ConfirmProvider } = window.WealthUI;
    return (
      <EmergencyRecoveryBoundary>
        <KeypadProvider>
          <ConfirmProvider>
            <AppShell />
          </ConfirmProvider>
        </KeypadProvider>
      </EmergencyRecoveryBoundary>
    );
  }

  const rootEl = document.getElementById('root');
  if (rootEl) {
    ReactDOM.createRoot(rootEl).render(<RootApp />);
  }
})();
