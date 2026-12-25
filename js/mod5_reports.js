// mod5_reports.js · Stage 6 r12 (Zero-Truncation Mobile Money, MoM/YoY Category Compare, Statistical Invest Analytics)
(function () {
  'use strict';

  const { useState, useMemo, useCallback, useRef, useEffect } = React;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toISO(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseISO(iso) {
    const p = String(iso || '').split('-').map(Number);
    if (p.length !== 3 || !p[0]) return new Date();
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function daysInclusive(startISO, endISO) {
    const a = parseISO(startISO);
    const b = parseISO(endISO);
    return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
  }

  function shiftISO(iso, deltaDays) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + deltaDays);
    return toISO(d);
  }

  function shiftYearISO(iso, deltaYears) {
    const d = parseISO(iso);
    const targetYear = d.getFullYear() + deltaYears;
    const m = d.getMonth();
    const maxDay = new Date(targetYear, m + 1, 0).getDate();
    return toISO(new Date(targetYear, m, Math.min(d.getDate(), maxDay)));
  }

  function formatDisplayDate(iso) {
    if (!iso) return '未設定';
    const p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return `${p[0]} / ${p[1]} / ${p[2]}`;
  }

  function formatCompactRange(startISO, endISO) {
    if (!startISO || !endISO) return '選擇區間';
    const a = startISO.split('-');
    const b = endISO.split('-');
    if (a.length !== 3 || b.length !== 3) return `${startISO}–${endISO}`;
    if (a[0] === b[0]) {
      return `${Number(a[1])}/${Number(a[2])} – ${Number(b[1])}/${Number(b[2])}`;
    }
    return `${a[0].slice(2)}/${Number(a[1])}/${Number(a[2])}–${b[0].slice(2)}/${Number(b[1])}/${Number(b[2])}`;
  }

  function formatCompactBase(val) {
    const abs = Math.abs(Number(val || 0));
    if (abs >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (abs >= 10000) return `${(val / 1000).toFixed(0)}k`;
    if (abs >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return `${Math.round(val)}`;
  }

  function formatNumberOnly(amount, privacy) {
    if (privacy) return '•••••';
    const num = Math.abs(Number(amount || 0));
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatSavingsBadge(inc, net, rate) {
    if (inc <= 0) return { text: net < 0 ? '無收入赤字' : '暫無收入', cls: 'bg-white/10 text-zinc-300 border border-white/10' };
    if (rate < -99) return { text: '收不抵支', cls: 'bg-rose-500/20 text-rose-300 border border-rose-400/30' };
    if (rate < 0) return { text: `結餘率 ${rate}%`, cls: 'bg-rose-500/20 text-rose-300 border border-rose-400/30' };
    if (rate >= 30) return { text: `儲蓄率 ${rate}%`, cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' };
    return { text: `儲蓄率 ${rate}%`, cls: 'bg-sky-500/20 text-sky-300 border border-sky-400/30' };
  }

  function buildPresetRanges() {
    const now = new Date();
    const today = toISO(now);
    const y = now.getFullYear();
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const d7 = new Date(y, now.getMonth(), now.getDate() - 6);
    const d30 = new Date(y, now.getMonth(), now.getDate() - 29);
    const d90 = new Date(y, now.getMonth(), now.getDate() - 89);
    const qStart = new Date(y, qStartMonth, 1);
    const ytdStart = new Date(y, 0, 1);
    const y1Start = new Date(y - 1, now.getMonth(), now.getDate() + 1);
    return [
      { id: '7d', label: '近 7 天', start: toISO(d7), end: today },
      { id: '30d', label: '近 30 天', start: toISO(d30), end: today },
      { id: '90d', label: '近 90 天', start: toISO(d90), end: today },
      { id: 'quarter', label: '本季至今', start: toISO(qStart), end: today },
      { id: 'ytd', label: '今年至今', start: toISO(ytdStart), end: today },
      { id: '1y', label: '近一年', start: toISO(y1Start), end: today }
    ];
  }

  // ---- Auto-Sizing Non-Truncating Money Display (Guarantees Complete Numbers on 390px Mobile!) ----
  function FullMoney({ amount, currency, showPlus = false, size = 'md', className = '' }) {
    const Store = window.WealthStore;
    const text = Store.formatMoney(amount, currency, { showPlus });
    const len = text.length;

    let sizeCls;
    if (size === 'hero') {
      sizeCls = len >= 18 ? 'text-[20px]' : len >= 15 ? 'text-[22px]' : 'text-[25px]';
    } else if (size === 'sm') {
      sizeCls = len >= 16 ? 'text-[10.5px]' : len >= 13 ? 'text-[11.5px]' : 'text-[12.5px]';
    } else {
      // 'md' for 2-col tiles
      sizeCls = len >= 17 ? 'text-[11px]' : len >= 14 ? 'text-[12px]' : 'text-[13.5px]';
    }

    return (
      <span className={`tabular-nums leading-tight whitespace-nowrap ${sizeCls} ${className}`}>
        {text}
      </span>
    );
  }

  // ---- Pure SVG Interactive Dual-Bar Trend Chart (Expanded Height + Full Non-Truncated Selected Strip) ----
  function CashflowBarChart({ series, selectedKey, onSelect, baseCurrency, privacyMode, isLight }) {
    const Store = window.WealthStore;
    if (!series || series.length === 0) return null;

    const maxVal = Math.max(
      1,
      ...series.map((s) => Math.max(s.inc || 0, s.exp || 0))
    );
    const activeItem = series.find((s) => s.key === selectedKey) || series[series.length - 1];
    const isDense = series.length > 8;
    const vbW = 340;
    const vbH = 166;
    const padL = 8;
    const padR = 8;
    const padT = 16;
    const padB = 26;
    const chartW = vbW - padL - padR;
    const chartH = vbH - padT - padB;
    const slotW = chartW / series.length;
    const barW = isDense ? Math.max(4.5, slotW * 0.30) : Math.min(15, slotW * 0.28);
    const gap = isDense ? 1.2 : 3;

    return (
      <div className="space-y-3">
        {/* Clean Non-Truncated Selected Period Readout (Stacked 2-Col + Net Header) */}
        {activeItem && (
          <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-white">{activeItem.fullLabel}</span>
              <span className="text-[11px] text-zinc-400">
                淨結餘{' '}
                <FullMoney
                  amount={activeItem.net}
                  currency={baseCurrency}
                  showPlus
                  size="sm"
                  className={activeItem.net >= 0 ? 'font-bold text-sky-300' : 'font-bold text-rose-400'}
                />
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-white/[0.06]">
              <div>
                <div className="text-[10.5px] text-zinc-400">純收入</div>
                <FullMoney amount={activeItem.inc} currency={baseCurrency} size="md" className="font-bold text-emerald-400 block mt-0.5" />
              </div>
              <div className="text-right">
                <div className="text-[10.5px] text-zinc-400">純支出</div>
                <FullMoney amount={activeItem.exp} currency={baseCurrency} size="md" className="font-bold text-white block mt-0.5" />
              </div>
            </div>
          </div>
        )}

        <svg viewBox={`0 0 ${vbW} ${vbH}`} className="w-full h-auto select-none overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((r) => {
            const y = padT + chartH * (1 - r);
            return (
              <line
                key={r}
                x1={padL}
                x2={vbW - padR}
                y1={y}
                y2={y}
                stroke={isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.06)"}
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          <line
            x1={padL}
            x2={vbW - padR}
            y1={padT + chartH}
            y2={padT + chartH}
            stroke={isLight ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.12)"}
            strokeWidth="1"
          />

          {series.map((item, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const incH = Math.max(item.inc > 0 ? 3 : 0, (item.inc / maxVal) * chartH);
            const expH = Math.max(item.exp > 0 ? 3 : 0, (item.exp / maxVal) * chartH);
            const isSel = activeItem && item.key === activeItem.key;
            const showTick = !isDense || series.length <= 12 || idx % 2 === 0 || idx === series.length - 1;

            return (
              <g
                key={item.key}
                onClick={() => onSelect && onSelect(item.key)}
                className="cursor-pointer"
              >
                {isSel && (
                  <rect
                    x={padL + slotW * idx + 1.5}
                    y={padT - 4}
                    width={Math.max(4, slotW - 3)}
                    height={chartH + 26}
                    rx="7"
                    fill={isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.07)"}
                  />
                )}
                <rect
                  x={cx - barW - gap / 2}
                  y={padT + chartH - incH}
                  width={barW}
                  height={incH}
                  rx={Math.min(4, barW / 2)}
                  fill={isLight ? (isSel ? '#059669' : 'rgba(5,150,105,0.52)') : (isSel ? '#34D399' : 'rgba(52,211,153,0.58)')}
                />
                <rect
                  x={cx + gap / 2}
                  y={padT + chartH - expH}
                  width={barW}
                  height={expH}
                  rx={Math.min(4, barW / 2)}
                  fill={isLight ? (isSel ? '#1E293B' : 'rgba(51,65,85,0.38)') : (isSel ? '#F4F4F5' : 'rgba(212,212,216,0.42)')}
                />
                {showTick && (
                  <text
                    x={cx}
                    y={vbH - 7}
                    textAnchor="middle"
                    fontSize={isDense ? '8' : '9.5'}
                    fontWeight={isSel ? '700' : '500'}
                    fill={isLight ? (isSel ? '#0F172A' : '#64748B') : (isSel ? '#FFFFFF' : '#71717A')}
                  >
                    {item.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="flex items-center justify-between text-[10.5px] text-zinc-500 px-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-sm bg-emerald-400" /> 純收入
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-sm ${isLight ? "bg-slate-700" : "bg-zinc-200"}`} /> 純支出
            </span>
          </div>
          <span>{privacyMode ? '隱私模式' : `座標上限 ${formatCompactBase(maxVal)}`}</span>
        </div>
      </div>
    );
  }

  // ---- Pure SVG Interactive Donut Chart ----
  function CategoryDonut({ slices, total, activeId, onSelect, baseCurrency, centerTitle, isLight }) {
    const Store = window.WealthStore;
    const size = 136;
    const stroke = 16;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const activeSlice = slices.find((s) => s.id === activeId) || null;
    const centerText = activeSlice ? `${activeSlice.pct}%` : Store.formatMoney(total, baseCurrency);

    let accPct = 0;
    const segments = slices.map((s) => {
      const frac = total > 0 ? s.amount / total : 0;
      const len = frac * circ;
      const offset = -accPct * circ;
      accPct += frac;
      return { slice: s, len, offset };
    });

    return (
      <div className="flex items-center gap-3.5">
        <div className="relative w-[136px] h-[136px] shrink-0">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.07)"} strokeWidth={stroke} />
            {segments.map(({ slice, len, offset }) => {
              const isAct = activeId === slice.id;
              const gapLen = slices.length > 1 ? 2.2 : 0;
              const visLen = Math.max(0.5, len - gapLen);
              return (
                <circle
                  key={slice.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isAct ? stroke + 3 : stroke}
                  strokeDasharray={`${visLen} ${circ - visLen}`}
                  strokeDashoffset={offset}
                  opacity={activeId && !isAct ? 0.38 : 1}
                  className="cursor-pointer transition-all duration-200"
                  onClick={() => onSelect && onSelect(slice)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
            <div className="text-[10px] text-zinc-400 truncate max-w-[88px]">
              {activeSlice ? activeSlice.name : centerTitle}
            </div>
            <div className={`font-bold text-white tabular-nums mt-0.5 leading-tight ${centerText.length > 12 ? 'text-[11px]' : 'text-[13px]'}`}>
              {centerText}
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          {slices.slice(0, 4).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect && onSelect(s)}
              className="w-full flex items-center justify-between gap-2 text-left rounded-lg px-2 py-1 active:bg-white/10 transition"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.color }} />
                <span className="text-[12px] text-zinc-200 truncate">{s.name}</span>
              </span>
              <span className="text-[11.5px] font-semibold text-zinc-300 tabular-nums shrink-0">{s.pct}%</span>
            </button>
          ))}
          {slices.length > 4 && (
            <div className="text-[10px] text-zinc-500 px-2">另有 {slices.length - 4} 項</div>
          )}
        </div>
      </div>
    );
  }

  // ---- Pure SVG Snapshot Trend Line Chart (Zero-Truncation Multi-Line Readout) ----
  function SnapshotTrendChart({ snapshots, baseCurrency, isLight, preserveOrder = false }) {
    const chrono = useMemo(() => {
      const arr = [...(snapshots || [])];
      if (preserveOrder) return arr;
      return arr.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    }, [snapshots, preserveOrder]);
    const seriesSig = chrono.map((s) => s.id).join('|');
    const [activeIdx, setActiveIdx] = useState(Math.max(0, chrono.length - 1));

    useEffect(() => {
      setActiveIdx(Math.max(0, chrono.length - 1));
    }, [seriesSig]);

    if (chrono.length < 2) return null;

    const safeIdx = Math.min(chrono.length - 1, Math.max(0, activeIdx));
    const activeSnap = chrono[safeIdx];
    const prevSnap = safeIdx > 0 ? chrono[safeIdx - 1] : null;
    const stepDelta = prevSnap ? window.WealthStore.round2(Number(activeSnap.totalValueBase || 0) - Number(prevSnap.totalValueBase || 0)) : null;

    const multiYear = chrono.length >= 2 && String(chrono[0].date || '').slice(0, 4) !== String(chrono[chrono.length - 1].date || '').slice(0, 4);
    const fmtTick = (iso) => {
      if (!iso || iso.length < 10) return iso || '';
      return multiYear ? `${iso.slice(2, 4)}/${iso.slice(5, 7)}` : `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
    };

    const vals = chrono.map((s) => Number(s.totalValueBase || 0));
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(1, maxV - minV);
    const yMin = Math.max(0, minV - span * 0.15);
    const yMax = maxV + span * 0.12;
    const ySpan = Math.max(1, yMax - yMin);

    const vbW = 340;
    const vbH = 128;
    const padL = 22;
    const padR = 22;
    const padT = 14;
    const padB = 22;
    const plotW = vbW - padL - padR;
    const plotH = vbH - padT - padB;

    const pts = chrono.map((s, idx) => {
      const x = padL + (chrono.length === 1 ? plotW / 2 : (idx / (chrono.length - 1)) * plotW);
      const y = padT + plotH - ((Number(s.totalValueBase || 0) - yMin) / ySpan) * plotH;
      return { x, y, s, idx };
    });

    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    return (
      <div className="space-y-2.5">
        {activeSnap && (
          <div className="px-3 py-2.5 rounded-xl bg-black/45 border border-white/[0.07] space-y-1.5 text-[12px]">
            <div className="text-white font-semibold leading-snug break-words">
              {activeSnap.label}
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
              <span className="text-zinc-400 tabular-nums min-w-0 truncate">
                {activeSnap.date}{activeSnap.broker ? ` · ${activeSnap.broker}` : ''}
              </span>
              <span className="flex items-center gap-1 shrink-0 ml-auto">
                <FullMoney amount={activeSnap.totalValueBase} currency={baseCurrency} size="sm" className="text-emerald-300 font-bold" />
                {stepDelta != null && (
                  <span className={`text-[10px] font-semibold tabular-nums ${stepDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ({stepDelta >= 0 ? '+' : ''}{formatCompactBase(stepDelta)})
                  </span>
                )}
              </span>
            </div>
          </div>
        )}

        <svg viewBox={`0 0 ${vbW} ${vbH}`} className="w-full h-auto select-none">
          <defs>
            <linearGradient id="snapAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <line x1={padL} x2={vbW - padR} y1={padT + plotH} y2={padT + plotH} stroke={isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.10)"} strokeWidth="1" />
          <path d={areaD} fill="url(#snapAreaGrad)" />
          <path d={lineD} fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

          {pts.map((p, idx) => {
            const isSel = p.idx === safeIdx;
            const showTick = pts.length <= 6 || idx === 0 || idx === pts.length - 1 || idx % 2 === 0;
            return (
              <g key={p.s.id} onClick={() => setActiveIdx(p.idx)} className="cursor-pointer">
                <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
                {isSel && <circle cx={p.x} cy={p.y} r="7" fill="rgba(52,211,153,0.25)" />}
                <circle cx={p.x} cy={p.y} r={isSel ? '4.2' : '3'} fill={isSel ? (isLight ? '#059669' : '#34D399') : (isLight ? '#FFFFFF' : '#0B0B0D')} stroke="#34D399" strokeWidth="2" />
                {showTick && (
                  <text x={p.x} y={vbH - 5} textAnchor="middle" fontSize="9" fontWeight={isSel ? '700' : '500'} fill={isLight ? (isSel ? '#0F172A' : '#64748B') : (isSel ? '#FFFFFF' : '#71717A')}>
                    {fmtTick(p.s.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // ---- Compact Sub-View Pill Bar ----
  function SubViewPills({ options, value, onChange }) {
    return (
      <div className="flex items-center gap-1.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(o.value)}
              className={`flex-1 py-2 px-1.5 rounded-xl text-[12px] font-semibold transition whitespace-nowrap border ${
                active
                  ? 'bg-white text-black border-white shadow-sm'
                  : 'bg-[#141417] text-zinc-400 border-white/[0.08] active:bg-white/10'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    );
  }

  // ---- Main Mobile-First Reports View (Module 5 · Stage 4 r3) ----
  function ReportsView({ state, reportTab: controlledTab, onReportTabChange }) {
    const { Icon, SegmentedControl, BottomSheet, useHorizontalSwipe } = window.WealthUI;
    const Store = window.WealthStore;
    const baseCur = state.meta.baseCurrency;
    const isLight = (state.meta && state.meta.theme) !== 'dark';
    const now = new Date();
    const todayStr = Store.todayISO();
    const bodyScrollRef = useRef(null);

    // Top 3 Main Tabs (Supports external control from bottom nav multi-tap & long-press)
    const [internalReportTab, setInternalReportTab] = useState('CASHFLOW');
    const reportTab = controlledTab || internalReportTab;
    const setReportTab = useCallback((next) => {
      setInternalReportTab(next);
      if (onReportTabChange) onReportTabChange(next);
    }, [onReportTabChange]);

    useEffect(() => {
      if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    }, [reportTab]);

    // Dedicated Sub-Views (Swipeable!)
    const [cfSubView, setCfSubView] = useState('CATEGORY'); // CATEGORY | TREND | COMPARE | POOLS
    const [nwSubView, setNwSubView] = useState('OVERVIEW'); // OVERVIEW | CURRENCY | POOLS
    const [invSubView, setInvSubView] = useState('ALLOC'); // ALLOC | LADDER | POLICY | REALIZED

    // Cashflow Period States (MONTH | YEAR | CUSTOM)
    const [cfGranularity, setCfGranularity] = useState('MONTH');
    const [cfYear, setCfYear] = useState(now.getFullYear());
    const [cfMonth, setCfMonth] = useState(now.getMonth());
    const [cfCustomStart, setCfCustomStart] = useState(() => shiftISO(todayStr, -29));
    const [cfCustomEnd, setCfCustomEnd] = useState(todayStr);
    const [cfTypeTab, setCfTypeTab] = useState('EXPENSE'); // EXPENSE | INCOME
    const [selectedBarKey, setSelectedBarKey] = useState(null);

    // Compare Sub-View States (MoM 環比 vs YoY 同比)
    const [compareMode, setCompareMode] = useState('MOM'); // MOM | YOY
    const [compareSort, setCompareSort] = useState('AMOUNT'); // AMOUNT | DELTA

    // Investment Scope States (ALL | THIS_YEAR | LAST_YEAR | CUSTOM)
    const [invScope, setInvScope] = useState('ALL');
    const [invCustomStart, setInvCustomStart] = useState(() => `${now.getFullYear()}-01-01`);
    const [invCustomEnd, setInvCustomEnd] = useState(todayStr);

    // BottomSheets
    const [rangeSheetFor, setRangeSheetFor] = useState(null);
    const [rangeDraft, setRangeDraft] = useState({ start: cfCustomStart, end: cfCustomEnd });
    const [detailCat, setDetailCat] = useState(null);
    const [detailCompareCat, setDetailCompareCat] = useState(null);
    const [detailPool, setDetailPool] = useState(null);
    const [deferredAnnualOpen, setDeferredAnnualOpen] = useState(false);
    const [expandedSnapMap, setExpandedSnapMap] = useState({});
    const [stmtGroupFilter, setStmtGroupFilter] = useState('ALL');

    const presets = useMemo(() => buildPresetRanges(), []);
    const metrics = useMemo(() => Store.getSummaryMetrics(state), [state]);

    const scrollBodyTop = () => {
      if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    };

    const CF_SUBS = ['CATEGORY', 'TREND', 'COMPARE', 'POOLS'];
    const NW_SUBS = ['OVERVIEW', 'CURRENCY', 'POOLS'];
    const INV_SUBS = ['ALLOC', 'LADDER', 'POLICY', 'REALIZED'];

    const subSwipeHandlers = useHorizontalSwipe(
      useCallback(() => {
        if (reportTab === 'CASHFLOW') {
          const idx = CF_SUBS.indexOf(cfSubView);
          if (idx < CF_SUBS.length - 1) setCfSubView(CF_SUBS[idx + 1]);
          else { setReportTab('NETWORTH'); setNwSubView(NW_SUBS[0]); }
        } else if (reportTab === 'NETWORTH') {
          const idx = NW_SUBS.indexOf(nwSubView);
          if (idx < NW_SUBS.length - 1) setNwSubView(NW_SUBS[idx + 1]);
          else { setReportTab('INVEST'); setInvSubView(INV_SUBS[0]); }
        } else {
          const idx = INV_SUBS.indexOf(invSubView);
          if (idx < INV_SUBS.length - 1) setInvSubView(INV_SUBS[idx + 1]);
        }
        scrollBodyTop();
      }, [reportTab, cfSubView, nwSubView, invSubView]),
      useCallback(() => {
        if (reportTab === 'CASHFLOW') {
          const idx = CF_SUBS.indexOf(cfSubView);
          if (idx > 0) setCfSubView(CF_SUBS[idx - 1]);
        } else if (reportTab === 'NETWORTH') {
          const idx = NW_SUBS.indexOf(nwSubView);
          if (idx > 0) setNwSubView(NW_SUBS[idx - 1]);
          else { setReportTab('CASHFLOW'); setCfSubView(CF_SUBS[CF_SUBS.length - 1]); }
        } else {
          const idx = INV_SUBS.indexOf(invSubView);
          if (idx > 0) setInvSubView(INV_SUBS[idx - 1]);
          else { setReportTab('NETWORTH'); setNwSubView(NW_SUBS[NW_SUBS.length - 1]); }
        }
        scrollBodyTop();
      }, [reportTab, cfSubView, nwSubView, invSubView])
    );

    const openRangeSheet = (target) => {
      if (target === 'INVEST') {
        setRangeDraft({ start: invCustomStart, end: invCustomEnd });
      } else {
        setRangeDraft({ start: cfCustomStart, end: cfCustomEnd });
      }
      setRangeSheetFor(target);
    };

    const applyRangeDraft = () => {
      let s = rangeDraft.start || todayStr;
      let e = rangeDraft.end || todayStr;
      if (s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      if (rangeSheetFor === 'INVEST') {
        setInvCustomStart(s);
        setInvCustomEnd(e);
        setInvScope('CUSTOM');
      } else {
        setCfCustomStart(s);
        setCfCustomEnd(e);
        setCfGranularity('CUSTOM');
        setSelectedBarKey(null);
      }
      setRangeSheetFor(null);
    };

    const shiftPeriod = (delta) => {
      setSelectedBarKey(null);
      if (cfGranularity === 'YEAR') {
        setCfYear((y) => y + delta);
      } else if (cfGranularity === 'MONTH') {
        const d = new Date(cfYear, cfMonth + delta, 1);
        setCfYear(d.getFullYear());
        setCfMonth(d.getMonth());
      } else {
        const span = daysInclusive(cfCustomStart, cfCustomEnd);
        setCfCustomStart((s) => shiftISO(s, delta * span));
        setCfCustomEnd((e) => shiftISO(e, delta * span));
      }
    };

    // Active, MoM (環比), and YoY (同比) Windows for Cashflow
    const cfWindow = useMemo(() => {
      if (cfGranularity === 'YEAR') {
        const s = `${cfYear}-01-01`;
        const e = `${cfYear}-12-31`;
        const ps = `${cfYear - 1}-01-01`;
        const pe = `${cfYear - 1}-12-31`;
        return {
          start: s,
          end: e,
          title: `${cfYear}年`,
          days: daysInclusive(s, e),
          momStart: ps,
          momEnd: pe,
          momTitle: `${cfYear - 1}年`,
          yoyStart: ps,
          yoyEnd: pe,
          yoyTitle: `${cfYear - 1}年`
        };
      }
      if (cfGranularity === 'MONTH') {
        const startD = new Date(cfYear, cfMonth, 1);
        const endD = new Date(cfYear, cfMonth + 1, 0);
        const prevD = new Date(cfYear, cfMonth - 1, 1);
        const prevEndD = new Date(cfYear, cfMonth, 0);
        const yoyStartD = new Date(cfYear - 1, cfMonth, 1);
        const yoyEndD = new Date(cfYear - 1, cfMonth + 1, 0);
        const s = toISO(startD);
        const e = toISO(endD);
        return {
          start: s,
          end: e,
          title: `${cfYear}年${cfMonth + 1}月`,
          days: daysInclusive(s, e),
          momStart: toISO(prevD),
          momEnd: toISO(prevEndD),
          momTitle: `${prevD.getFullYear()}年${prevD.getMonth() + 1}月`,
          yoyStart: toISO(yoyStartD),
          yoyEnd: toISO(yoyEndD),
          yoyTitle: `${cfYear - 1}年${cfMonth + 1}月`
        };
      }
      const s = cfCustomStart <= cfCustomEnd ? cfCustomStart : cfCustomEnd;
      const e = cfCustomStart <= cfCustomEnd ? cfCustomEnd : cfCustomStart;
      const span = daysInclusive(s, e);
      const ms = shiftISO(s, -span);
      const me = shiftISO(s, -1);
      const ys = shiftYearISO(s, -1);
      const ye = shiftYearISO(e, -1);
      return {
        start: s,
        end: e,
        title: formatCompactRange(s, e),
        days: span,
        momStart: ms,
        momEnd: me,
        momTitle: formatCompactRange(ms, me),
        yoyStart: ys,
        yoyEnd: ye,
        yoyTitle: formatCompactRange(ys, ye)
      };
    }, [cfGranularity, cfYear, cfMonth, cfCustomStart, cfCustomEnd]);

    // ---- 1. Cashflow + Category MoM/YoY Comparison Engine ----
    const cashflowData = useMemo(() => {
      let inc = 0;
      let exp = 0;
      let prevInc = 0;
      let prevExp = 0;
      let maxSingleExp = null;

      const catMap = new Map();
      const poolMap = new Map();
      const deferredAnnualItems = [];

      // Comparison buckets (MoM or YoY)
      const cmpStart = compareMode === 'YOY' ? cfWindow.yoyStart : cfWindow.momStart;
      const cmpEnd = compareMode === 'YOY' ? cfWindow.yoyEnd : cfWindow.momEnd;
      const cmpTitle = compareMode === 'YOY' ? cfWindow.yoyTitle : cfWindow.momTitle;
      const cmpCatMap = new Map();
      let cmpTypeTotal = 0;

      const catLookup = (id) => (state.categories || []).find((c) => c.id === id);
      const poolLookup = (id) => (state.pools || []).find((p) => p.id === id);

      const ensureCat = (map, cid) => {
        if (!map.has(cid)) {
          const cObj = catLookup(cid) || { id: cid, name: '未分類', icon: 'tag', color: '#71717A' };
          map.set(cid, {
            id: cid,
            name: cObj.name,
            icon: cObj.icon || 'tag',
            color: cObj.color || '#9CA3AF',
            amount: 0,
            count: 0,
            subs: new Map(),
            txs: []
          });
        }
        return map.get(cid);
      };

      const addToPoolProgress = (tx, amtBase) => {
        const bScope = tx.budgetScope || 'BOTH';
        if (bScope === 'EXCLUDE') return;
        if (bScope === 'YEARLY_ONLY' && cfGranularity !== 'YEAR') {
          const pid0 = tx.poolId || (state.pools[0] && state.pools[0].id) || 'pool_liquid';
          const pObj0 = poolLookup(pid0) || { name: '一般用途', color: '#9CA3AF' };
          deferredAnnualItems.push({
            id: tx.id,
            title: tx.title,
            date: tx.date,
            amount: tx.amount,
            currency: tx.currency,
            amountBase: amtBase,
            poolName: pObj0.name,
            poolColor: pObj0.color || '#9CA3AF',
            isPolicy: tx.type === 'POLICY_CONTRIB'
          });
          return;
        }
        const pid = tx.poolId || (state.pools[0] && state.pools[0].id) || 'pool_liquid';
        const pObj = poolLookup(pid) || { id: pid, name: '一般用途', color: '#9CA3AF' };
        if (!poolMap.has(pid)) {
          poolMap.set(pid, { id: pid, name: pObj.name, color: pObj.color || '#9CA3AF', amount: 0, count: 0, txs: [] });
        }
        const pe = poolMap.get(pid);
        pe.amount = Store.round2(pe.amount + amtBase);
        pe.count += 1;
        pe.txs.push({ id: tx.id, title: tx.title, date: tx.date, amount: tx.amount, currency: tx.currency, amountBase: amtBase });
      };

      (state.transactions || []).forEach((tx) => {
        if (!tx.date) return;
        if (tx.type !== 'INCOME' && tx.type !== 'EXPENSE' && tx.type !== 'POLICY_CONTRIB') return;
        const amtBase = Store.convertToBase(tx.amount, tx.currency, state);

        // POLICY_CONTRIB: Dual-track rule — NEVER inflates pure consumer expenses / savings rate,
        // ONLY counts toward funding pool progress bars according to budgetScope.
        if (tx.type === 'POLICY_CONTRIB') {
          if (tx.date >= cfWindow.start && tx.date <= cfWindow.end) {
            addToPoolProgress(tx, amtBase);
          }
          return;
        }

        // Previous period (MoM) for header delta
        if (tx.date >= cfWindow.momStart && tx.date <= cfWindow.momEnd) {
          if (tx.type === 'INCOME') prevInc = Store.round2(prevInc + amtBase);
          else prevExp = Store.round2(prevExp + amtBase);
        }

        // Comparison period (MoM or YoY) for Category Compare Tab
        if (tx.date >= cmpStart && tx.date <= cmpEnd && tx.type === cfTypeTab) {
          cmpTypeTotal = Store.round2(cmpTypeTotal + amtBase);
          const cid = tx.categoryId || '__uncat__';
          const cEntry = ensureCat(cmpCatMap, cid);
          cEntry.amount = Store.round2(cEntry.amount + amtBase);
          cEntry.count += 1;
          const subName = tx.subCategoryName || tx.title || '一般項目';
          cEntry.subs.set(subName, Store.round2((cEntry.subs.get(subName) || 0) + amtBase));
        }

        // Current period
        if (tx.date < cfWindow.start || tx.date > cfWindow.end) return;

        if (tx.type === 'INCOME') {
          inc = Store.round2(inc + amtBase);
        } else {
          exp = Store.round2(exp + amtBase);
          if (!maxSingleExp || amtBase > maxSingleExp.amountBase) {
            maxSingleExp = {
              id: tx.id,
              title: tx.title,
              date: tx.date,
              amount: tx.amount,
              currency: tx.currency,
              amountBase: amtBase
            };
          }
          addToPoolProgress(tx, amtBase);
        }

        if (tx.type === cfTypeTab) {
          const cid = tx.categoryId || '__uncat__';
          const entry = ensureCat(catMap, cid);
          entry.amount = Store.round2(entry.amount + amtBase);
          entry.count += 1;
          entry.txs.push({ id: tx.id, title: tx.title, subCategoryName: tx.subCategoryName || '', date: tx.date, amount: tx.amount, currency: tx.currency, amountBase: amtBase });
          const subName = tx.subCategoryName || tx.title || '一般項目';
          entry.subs.set(subName, Store.round2((entry.subs.get(subName) || 0) + amtBase));
        }
      });

      const net = Store.round2(inc - exp);
      const savingsRate = inc > 0 ? Math.round((net / inc) * 100) : 0;
      const expDeltaPct = prevExp > 0 ? Math.round(((exp - prevExp) / prevExp) * 100) : null;
      const incDeltaPct = prevInc > 0 ? Math.round(((inc - prevInc) / prevInc) * 100) : null;

      const targetTotal = cfTypeTab === 'EXPENSE' ? exp : inc;
      const categories = Array.from(catMap.values())
        .sort((a, b) => b.amount - a.amount)
        .map((c) => ({
          id: c.id,
          name: c.name,
          icon: c.icon,
          color: c.color,
          amount: c.amount,
          count: c.count,
          pct: targetTotal > 0 ? Math.round((c.amount / targetTotal) * 100) : 0,
          subList: Array.from(c.subs.entries())
            .map(([name, amount]) => ({ name, amount, pct: c.amount > 0 ? Math.round((amount / c.amount) * 100) : 0 }))
            .sort((a, b) => b.amount - a.amount),
          txs: c.txs.sort((a, b) => (a.date < b.date ? 1 : -1))
        }));

      // Build unified Category MoM / YoY Comparison list
      const allCmpCatIds = new Set([...catMap.keys(), ...cmpCatMap.keys()]);
      const compareRows = [];
      let cmpMaxVal = 1;
      allCmpCatIds.forEach((cid) => {
        const curC = catMap.get(cid);
        const prevC = cmpCatMap.get(cid);
        const curAmt = curC ? curC.amount : 0;
        const prevAmt = prevC ? prevC.amount : 0;
        const delta = Store.round2(curAmt - prevAmt);
        const pct = prevAmt > 0 ? Math.round((delta / prevAmt) * 100) : null;
        cmpMaxVal = Math.max(cmpMaxVal, curAmt, prevAmt);

        const allSubNames = new Set([
          ...(curC ? curC.subs.keys() : []),
          ...(prevC ? prevC.subs.keys() : [])
        ]);
        const subDiffs = Array.from(allSubNames).map((sn) => {
          const sCur = curC ? (curC.subs.get(sn) || 0) : 0;
          const sPrev = prevC ? (prevC.subs.get(sn) || 0) : 0;
          const sDelta = Store.round2(sCur - sPrev);
          const sPct = sPrev > 0 ? Math.round((sDelta / sPrev) * 100) : null;
          return { name: sn, curAmt: sCur, prevAmt: sPrev, delta: sDelta, pct: sPct };
        }).sort((a, b) => Math.max(b.curAmt, b.prevAmt) - Math.max(a.curAmt, a.prevAmt));

        const meta = curC || prevC;
        compareRows.push({
          id: cid,
          name: meta.name,
          icon: meta.icon,
          color: meta.color,
          curAmt,
          prevAmt,
          curCount: curC ? curC.count : 0,
          prevCount: prevC ? prevC.count : 0,
          delta,
          pct,
          subDiffs
        });
      });

      compareRows.sort((a, b) => (
        compareSort === 'DELTA'
          ? Math.abs(b.delta) - Math.abs(a.delta)
          : b.curAmt - a.curAmt || b.prevAmt - a.prevAmt
      ));

      const cmpDeltaTotal = Store.round2(targetTotal - cmpTypeTotal);
      const cmpDeltaPct = cmpTypeTotal > 0 ? Math.round((cmpDeltaTotal / cmpTypeTotal) * 100) : null;

      // Top expense category (always computed from EXPENSE for Trend insight card)
      const expCatTotals = new Map();
      (state.transactions || []).forEach((tx) => {
        if (tx.type !== 'EXPENSE' || !tx.date || tx.date < cfWindow.start || tx.date > cfWindow.end) return;
        const cid = tx.categoryId || '__uncat__';
        const cObj = catLookup(cid) || { name: '未分類', color: '#9CA3AF' };
        const amtBase = Store.convertToBase(tx.amount, tx.currency, state);
        if (!expCatTotals.has(cid)) expCatTotals.set(cid, { name: cObj.name, color: cObj.color, amount: 0 });
        expCatTotals.get(cid).amount = Store.round2(expCatTotals.get(cid).amount + amtBase);
      });
      const topExpCat = Array.from(expCatTotals.values()).sort((a, b) => b.amount - a.amount)[0] || null;
      if (topExpCat) topExpCat.pct = exp > 0 ? Math.round((topExpCat.amount / exp) * 100) : 0;

      // Show unused targets only in a period in which their limit applies.
      const poolOrderIndex = new Map();
      (state.pools || []).forEach((pObj, idx) => {
        poolOrderIndex.set(pObj.id, idx);
        const budgeted = pObj.limitPeriod === 'YEAR'
          ? cfGranularity === 'YEAR' && pObj.annualLimit > 0
          : pObj.monthlyLimit > 0;
        if (budgeted && !poolMap.has(pObj.id)) {
          poolMap.set(pObj.id, {
            id: pObj.id,
            name: pObj.name,
            color: pObj.color || '#9CA3AF',
            amount: 0,
            count: 0,
            txs: []
          });
        }
      });

      const poolTotalSpent = Store.round2(Array.from(poolMap.values()).reduce((s, p) => s + p.amount, 0));
      const poolShareDenom = poolTotalSpent > 0 ? poolTotalSpent : exp;
      const deferredAnnualTotalBase = Store.round2(deferredAnnualItems.reduce((s, x) => s + x.amountBase, 0));

      const poolSpending = Array.from(poolMap.values())
        .sort((a, b) => {
          if (b.amount !== a.amount) return b.amount - a.amount;
          const ia = poolOrderIndex.has(a.id) ? poolOrderIndex.get(a.id) : 999;
          const ib = poolOrderIndex.has(b.id) ? poolOrderIndex.get(b.id) : 999;
          return ia - ib;
        })
        .map((p) => {
          const pMeta = poolLookup(p.id);
          const effectiveLimit = Store.getPoolLimitForPeriod(pMeta, cfGranularity, cfWindow.days);
          const hasLimit = effectiveLimit > 0;
          const pct = poolShareDenom > 0 ? Math.round((p.amount / poolShareDenom) * 100) : 0;
          const usagePct = hasLimit ? (p.amount / effectiveLimit) * 100 : 0;
          const isOver = hasLimit && p.amount > effectiveLimit;
          const isWarn = hasLimit && !isOver && usagePct >= 80;
          const barPct = hasLimit
            ? Math.min((p.amount / effectiveLimit) * 100, 100)
            : (p.amount > 0 ? Math.max(2, pct) : 0);
          const barColor = hasLimit
            ? (isOver ? '#EF4444' : isWarn ? '#F59E0B' : p.color)
            : p.color;
          const diffAmount = hasLimit ? Store.round2(Math.abs(effectiveLimit - p.amount)) : 0;

          return Object.assign({}, p, {
            pct,
            annualOnly: pMeta?.limitPeriod === 'YEAR' && pMeta.annualLimit > 0,
            effectiveLimit,
            hasLimit,
            usagePct,
            usagePctStr: usagePct.toFixed(1),
            isOver,
            isWarn,
            barPct,
            barColor,
            diffAmount,
            txs: p.txs.sort((a, b) => (a.date < b.date ? 1 : -1))
          });
        });

      return {
        inc,
        exp,
        net,
        savingsRate,
        expDeltaPct,
        incDeltaPct,
        maxSingleExp,
        topExpCat,
        targetTotal,
        categories,
        poolSpending,
        deferredAnnualItems: deferredAnnualItems.sort((a, b) => (a.date < b.date ? 1 : -1)),
        deferredAnnualTotalBase,
        compare: {
          title: cmpTitle,
          curTotal: targetTotal,
          prevTotal: cmpTypeTotal,
          deltaTotal: cmpDeltaTotal,
          deltaPct: cmpDeltaPct,
          maxVal: cmpMaxVal,
          rows: compareRows
        }
      };
    }, [state, cfGranularity, cfWindow, cfTypeTab, compareMode, compareSort]);

    // Adaptive Trend Series + Meaningful Multi-Period Insights (Replaces useless green-circled tiles!)
    const trendData = useMemo(() => {
      const slots = [];
      let chartTitle = '近 6 個月收支趨勢';
      let avgUnit = '月均';

      if (cfGranularity === 'YEAR') {
        chartTitle = `${cfYear}年 逐月收支趨勢`;
        avgUnit = '月均';
        for (let m = 0; m < 12; m++) {
          const s = toISO(new Date(cfYear, m, 1));
          const e = toISO(new Date(cfYear, m + 1, 0));
          slots.push({ key: `${cfYear}-${pad2(m + 1)}`, start: s, end: e, shortLabel: `${m + 1}月`, fullLabel: `${cfYear}年${m + 1}月`, inc: 0, exp: 0, net: 0 });
        }
      } else if (cfGranularity === 'MONTH') {
        chartTitle = '近 6 個月收支趨勢';
        avgUnit = '月均';
        for (let i = 5; i >= 0; i--) {
          const d = new Date(cfYear, cfMonth - i, 1);
          const s = toISO(d);
          const e = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
          slots.push({ key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`, start: s, end: e, shortLabel: `${d.getMonth() + 1}月`, fullLabel: `${d.getFullYear()}年${d.getMonth() + 1}月`, inc: 0, exp: 0, net: 0 });
        }
      } else {
        const span = cfWindow.days;
        if (span <= 14) {
          chartTitle = `逐日收支趨勢（${span} 天）`;
          avgUnit = '日均';
          for (let i = 0; i < span; i++) {
            const iso = shiftISO(cfWindow.start, i);
            const parts = iso.split('-');
            slots.push({ key: iso, start: iso, end: iso, shortLabel: `${Number(parts[1])}/${Number(parts[2])}`, fullLabel: iso, inc: 0, exp: 0, net: 0 });
          }
        } else if (span <= 62) {
          const bucketCount = Math.min(10, Math.max(4, Math.ceil(span / 7)));
          const step = Math.ceil(span / bucketCount);
          chartTitle = `分段收支趨勢（${span} 天）`;
          avgUnit = '段均';
          let cur = cfWindow.start;
          let idx = 0;
          while (cur <= cfWindow.end && idx < 12) {
            const nxtEnd = shiftISO(cur, step - 1);
            const bEnd = nxtEnd > cfWindow.end ? cfWindow.end : nxtEnd;
            const sp = cur.split('-');
            slots.push({
              key: `${cur}_${bEnd}`,
              start: cur,
              end: bEnd,
              shortLabel: `${Number(sp[1])}/${Number(sp[2])}`,
              fullLabel: formatCompactRange(cur, bEnd),
              inc: 0,
              exp: 0,
              net: 0
            });
            cur = shiftISO(bEnd, 1);
            idx++;
          }
        } else {
          chartTitle = `區間逐月趨勢（${span} 天）`;
          avgUnit = '月均';
          const sD = parseISO(cfWindow.start);
          const eD = parseISO(cfWindow.end);
          let y = sD.getFullYear();
          let m = sD.getMonth();
          let guard = 0;
          while ((y < eD.getFullYear() || (y === eD.getFullYear() && m <= eD.getMonth())) && guard < 18) {
            const ms = toISO(new Date(y, m, 1));
            const me = toISO(new Date(y, m + 1, 0));
            const bStart = ms < cfWindow.start ? cfWindow.start : ms;
            const bEnd = me > cfWindow.end ? cfWindow.end : me;
            slots.push({
              key: `${y}-${pad2(m + 1)}`,
              start: bStart,
              end: bEnd,
              shortLabel: `${m + 1}月`,
              fullLabel: `${y}年${m + 1}月`,
              inc: 0,
              exp: 0,
              net: 0
            });
            m++;
            if (m > 11) { m = 0; y++; }
            guard++;
          }
        }
      }

      if (slots.length > 0) {
        const minDate = slots[0].start;
        const maxDate = slots[slots.length - 1].end;
        (state.transactions || []).forEach((tx) => {
          if (!tx.date || (tx.type !== 'INCOME' && tx.type !== 'EXPENSE')) return;
          if (tx.date < minDate || tx.date > maxDate) return;
          const slot = slots.find((sl) => tx.date >= sl.start && tx.date <= sl.end);
          if (!slot) return;
          const amtBase = Store.convertToBase(tx.amount, tx.currency, state);
          if (tx.type === 'INCOME') slot.inc = Store.round2(slot.inc + amtBase);
          else slot.exp = Store.round2(slot.exp + amtBase);
        });
        slots.forEach((s) => { s.net = Store.round2(s.inc - s.exp); });
      }

      const activeSlots = slots.filter((s) => s.inc > 0 || s.exp > 0);
      const denom = Math.max(1, activeSlots.length);
      const sumInc = Store.round2(slots.reduce((a, s) => a + s.inc, 0));
      const sumExp = Store.round2(slots.reduce((a, s) => a + s.exp, 0));
      const sumNet = Store.round2(sumInc - sumExp);
      const avgInc = Store.round2(sumInc / denom);
      const avgExp = Store.round2(sumExp / denom);
      const overallSavingsRate = sumInc > 0 ? Math.round((sumNet / sumInc) * 100) : 0;

      return {
        chartTitle,
        avgUnit,
        activeCount: activeSlots.length,
        series: slots,
        sumInc,
        sumExp,
        sumNet,
        avgInc,
        avgExp,
        overallSavingsRate
      };
    }, [state, cfGranularity, cfYear, cfMonth, cfWindow]);

    // ---- 2. Net Worth & Balance Sheet Data ----
    const balanceSheet = useMemo(() => {
      let fdTotal = 0;
      let tbillTotal = 0;
      let equityTotal = 0;
      let policyTotal = 0;

      const curMap = new Map();
      const addCur = (cur, amount) => {
        const code = cur || baseCur;
        const val = Store.round2(amount || 0);
        if (!curMap.has(code)) curMap.set(code, { code, nativeTotal: 0, baseTotal: 0 });
        const e = curMap.get(code);
        e.nativeTotal = Store.round2(e.nativeTotal + val);
        e.baseTotal = Store.round2(e.baseTotal + Store.convertToBase(val, code, state));
      };

      const poolTotals = {};
      (state.pools || []).forEach((p) => { poolTotals[p.id] = 0; });

      (state.accounts || []).forEach((acc) => {
        const allocByCur = {};
        (acc.allocations || []).forEach((al) => {
          const amt = Math.max(0, Store.round2(al.amount || 0));
          allocByCur[al.currency] = Store.round2((allocByCur[al.currency] || 0) + amt);
          const pid = al.poolId || 'pool_reserve';
          poolTotals[pid] = Store.round2((poolTotals[pid] || 0) + Store.convertToBase(amt, al.currency, state));
        });

        (acc.balances || []).forEach((b) => {
          const amt = Store.round2(b.amount || 0);
          addCur(b.currency, amt);
          const allocCur = allocByCur[b.currency] || 0;
          const freeAmt = Store.round2(amt - allocCur);
          const pid = b.poolId || (state.pools[0] && state.pools[0].id) || 'pool_liquid';
          poolTotals[pid] = Store.round2((poolTotals[pid] || 0) + Store.convertToBase(freeAmt, b.currency, state));
        });
      });

      (state.investments || []).forEach((inv) => {
        if (inv.status === 'CLOSED') return;
        const m = Store.getInvestmentMetrics(inv, state);
        const valB = Store.convertToBase(m.marketValue, inv.currency, state);
        addCur(inv.currency, m.marketValue);
        if (inv.type === 'FIXED_DEPOSIT') fdTotal = Store.round2(fdTotal + valB);
        else if (inv.type === 'TBILL') tbillTotal = Store.round2(tbillTotal + valB);
        else if (inv.type === 'INSURANCE') policyTotal = Store.round2(policyTotal + valB);
        else equityTotal = Store.round2(equityTotal + valB);
      });

      const grossAssets = Store.round2(metrics.walletTotal + fdTotal + tbillTotal + equityTotal + policyTotal + metrics.pendingReceivables);
      const totalLiabilities = Store.round2(metrics.cardDebt + metrics.pendingPayables);
      const debtRatio = grossAssets > 0 ? Math.round((totalLiabilities / grossAssets) * 100) : 0;

      const assetBaseSum = Math.max(1, metrics.walletTotal + fdTotal + tbillTotal + equityTotal + policyTotal);
      const pctWallet = Math.round((Math.max(0, metrics.walletTotal) / assetBaseSum) * 100);
      const pctFd = Math.round((fdTotal / assetBaseSum) * 100);
      const pctTbill = Math.round((tbillTotal / assetBaseSum) * 100);
      const pctEquity = Math.round((equityTotal / assetBaseSum) * 100);
      const pctPolicy = Math.max(0, 100 - pctWallet - pctFd - pctTbill - pctEquity);

      const curTotalPos = Array.from(curMap.values()).reduce((s, x) => s + Math.max(0, x.baseTotal), 0) || 1;
      const currencies = Array.from(curMap.values())
        .filter((x) => Math.abs(x.nativeTotal) > 0.01)
        .sort((a, b) => b.baseTotal - a.baseTotal)
        .map((x) => Object.assign({}, x, {
          pct: Math.round((Math.max(0, x.baseTotal) / curTotalPos) * 100)
        }));

      const poolGrand = Object.values(poolTotals).reduce((s, v) => s + Math.max(0, v), 0) || 1;
      const walletPools = (state.pools || []).map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        amount: Store.round2(poolTotals[p.id] || 0),
        pct: Math.round((Math.max(0, poolTotals[p.id] || 0) / poolGrand) * 100)
      })).sort((a, b) => b.amount - a.amount);

      return {
        fdTotal,
        tbillTotal,
        equityTotal,
        policyTotal,
        grossAssets,
        totalLiabilities,
        debtRatio,
        pctWallet,
        pctFd,
        pctTbill,
        pctEquity,
        pctPolicy,
        currencies,
        walletPools
      };
    }, [state, metrics, baseCur]);

    // ---- 3. Statistical Investment Analytics (Distinct from 資產 ➔ 定存投資!) ----
    const curYearStr = String(now.getFullYear());
    const lastYearStr = String(now.getFullYear() - 1);

    const invWindow = useMemo(() => {
      if (invScope === 'THIS_YEAR') return { bounded: true, start: `${curYearStr}-01-01`, end: `${curYearStr}-12-31`, label: `${curYearStr}年` };
      if (invScope === 'LAST_YEAR') return { bounded: true, start: `${lastYearStr}-01-01`, end: `${lastYearStr}-12-31`, label: `${lastYearStr}年` };
      if (invScope === 'CUSTOM') {
        const s = invCustomStart <= invCustomEnd ? invCustomStart : invCustomEnd;
        const e = invCustomStart <= invCustomEnd ? invCustomEnd : invCustomStart;
        return { bounded: true, start: s, end: e, label: formatCompactRange(s, e) };
      }
      return { bounded: false, start: null, end: null, label: '全期累計' };
    }, [invScope, curYearStr, lastYearStr, invCustomStart, invCustomEnd]);

    const investPerf = useMemo(() => {
      const inRange = (d) => {
        if (!invWindow.bounded) return true;
        if (!d) return false;
        return d >= invWindow.start && d <= invWindow.end;
      };

      // Checks whether a holding / deposit / policy existed or overlapped with [invWindow.start, invWindow.end]
      const overlapsWindow = (startISO, endISO) => {
        if (!invWindow.bounded) return true;
        const s = startISO || '';
        const e = endISO || '9999-12-31';
        if (!s) return Boolean(endISO && endISO >= invWindow.start && endISO <= invWindow.end);
        return s <= invWindow.end && e >= invWindow.start;
      };

      const getBankLabelForInv = (inv) => {
        if (!inv || !inv.linkedAccountId) return '';
        const acc = (state.accounts || []).find((a) => a.id === inv.linkedAccountId);
        return acc ? acc.name : '';
      };

      const isCurrentYearOrAll = !invWindow.bounded || invScope === 'THIS_YEAR';

      // ---- A. Pure Investments (FD + TBILL + STOCK_ETF — Strictly Excludes Insurance Policies!) ----
      let activeCostBase = 0;
      let activeValBase = 0;
      let lowRiskCostBase = 0;
      let lowRiskValBase = 0;
      let equityCostBase = 0;
      let equityValBase = 0;
      let weightedAprNumerator = 0;
      let weightedAprDenom = 0;
      let estTermAnnualInterestBase = 0;

      let unrealizedBase = 0;
      let expectedTermIntBase = 0;
      let realizedCapBase = 0;
      let dividendIntBase = 0;
      let totalFeesBase = 0;
      let hiddenCounted = 0;

      // Liquidity Tiers (Whole Portfolio — Live View)
      let liqInstantBase = Math.max(0, metrics.walletTotal);
      let liqShortBase = 0;
      let liqLongBase = 0;

      // Term Schedule Buckets (All-Time: by remaining days; Bounded Year/Custom: by period status!)
      const termBuckets = invWindow.bounded
        ? [
            { id: 'closed', label: '期內已結清', color: '#34D399', principalBase: 0, interestBase: 0, items: [] },
            { id: 'maturing', label: '期內到期', color: '#38BDF8', principalBase: 0, interestBase: 0, items: [] },
            { id: 'holding', label: '期內開立／跨期持有', color: '#FBBF24', principalBase: 0, interestBase: 0, items: [] }
          ]
        : [
            { id: 'd30', label: '已到期 / 30 天內', color: '#34D399', principalBase: 0, interestBase: 0, items: [] },
            { id: 'd90', label: '1 – 3 個月內', color: '#38BDF8', principalBase: 0, interestBase: 0, items: [] },
            { id: 'd180', label: '3 – 6 個月內', color: '#FBBF24', principalBase: 0, interestBase: 0, items: [] },
            { id: 'd180p', label: '6 個月以上', color: '#A78BFA', principalBase: 0, interestBase: 0, items: [] }
          ];

      termBuckets.push({ id:'unknown', label:'到期日待核對', color:'#94A3B8', principalBase:0, interestBase:0, items:[] });

      // ---- B. Policies (Split into ILAS vs SAVINGS + Closed Policies, Time-Scoped!) ----
      const ilasList = [];
      const savingsList = [];
      const closedPolicies = [];
      let periodPolicyContribBase = 0;
      let periodPolicyContribCount = 0;

      const concentrationList = [];
      const contribList = [];
      const realizedItems = [];

      (state.investments || []).forEach((inv) => {
        const m = Store.getInvestmentMetrics(inv, state);
        const cur = inv.currency || baseCur;
        const isClosed = inv.status === 'CLOSED';
        const isHidden = Boolean(inv.hiddenFromArchive);
        const bankName = getBankLabelForInv(inv);
        const displayName = bankName && !String(inv.name || '').includes(bankName)
          ? `${bankName} · ${inv.name}`
          : (inv.name || inv.ticker || '未命名項目');

        const invStart = inv.startDate || inv.lastUpdated || '';
        const invEnd = isClosed
          ? (inv.closedDate || inv.maturityDate || invStart)
          : (inv.maturityDate || '9999-12-31');

        if (inv.type === 'INSURANCE') {
          const kind = Store.inferPolicyKind(inv);
          const inPeriod = overlapsWindow(invStart, isClosed ? (inv.closedDate || inv.lastUpdated) : '9999-12-31');
          const priB = Store.convertToBase(m.principal, cur, state);
          const valB = Store.convertToBase(m.marketValue, cur, state);
          const surrB = Store.convertToBase(m.surrenderValue, cur, state);
          const fpdaB = Store.convertToBase(m.fpdaBalance, cur, state);
          const divB = Store.convertToBase(m.cumulativeDividends, cur, state);
          const chgB = Store.convertToBase(m.cumulativeCharges, cur, state);
          const pnlB = Store.convertToBase(m.pnl, cur, state);

          if (!isClosed) liqLongBase = Store.round2(liqLongBase + valB);
          if (!inPeriod) return;

          if (isClosed) {
            const lifeNet = Store.round2((inv.realizedPnl || 0) + (inv.cumulativeDividends || 0));
            closedPolicies.push({
              id: inv.id,
              name: inv.name,
              insurer: inv.insurer,
              policyNo: inv.policyNo,
              kind,
              currency: cur,
              closeReason: inv.closeReason,
              closedDate: inv.closedDate || inv.lastUpdated,
              finalPayout: inv.finalPayout != null ? inv.finalPayout : 0,
              lifetimeNet: lifeNet,
              lifetimeNetBase: Store.convertToBase(lifeNet, cur, state)
            });
            return;
          }

          const polItem = {
            id: inv.id,
            name: inv.name,
            insurer: inv.insurer || '',
            policyNo: inv.policyNo || '',
            currency: cur,
            kind,
            principal: m.principal,
            accountValue: m.accountValue,
            surrenderValue: m.surrenderValue,
            fpdaBalance: m.fpdaBalance,
            marketValue: m.marketValue,
            cumulativeDividends: m.cumulativeDividends,
            cumulativeCharges: m.cumulativeCharges,
            pnl: m.pnl,
            pnlPct: m.pnlPct,
            principalBase: priB,
            valBase: valB,
            surrenderBase: surrB,
            fpdaBase: fpdaB,
            cumDivBase: divB,
            cumChargesBase: chgB,
            pnlBase: pnlB,
            policySchedule: inv.policySchedule || null,
            startDate: inv.startDate || null
          };
          if (kind === 'SAVINGS') savingsList.push(polItem);
          else ilasList.push(polItem);
          return;
        }

        // ---- Pure Investment Item (FD / TBILL / STOCK_ETF) ----
        // Always calculate live liquidity from currently active items
        if (!isClosed) {
          const liveValB = Store.convertToBase(m.marketValue, cur, state);
          if (inv.type === 'FIXED_DEPOSIT' || inv.type === 'TBILL') {
            const rem = m.remainingDays;
            if (rem <= 90) liqShortBase = Store.round2(liqShortBase + liveValB);
            else liqLongBase = Store.round2(liqLongBase + liveValB);
          } else {
            liqShortBase = Store.round2(liqShortBase + liveValB);
          }
        }

        // Time-scoped inclusion for Overview, Term Schedule & Top Holdings
        const includeInPeriodHoldings = invWindow.bounded
          ? overlapsWindow(invStart, invEnd)
          : !isClosed;

        if (includeInPeriodHoldings) {
          const effPri = m.principal > 0 ? m.principal : (isClosed && inv.currentValue ? inv.currentValue : 0);
          const effVal = isClosed ? (inv.currentValue || effPri) : m.marketValue;
          const priB = Store.convertToBase(effPri, cur, state);
          const valB = Store.convertToBase(effVal, cur, state);

          if (!isClosed || invWindow.bounded) {
            activeCostBase = Store.round2(activeCostBase + priB);
            activeValBase = Store.round2(activeValBase + valB);
          }

          if (!isClosed) {
            concentrationList.push({
              id: inv.id,
              label: inv.type === 'STOCK_ETF' && inv.ticker ? `${inv.ticker} · ${inv.name}` : displayName,
              type: inv.type,
              valBase: valB
            });
          }

          if (inv.type === 'FIXED_DEPOSIT' || inv.type === 'TBILL') {
            lowRiskCostBase = Store.round2(lowRiskCostBase + priB);
            lowRiskValBase = Store.round2(lowRiskValBase + valB);
            const itemInt = isClosed ? (inv.cumulativeDividends || inv.realizedPnl || 0) : m.expectedInterest;
            const expIntB = Store.convertToBase(itemInt, cur, state);
            expectedTermIntBase = Store.round2(expectedTermIntBase + expIntB);
            if (m.impliedApr > 0 && priB > 0) {
              weightedAprNumerator += priB * m.impliedApr;
              weightedAprDenom += priB;
              estTermAnnualInterestBase = Store.round2(estTermAnnualInterestBase + priB * (m.impliedApr / 100));
            }
            if (!isClosed && inv.type === 'TBILL') {
              const pnlB = Store.convertToBase(m.pnl, cur, state);
              unrealizedBase = Store.round2(unrealizedBase + pnlB);
              contribList.push({ id: inv.id, label: displayName, pnlBase: pnlB, pnlPct: m.pnlPct });
            }

            let bIdx = 0;
            let statusTag = '';
            if (!isClosed && m.remainingDays == null) {
              bIdx = termBuckets.length - 1;
            } else if (invWindow.bounded) {
              if (isClosed) {
                bIdx = 0;
                statusTag = '已結清';
              } else if (inv.maturityDate && inv.maturityDate >= invWindow.start && inv.maturityDate <= invWindow.end) {
                bIdx = 1;
                statusTag = '期內到期';
              } else {
                bIdx = 2;
                statusTag = (invStart >= invWindow.start && invStart <= invWindow.end) ? '期內開立' : '跨期持有';
              }
            } else {
              const rem = m.remainingDays;
              bIdx = rem <= 30 ? 0 : rem <= 90 ? 1 : rem <= 180 ? 2 : 3;
            }

            termBuckets[bIdx].principalBase = Store.round2(termBuckets[bIdx].principalBase + priB);
            termBuckets[bIdx].interestBase = Store.round2(termBuckets[bIdx].interestBase + expIntB);
            termBuckets[bIdx].items.push({
              id: inv.id,
              label: displayName,
              currency: cur,
              principal: effPri,
              expectedInterest: itemInt,
              apr: m.impliedApr,
              startDate: inv.startDate || '-',
              maturityDate: isClosed ? (inv.closedDate || inv.maturityDate || '-') : (inv.maturityDate || '-'),
              remainingDays: m.remainingDays,
              isMatured: m.isMatured,
              isClosed,
              statusTag
            });
          } else {
            equityCostBase = Store.round2(equityCostBase + priB);
            equityValBase = Store.round2(equityValBase + valB);
            if (!isClosed) {
              const pnlB = Store.convertToBase(m.pnl, cur, state);
              unrealizedBase = Store.round2(unrealizedBase + pnlB);
              contribList.push({ id: inv.id, label: inv.ticker ? `${inv.ticker} · ${inv.name}` : displayName, pnlBase: pnlB, pnlPct: m.pnlPct });
            }
          }
        }

        const feeDate = inv.closedDate || inv.lastUpdated || '';
        if ((inv.cumulativeFees || 0) > 0 && inRange(feeDate)) {
          totalFeesBase = Store.round2(totalFeesBase + Store.convertToBase(inv.cumulativeFees, cur, state));
        }

        const refDate = inv.closedDate || inv.lastUpdated || '';
        if (inv.type === 'STOCK_ETF' && (inv.realizedPnl || 0) !== 0 && inRange(refDate)) {
          const rB = Store.convertToBase(inv.realizedPnl, cur, state);
          realizedCapBase = Store.round2(realizedCapBase + rB);
          if (isHidden) hiddenCounted++;
          realizedItems.push({
            id: `inv_cap_${inv.id}`,
            title: inv.ticker ? `${inv.ticker} · ${inv.name}` : inv.name,
            date: refDate,
            currency: cur,
            amount: inv.realizedPnl,
            amountBase: rB,
            badge: isHidden ? '已隱藏' : (isClosed ? '已清倉' : '部分賣出'),
            badgeCls: isHidden ? 'bg-violet-500/20 text-violet-300' : 'bg-white/10 text-zinc-300'
          });
        }

        if (!invWindow.bounded && (inv.cumulativeDividends || 0) > 0) {
          const dB = Store.convertToBase(inv.cumulativeDividends, cur, state);
          dividendIntBase = Store.round2(dividendIntBase + dB);
          if (isClosed && (inv.type === 'FIXED_DEPOSIT' || inv.type === 'TBILL')) {
            if (isHidden) hiddenCounted++;
            realizedItems.push({
              id: `inv_int_${inv.id}`,
              title: displayName,
              date: refDate,
              currency: cur,
              amount: inv.cumulativeDividends,
              amountBase: dB,
              badge: isHidden ? '已隱藏' : '定存/美債息',
              badgeCls: isHidden ? 'bg-violet-500/20 text-violet-300' : 'bg-amber-500/20 text-amber-300'
            });
          }
        }
      });

      // ---- C. High-Yield Demand Savings Passive Income (Only for All-Time / Current Year!) ----
      let demandYieldPrincipalBase = 0;
      let demandAnnualIntBase = 0;
      let demandAprNum = 0;
      const demandSources = [];
      if (isCurrentYearOrAll) {
        (state.accounts || []).forEach((acc) => {
          (acc.balances || []).forEach((bal) => {
            const info = Store.getDailySavingsInterest(bal);
            if (info.enabled && bal.amount > 0) {
              const pB = Store.convertToBase(bal.amount, bal.currency, state);
              const aB = Store.convertToBase(info.annualEst, bal.currency, state);
              demandYieldPrincipalBase = Store.round2(demandYieldPrincipalBase + pB);
              demandAnnualIntBase = Store.round2(demandAnnualIntBase + aB);
              demandAprNum += pB * info.apr;
              demandSources.push({
                label: `${acc.name} (${bal.currency} ${info.apr}%)`,
                annualBase: aB,
                monthlyBase: Store.round2(aB / 12)
              });
            }
          });
        });
      }

      const totalYieldPrincipalBase = Store.round2(demandYieldPrincipalBase + weightedAprDenom);
      const totalPassiveAnnualBase = Store.round2(demandAnnualIntBase + estTermAnnualInterestBase);
      const totalPassiveMonthlyBase = Store.round2(totalPassiveAnnualBase / 12);
      const overallYieldApr = totalYieldPrincipalBase > 0
        ? Store.round2((demandAprNum + weightedAprNumerator) / totalYieldPrincipalBase)
        : 0;

      // Liquidity percentages
      const liqTotal = Math.max(1, liqInstantBase + liqShortBase + liqLongBase);
      const liqInstantPct = Math.round((liqInstantBase / liqTotal) * 100);
      const liqShortPct = Math.round((liqShortBase / liqTotal) * 100);
      const liqLongPct = Math.max(0, 100 - liqInstantPct - liqShortPct);

      // Pure transactions in window (Investment settlements, dividends/interest, & policy contributions)
      (state.transactions || []).forEach((tx) => {
        const txDate = tx.date || '';
        if (!inRange(txDate)) return;

        if (tx.type === 'POLICY_CONTRIB') {
          periodPolicyContribBase = Store.round2(periodPolicyContribBase + Store.convertToBase(tx.amount, tx.currency, state));
          periodPolicyContribCount += 1;
        } else if (tx.type === 'INVEST_SETTLEMENT') {
          const pnl = tx.realizedPnl != null ? tx.realizedPnl : (tx.amount || 0);
          const pnlB = Store.convertToBase(pnl, tx.currency, state);
          realizedCapBase = Store.round2(realizedCapBase + pnlB);
          realizedItems.push({
            id: tx.id,
            title: tx.title || `結算：${tx.ticker || ''}`,
            date: txDate,
            currency: tx.currency,
            amount: pnl,
            amountBase: pnlB,
            badge: '結單紀錄',
            badgeCls: 'bg-sky-500/20 text-sky-300'
          });
        } else if (invWindow.bounded && tx.type === 'INCOME' && tx.categoryId === 'cat_dividend' && tx.subCategoryId !== 'sub_dv_1') {
          const dB = Store.convertToBase(tx.amount, tx.currency, state);
          dividendIntBase = Store.round2(dividendIntBase + dB);
          realizedItems.push({
            id: tx.id,
            title: tx.title,
            date: txDate,
            currency: tx.currency,
            amount: tx.amount,
            amountBase: dB,
            badge: tx.subCategoryName || '收息',
            badgeCls: 'bg-emerald-500/15 text-emerald-300'
          });
        }
      });

      const realizedTotalBase = Store.round2(realizedCapBase + dividendIntBase);
      const grandReturnBase = invWindow.bounded
        ? realizedTotalBase
        : Store.round2(unrealizedBase + realizedTotalBase);
      const totalRoiPct = activeCostBase > 0 ? Store.round2((grandReturnBase / activeCostBase) * 100) : 0;
      const equityRoiPct = equityCostBase > 0 ? Store.round2(((equityValBase - equityCostBase) / equityCostBase) * 100) : 0;
      const weightedApr = weightedAprDenom > 0 ? Store.round2(weightedAprNumerator / weightedAprDenom) : 0;
      const feeDragPct = activeCostBase > 0 ? Store.round2((totalFeesBase / activeCostBase) * 100) : 0;

      const lowRiskPct = activeValBase > 0 ? Math.round((lowRiskValBase / activeValBase) * 100) : 0;
      const equityPct = activeValBase > 0 ? Math.max(0, 100 - lowRiskPct) : 0;

      const summarizePolicies = (arr) => {
        const valBase = Store.round2(arr.reduce((s, x) => s + x.valBase, 0));
        const costBase = Store.round2(arr.reduce((s, x) => s + x.principalBase, 0));
        const surrenderBase = Store.round2(arr.reduce((s, x) => s + x.surrenderBase, 0));
        const fpdaBase = Store.round2(arr.reduce((s, x) => s + x.fpdaBase, 0));
        const cumDivBase = Store.round2(arr.reduce((s, x) => s + x.cumDivBase, 0));
        const cumChargesBase = Store.round2(arr.reduce((s, x) => s + x.cumChargesBase, 0));
        const pnlBase = Store.round2(arr.reduce((s, x) => s + x.pnlBase, 0));
        const roiPct = costBase > 0 ? Store.round2((pnlBase / costBase) * 100) : 0;
        return { count: arr.length, items: arr, valBase, costBase, surrenderBase, fpdaBase, cumDivBase, cumChargesBase, pnlBase, roiPct };
      };
      const ilasSummary = summarizePolicies(ilasList);
      const savingsSummary = summarizePolicies(savingsList);
      const totalPolicyCount = ilasSummary.count + savingsSummary.count;

      termBuckets.forEach((b) => {
        b.items.sort((a, x) => String(a.maturityDate || '').localeCompare(String(x.maturityDate || '')));
      });
      const totalTermCount = termBuckets.reduce((s, b) => s + b.items.length, 0);

      concentrationList.sort((a, b) => b.valBase - a.valBase);
      const concDenom = Math.max(1, concentrationList.reduce((s, x) => s + x.valBase, 0));
      const topHoldings = concentrationList.slice(0, 5).map((h) => Object.assign({}, h, {
        weightPct: Math.round((h.valBase / concDenom) * 100)
      }));
      const top1Weight = topHoldings[0] ? topHoldings[0].weightPct : 0;
      const top3Weight = topHoldings.slice(0, 3).reduce((s, h) => s + h.weightPct, 0);
      const concentrationStatus = top1Weight >= 50
        ? { label: '單一佔比較高', cls: 'bg-amber-500/20 text-amber-300' }
        : top1Weight >= 30
        ? { label: '配置適中', cls: 'bg-sky-500/20 text-sky-300' }
        : { label: '配置分散均衡', cls: 'bg-emerald-500/20 text-emerald-300' };

      contribList.sort((a, b) => b.pnlBase - a.pnlBase);
      const maxAbsContrib = Math.max(1, ...contribList.map((c) => Math.abs(c.pnlBase)));

      realizedItems.sort((a, b) => (a.date < b.date ? 1 : -1));
      const winCount = realizedItems.filter((x) => x.amountBase > 0).length;
      const winRate = realizedItems.length > 0 ? Math.round((winCount / realizedItems.length) * 100) : null;

      return {
        isBounded: invWindow.bounded,
        isCurrentYearOrAll,
        activeCostBase,
        activeValBase,
        lowRiskCostBase,
        lowRiskValBase,
        lowRiskPct,
        equityCostBase,
        equityValBase,
        equityPct,
        weightedApr,
        estTermAnnualInterestBase,
        demandYieldPrincipalBase,
        demandAnnualIntBase,
        demandSources,
        totalPassiveAnnualBase,
        totalPassiveMonthlyBase,
        overallYieldApr,
        liqInstantBase,
        liqShortBase,
        liqLongBase,
        liqInstantPct,
        liqShortPct,
        liqLongPct,
        termBuckets,
        totalTermCount,
        ilasSummary,
        savingsSummary,
        closedPolicies,
        totalPolicyCount,
        periodPolicyContribBase,
        periodPolicyContribCount,
        totalRoiPct,
        equityRoiPct,
        feeDragPct,
        unrealizedBase,
        expectedTermIntBase,
        realizedCapBase,
        dividendIntBase,
        realizedTotalBase,
        grandReturnBase,
        totalFeesBase,
        hiddenCounted,
        topHoldings,
        top3Weight,
        concentrationStatus,
        contribList,
        maxAbsContrib,
        realizedItems,
        winCount,
        winRate
      };
    }, [state, invWindow, invScope, baseCur, metrics.walletTotal]);

    // Filter & Compute Period Settlement & Chart Reactive to Top Filter ("全部結單" OR Any Selected Statement Group!)
    const statementPerf = useMemo(() => Store.getStatementPerformance(state, invWindow, stmtGroupFilter),
      [state, invWindow, stmtGroupFilter]);

    const periodNoteText = {
      covered: '已由另一份結單涵蓋，期內業績不重複計算',
      partial: '涵蓋期間部分重疊，無法拆分，未計入期內業績',
      outside: '涵蓋期間超出所選範圍，未計入期內業績',
      unknown: '涵蓋日期不足或無效，未計入期內業績',
      legacy: '只有一份舊結單，按原額計入，涵蓋日期待核對'
    };
    const periodFlags = Object.values(statementPerf.periodNotes);
    const cfSavingsBadge = formatSavingsBadge(cashflowData.inc, cashflowData.net, cashflowData.savingsRate);

    return (
      <div className="flex-1 min-h-0 flex flex-col">
        {/* ================= FROZEN TOP HEADER & CONTEXT CONTROLS ================= */}
        <div className="shrink-0 space-y-2 pb-2.5 border-b border-white/[0.06] bg-black z-10">
          {/* Row 1: Unified 3-Tab Switcher + Privacy Eye */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <SegmentedControl
                value={reportTab}
                onChange={(next) => { setReportTab(next); scrollBodyTop(); }}
                options={[
                  { value: 'CASHFLOW', label: '收支' },
                  { value: 'NETWORTH', label: '資產' },
                  { value: 'INVEST', label: '投資' }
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

          {/* Row 2A: Cashflow Period Controls + Sub-View Pills (Frozen!) */}
          {reportTab === 'CASHFLOW' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
                  {[
                    { v: 'MONTH', l: '月' },
                    { v: 'YEAR', l: '年' },
                    { v: 'CUSTOM', l: '自訂' }
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => {
                        if (opt.v === 'CUSTOM') {
                          openRangeSheet('CASHFLOW');
                        } else {
                          setCfGranularity(opt.v);
                          setSelectedBarKey(null);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold transition ${
                        cfGranularity === opt.v ? 'bg-white text-black' : 'text-zinc-400'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => shiftPeriod(-1)}
                    className="w-7 h-7 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15 shrink-0"
                  >
                    <Icon name="chevronLeft" size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openRangeSheet('CASHFLOW')}
                    className={`px-2.5 h-7 rounded-full text-[12.5px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1 truncate ${
                      cfGranularity === 'CUSTOM'
                        ? 'bg-sky-500/15 border border-sky-400/35 text-sky-200'
                        : 'text-white active:opacity-75'
                    }`}
                  >
                    <span>{cfWindow.title}</span>
                    {cfGranularity === 'CUSTOM' && <span className="text-[10px] opacity-80">▾</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftPeriod(1)}
                    className="w-7 h-7 rounded-full bg-[#141417] border border-white/[0.08] flex items-center justify-center text-zinc-300 active:bg-white/15 shrink-0"
                  >
                    <Icon name="chevronRight" size={14} />
                  </button>
                </div>
              </div>

              <SubViewPills
                value={cfSubView}
                onChange={(v) => { setCfSubView(v); scrollBodyTop(); }}
                options={[
                  { value: 'CATEGORY', label: '分類' },
                  { value: 'TREND', label: '趨勢' },
                  { value: 'COMPARE', label: '對比' },
                  { value: 'POOLS', label: '用途' }
                ]}
              />
            </>
          )}

          {/* Row 2B: Investment Scope Controls */}
          {reportTab === 'INVEST' && (
            <div className="flex items-center justify-between gap-2">
              <div className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
                {[
                  { v: 'ALL', l: '全期' },
                  { v: 'THIS_YEAR', l: `${curYearStr}` },
                  { v: 'LAST_YEAR', l: `${lastYearStr}` },
                  { v: 'CUSTOM', l: '自訂' }
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => {
                      if (opt.v === 'CUSTOM') openRangeSheet('INVEST');
                      else setInvScope(opt.v);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition tabular-nums ${
                      invScope === opt.v ? 'bg-white text-black' : 'text-zinc-400'
                    }`}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
              {invScope === 'CUSTOM' && (
                <button
                  type="button"
                  onClick={() => openRangeSheet('INVEST')}
                  className="px-2.5 h-7 rounded-full bg-sky-500/15 border border-sky-400/35 text-[11.5px] font-semibold text-sky-200 tabular-nums whitespace-nowrap flex items-center gap-1 truncate"
                >
                  <span>{invWindow.label}</span>
                  <span className="text-[10px]">▾</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* ================= SCROLLABLE SEGMENTED CONTENT AREA (SWIPEABLE!) ================= */}
        <div
          ref={bodyScrollRef}
          {...subSwipeHandlers}
          className="flex-1 min-h-0 overflow-y-auto app-scroll-main pt-3 pb-6 space-y-3"
        >
          {/* ========================================================== */}
          {/* TAB 1: CASHFLOW (NO Redundant Hero on Trend/Compare!)      */}
          {/* ========================================================== */}
          {reportTab === 'CASHFLOW' && (
            <>
              {/* SUB-VIEW 1.1: CATEGORY */}
              {cfSubView === 'CATEGORY' && (
                <>
                  {/* Ultra-Compact 2-Row Summary Strip (Fits Donut + Top Categories on 1 Screen) */}
                  <div className="rounded-2xl bg-[#13141A] border border-white/[0.10] px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="text-[11px] text-zinc-400 shrink-0">淨結餘</span>
                        <FullMoney
                          amount={cashflowData.net}
                          currency={baseCur}
                          showPlus
                          size="md"
                          className={`font-bold tracking-tight ${cashflowData.net >= 0 ? 'text-white' : 'text-rose-400'}`}
                        />
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 whitespace-nowrap ${cfSavingsBadge.cls}`}>
                        {cfSavingsBadge.text}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-white/[0.06]">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[10.5px] text-zinc-400 shrink-0">收入</span>
                        <FullMoney amount={cashflowData.inc} currency={baseCur} size="sm" className="font-bold text-emerald-400" />
                      </div>
                      <div className="flex items-baseline justify-between gap-1 pl-2 border-l border-white/[0.06]">
                        <span className="text-[10.5px] text-zinc-400 shrink-0">支出</span>
                        <FullMoney amount={cashflowData.exp} currency={baseCur} size="sm" className="font-bold text-white" />
                      </div>
                    </div>
                  </div>

                  {/* Donut + Category List */}
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-white">分類佔比</span>
                      <div className="p-0.5 rounded-xl bg-black/60 border border-white/[0.08] flex gap-0.5">
                        {[
                          { v: 'EXPENSE', l: '支出' },
                          { v: 'INCOME', l: '收入' }
                        ].map((t) => (
                          <button
                            key={t.v}
                            type="button"
                            onClick={() => setCfTypeTab(t.v)}
                            className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition ${
                              cfTypeTab === t.v ? 'bg-white text-black' : 'text-zinc-400'
                            }`}
                          >
                            {t.l}
                          </button>
                        ))}
                      </div>
                    </div>

                    {cashflowData.categories.length === 0 ? (
                      <div className="py-8 text-center text-[12.5px] text-zinc-500">
                        此區間尚無{cfTypeTab === 'EXPENSE' ? '純支出' : '純收入'}紀錄
                      </div>
                    ) : (
                      <>
                        <CategoryDonut
                          slices={cashflowData.categories}
                          total={cashflowData.targetTotal}
                          activeId={detailCat ? detailCat.id : null}
                          onSelect={(cat) => setDetailCat(cat)}
                          baseCurrency={baseCur}
                          centerTitle={cfTypeTab === 'EXPENSE' ? '總支出' : '總收入'}
                          isLight={isLight}
                        />

                        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                          {cashflowData.categories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setDetailCat(cat)}
                              className="w-full py-2.5 flex items-center justify-between gap-2.5 text-left active:bg-white/[0.04] transition"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <span
                                  className="w-7 h-7 rounded-xl bg-white/[0.06] flex items-center justify-center shrink-0"
                                  style={{ color: cat.color }}
                                >
                                  <Icon name={cat.icon} size={14} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[13px] font-semibold text-white truncate">{cat.name}</span>
                                    <span className="text-[10.5px] text-zinc-500 tabular-nums shrink-0">{cat.count}筆</span>
                                  </div>
                                  <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden mt-1.5">
                                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, cat.pct)}%`, background: cat.color }} />
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <div className="text-right">
                                  <FullMoney amount={cat.amount} currency={baseCur} size="sm" className="font-bold text-white block" />
                                  <div className="text-[10px] text-zinc-400 tabular-nums">{cat.pct}%</div>
                                </div>
                                <Icon name="chevronRight" size={14} className="text-zinc-600" />
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* SUB-VIEW 1.2: TREND (Maximized Chart Space + Actionable Multi-Period Stats, NO Duplicate Hero!) */}
              {cfSubView === 'TREND' && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-semibold text-white">{trendData.chartTitle}</span>
                      
                    </div>
                    <CashflowBarChart
                      series={trendData.series}
                      selectedKey={selectedBarKey}
                      onSelect={setSelectedBarKey}
                      baseCurrency={baseCur}
                      privacyMode={state.meta.privacyMode}
                      isLight={isLight}
                    />
                  </div>

                  {/* Meaningful Multi-Period Average Cards (2-Col Stacked, Zero Truncation) */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-2xl bg-[#111114] border border-white/[0.08]">
                      <div className="text-[11px] text-zinc-400">
                        {trendData.avgUnit}純收入{trendData.activeCount > 0 ? ` (${trendData.activeCount}期)` : ''}
                      </div>
                      <FullMoney amount={trendData.avgInc} currency={baseCur} size="md" className="font-bold text-emerald-400 block mt-1" />
                    </div>
                    <div className="p-3 rounded-2xl bg-[#111114] border border-white/[0.08]">
                      <div className="text-[11px] text-zinc-400">
                        {trendData.avgUnit}純支出{trendData.activeCount > 0 ? ` (${trendData.activeCount}期)` : ''}
                      </div>
                      <FullMoney amount={trendData.avgExp} currency={baseCur} size="md" className="font-bold text-white block mt-1" />
                    </div>
                  </div>

                  {/* Actionable Key Insights List (Full-Width Rows -> Zero Truncation!) */}
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="text-zinc-400 shrink-0">區間累計淨結餘</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <FullMoney
                          amount={trendData.sumNet}
                          currency={baseCur}
                          showPlus
                          size="sm"
                          className={trendData.sumNet >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}
                        />
                        {trendData.sumInc > 0 && trendData.overallSavingsRate >= -99 && (
                          <span className="text-[10.5px] text-zinc-500 tabular-nums">({trendData.overallSavingsRate}%)</span>
                        )}
                      </div>
                    </div>

                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div className="min-w-0">
                        <div className="text-zinc-400 text-[11px]">本期最大開銷類別</div>
                        <div className="text-white font-semibold truncate mt-0.5">
                          {cashflowData.topExpCat ? `${cashflowData.topExpCat.name}（佔 ${cashflowData.topExpCat.pct}%）` : '尚無支出紀錄'}
                        </div>
                      </div>
                      {cashflowData.topExpCat && (
                        <FullMoney amount={cashflowData.topExpCat.amount} currency={baseCur} size="sm" className="font-bold text-amber-300 shrink-0" />
                      )}
                    </div>

                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div className="min-w-0">
                        <div className="text-zinc-400 text-[11px]">本期最大單筆支出</div>
                        <div className="text-white font-semibold truncate mt-0.5">
                          {cashflowData.maxSingleExp
                            ? `${cashflowData.maxSingleExp.title} · ${cashflowData.maxSingleExp.date.slice(5)}`
                            : '尚無支出紀錄'}
                        </div>
                      </div>
                      {cashflowData.maxSingleExp && (
                        <FullMoney
                          amount={cashflowData.maxSingleExp.amount}
                          currency={cashflowData.maxSingleExp.currency}
                          size="sm"
                          className="font-bold text-white shrink-0"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-VIEW 1.3: CATEGORY MoM / YoY COMPARISON (NEW!) */}
              {cfSubView === 'COMPARE' && (
                <div className="space-y-3">
                  {/* Comparison Mode Bar: 環比 vs 同比 + 支出/收入 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5">
                      {[
                        { v: 'MOM', l: '按期比較' },
                        { v: 'YOY', l: '按年比較' }
                      ].map((m) => (
                        <button
                          key={m.v}
                          type="button"
                          onClick={() => setCompareMode(m.v)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition whitespace-nowrap ${
                            compareMode === m.v ? 'bg-white text-black' : 'text-zinc-400'
                          }`}
                        >
                          {m.l}
                        </button>
                      ))}
                    </div>

                    <div className="p-0.5 rounded-xl bg-[#141417] border border-white/[0.08] flex gap-0.5 shrink-0">
                      {[
                        { v: 'EXPENSE', l: '支出' },
                        { v: 'INCOME', l: '收入' }
                      ].map((t) => (
                        <button
                          key={t.v}
                          type="button"
                          onClick={() => setCfTypeTab(t.v)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition ${
                            cfTypeTab === t.v ? 'bg-white text-black' : 'text-zinc-400'
                          }`}
                        >
                          {t.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Overall Comparison Summary Card (2-Col Stacked, Zero Truncation) */}
                  <div className="rounded-2xl bg-[#13141A] border border-white/[0.11] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-zinc-400 truncate">
                        {cfWindow.title} vs {cashflowData.compare.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${
                        cashflowData.compare.deltaTotal === 0
                          ? 'bg-white/10 text-zinc-300'
                          : (cfTypeTab === 'EXPENSE' ? cashflowData.compare.deltaTotal <= 0 : cashflowData.compare.deltaTotal >= 0)
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        {cashflowData.compare.deltaPct != null
                          ? `${cashflowData.compare.deltaPct >= 0 ? '+' : ''}${cashflowData.compare.deltaPct}%`
                          : (cashflowData.compare.curTotal > 0 ? '新增項目' : '無變化')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">本期{cfTypeTab === 'EXPENSE' ? '支出' : '收入'}</div>
                        <FullMoney amount={cashflowData.compare.curTotal} currency={baseCur} size="md" className="font-bold text-white block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">{compareMode === 'YOY' ? '去年同期' : '上一期'}</div>
                        <FullMoney amount={cashflowData.compare.prevTotal} currency={baseCur} size="md" className="font-bold text-zinc-400 block mt-1" />
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-[12px]">
                      <span className="text-zinc-400">總差額變動</span>
                      <FullMoney
                        amount={cashflowData.compare.deltaTotal}
                        currency={baseCur}
                        showPlus
                        size="sm"
                        className={`font-bold ${
                          cashflowData.compare.deltaTotal === 0
                            ? 'text-zinc-400'
                            : (cfTypeTab === 'EXPENSE' ? cashflowData.compare.deltaTotal <= 0 : cashflowData.compare.deltaTotal >= 0)
                            ? 'text-emerald-400'
                            : 'text-amber-300'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Per-Category Dual-Bar Comparison List */}
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-white">各類別{compareMode === 'YOY' ? '按年' : '按期'}比較</span>
                      <button
                        type="button"
                        onClick={() => setCompareSort((s) => (s === 'AMOUNT' ? 'DELTA' : 'AMOUNT'))}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.07] text-[11px] font-medium text-zinc-300 active:bg-white/15"
                      >
                        排序：{compareSort === 'AMOUNT' ? '按本期金額' : '按增減幅度'}
                      </button>
                    </div>

                    {cashflowData.compare.rows.length === 0 ? (
                      <div className="py-8 text-center text-[12.5px] text-zinc-500">兩期皆無{cfTypeTab === 'EXPENSE' ? '支出' : '收入'}紀錄</div>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {cashflowData.compare.rows.map((row) => {
                          const curBar = Math.max(row.curAmt > 0 ? 3 : 0, Math.round((row.curAmt / cashflowData.compare.maxVal) * 100));
                          const prevBar = Math.max(row.prevAmt > 0 ? 3 : 0, Math.round((row.prevAmt / cashflowData.compare.maxVal) * 100));
                          const isGood = cfTypeTab === 'EXPENSE' ? row.delta <= 0 : row.delta >= 0;
                          const badgeText = row.pct != null
                            ? `${row.pct >= 0 ? '+' : ''}${row.pct}%`
                            : (row.curAmt > 0 ? '新增' : '歸零');

                          return (
                            <button
                              key={row.id}
                              type="button"
                              onClick={() => setDetailCompareCat(row)}
                              className="w-full py-3 space-y-2 text-left active:bg-white/[0.03] transition"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-6 h-6 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0"
                                    style={{ color: row.color }}
                                  >
                                    <Icon name={row.icon} size={13} />
                                  </span>
                                  <span className="text-[13px] font-semibold text-white truncate">{row.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <FullMoney
                                    amount={row.delta}
                                    currency={baseCur}
                                    showPlus
                                    size="sm"
                                    className={`font-semibold ${row.delta === 0 ? 'text-zinc-500' : isGood ? 'text-emerald-400' : 'text-amber-300'}`}
                                  />
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                                    row.delta === 0
                                      ? 'bg-white/10 text-zinc-400'
                                      : isGood
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}>
                                    {badgeText}
                                  </span>
                                </div>
                              </div>

                              {/* Dual Comparison Bars */}
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-zinc-400 w-7 shrink-0">本期</span>
                                  <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                    <div className="h-full rounded-full" style={{ width: `${curBar}%`, background: row.color }} />
                                  </div>
                                  <FullMoney amount={row.curAmt} currency={baseCur} size="sm" className="font-semibold text-white shrink-0" />
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-zinc-500 w-7 shrink-0">{compareMode === 'YOY' ? '去年' : '上期'}</span>
                                  <div className="flex-1 h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
                                    <div className="h-full rounded-full bg-zinc-500/70" style={{ width: `${prevBar}%` }} />
                                  </div>
                                  <FullMoney amount={row.prevAmt} currency={baseCur} size="sm" className="text-zinc-400 shrink-0" />
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-VIEW 1.4: POOLS (Budget Progress vs Effective Limit + 3-Tier Warning + No-Limit Fallback) */}
              {cfSubView === 'POOLS' && (
                <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-white">各用途開支分佈</span>
                    <span className="text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
                      {cfGranularity === 'YEAR'
                        ? '年度限額對比'
                        : cfGranularity === 'CUSTOM'
                        ? `自訂區間 · ${cfWindow.days} 天`
                        : '月度限值對比'}
                    </span>
                  </div>
                  {cashflowData.poolSpending.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px] text-zinc-500">此區間暫無開支紀錄</div>
                  ) : (
                    <div className="space-y-2.5">
                      {cashflowData.poolSpending.map((p) => {
                        if (!p.hasLimit) {
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setDetailPool(p)}
                              className="w-full p-3 rounded-2xl bg-black/40 border border-white/[0.07] space-y-2 text-left active:bg-white/[0.06] transition"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 text-white text-[13px] font-semibold min-w-0">
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                                  <span className="truncate">{p.name}</span>
                                  <span className="text-[11px] font-normal text-zinc-500 shrink-0">({p.count}筆)</span>
                                </span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <FullMoney amount={p.amount} currency={baseCur} size="sm" className="font-bold text-white" />
                                  <span className="text-[10.5px] text-zinc-400 tabular-nums">({p.pct}%)</span>
                                  <Icon name="chevronRight" size={14} className="text-zinc-500" />
                                </span>
                              </div>
                              {p.annualOnly && <div className="text-[11px] text-zinc-400">只設年度限額</div>}
                              <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${Math.max(p.amount > 0 ? 2 : 0, p.pct)}%`, background: p.color }} />
                              </div>
                            </button>
                          );
                        }

                        const usedText = Store.formatMoney(p.amount, baseCur);
                        const limitNumText = formatNumberOnly(p.effectiveLimit, state.meta.privacyMode);
                        const ratioLen = usedText.length + 3 + limitNumText.length;
                        const amtSizeCls = ratioLen >= 22 ? 'text-[11px]' : ratioLen >= 18 ? 'text-[11.5px]' : 'text-[12.5px]';

                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setDetailPool(p)}
                            className={`w-full p-3 rounded-2xl border space-y-2 text-left active:bg-white/[0.06] transition ${
                              p.isOver
                                ? 'bg-rose-500/10 border-rose-500/30'
                                : p.isWarn
                                ? 'bg-amber-500/10 border-amber-400/25'
                                : 'bg-black/40 border-white/[0.07]'
                            }`}
                          >
                            {/* Line 1: Pool Name (Count) + Share Tag | Used / Effective Limit > */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 flex-1">
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                                  <span className="text-[13px] font-semibold text-white truncate">{p.name}</span>
                                  <span className="text-[11px] font-normal text-zinc-500 shrink-0 tabular-nums">({p.count}筆)</span>
                                </span>
                                <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-medium text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                                  佔總開支 {p.pct}%
                                </span>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                                <span className={`tabular-nums whitespace-nowrap font-bold ${amtSizeCls} ${p.isOver ? 'text-rose-400' : 'text-white'}`}>
                                  {usedText}
                                  <span className="text-zinc-400 font-normal"> / {limitNumText}</span>
                                </span>
                                <Icon name="chevronRight" size={14} className="text-zinc-500 shrink-0" />
                              </div>
                            </div>

                            {/* Line 2: 3-Tier Warning Progress Bar */}
                            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${p.barPct}%`,
                                  background: p.barColor
                                }}
                              />
                            </div>

                            {/* Line 3: Usage % | Remaining or Over-Budget Alert */}
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span className={
                                p.isOver
                                  ? 'text-rose-400 font-semibold'
                                  : p.isWarn
                                  ? 'text-amber-400 font-semibold'
                                  : 'text-zinc-400'
                              }>
                                使用率 {p.usagePctStr}%
                              </span>
                              {p.isOver ? (
                                <span className="text-rose-400 font-bold whitespace-nowrap">
                                  已超支 {Store.formatMoney(p.diffAmount, baseCur)}
                                </span>
                              ) : (
                                <span className="text-zinc-400 whitespace-nowrap">
                                  剩餘 {Store.formatMoney(p.diffAmount, baseCur)}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Lightweight Note for Annual-Only Items Deferred From Monthly Progress Bar */}
                  {cashflowData.deferredAnnualItems.length > 0 && (
                    <div className="pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => setDeferredAnnualOpen((p) => !p)}
                        className="w-full px-3 py-2.5 rounded-xl bg-violet-500/10 border border-violet-400/25 flex items-center justify-between gap-2 text-left active:bg-violet-500/20"
                      >
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-semibold text-violet-200 truncate">
                            另含 {cashflowData.deferredAnnualItems.length} 筆年繳項目（僅計入年度進度）
                          </div>
                          <div className="text-[10.5px] text-zinc-400 mt-0.5 tabular-nums">
                            不影響本月進度條 · 切換「年」檢視全年總額
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <FullMoney amount={cashflowData.deferredAnnualTotalBase} currency={baseCur} size="sm" className="font-bold text-violet-200" />
                          <Icon name="chevronDown" size={13} className={`text-zinc-400 transition-transform ${deferredAnnualOpen ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {deferredAnnualOpen && (
                        <div className="mt-2 rounded-xl bg-black/45 border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                          {cashflowData.deferredAnnualItems.map((it) => (
                            <div key={it.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                              <div className="min-w-0">
                                <div className="text-white font-medium truncate">{it.title}</div>
                                <div className="text-[10.5px] text-zinc-400 mt-0.5 flex items-center gap-1.5 tabular-nums">
                                  <span>{it.date}</span>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: it.poolColor }} />
                                    {it.poolName}
                                  </span>
                                </div>
                              </div>
                              <FullMoney amount={it.amount} currency={it.currency} size="sm" className="font-semibold text-zinc-200 shrink-0" />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* ========================================================== */}
          {/* TAB 2: NET WORTH (Zero-Truncation Balance Sheet)           */}
          {/* ========================================================== */}
          {reportTab === 'NETWORTH' && (
            <>
              <div className="relative rounded-[20px] bg-[#13141A] border border-white/[0.11] p-3.5 space-y-2.5 overflow-hidden shadow-md">
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: 'radial-gradient(circle at 86% 12%, rgba(96,165,250,0.18) 0%, rgba(167,139,250,0.08) 46%, transparent 72%)' }}
                />
                <div className="relative space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-sky-200/90 truncate">總淨資產 ({baseCur})</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[10.5px] font-semibold text-zinc-300 tabular-nums shrink-0 whitespace-nowrap">
                      負債率 {balanceSheet.debtRatio}%
                    </span>
                  </div>
                  <FullMoney amount={metrics.totalNetWorth} currency={baseCur} size="hero" className="font-bold text-white tracking-tight block" />
                </div>

                <div className="relative space-y-1.5">
                  <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden flex gap-[1.5px]">
                    {balanceSheet.pctWallet > 0 && <div className="h-full bg-emerald-400" style={{ width: `${balanceSheet.pctWallet}%` }} />}
                    {balanceSheet.pctFd > 0 && <div className="h-full bg-amber-400" style={{ width: `${balanceSheet.pctFd}%` }} />}
                    {balanceSheet.pctTbill > 0 && <div className="h-full bg-sky-400" style={{ width: `${balanceSheet.pctTbill}%` }} />}
                    {balanceSheet.pctEquity > 0 && <div className="h-full bg-indigo-400" style={{ width: `${balanceSheet.pctEquity}%` }} />}
                    {balanceSheet.pctPolicy > 0 && <div className="h-full bg-violet-400" style={{ width: `${balanceSheet.pctPolicy}%` }} />}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-[10px] text-zinc-400 tabular-nums">
                    <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> 活期 {balanceSheet.pctWallet}%</span>
                    {balanceSheet.fdTotal > 0 && <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> 定期 {balanceSheet.pctFd}%</span>}
                    {balanceSheet.tbillTotal > 0 && <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-sky-400" /> 美債 {balanceSheet.pctTbill}%</span>}
                    {balanceSheet.equityTotal > 0 && <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-indigo-400" /> 股/ETF {balanceSheet.pctEquity}%</span>}
                    {balanceSheet.policyTotal > 0 && <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-violet-400" /> 保單 {balanceSheet.pctPolicy}%</span>}
                  </div>
                </div>
              </div>

              <SubViewPills
                value={nwSubView}
                onChange={setNwSubView}
                options={[
                  { value: 'OVERVIEW', label: '資產負債' },
                  { value: 'CURRENCY', label: '外幣分佈' },
                  { value: 'POOLS', label: '用途分佈' }
                ]}
              />

              {nwSubView === 'OVERVIEW' && (
                <div className="space-y-2.5">
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-zinc-300">總資產明細</span>
                      <FullMoney amount={balanceSheet.grossAssets} currency={baseCur} size="sm" className="font-bold text-white" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">銀包活期</div>
                        <FullMoney amount={metrics.walletTotal} currency={baseCur} size="md" className="font-bold text-emerald-400 block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">定期 / 美債</div>
                        <FullMoney amount={Store.round2(balanceSheet.fdTotal + balanceSheet.tbillTotal)} currency={baseCur} size="md" className="font-bold text-amber-300 block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">股票 / ETF</div>
                        <FullMoney amount={balanceSheet.equityTotal} currency={baseCur} size="md" className="font-bold text-violet-300 block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">待收回代墊</div>
                        <FullMoney amount={metrics.pendingReceivables} currency={baseCur} size="md" className="font-bold text-sky-300 block mt-1" />
                      </div>
                    </div>
                    {balanceSheet.policyTotal > 0 && (
                      <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-400/25 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-violet-200">
                          儲蓄／投資保單（{(state.meta && state.meta.policyValuationMode) === 'SURRENDER' ? '退保值' : '帳面值'}＋FPDA）
                        </span>
                        <FullMoney amount={balanceSheet.policyTotal} currency={baseCur} size="md" className="font-bold text-violet-200 shrink-0" />
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-zinc-300">負債明細</span>
                      <FullMoney amount={balanceSheet.totalLiabilities} currency={baseCur} size="sm" className="font-bold text-rose-400" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">信用卡待繳</div>
                        <FullMoney amount={metrics.cardDebt} currency={baseCur} size="md" className="font-bold text-rose-400 block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">待償還借貸</div>
                        <FullMoney amount={metrics.pendingPayables} currency={baseCur} size="md" className="font-bold text-amber-300 block mt-1" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {nwSubView === 'CURRENCY' && (
                <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-white">外幣分佈</span>
                    <span className="text-[11px] text-zinc-500">含活期、定期與持倉</span>
                  </div>
                  {balanceSheet.currencies.length === 0 ? (
                    <div className="py-8 text-center text-[12.5px] text-zinc-500">尚無資產資料</div>
                  ) : (
                    <div className="space-y-3">
                      {balanceSheet.currencies.map((c, idx) => {
                        const col = Store.POOL_COLORS[idx % Store.POOL_COLORS.length];
                        return (
                          <div key={c.code} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10.5px] font-bold text-white shrink-0">{c.code}</span>
                                <FullMoney amount={c.nativeTotal} currency={c.code} size="sm" className="text-zinc-200 font-medium" />
                              </div>
                              <span className="text-[11.5px] text-zinc-300 font-semibold tabular-nums shrink-0">
                                {c.pct}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${Math.max(2, c.pct)}%`, background: col }} />
                            </div>
                            {c.code !== baseCur && (
                              <div className="text-[10.5px] text-zinc-500 text-right tabular-nums">
                                折合 ≈ {Store.formatMoney(c.baseTotal, baseCur)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {nwSubView === 'POOLS' && (
                <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-white">銀包用途分佈</span>
                    <span className="text-[11px] text-zinc-500">已計入預留款項</span>
                  </div>
                  <div className="space-y-3">
                    {balanceSheet.walletPools.map((p) => (
                      <div key={p.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12.5px] text-zinc-200 font-medium min-w-0">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
                            <span className="truncate">{p.name}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <FullMoney amount={p.amount} currency={baseCur} size="sm" className="font-semibold text-white" />
                            <span className="text-[10.5px] text-zinc-400 tabular-nums">({p.pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.max(p.amount > 0 ? 2 : 0, p.pct)}%`, background: p.color }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ========================================================== */}
          {/* TAB 3: PURE INVESTMENT ANALYTICS + TERM SCHEDULE + POLICY  */}
          {/* ========================================================== */}
          {reportTab === 'INVEST' && (
            <>
              {/* Hero Card: Pure Investment Summary (Time-Scope Aware, HK/MO Terminology) */}
              <div className="relative rounded-[20px] bg-[#13141A] border border-white/[0.11] p-3.5 space-y-2.5 overflow-hidden shadow-md">
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: 'radial-gradient(circle at 90% 10%, rgba(251,191,36,0.16) 0%, rgba(52,211,153,0.10) 48%, transparent 72%)' }}
                />
                <div className="relative space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-200/90 truncate min-w-0">
                      {investPerf.isBounded
                        ? `${invWindow.label} 純投資已實現回報 (${baseCur})`
                        : `純投資總值 · 不含保單 (${baseCur})`}
                    </span>
                    {!investPerf.isBounded && investPerf.overallYieldApr > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 whitespace-nowrap shrink-0">
                        平均年利率 {investPerf.overallYieldApr}%
                      </span>
                    )}
                    {investPerf.isBounded && (
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums bg-white/[0.08] text-zinc-300 border border-white/10 whitespace-nowrap shrink-0">
                        {statementPerf.totalCount} 份結單 · {investPerf.realizedItems.length} 筆結算
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <FullMoney
                      amount={investPerf.isBounded ? investPerf.grandReturnBase : investPerf.activeValBase}
                      currency={baseCur}
                      showPlus={investPerf.isBounded}
                      size="hero"
                      className={`font-bold tracking-tight block ${
                        investPerf.isBounded
                          ? (investPerf.grandReturnBase >= 0 ? 'text-emerald-400' : 'text-rose-400')
                          : 'text-white'
                      }`}
                    />
                    {investPerf.hiddenCounted > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-[9.5px] font-semibold text-violet-200 whitespace-nowrap shrink-0">
                        含 {investPerf.hiddenCounted} 筆已隱藏
                      </span>
                    )}
                  </div>
                </div>

                {/* Compact 2-Column Pure Investment Metrics */}
                {investPerf.isBounded ? (
                  <div className="relative grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                      <div className="text-[10.5px] text-zinc-400">期內已實現買賣損益</div>
                      <FullMoney
                        amount={investPerf.realizedCapBase}
                        currency={baseCur}
                        showPlus={investPerf.realizedCapBase !== 0}
                        size="md"
                        className={`font-bold block mt-0.5 ${investPerf.realizedCapBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                      <div className="text-[10.5px] text-zinc-400">期內股息及利息</div>
                      <FullMoney
                        amount={investPerf.dividendIntBase}
                        currency={baseCur}
                        showPlus={investPerf.dividendIntBase > 0}
                        size="md"
                        className="font-bold text-amber-300 block mt-0.5"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="relative grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                      <div className="text-[10.5px] text-zinc-400">預估月均被動利息</div>
                      <FullMoney
                        amount={investPerf.totalPassiveMonthlyBase}
                        currency={baseCur}
                        showPlus={investPerf.totalPassiveMonthlyBase > 0}
                        size="md"
                        className="font-bold text-emerald-400 block mt-0.5"
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                      <div className="text-[10.5px] text-zinc-400">
                        {investPerf.expectedTermIntBase > 0 ? '預計到期利息' : '已實現及累計收息'}
                      </div>
                      <FullMoney
                        amount={investPerf.expectedTermIntBase > 0 ? investPerf.expectedTermIntBase : investPerf.realizedTotalBase}
                        currency={baseCur}
                        showPlus
                        size="md"
                        className="font-bold text-amber-300 block mt-0.5"
                      />
                    </div>
                  </div>
                )}
              </div>

              <SubViewPills
                value={invSubView}
                onChange={setInvSubView}
                options={[
                  { value: 'ALLOC', label: '總覽' },
                  { value: 'LADDER', label: `定期債 (${investPerf.totalTermCount})` },
                  { value: 'POLICY', label: `保單 (${investPerf.totalPolicyCount})` },
                  { value: 'REALIZED', label: `業績 (${statementPerf.totalCount})` }
                ]}
              />

              {/* SUB-VIEW 3.1: OVERVIEW (All-Time Live Forecast vs Bounded Period Activity Summary) */}
              {invSubView === 'ALLOC' && (
                <div className="space-y-3">
                  {/* Passive Cashflow Forecast (Only shown in ALL or Current Year) */}
                  {investPerf.isCurrentYearOrAll && (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-white">被動現金流預測</span>
                        <span className="text-[11px] text-emerald-400 font-semibold tabular-nums whitespace-nowrap">
                          加權年利率 {investPerf.overallYieldApr}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                          <div className="text-[10.5px] text-zinc-400">預估每年利息</div>
                          <FullMoney amount={investPerf.totalPassiveAnnualBase} currency={baseCur} showPlus={investPerf.totalPassiveAnnualBase > 0} size="md" className="font-bold text-emerald-400 block mt-1" />
                        </div>
                        <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                          <div className="text-[10.5px] text-zinc-400">折合每月平均</div>
                          <FullMoney amount={investPerf.totalPassiveMonthlyBase} currency={baseCur} showPlus={investPerf.totalPassiveMonthlyBase > 0} size="md" className="font-bold text-white block mt-1" />
                        </div>
                      </div>

                      <div className="divide-y divide-white/[0.06] text-[12px] pt-0.5">
                        {investPerf.demandSources.map((ds, i) => (
                          <div key={`ds_${i}`} className="py-2 flex items-center justify-between gap-2">
                            <span className="text-zinc-300 truncate">{ds.label}</span>
                            <span className="text-right shrink-0">
                              <FullMoney amount={ds.annualBase} currency={baseCur} showPlus size="sm" className="font-semibold text-emerald-400" />
                              <span className="text-[10px] text-zinc-500 ml-1">/年</span>
                            </span>
                          </div>
                        ))}
                        {investPerf.estTermAnnualInterestBase > 0 && (
                          <div className="py-2 flex items-center justify-between gap-2">
                            <span className="text-zinc-300 truncate">定期及債券（加權 {investPerf.weightedApr}%）</span>
                            <span className="text-right shrink-0">
                              <FullMoney amount={investPerf.estTermAnnualInterestBase} currency={baseCur} showPlus size="sm" className="font-semibold text-amber-300" />
                              <span className="text-[10px] text-zinc-500 ml-1">/年</span>
                            </span>
                          </div>
                        )}
                        {investPerf.ilasSummary.cumDivBase > 0 && (
                          <div className="py-2 flex items-center justify-between gap-2">
                            <span className="text-zinc-300 truncate">投資相連保單累計派息（詳見保單頁）</span>
                            <FullMoney amount={investPerf.ilasSummary.cumDivBase} currency={baseCur} showPlus size="sm" className="font-semibold text-violet-300 shrink-0" />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Bounded Period Activity Breakdown (Shown for 2025 / 2026 / Custom) */}
                  {investPerf.isBounded && (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-white">{invWindow.label} 投資活動摘要</span>
                        <span className="text-[11px] text-zinc-500 tabular-nums">{invWindow.start} 至 {invWindow.end}</span>
                      </div>
                      <div className="divide-y divide-white/[0.06] text-[12px]">
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-zinc-300">期內持有定期及債券（{investPerf.totalTermCount} 筆）</span>
                          <FullMoney amount={investPerf.lowRiskValBase} currency={baseCur} size="sm" className="font-semibold text-amber-300 shrink-0" />
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-zinc-300">期內持有股票及 ETF</span>
                          <FullMoney amount={investPerf.equityValBase} currency={baseCur} size="sm" className="font-semibold text-emerald-400 shrink-0" />
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-zinc-300">期內累計手續費及稅費</span>
                          <FullMoney amount={-investPerf.totalFeesBase} currency={baseCur} size="sm" className="font-semibold text-zinc-300 shrink-0" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Asset Liquidity Distribution (Shown in ALL Scope) */}
                  {!investPerf.isBounded && (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-white">資金流動性分佈</span>
                        <span className="text-[10.5px] text-zinc-500">含活期及保單</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden flex gap-[1.5px]">
                        {investPerf.liqInstantPct > 0 && <div className="h-full bg-emerald-400" style={{ width: `${investPerf.liqInstantPct}%` }} />}
                        {investPerf.liqShortPct > 0 && <div className="h-full bg-sky-400" style={{ width: `${investPerf.liqShortPct}%` }} />}
                        {investPerf.liqLongPct > 0 && <div className="h-full bg-violet-400" style={{ width: `${investPerf.liqLongPct}%` }} />}
                      </div>
                      <div className="divide-y divide-white/[0.06] text-[12px]">
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" /> 即時流動（銀包活期）
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            <FullMoney amount={investPerf.liqInstantBase} currency={baseCur} size="sm" className="font-semibold text-white" />
                            <span className="text-[10.5px] text-zinc-400">{investPerf.liqInstantPct}%</span>
                          </span>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300">
                            <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" /> 短期可變現（90天內定存／股票）
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            <FullMoney amount={investPerf.liqShortBase} currency={baseCur} size="sm" className="font-semibold text-white" />
                            <span className="text-[10.5px] text-zinc-400">{investPerf.liqShortPct}%</span>
                          </span>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300">
                            <span className="w-2 h-2 rounded-full bg-violet-400 shrink-0" /> 中長期鎖定（長定期／保單）
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            <FullMoney amount={investPerf.liqLongBase} currency={baseCur} size="sm" className="font-semibold text-white" />
                            <span className="text-[10.5px] text-zinc-400">{investPerf.liqLongPct}%</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Pure Investment Asset Class Breakdown */}
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-white">資產類別分佈</span>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        定期債 {investPerf.lowRiskPct}% · 股票 {investPerf.equityPct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">定期及債券</div>
                        <FullMoney amount={investPerf.lowRiskValBase} currency={baseCur} size="md" className="font-bold text-amber-300 block mt-1" />
                      </div>
                      <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                        <div className="text-[10.5px] text-zinc-400">股票及 ETF</div>
                        <FullMoney amount={investPerf.equityValBase} currency={baseCur} size="md" className="font-bold text-emerald-400 block mt-1" />
                      </div>
                    </div>
                    {!investPerf.isBounded && (
                      <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between text-[12px]">
                        <span className="text-zinc-400">純投資帳面未實現損益</span>
                        <FullMoney
                          amount={investPerf.unrealizedBase}
                          currency={baseCur}
                          showPlus={investPerf.unrealizedBase > 0}
                          size="sm"
                          className={`font-bold ${investPerf.unrealizedBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Top Holdings Share (Filtered by Period!) */}
                  {investPerf.topHoldings.length > 0 && (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-white">主要持倉佔比（前 3 佔 {investPerf.top3Weight}%）</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${investPerf.concentrationStatus.cls}`}>
                          {investPerf.concentrationStatus.label}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {investPerf.topHoldings.map((h, i) => (
                          <div key={h.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                              <span className="text-zinc-200 font-medium truncate">
                                {i + 1}. {h.label}
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <FullMoney amount={h.valBase} currency={baseCur} size="sm" className="text-zinc-300" />
                                <span className="text-white font-bold">{h.weightPct}%</span>
                              </span>
                            </div>
                            <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                              <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.max(2, h.weightPct)}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SUB-VIEW 3.2: TERM DEPOSITS & BONDS MATURITY SCHEDULE (Time-Scoped!) */}
              {invSubView === 'LADDER' && (
                <div className="space-y-3">
                  {investPerf.totalTermCount === 0 ? (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] py-10 px-4 text-center text-[12.5px] text-zinc-500">
                      {investPerf.isBounded
                        ? `${invWindow.label} 內暫無開立、持有或到期的定期存款及債券`
                        : '尚無生效中的定期存款或美國國債'}
                    </div>
                  ) : (
                    <>
                      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-white">
                            {investPerf.isBounded ? `${invWindow.label} 定期及債券總覽` : '定期及債券到期排期'} ({investPerf.totalTermCount} 筆)
                          </span>
                          <span className="text-[11px] text-amber-300 font-semibold tabular-nums">
                            加權 {investPerf.weightedApr}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                            <div className="text-[10.5px] text-zinc-400">{investPerf.isBounded ? '期內涉及本金' : '現有本金總計'}</div>
                            <FullMoney amount={investPerf.lowRiskCostBase} currency={baseCur} size="md" className="font-bold text-white block mt-0.5" />
                          </div>
                          <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                            <div className="text-[10.5px] text-zinc-400">預計／實收總利息</div>
                            <FullMoney amount={investPerf.expectedTermIntBase} currency={baseCur} showPlus size="md" className="font-bold text-emerald-400 block mt-0.5" />
                          </div>
                        </div>
                      </div>

                      {investPerf.termBuckets.filter((b) => b.items.length > 0).map((b) => (
                        <div key={b.id} className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
                          <div className="px-3.5 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-white">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: b.color }} />
                              {b.label} ({b.items.length} 筆)
                            </span>
                            <FullMoney amount={b.principalBase} currency={baseCur} size="sm" className="font-bold text-white shrink-0" />
                          </div>
                          <div className="divide-y divide-white/[0.06]">
                            {b.items.map((it) => (
                              <div key={it.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px] tabular-nums">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-white break-words">{it.label}</span>
                                    {it.statusTag && (
                                      <span className="px-1.5 py-0.5 rounded bg-white/[0.08] text-[9.5px] font-semibold text-zinc-300 shrink-0">
                                        {it.statusTag}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10.5px] text-zinc-400 mt-0.5">
                                    {it.startDate !== '-' ? `${it.startDate} 起 · ` : ''}
                                    {it.isClosed ? `結清 ${it.maturityDate}` : it.remainingDays == null ? '到期日待核對' : `到期 ${it.maturityDate} (${it.isMatured ? '已到期' : `${it.remainingDays}天`})`}
                                    {it.apr > 0 ? ` · ${it.apr}%` : ''}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <FullMoney amount={it.principal} currency={it.currency} size="sm" className="font-bold text-white block" />
                                  <div className="text-[10.5px] text-emerald-400">
                                    息 {Store.formatMoney(it.expectedInterest, it.currency, { showPlus: true })}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}

              {/* SUB-VIEW 3.3: DEDICATED POLICY ANALYTICS (Time-Scoped, ILAS vs Savings) */}
              {invSubView === 'POLICY' && (
                <div className="space-y-3">
                  {investPerf.isBounded && investPerf.periodPolicyContribCount > 0 && (
                    <div className="rounded-2xl bg-[#111114] border border-violet-400/25 px-3.5 py-3 flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="text-violet-200 font-semibold">{invWindow.label} 期內保單供款 ({investPerf.periodPolicyContribCount} 筆)</span>
                      <FullMoney amount={investPerf.periodPolicyContribBase} currency={baseCur} size="sm" className="font-bold text-white shrink-0" />
                    </div>
                  )}

                  {investPerf.totalPolicyCount === 0 && investPerf.closedPolicies.length === 0 ? (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] py-10 text-center text-[12.5px] text-zinc-500">
                      {investPerf.isBounded ? `${invWindow.label} 內暫無生效保單` : '尚未建立任何儲蓄或投資保單'}
                    </div>
                  ) : (
                    <>
                      {/* Section A: Investment-Linked Policies */}
                      {investPerf.ilasSummary.count > 0 && (
                        <div className="rounded-2xl bg-[#111114] border border-violet-400/25 p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-white">投資相連保單 ({investPerf.ilasSummary.count} 份)</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums ${
                              investPerf.ilasSummary.roiPct >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                            }`}>
                              含息回報 {investPerf.ilasSummary.roiPct >= 0 ? '+' : ''}{investPerf.ilasSummary.roiPct}%
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                              <div className="text-[10.5px] text-zinc-400">帳面總值（含 FPDA）</div>
                              <FullMoney amount={investPerf.ilasSummary.valBase} currency={baseCur} size="md" className="font-bold text-white block mt-0.5" />
                            </div>
                            <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                              <div className="text-[10.5px] text-zinc-400">累計總盈虧（含派息）</div>
                              <FullMoney
                                amount={investPerf.ilasSummary.pnlBase}
                                currency={baseCur}
                                showPlus
                                size="md"
                                className={`font-bold block mt-0.5 ${investPerf.ilasSummary.pnlBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                              />
                            </div>
                          </div>

                          <div className="divide-y divide-white/[0.06] text-[12px]">
                            <div className="py-1.5 flex items-center justify-between gap-2">
                              <span className="text-zinc-400">退保參考總值</span>
                              <FullMoney amount={investPerf.ilasSummary.surrenderBase} currency={baseCur} size="sm" className="text-zinc-200 font-semibold" />
                            </div>
                            <div className="py-1.5 flex items-center justify-between gap-2">
                              <span className="text-zinc-400">歷史累計總派息（現有 FPDA）</span>
                              <span className="tabular-nums text-right">
                                <FullMoney amount={investPerf.ilasSummary.cumDivBase} currency={baseCur} showPlus size="sm" className="text-emerald-400 font-bold" />
                                <span className="text-[10.5px] text-zinc-400 ml-1">({Store.formatMoney(investPerf.ilasSummary.fpdaBase, baseCur)})</span>
                              </span>
                            </div>
                            {investPerf.ilasSummary.cumChargesBase > 0 && (
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">累計保單內扣費用</span>
                                <FullMoney amount={-investPerf.ilasSummary.cumChargesBase} currency={baseCur} size="sm" className="text-amber-300 font-semibold" />
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
                            {investPerf.ilasSummary.items.map((p) => (
                              <div key={p.id} className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06] space-y-1 text-[12px] tabular-nums">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-white truncate">{p.name}</span>
                                  <FullMoney amount={p.marketValue} currency={p.currency} size="sm" className="font-bold text-white shrink-0" />
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="text-zinc-400">本金 {Store.formatMoney(p.principal, p.currency)}</span>
                                  <span className={`font-semibold ${p.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {Store.formatMoney(p.pnl, p.currency, { showPlus: true })} ({p.pnl >= 0 ? '+' : ''}{p.pnlPct}%)
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Section B: Traditional Savings Policies */}
                      {investPerf.savingsSummary.count > 0 && (
                        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-bold text-white">傳統儲蓄保單 ({investPerf.savingsSummary.count} 份)</span>
                            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-[10.5px] text-zinc-300 font-semibold">
                              獨立追蹤・不計入投資損益
                            </span>
                          </div>

                          <div className="space-y-2">
                            {investPerf.savingsSummary.items.map((p) => (
                              <div key={p.id} className="p-3 rounded-xl bg-black/45 border border-white/[0.06] space-y-1.5 text-[12px] tabular-nums">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-white truncate">{p.name}</span>
                                  <span className="text-[11px] text-zinc-400 shrink-0">{p.insurer}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                                  <span className="text-zinc-400">已繳儲蓄本金</span>
                                  <FullMoney amount={p.principal} currency={p.currency} size="sm" className="font-semibold text-zinc-200" />
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                                  <span className="text-zinc-400">目前可支取價值（含 FPDA）</span>
                                  <FullMoney amount={p.marketValue} currency={p.currency} size="sm" className="font-bold text-sky-300" />
                                </div>
                                {p.policySchedule && p.policySchedule.savingsEndYear && (
                                  <div className="text-[10.5px] text-zinc-400 pt-1 border-t border-white/[0.06]">
                                    供款期至 {p.policySchedule.savingsEndYear} 年（到期後可於保單頁按「完結／停止保單」）
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Section C: Closed / Stopped Policies Archive */}
                      {investPerf.closedPolicies.length > 0 && (
                        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2">
                          <div className="text-[12.5px] font-semibold text-zinc-400">已完結保單 ({investPerf.closedPolicies.length} 份)</div>
                          <div className="divide-y divide-white/[0.06]">
                            {investPerf.closedPolicies.map((cp) => (
                              <div key={cp.id} className="py-2 flex items-center justify-between gap-2 text-[12px] tabular-nums">
                                <div className="min-w-0">
                                  <div className="font-semibold text-zinc-200 truncate">{cp.name}</div>
                                  <div className="text-[10.5px] text-zinc-500">
                                    完結於 {cp.closedDate} · 取回 {Store.formatMoney(cp.finalPayout, cp.currency)}
                                  </div>
                                </div>
                                <FullMoney
                                  amount={cp.lifetimeNet}
                                  currency={cp.currency}
                                  showPlus
                                  size="sm"
                                  className={`font-bold shrink-0 ${cp.lifetimeNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* SUB-VIEW 3.4: SAME-ACCOUNT STATEMENT PERFORMANCE + STATEMENT-ONLY CARDS + REALIZED SETTLEMENTS */}
              {invSubView === 'REALIZED' && (
                <div className="space-y-3">
                  {/* Account Filter Chips (When Multiple Brokers / Policies Exist) */}
                  {statementPerf.groups.length > 1 && (
                    <div data-no-swipe="true" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <button
                        type="button"
                        onClick={() => setStmtGroupFilter('ALL')}
                        className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border whitespace-nowrap shrink-0 transition ${
                          statementPerf.activeGroupKey === 'ALL'
                            ? 'bg-white text-black border-white'
                            : 'bg-[#141417] text-zinc-400 border-white/[0.08]'
                        }`}
                      >
                        全部結單 ({statementPerf.totalCount})
                      </button>
                      {statementPerf.groups.map((g) => {
                        const sel = statementPerf.activeGroupKey === g.key;
                        return (
                          <button
                            key={g.key}
                            type="button"
                            onClick={() => setStmtGroupFilter(g.key)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border whitespace-nowrap shrink-0 transition ${
                              sel
                                ? 'bg-white text-black border-white'
                                : 'bg-[#141417] text-zinc-400 border-white/[0.08]'
                            }`}
                          >
                            {g.label} ({g.items.length})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 1. Dynamic Period Statement Settlement & Chart Card (Follows "全部結單" OR Any Selected Statement Chip!) */}
                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-white truncate">
                        {invWindow.label} · {statementPerf.activeGroupLabel}業績結算
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 whitespace-nowrap ${
                        statementPerf.count > 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/[0.08] text-zinc-400'
                      }`}>
                        {statementPerf.count > 0
                          ? (statementPerf.activeGroupKey === 'ALL'
                              ? `共 ${statementPerf.count} 份 · ${statementPerf.includedAccountsCount} 戶`
                              : `共 ${statementPerf.count} 份`)
                          : '暫無結單'}
                      </span>
                    </div>

                    {statementPerf.count === 0 ? (
                      <div className="py-4 text-center text-[12px] text-zinc-500">
                        {invWindow.label} 內尚未同步任何券商或保單結單。
                      </div>
                    ) : (
                      <>
                        <div className="text-[11px] text-zinc-400 tabular-nums">
                          {statementPerf.hasTrend
                            ? `持倉比較：${statementPerf.firstPt.date} ➔ ${statementPerf.lastPt.date}${statementPerf.activeGroupKey === 'ALL' ? '（各戶最新結單合併計算）' : ''}`
                            : `結單日期：${statementPerf.lastPt.date}`}
                        </div>

                        {/* Top 2 Summary Tiles: Combined Ending Market Value & Cumulative PnL */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                            <div className="text-[10.5px] text-zinc-400">
                              {statementPerf.activeGroupKey === 'ALL' ? '全部結單總市值' : '期末持倉市值'}
                            </div>
                            <FullMoney
                              amount={statementPerf.endingValueBase}
                              currency={baseCur}
                              size="md"
                              className="font-bold text-white block mt-0.5"
                            />
                            <div className="text-[10px] text-zinc-500 tabular-nums mt-0.5 truncate">
                              成本 {Store.formatMoney(statementPerf.endingPrincipalBase, baseCur)}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                            <div className="text-[10.5px] text-zinc-400">
                              {statementPerf.activeGroupKey === 'ALL' ? '全部結單累計損益' : '期末累計損益'}
                            </div>
                            <FullMoney
                              amount={statementPerf.endingPnlBase}
                              currency={baseCur}
                              showPlus={statementPerf.endingPnlBase !== 0}
                              size="md"
                              className={`font-bold block mt-0.5 ${statementPerf.endingPnlBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                            />
                            {statementPerf.endingRoiPct != null && (
                              <div className={`text-[10.5px] font-semibold tabular-nums mt-0.5 ${statementPerf.endingPnlBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {statementPerf.endingRoiPct >= 0 ? '+' : ''}{statementPerf.endingRoiPct}%
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Aggregated Period Settlement Metrics (Realized PnL, Dividends, Interest, Commissions) */}
                        {(statementPerf.periodCount > 0 || periodFlags.length > 0) && (
                          <div className="text-[11px] text-zinc-400 leading-relaxed tabular-nums">
                            期內業績採用 {statementPerf.periodCount} 份結單
                            {statementPerf.periodCoverage && ' · ' + statementPerf.periodCoverage}
                            {periodFlags.includes('covered') && <div>同一戶口已涵蓋的期間只計一次</div>}
                            {periodFlags.some(v => v !== 'covered') &&
                              <div className="text-amber-300">部分結單期間需核對，詳見下方結單，合計可能不完整。</div>}
                          </div>
                        )}
                        {statementPerf.hasPeriodMetrics && (
                          <div className="divide-y divide-white/[0.06] text-[12px] tabular-nums border-t border-white/[0.06] pt-1">
                            {statementPerf.sumPeriodRealizedBase !== 0 && (
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內結單已實現損益</span>
                                <FullMoney
                                  amount={statementPerf.sumPeriodRealizedBase}
                                  currency={baseCur}
                                  showPlus
                                  size="sm"
                                  className={`font-bold ${statementPerf.sumPeriodRealizedBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                />
                              </div>
                            )}
                            {statementPerf.sumPeriodDivBase !== 0 && (
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內結單淨股息</span>
                                <FullMoney amount={statementPerf.sumPeriodDivBase} currency={baseCur} showPlus size="sm" className="text-emerald-400 font-bold" />
                              </div>
                            )}
                            {statementPerf.sumPeriodInterestBase !== 0 && (
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內經紀商利息</span>
                                <FullMoney amount={statementPerf.sumPeriodInterestBase} currency={baseCur} showPlus size="sm" className="text-amber-300 font-bold" />
                              </div>
                            )}
                            {statementPerf.sumPeriodCommBase !== 0 && (
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內交易佣金</span>
                                <FullMoney amount={statementPerf.sumPeriodCommBase} currency={baseCur} size="sm" className="text-zinc-300 font-semibold" />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Multi-Point Period Delta & Interactive Trend Chart */}
                        {statementPerf.hasTrend ? (
                          <>
                            <div className="divide-y divide-white/[0.06] text-[12px] tabular-nums border-t border-white/[0.06] pt-1">
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內總市值變動</span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <FullMoney
                                    amount={statementPerf.valDelta}
                                    currency={baseCur}
                                    showPlus={statementPerf.valDelta !== 0}
                                    size="sm"
                                    className={`font-bold ${statementPerf.valDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                  />
                                  {statementPerf.valDeltaPct != null && (
                                    <span className="text-[10.5px] text-zinc-400">({statementPerf.valDeltaPct >= 0 ? '+' : ''}{statementPerf.valDeltaPct}%)</span>
                                  )}
                                </span>
                              </div>
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內淨損益變動</span>
                                <FullMoney
                                  amount={statementPerf.pnlDelta}
                                  currency={baseCur}
                                  showPlus={statementPerf.pnlDelta !== 0}
                                  size="sm"
                                  className={`font-bold ${statementPerf.pnlDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                />
                              </div>
                              <div className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-zinc-400">期內投入本金變動</span>
                                <FullMoney amount={statementPerf.priDelta} currency={baseCur} showPlus={statementPerf.priDelta !== 0} size="sm" className="text-sky-300 font-semibold" />
                              </div>
                            </div>

                            <SnapshotTrendChart
                              snapshots={statementPerf.chartSeries}
                              baseCurrency={baseCur}
                              isLight={isLight}
                              preserveOrder
                            />
                          </>
                        ) : (
                          <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[11px] text-zinc-400">
                            目前此篩選條件下僅有 1 期結單；再匯入新一期結單後將自動繪製多期走勢圖。
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* 2. Individual Statement Cards (Strictly Showing ONLY Each Statement's Own Contents!) */}
                  {statementPerf.list.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="px-1 flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-zinc-300">各份結單內容 ({statementPerf.list.length} 份)</span>
                        <span className="text-[11px] text-zinc-500">按日期由新至舊</span>
                      </div>

                      {statementPerf.list.map((sn) => {
                        const isOpen = Boolean(expandedSnapMap[sn.id]);
                        const itemsList = Array.isArray(sn.items) ? sn.items : [];
                        const closedList = Array.isArray(sn.closedItems) ? sn.closedItems : [];
                        const ps = sn.periodSummary || null;
                        const cashList = Array.isArray(sn.cashBalances) ? sn.cashBalances : [];
                        const sourceLabel = sn.source === 'POLICY_SYNC' ? '保單結單' : (sn.broker || '券商結單');

                        return (
                          <div key={sn.id} className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                            {/* Un-Truncated Multi-Line Title + Source Badge */}
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-[13.5px] font-bold text-white leading-snug break-words flex-1 min-w-0">
                                  {sn.label}
                                </div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap ${
                                  sn.source === 'POLICY_SYNC'
                                    ? 'bg-violet-500/20 text-violet-300'
                                    : 'bg-sky-500/20 text-sky-300'
                                }`}>
                                  {sourceLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-400 tabular-nums">
                                結單日期：{sn.date}
                                {sn.periodStart && sn.periodEnd ? `（涵蓋 ${sn.periodStart} 至 ${sn.periodEnd}）` : ''}
                              </div>
                            </div>

                            {statementPerf.periodNotes[sn.id] && (
                              <div className={statementPerf.periodNotes[sn.id] === 'covered'
                                ? 'text-[11px] text-zinc-400' : 'text-[11px] text-amber-300'}>
                                {periodNoteText[statementPerf.periodNotes[sn.id]]}
                              </div>
                            )}
                            {/* Statement-Only Holdings Value & PnL */}
                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                                <div className="text-[10.5px] text-zinc-400">本結單持倉市值</div>
                                <FullMoney amount={sn.totalValueBase} currency={sn.baseCurrency || baseCur} size="md" className="font-bold text-white block mt-0.5" />
                              </div>
                              <div className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06]">
                                <div className="text-[10.5px] text-zinc-400">本結單持倉損益</div>
                                <FullMoney
                                  amount={sn.totalPnlBase}
                                  currency={sn.baseCurrency || baseCur}
                                  showPlus
                                  size="md"
                                  className={`font-bold block mt-0.5 ${(sn.totalPnlBase || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                />
                              </div>
                            </div>

                            {/* Broker Period Summary Metrics (TWR, Dividends, Realized PnL, Commissions, Interest) */}
                            {ps && (
                              <div className="p-2.5 rounded-xl bg-black/35 border border-white/[0.06] space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-zinc-300">結單期內業績指標</span>
                                  {ps.twrPct != null && (
                                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${
                                      ps.twrPct >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                                    }`}>
                                      時間加權回報 {ps.twrPct >= 0 ? '+' : ''}{ps.twrPct}%
                                    </span>
                                  )}
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                                  {(ps.netDividends || []).map((d, i) => (
                                    <div key={`nd_${i}`} className="p-2 rounded-lg bg-black/40">
                                      <div className="text-[10px] text-zinc-400">期內淨股息</div>
                                      <FullMoney amount={d.net} currency={d.currency} showPlus size="sm" className="text-emerald-400 font-bold block mt-0.5" />
                                    </div>
                                  ))}
                                  {(ps.realizedPnl || []).map((r, i) => (
                                    <div key={`rp_${i}`} className="p-2 rounded-lg bg-black/40">
                                      <div className="text-[10px] text-zinc-400">結單已實現損益</div>
                                      <FullMoney amount={r.amount} currency={r.currency} showPlus size="sm" className={`font-bold block mt-0.5 ${r.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
                                    </div>
                                  ))}
                                  {(ps.commissions || []).map((c, i) => (
                                    <div key={`cm_${i}`} className="p-2 rounded-lg bg-black/40">
                                      <div className="text-[10px] text-zinc-400">期內佣金</div>
                                      <FullMoney amount={c.amount} currency={c.currency} size="sm" className="text-zinc-300 font-bold block mt-0.5" />
                                    </div>
                                  ))}
                                  {(ps.brokerInterest || []).length > 0 && (
                                    <div className="p-2 rounded-lg bg-black/40">
                                      <div className="text-[10px] text-zinc-400">經紀商利息</div>
                                      <div className="mt-0.5 space-y-0.5">
                                        {ps.brokerInterest.map((bi, biIdx) => (
                                          <FullMoney key={`bi_${biIdx}`} amount={bi.amount} currency={bi.currency} size="sm" className="text-amber-300 font-bold block" />
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Ending Cash Balances inside Statement */}
                            {cashList.length > 0 && (
                              <div className="px-2.5 py-2 rounded-xl bg-black/35 border border-white/[0.06] flex items-center justify-between gap-2 text-[11.5px] flex-wrap">
                                <span className="text-zinc-400">結單期末現金</span>
                                <span className="font-semibold text-zinc-200 tabular-nums">
                                  {cashList.map((cb) => Store.formatMoney(cb.amount, cb.currency)).join(' · ')}
                                </span>
                              </div>
                            )}

                            {sn.note && (
                              <div className="text-[11px] text-zinc-400 leading-relaxed break-words">
                                {sn.note}
                              </div>
                            )}

                            {/* Expandable Statement-Only Holdings (+ Closed Items If Any) */}
                            {(itemsList.length > 0 || closedList.length > 0) && (
                              <div className="pt-1 border-t border-white/[0.06]">
                                <button
                                  type="button"
                                  onClick={() => setExpandedSnapMap((prev) => Object.assign({}, prev, { [sn.id]: !isOpen }))}
                                  className="w-full py-1.5 flex items-center justify-between text-[11.5px] font-semibold text-sky-300"
                                >
                                  <span>
                                    {isOpen
                                      ? '收起本結單明細'
                                      : `檢視本結單持倉 (${itemsList.length} 項${closedList.length > 0 ? ` · 平倉 ${closedList.length}` : ''})`}
                                  </span>
                                  <Icon name="chevronDown" size={13} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {isOpen && (
                                  <div className="mt-1.5 space-y-2">
                                    {itemsList.length > 0 && (
                                      <div className="rounded-xl bg-black/40 border border-white/[0.06] divide-y divide-white/[0.05] overflow-hidden">
                                        {itemsList.map((it, idx) => (
                                          <div key={`${it.id || idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                                            <div className="min-w-0">
                                              <div className="text-white font-medium break-words">
                                                {it.ticker && !String(it.name || '').includes(it.ticker) ? `${it.ticker} · ${it.name}` : it.name}
                                              </div>
                                              <div className="text-[10px] text-zinc-500">
                                                成本 {Store.formatMoney(it.principal, it.currency)}
                                                {it.type === 'TBILL' ? ' · ' + (it.maturityDate ? '到期 ' + it.maturityDate : '到期日待核對') : it.shares ? ` · ${it.shares} 股` : ''}
                                              </div>
                                            </div>
                                            <FullMoney amount={it.currentValue} currency={it.currency} size="sm" className="font-bold text-white shrink-0" />
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                    {closedList.length > 0 && (
                                      <div className="rounded-xl bg-black/40 border border-white/[0.06] divide-y divide-white/[0.05] overflow-hidden">
                                        <div className="px-3 py-1.5 text-[10px] font-semibold text-amber-300">本結單已清倉項目</div>
                                        {closedList.map((cp, idx) => (
                                          <div key={`cp_${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                                            <span className="text-zinc-300 font-medium truncate">
                                              {cp.ticker || cp.name}{cp.ticker && cp.name && cp.name !== cp.ticker ? ` · ${cp.name}` : ''}
                                            </span>
                                            <FullMoney
                                              amount={cp.realizedPnl}
                                              currency={cp.currency}
                                              showPlus
                                              size="sm"
                                              className={`font-bold shrink-0 ${cp.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Pure Investment PnL Contribution (Current Active Holdings — Shown in ALL Scope) */}
                  {!investPerf.isBounded && investPerf.contribList.length > 0 && (
                    <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-white">股票及美債盈虧貢獻 ({baseCur})</span>
                        <span className="text-[10.5px] text-zinc-500">不含保單</span>
                      </div>
                      <div className="space-y-2.5">
                        {investPerf.contribList.map((c) => {
                          const barPct = Math.max(4, Math.round((Math.abs(c.pnlBase) / investPerf.maxAbsContrib) * 100));
                          const isPos = c.pnlBase >= 0;
                          return (
                            <div key={c.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[12px]">
                                <span className="font-semibold text-white truncate">{c.label}</span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <FullMoney amount={c.pnlBase} currency={baseCur} showPlus size="sm" className={`font-bold ${isPos ? 'text-emerald-400' : 'text-rose-400'}`} />
                                  <span className="text-[10.5px] text-zinc-400 tabular-nums">({isPos ? '+' : ''}{c.pnlPct}%)</span>
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                <div className={`h-full rounded-full ${isPos ? 'bg-emerald-400' : 'bg-rose-400'}`} style={{ width: `${barPct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 4. Realized Settlements & Win Rate in Selected Period */}
                  {investPerf.realizedItems.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-3 rounded-2xl bg-[#111114] border border-white/[0.08]">
                        <div className="text-[10.5px] text-zinc-400">期內已實現總淨額</div>
                        <FullMoney
                          amount={investPerf.realizedTotalBase}
                          currency={baseCur}
                          showPlus
                          size="md"
                          className={`font-bold block mt-1 ${investPerf.realizedTotalBase >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                        />
                      </div>
                      <div className="p-3 rounded-2xl bg-[#111114] border border-white/[0.08]">
                        <div className="text-[10.5px] text-zinc-400">獲利結算筆數</div>
                        <div className="text-[15px] font-bold text-white tabular-nums mt-1">
                          {investPerf.winCount} / {investPerf.realizedItems.length} 筆
                          {investPerf.winRate != null && (
                            <span className="text-[11px] text-emerald-300 ml-1">({investPerf.winRate}%)</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
                    <div className="px-3.5 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-white">已實現平倉及收息紀錄</span>
                      <span className="text-zinc-500 tabular-nums">{investPerf.realizedItems.length} 筆</span>
                    </div>
                    {investPerf.realizedItems.length === 0 ? (
                      <div className="py-8 text-center text-[12.5px] text-zinc-500">
                        {invWindow.label} 內尚無已實現平倉、收息或結算紀錄
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {investPerf.realizedItems.map((it) => (
                          <div key={it.id} className="px-3.5 py-3 flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[13px] font-semibold text-zinc-200 break-words">{it.title}</span>
                                <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold shrink-0 ${it.badgeCls}`}>
                                  {it.badge}
                                </span>
                              </div>
                              <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">{it.date}</div>
                            </div>
                            <FullMoney
                              amount={it.amount}
                              currency={it.currency}
                              showPlus
                              size="sm"
                              className={`font-bold shrink-0 ${it.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* ================= SHEET A: CUSTOM DATE RANGE PICKER ================= */}
        <BottomSheet
          open={Boolean(rangeSheetFor)}
          title="自訂分析日期區間"
          subtitle={`已選 ${daysInclusive(rangeDraft.start <= rangeDraft.end ? rangeDraft.start : rangeDraft.end, rangeDraft.start <= rangeDraft.end ? rangeDraft.end : rangeDraft.start)} 天`}
          onClose={() => setRangeSheetFor(null)}
          footer={
            <button
              type="button"
              onClick={applyRangeDraft}
              className="w-full py-3.5 rounded-2xl bg-white text-black text-[15px] font-bold active:scale-[0.99] transition"
            >
              套用日期區間
            </button>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[12px] text-zinc-400">快捷區間</div>
              <div className="grid grid-cols-3 gap-2">
                {presets.map((p) => {
                  const sel = rangeDraft.start === p.start && rangeDraft.end === p.end;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setRangeDraft({ start: p.start, end: p.end })}
                      className={`py-2.5 rounded-xl text-[12.5px] font-semibold border transition ${
                        sel ? 'bg-white text-black border-white' : 'bg-black/45 text-zinc-200 border-white/[0.08] active:bg-white/10'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="text-[12px] text-zinc-400 block mb-1.5">開始日期</label>
                <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-1.5 overflow-hidden">
                  <span className="text-[13.5px] font-semibold text-white tabular-nums truncate">
                    {formatDisplayDate(rangeDraft.start)}
                  </span>
                  <Icon name="calendar" size={15} className="text-zinc-400 shrink-0" />
                  <input
                    type="date"
                    value={rangeDraft.start}
                    onChange={(e) => { if (e.target.value) setRangeDraft((p) => Object.assign({}, p, { start: e.target.value })); }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label className="text-[12px] text-zinc-400 block mb-1.5">結束日期</label>
                <div className="relative h-[46px] rounded-xl bg-black/60 border border-white/[0.12] px-3 flex items-center justify-between gap-1.5 overflow-hidden">
                  <span className="text-[13.5px] font-semibold text-white tabular-nums truncate">
                    {formatDisplayDate(rangeDraft.end)}
                  </span>
                  <Icon name="calendar" size={15} className="text-zinc-400 shrink-0" />
                  <input
                    type="date"
                    value={rangeDraft.end}
                    onChange={(e) => { if (e.target.value) setRangeDraft((p) => Object.assign({}, p, { end: e.target.value })); }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {rangeDraft.start > rangeDraft.end && (
              <div className="text-[11.5px] text-amber-300">
                開始日期晚於結束日期，套用時將自動為您對調。
              </div>
            )}
          </div>
        </BottomSheet>

        {/* ================= SHEET B: CATEGORY DRILL-DOWN DETAIL ================= */}
        <BottomSheet
          open={Boolean(detailCat)}
          title={detailCat ? `${detailCat.name} · ${cfWindow.title}` : '分類明細'}
          subtitle={detailCat ? `共 ${detailCat.count} 筆 · ${Store.formatMoney(detailCat.amount, baseCur)} (${detailCat.pct}%)` : ''}
          onClose={() => setDetailCat(null)}
        >
          {detailCat && (
            <div className="space-y-4">
              {detailCat.subList.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.08] space-y-2.5">
                  <div className="text-[11.5px] font-semibold text-zinc-400">小類別分佈</div>
                  {detailCat.subList.map((sub) => (
                    <div key={sub.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="text-zinc-200 truncate">{sub.name}</span>
                        <span className="flex items-center gap-1 shrink-0">
                          <FullMoney amount={sub.amount} currency={baseCur} size="sm" className="font-semibold text-white" />
                          <span className="text-[10.5px] text-zinc-400 tabular-nums">({sub.pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(2, sub.pct)}%`, background: detailCat.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl bg-black/45 border border-white/[0.08] overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-white/[0.06] text-[11.5px] font-semibold text-zinc-400">
                  全部紀錄 ({detailCat.txs.length})
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {detailCat.txs.map((t) => (
                    <div key={t.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div className="min-w-0">
                        <div className="text-white font-medium truncate">{t.title}</div>
                        <div className="text-[11px] text-zinc-500 tabular-nums">{t.date}</div>
                      </div>
                      <FullMoney amount={t.amount} currency={t.currency} size="sm" className="text-white font-semibold shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET C: CATEGORY MoM/YoY SUB-CATEGORY COMPARE ================= */}
        <BottomSheet
          open={Boolean(detailCompareCat)}
          title={detailCompareCat ? `${detailCompareCat.name} · ${compareMode === 'YOY' ? '按年' : '按期'}比較` : '分類對比'}
          subtitle={detailCompareCat ? `${cfWindow.title} vs ${cashflowData.compare.title}` : ''}
          onClose={() => setDetailCompareCat(null)}
        >
          {detailCompareCat && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08]">
                  <div className="text-[11px] text-zinc-400">本期 ({detailCompareCat.curCount}筆)</div>
                  <FullMoney amount={detailCompareCat.curAmt} currency={baseCur} size="md" className="font-bold text-white block mt-1" />
                </div>
                <div className="p-3 rounded-2xl bg-black/45 border border-white/[0.08]">
                  <div className="text-[11px] text-zinc-400">{compareMode === 'YOY' ? '去年同期' : '上期'} ({detailCompareCat.prevCount}筆)</div>
                  <FullMoney amount={detailCompareCat.prevAmt} currency={baseCur} size="md" className="font-bold text-zinc-400 block mt-1" />
                </div>
              </div>

              <div className="rounded-2xl bg-black/45 border border-white/[0.08] overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-white/[0.06] text-[11.5px] font-semibold text-zinc-400">
                  小類別變化明細 ({detailCompareCat.subDiffs.length})
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {detailCompareCat.subDiffs.map((sd) => {
                    const isGood = cfTypeTab === 'EXPENSE' ? sd.delta <= 0 : sd.delta >= 0;
                    return (
                      <div key={sd.name} className="px-3.5 py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="text-white font-semibold truncate">{sd.name}</span>
                          <FullMoney
                            amount={sd.delta}
                            currency={baseCur}
                            showPlus
                            size="sm"
                            className={`font-bold shrink-0 ${sd.delta === 0 ? 'text-zinc-500' : isGood ? 'text-emerald-400' : 'text-amber-300'}`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                          <span>本期 {Store.formatMoney(sd.curAmt, baseCur)}</span>
                          <span>{compareMode === 'YOY' ? '去年' : '上期'} {Store.formatMoney(sd.prevAmt, baseCur)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </BottomSheet>

        {/* ================= SHEET D: POOL SPENDING DRILL-DOWN DETAIL ================= */}
        <BottomSheet
          open={Boolean(detailPool)}
          title={detailPool ? `${detailPool.name} · ${cfWindow.title}` : '用途開支明細'}
          subtitle={detailPool ? (
            detailPool.hasLimit
              ? `共 ${detailPool.count} 筆 · ${Store.formatMoney(detailPool.amount, baseCur)} / ${formatNumberOnly(detailPool.effectiveLimit, state.meta.privacyMode)}（使用率 ${detailPool.usagePctStr}%）`
              : `共 ${detailPool.count} 筆 · ${Store.formatMoney(detailPool.amount, baseCur)} (${detailPool.pct}%)`
          ) : ''}
          onClose={() => setDetailPool(null)}
        >
          {detailPool && (
            detailPool.txs.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-zinc-500 rounded-2xl bg-black/45 border border-white/[0.08]">
                此區間暫無該用途開支紀錄
              </div>
            ) : (
              <div className="rounded-2xl bg-black/45 border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
                {detailPool.txs.map((t) => (
                  <div key={t.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="min-w-0">
                      <div className="text-white font-medium truncate">{t.title}</div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">{t.date}</div>
                    </div>
                    <FullMoney amount={t.amount} currency={t.currency} size="sm" className="text-white font-semibold shrink-0" />
                  </div>
                ))}
              </div>
            )
          )}
        </BottomSheet>
      </div>
    );
  }

  window.WealthReports = { ReportsView };
})();
