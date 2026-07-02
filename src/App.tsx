import React, { useState, useRef, useCallback, useEffect } from "react";
import "./styles.css";

const T = {
  bg: "#080A0D",
  surface: "#0E1117",
  panel: "#131820",
  border: "#1C2333",
  accent: "#F0B429",
  buy: "#00E676",
  sell: "#FF3B5C",
  neutral: "#5B6B7C",
  text: "#C8D6E5",
  muted: "#4A5568",
  white: "#EEF2F7",
};

const CONF_GATE = 4;
const CONF_KEYS = [
  { key: "htf_align", label: "HTF BIAS ALIGN", desc: "HTF bias searah dengan arah setup" },
  { key: "pd_correct", label: "PREMIUM/DISCOUNT", desc: "SELL di premium / BUY di discount" },
  { key: "fresh_ob", label: "FRESH ORDER BLOCK", desc: "OB belum mitigated sebagai entry" },
  { key: "liq_sweep", label: "LIQUIDITY SWEEP", desc: "BSL/SSL grab sebelum entry" },
  { key: "bos_choch", label: "BOS / CHoCH", desc: "Konfirmasi shift di entry timeframe" },
  { key: "fvg_align", label: "FVG SEARAH", desc: "FVG searah sebagai magnet/imbalance" },
];

function scoreConfluence(conf: any) {
  if (!conf || typeof conf !== "object") return { score: 0, valid: 0, flags: CONF_KEYS.map((k) => ({ ...k, pass: false })) };
  let score = 0;
  let valid = 0;
  const flags = CONF_KEYS.map((k) => {
    const raw = conf[k.key];
    const pass = raw === true;
    if (typeof raw === "boolean") valid++;
    if (pass) score++;
    return { ...k, pass };
  });
  return { score, valid, flags };
}

function safeJson(raw: string) {
  try {
    return JSON.parse(raw.replace(/```json|```/g, "").trim());
  } catch {
    return null;
  }
}

function fmt(n: any) {
  if (!n && n !== 0) return "—";
  return Number(n).toLocaleString("id-ID", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function clr(dir: string | undefined) {
  if (!dir) return T.muted;
  const d = String(dir).toUpperCase();
  if (d === "BULLISH" || d === "BUY") return T.buy;
  if (d === "BEARISH" || d === "SELL") return T.sell;
  return T.accent;
}

function scoreColor(score: number) {
  if (score >= 5) return T.buy;
  if (score >= CONF_GATE) return T.accent;
  return T.muted;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function calcPips(entry: number, exit: number, dir: string) {
  if (!entry || !exit) return null;
  return Math.round((dir === "SELL" ? entry - exit : exit - entry) * 100) / 100;
}

function calcRR(entry: number, sl: number, exit: number) {
  if (!entry || !sl || !exit) return null;
  const risk = Math.abs(entry - sl);
  const reward = Math.abs(exit - entry);
  return risk ? Math.round((reward / risk) * 100) / 100 : null;
}

async function load(key: string) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function save(key: string, val: any) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function SectionCard({ icon, title, badge, badgeColor, children, full }: any) {
  return (
    <div className={`smc-card${full ? " full-width" : ""}`}>
      <div className="card-header">
        <div className="card-icon" style={{ background: "rgba(240,180,41,.1)" }}>{icon}</div>
        <span className="card-title">{title}</span>
        {badge && <span className="card-badge" style={{ background: `${badgeColor}22`, color: badgeColor, border: `1px solid ${badgeColor}44`, marginLeft: "auto" }}>{badge}</span>}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

function MarketStructureCard({ data }: any) {
  if (!data?.length) return <p style={{ color: T.muted, fontSize: 11, fontFamily: "monospace" }}>No data</p>;
  return <>{data.map((s: any, i: number) => (
    <div className="struct-item" key={i}>
      <span className={`struct-tag tag-${s.type === "BOS" ? "bos" : s.type === "CHoCH" ? "choch" : "ob"}`}>{s.type}</span>
      <span style={{ color: clr(s.direction), flex: 1 }}>{s.description}</span>
      <span style={{ color: T.accent, minWidth: 80, textAlign: "right" }}>{fmt(s.price)}</span>
    </div>
  ))}</>;
}

function LiquidityCard({ data }: any) {
  if (!data?.length) return <p style={{ color: T.muted, fontSize: 11, fontFamily: "monospace" }}>No data</p>;
  return <>{data.map((l: any, i: number) => (
    <div className="struct-item" key={i}>
      <span className="struct-tag tag-liq">{l.type}</span>
      <span style={{ color: T.text, flex: 1, fontSize: 10 }}>{l.description}</span>
      <span style={{ fontSize: 9, color: l.swept ? T.sell : T.buy, marginRight: 8 }}>{l.swept ? "SWEPT" : "ACTIVE"}</span>
      <span style={{ color: T.accent }}>{fmt(l.price)}</span>
    </div>
  ))}</>;
}

function OrderBlockCard({ data }: any) {
  if (!data?.length) return <p style={{ color: T.muted, fontSize: 11, fontFamily: "monospace" }}>No data</p>;
  return <>{data.map((ob: any, i: number) => (
    <div key={i} style={{ marginBottom: 10, padding: "10px 12px", borderRadius: 8, background: T.panel, border: `1px solid ${T.border}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <span className={`struct-tag tag-${ob.type === "BULLISH" ? "buy" : "sell"}`}>{ob.type} OB</span>
        <span style={{ fontSize: 9, fontFamily: "monospace", color: ob.status === "FRESH" ? T.buy : T.muted }}>{ob.status}</span>
      </div>
      <div style={{ fontFamily: "monospace", fontSize: 11 }}>
        <div className="level-row" style={{ border: "none", padding: "3px 0" }}><span className="level-label">HIGH</span><span className="level-value" style={{ color: T.sell }}>{fmt(ob.zone_high)}</span></div>
        <div className="level-row" style={{ border: "none", padding: "3px 0" }}><span className="level-label">LOW</span><span className="level-value" style={{ color: T.buy }}>{fmt(ob.zone_low)}</span></div>
      </div>
      <p style={{ fontSize: 10, color: T.muted, marginTop: 4, fontFamily: "monospace" }}>{ob.description}</p>
    </div>
  ))}</>;
}

function PremiumDiscountCard({ data }: any) {
  if (!data) return null;
  const pct = Math.min(100, Math.max(0, data.percentage ?? 50));
  const posColor = data.position === "PREMIUM" ? T.sell : data.position === "DISCOUNT" ? T.buy : T.accent;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span style={{ fontFamily: "monospace", fontSize: 11, color: T.muted }}>POSITION</span>
        <span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: posColor }}>{data.position}</span>
      </div>
      <div className="bias-container">
        <div className="bias-label"><span>DISCOUNT 0%</span><span style={{ color: T.accent }}>EQ 50%</span><span>100% PREMIUM</span></div>
        <div className="bias-track"><div className="bias-fill" style={{ width: `${pct}%`, background: `linear-gradient(90deg,${T.buy},${T.accent},${T.sell})` }} /></div>
        <div style={{ textAlign: "center", marginTop: 6, fontFamily: "monospace", fontSize: 10, color: T.accent }}>{pct.toFixed(0)}%</div>
      </div>
      <div className="level-row"><span className="level-label">RANGE HIGH</span><span className="level-value" style={{ color: T.sell }}>{fmt(data.range_high)}</span></div>
      <div className="level-row"><span className="level-label">EQUILIBRIUM</span><span className="level-value" style={{ color: T.accent }}>{fmt(data.equilibrium)}</span></div>
      <div className="level-row"><span className="level-label">CURRENT</span><span className="level-value" style={{ color: T.white }}>{fmt(data.current_price)}</span></div>
      <div className="level-row"><span className="level-label">RANGE LOW</span><span className="level-value" style={{ color: T.buy }}>{fmt(data.range_low)}</span></div>
    </>
  );
}

function ConfluenceBlock({ conf }: any) {
  const { score, valid, flags } = scoreConfluence(conf);
  const sc = scoreColor(score);
  const passed = score >= CONF_GATE;
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted, letterSpacing: ".08em" }}>CONFLUENCE SCORE</span>
        <span className="conf-score-badge" style={{ background: `${sc}18`, color: sc, border: `1px solid ${sc}55`, marginLeft: "auto" }}>⬡ {score}/6</span>
        <span className="struct-tag" style={{ background: passed ? "rgba(0,230,118,.14)" : "rgba(91,107,124,.14)", color: passed ? T.buy : "#8899AA", border: `1px solid ${passed ? "rgba(0,230,118,.4)" : "rgba(91,107,124,.4)"}`, minWidth: "unset" }}>{passed ? "GATE PASS" : "BELOW GATE"}</span>
      </div>
      <div className="conf-hexbar">
        {flags.map((f: any, i: number) => (
          <div key={i} className={`conf-hex ${f.pass ? "on" : "off"}`} title={f.desc}>{f.pass ? "●" : "○"}</div>
        ))}
      </div>
      <div className="conf-checklist">
        {flags.map((f: any, i: number) => (
          <div className="conf-item" key={i}>
            <span className={`conf-check ${f.pass ? "pass" : "fail"}`}>{f.pass ? "✓" : "✗"}</span>
            <span className="conf-label" style={{ color: f.pass ? T.text : T.muted }}>{f.label}</span>
          </div>
        ))}
      </div>
      {valid < 6 && (
        <div style={{ marginTop: 8, fontFamily: "monospace", fontSize: 9, color: T.accent, opacity: .8 }}>
          ⚠ {6 - valid} faktor tidak dinilai model (dianggap gagal oleh gate)
        </div>
      )}
    </div>
  );
}

function TradeSetupCard({ setup }: any) {
  const { score } = scoreConfluence(setup.confluence);
  const passed = score >= CONF_GATE;
  const isBuy = setup.direction === "BUY";
  const dirClass = !passed ? "wait-box" : isBuy ? "buy-box" : "sell-box";
  const dirTag = !passed ? "wait" : isBuy ? "buy" : "sell";
  const dirColor = !passed ? "#8899AA" : isBuy ? T.buy : T.sell;

  return (
    <div className={`setup-box ${dirClass}`}>
      <div className="setup-header">
        <span className={`struct-tag tag-${dirTag}`}>{passed ? setup.direction : "WAIT"}</span>
        <span className="setup-type" style={{ color: dirColor }}>
          {passed ? `${setup.direction} SETUP` : `WAIT · ${setup.direction} DITAHAN`}
        </span>
        {passed ? (
          <><span style={{ fontSize: 9, fontFamily: "monospace", color: setup.priority === "HIGH" ? T.accent : T.muted, marginLeft: 8 }}>{setup.priority}</span><span className="setup-rr">R:R {setup.rr_tp2}</span></>
        ) : (
          <span className="setup-rr" style={{ color: "#8899AA" }}>SCORE {score}/6 &lt; {CONF_GATE}</span>
        )}
      </div>

      {!passed && (
        <div style={{ padding: "8px 10px", background: "rgba(91,107,124,.06)", border: "1px solid rgba(91,107,124,.25)", borderRadius: 6, marginBottom: 12 }}>
          <p style={{ fontSize: 10, color: "#8899AA", fontFamily: "monospace", lineHeight: 1.6 }}>
            🚫 Confluence di bawah gate ({CONF_GATE}/6). Arah tidak dieksekusi — level ditampilkan hanya sebagai referensi, bukan sinyal.
          </p>
        </div>
      )}

      <div style={{ fontSize: 10, color: T.muted, fontFamily: "monospace", marginBottom: 10 }}>POI: {setup.poi}</div>
      <div className="setup-row"><span className="setup-key">ENTRY</span><span className="setup-val" style={{ color: passed ? T.accent : T.muted }}>{fmt(setup.entry)}</span></div>
      <div className="setup-row"><span className="setup-key">STOP LOSS</span><span className="setup-val" style={{ color: passed ? T.sell : T.muted }}>{fmt(setup.sl)}</span></div>
      <div className="setup-row"><span className="setup-key">TP 1</span><span className="setup-val" style={{ color: passed ? T.buy : T.muted }}>{fmt(setup.tp1)}</span></div>
      <div className="setup-row"><span className="setup-key">TP 2</span><span className="setup-val" style={{ color: passed ? T.buy : T.muted }}>{fmt(setup.tp2)}</span></div>
      <div className="setup-row"><span className="setup-key">TP 3</span><span className="setup-val" style={{ color: passed ? T.buy : T.muted }}>{fmt(setup.tp3)}</span></div>

      <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
        <ConfluenceBlock conf={setup.confluence} />
      </div>

      <div style={{ marginTop: 12, padding: "8px 10px", background: "rgba(0,0,0,.3)", borderRadius: 6 }}>
        <p style={{ fontSize: 10, color: T.text, fontFamily: "monospace", marginBottom: 4 }}>✅ {setup.confirmation}</p>
        <p style={{ fontSize: 10, color: T.sell, fontFamily: "monospace" }}>✗ {setup.invalidation}</p>
      </div>
    </div>
  );
}

function AnalysisPanel({ result, onSaveTrade }: any) {
  if (!result) return null;
  const setups = result.trade_setups ?? [];
  const tradeable = setups.filter((s: any) => scoreConfluence(s.confluence).score >= CONF_GATE);
  const waiting = setups.filter((s: any) => scoreConfluence(s.confluence).score < CONF_GATE);
  const bestScore = setups.reduce((m: number, s: any) => Math.max(m, scoreConfluence(s.confluence).score), 0);

  return (
    <>
      {setups.length > 0 && (
        <div className={`gate-banner ${tradeable.length > 0 ? "gate-pass" : "gate-wait"}`}>
          <span style={{ fontSize: 18 }}>{tradeable.length > 0 ? "🎯" : "⏸"}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: tradeable.length > 0 ? T.buy : "#8899AA" }}>
              {tradeable.length > 0 ? `${tradeable.length} SETUP TRADEABLE · ${waiting.length} WAIT` : `SEMUA SETUP DI BAWAH GATE — WAIT`}
            </div>
            <div style={{ fontSize: 10, color: T.muted, marginTop: 2 }}>
              Gate {CONF_GATE}/6 · skor tertinggi saat ini {bestScore}/6
            </div>
          </div>
          <span className="conf-score-badge" style={{ background: `${scoreColor(bestScore)}18`, color: scoreColor(bestScore), border: `1px solid ${scoreColor(bestScore)}55` }}>⬡ MAX {bestScore}/6</span>
        </div>
      )}

      <SectionCard icon="🧭" title="HTF BIAS & STRENGTH" badge={result.htf_bias} badgeColor={clr(result.htf_bias)} full>
        <div className="bias-container">
          <div className="bias-label"><span>BEARISH</span><span style={{ color: T.accent }}>NEUTRAL</span><span>BULLISH</span></div>
          <div className="bias-track"><div className="bias-fill" style={{ width: `${result.bias_strength ?? 50}%`, background: result.htf_bias === "BULLISH" ? `linear-gradient(90deg,${T.border},${T.buy})` : `linear-gradient(90deg,${T.sell},${T.border})` }} /></div>
          <div style={{ textAlign: "center", marginTop: 8, fontFamily: "monospace", fontSize: 12, color: clr(result.htf_bias), fontWeight: 700 }}>{result.htf_bias} — {result.bias_strength}% CONFIDENCE</div>
        </div>
        <div style={{ marginTop: 12, padding: 12, background: T.panel, borderRadius: 8 }}>
          <p className="prose-block">{result.decision_summary}</p>
        </div>
        {result.key_warning && (
          <div style={{ marginTop: 10, padding: "10px 12px", background: "rgba(255,59,92,.06)", border: `1px solid rgba(255,59,92,.2)`, borderRadius: 8 }}>
            <p style={{ fontFamily: "monospace", fontSize: 11, color: T.sell }}>⚠ WARNING: {result.key_warning}</p>
          </div>
        )}
      </SectionCard>

      <div className="result-grid">
        <SectionCard icon="📐" title="Market Structure" badge={`${result.market_structure?.length ?? 0} EVENTS`} badgeColor={T.accent}>
          <MarketStructureCard data={result.market_structure} />
        </SectionCard>
        <SectionCard icon="💧" title="Liquidity Pools" badge={`${result.liquidity_pools?.length ?? 0} ZONES`} badgeColor="#C864FF">
          <LiquidityCard data={result.liquidity_pools} />
        </SectionCard>
        <SectionCard icon="📦" title="Order Blocks" badge={`${result.order_blocks?.length ?? 0} OB`} badgeColor={T.accent}>
          <OrderBlockCard data={result.order_blocks} />
        </SectionCard>
        <SectionCard icon="⚖️" title="Premium / Discount" badge={result.premium_discount?.position} badgeColor={clr(result.premium_discount?.position)}>
          <PremiumDiscountCard data={result.premium_discount} />
        </SectionCard>
        <SectionCard icon="🔷" title="Fair Value Gaps (FVG)" badge={`${result.fair_value_gaps?.length ?? 0} GAPS`} badgeColor="#64A0FF" full>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {result.fair_value_gaps?.map((f: any, i: number) => (
              <div key={i} style={{ padding: "10px 12px", borderRadius: 8, background: T.panel, border: `1px solid ${T.border}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span className="struct-tag tag-fvg">{f.type} FVG</span>
                  <span style={{ fontSize: 9, fontFamily: "monospace", color: f.filled ? T.muted : "#64A0FF" }}>{f.filled ? "FILLED" : "OPEN"}</span>
                </div>
                <div style={{ fontFamily: "monospace", fontSize: 11, color: "#64A0FF" }}>{fmt(f.gap_low)} – {fmt(f.gap_high)}</div>
                <p style={{ fontSize: 10, color: T.muted, marginTop: 4, fontFamily: "monospace" }}>{f.description}</p>
              </div>
            ))}
          </div>
        </SectionCard>
        <SectionCard icon="🎯" title="Trade Setups" badge={`${tradeable.length} TRADEABLE / ${setups.length}`} badgeColor={tradeable.length > 0 ? T.buy : "#8899AA"} full>
          <div style={{ display: "grid", gridTemplateColumns: setups.length > 1 ? "1fr 1fr" : "1fr", gap: 12 }}>
            {setups.map((s: any, i: number) => {
              const passed = scoreConfluence(s.confluence).score >= CONF_GATE;
              return (
                <div key={i}>
                  <TradeSetupCard setup={s} />
                  {onSaveTrade && passed && <button className="btn-save-setup" onClick={() => onSaveTrade(s)}>📌 SAVE TO TRACKER</button>}
                  {onSaveTrade && !passed && (
                    <div style={{ width: "100%", marginTop: 10, padding: 8, textAlign: "center", background: "rgba(91,107,124,.05)", border: "1px dashed rgba(91,107,124,.25)", borderRadius: 6, color: "#8899AA", fontFamily: "monospace", fontSize: 10, letterSpacing: ".08em" }}>
                      🔒 SAVE TERKUNCI — SKOR &lt; {CONF_GATE}/6
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>
    </>
  );
}

function AnalysisHistory({ analyses, loadedId, onLoad, onDelete }: any) {
  if (!analyses.length) return (
    <div className="empty-state">
      <div className="empty-icon">🗄️</div>
      <div className="empty-title">Belum ada analisis tersimpan</div>
      <div className="empty-sub">Setiap kali kamu run SMC Analysis, hasilnya otomatis tersimpan di sini</div>
    </div>
  );

  return (
    <div>
      {[...analyses].reverse().map((a: any) => {
        const isLoaded = loadedId === a.id;
        const biasColor = clr(a.result?.htf_bias);
        const date = new Date(a.date);
        const dateStr = date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
        const timeStr = date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        const setups = a.result?.trade_setups ?? [];
        const bestScore = setups.reduce((m: number, s: any) => Math.max(m, scoreConfluence(s.confluence).score), 0);
        const tradeableCount = setups.filter((s: any) => scoreConfluence(s.confluence).score >= CONF_GATE).length;

        return (
          <div className="history-card" key={a.id}>
            <div className="history-header">
              <span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: T.white }}>{a.result?.symbol ?? "XAUUSD"}</span>
              <span className="struct-tag" style={{ background: `${biasColor}22`, color: biasColor, border: `1px solid ${biasColor}44`, minWidth: "unset" }}>{a.result?.htf_bias}</span>
              <span className="conf-score-badge" style={{ background: `${scoreColor(bestScore)}18`, color: scoreColor(bestScore), border: `1px solid ${scoreColor(bestScore)}55` }}>⬡ {bestScore}/6</span>
              <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted }}>{a.result?.timeframe_analyzed}</span>
              {isLoaded && <span className="history-loaded-badge">⚡ LOADED</span>}
              <div style={{ marginLeft: "auto", textAlign: "right" }}>
                <div style={{ fontFamily: "monospace", fontSize: 11, color: T.text }}>{dateStr}</div>
                <div style={{ fontFamily: "monospace", fontSize: 10, color: T.muted }}>{timeStr} WIB</div>
              </div>
            </div>

            <div className="history-meta">
              {[
                { l: "HTF BIAS", v: a.result?.htf_bias ?? "—", c: biasColor },
                { l: "CONFIDENCE", v: `${a.result?.bias_strength ?? 0}%`, c: T.accent },
                { l: "MAX CONFLUENCE", v: `${bestScore}/6`, c: scoreColor(bestScore) },
                { l: "TRADEABLE", v: `${tradeableCount}/${setups.length}`, c: tradeableCount > 0 ? T.buy : "#8899AA" },
                { l: "POSITION", v: a.result?.premium_discount?.position ?? "—", c: clr(a.result?.premium_discount?.position) },
                { l: "PRICE", v: fmt(a.result?.premium_discount?.current_price), c: T.white },
                { l: "OB ZONES", v: a.result?.order_blocks?.length ?? 0, c: T.accent },
                { l: "OPEN FVG", v: a.result?.fair_value_gaps?.filter((f: any) => !f.filled).length ?? 0, c: "#64A0FF" },
              ].map((x, i) => (
                <div className="history-meta-item" key={i}>
                  <div className="history-meta-label">{x.l}</div>
                  <div className="history-meta-val" style={{ color: x.c }}>{x.v}</div>
                </div>
              ))}
            </div>

            {setups.length > 0 && (
              <div className="history-setups-pills" style={{ paddingTop: 12 }}>
                {setups.map((s: any, i: number) => {
                  const sScore = scoreConfluence(s.confluence).score;
                  const passed = sScore >= CONF_GATE;
                  return (
                    <span key={i} className={`struct-tag tag-${passed ? (s.direction === "BUY" ? "buy" : "sell") : "wait"}`} style={{ fontSize: 9, padding: "3px 10px" }}>
                      {passed ? s.direction : "WAIT"} · {sScore}/6 · {passed ? `R:R ${s.rr_tp2}` : "held"}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="history-summary">
              💬 {a.result?.decision_summary}
              {a.result?.key_warning && (
                <div style={{ color: T.sell, marginTop: 6 }}>⚠ {a.result.key_warning}</div>
              )}
            </div>

            <div className="history-actions">
              <button className="btn-del-hist" onClick={() => onDelete(a.id)} title="Hapus analisis ini">🗑</button>
              <button className="btn-load" onClick={() => onLoad(a)}>
                {isLoaded ? "✅ LOADED" : "⚡ LOAD ANALYSIS"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ConfirmModal({ trade, onClose, onSave }: any) {
  const [form, setForm] = useState({ actual_entry: trade.planned_entry ?? "", actual_exit: "", tp_hit: "TP2", status: "WIN", notes: "" });
  const set = (k: string, v: any) => setForm((p) => ({ ...p, [k]: v }));
  const handle = () => {
    const ae = parseFloat(form.actual_entry);
    const ax = parseFloat(form.actual_exit);
    onSave({ ...trade, ...form, actual_entry: ae, actual_exit: ax, actual_pips: calcPips(ae, ax, trade.direction), actual_rr: calcRR(ae, trade.planned_sl, ax) });
  };
  const isBuy = trade.direction === "BUY";
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`struct-tag tag-${isBuy ? "buy" : "sell"}`}>{trade.direction}</span>
            <span className="modal-title">CONFIRM TRADE RESULT</span>
          </div>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="modal-section">
            <div className="modal-section-title">📋 Planned Setup</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
              {[{ l: "ENTRY", v: fmt(trade.planned_entry), c: T.accent }, { l: "STOP LOSS", v: fmt(trade.planned_sl), c: T.sell }, { l: "PLANNED R:R", v: trade.planned_rr, c: T.buy }].map((x, i) => (
                <div key={i} className="trade-field"><div className="trade-field-label">{x.l}</div><div className="trade-field-val" style={{ color: x.c }}>{x.v}</div></div>
              ))}
            </div>
            {trade.confluence_score != null && (
              <div style={{ marginTop: 8 }}>
                <div className="trade-field"><div className="trade-field-label">CONFLUENCE AT ENTRY</div><div className="trade-field-val" style={{ color: scoreColor(trade.confluence_score) }}>⬡ {trade.confluence_score}/6</div></div>
              </div>
            )}
          </div>
          <div className="modal-section">
            <div className="modal-section-title">✅ Actual Execution</div>
            <div className="input-group">
              <div className="input-wrap"><label className="input-label">Actual Entry</label><input className="input-field" type="number" step="0.001" value={form.actual_entry} onChange={(e) => set("actual_entry", e.target.value)} /></div>
              <div className="input-wrap"><label className="input-label">Actual Exit</label><input className="input-field" type="number" step="0.001" value={form.actual_exit} onChange={(e) => set("actual_exit", e.target.value)} placeholder="0.000" /></div>
            </div>
            <div className="input-group">
              <div className="input-wrap"><label className="input-label">Result</label><select className="select-field" value={form.status} onChange={(e) => set("status", e.target.value)}><option value="WIN">WIN ✅</option><option value="LOSS">LOSS ❌</option><option value="BE">BREAKEVEN ⚡</option></select></div>
              <div className="input-wrap"><label className="input-label">TP Hit</label><select className="select-field" value={form.tp_hit} onChange={(e) => set("tp_hit", e.target.value)}><option value="TP1">TP1 ({fmt(trade.planned_tp1)})</option><option value="TP2">TP2 ({fmt(trade.planned_tp2)})</option><option value="TP3">TP3 ({fmt(trade.planned_tp3)})</option><option value="SL">SL Hit</option><option value="BE">Breakeven</option><option value="MANUAL">Manual Exit</option></select></div>
            </div>
          </div>
          <button className="btn-submit" onClick={handle}>⚡ SAVE RESULT</button>
        </div>
      </div>
    </div>
  );
}

function TradeRow({ trade, onConfirm, onDelete }: any) {
  const isBuy = trade.direction === "BUY";
  const statusColor = trade.status === "WIN" ? T.buy : trade.status === "LOSS" ? T.sell : trade.status === "BE" ? T.accent : T.muted;
  const statusLabel = ({ WIN: "✅ WIN", LOSS: "❌ LOSS", BE: "⚡ BE", PENDING: "⏳ PENDING" } as Record<string, string>)[trade.status] || trade.status;
  return (
    <div className="trade-row">
      <div className="trade-row-top">
        <span className={`struct-tag tag-${isBuy ? "buy" : "sell"}`}>{trade.direction}</span>
        <span style={{ fontSize: 10, fontFamily: "monospace", color: trade.priority === "HIGH" ? T.accent : T.muted }}>{trade.priority}</span>
        {trade.confluence_score != null && <span className="conf-score-badge" style={{ background: `${scoreColor(trade.confluence_score)}18`, color: scoreColor(trade.confluence_score), border: `1px solid ${scoreColor(trade.confluence_score)}55`, fontSize: 9, padding: "2px 8px" }}>⬡ {trade.confluence_score}/6</span>}
        <span style={{ fontSize: 10, fontFamily: "monospace", color: T.muted, flex: 1 }}>{trade.poi}</span>
        <span style={{ fontSize: 11, fontFamily: "monospace", fontWeight: 700, color: statusColor }}>{statusLabel}</span>
        <span style={{ fontSize: 9, fontFamily: "monospace", color: T.muted }}>{new Date(trade.date).toLocaleDateString("id-ID")}</span>
      </div>
      <div className="trade-row-mid">
        {[
          { l: "PLANNED ENTRY", v: fmt(trade.planned_entry), c: T.accent },
          { l: "SL", v: fmt(trade.planned_sl), c: T.sell },
          { l: "PLAN R:R", v: trade.planned_rr, c: T.text },
          trade.status !== "PENDING" && { l: "ACTUAL ENTRY", v: fmt(trade.actual_entry), c: T.accent },
          trade.status !== "PENDING" && { l: "ACTUAL EXIT", v: fmt(trade.actual_exit), c: T.text },
          trade.status !== "PENDING" && { l: "PIPS", v: trade.actual_pips !== null ? `${trade.actual_pips >= 0 ? "+" : ""}${trade.actual_pips}` : "—", c: trade.actual_pips >= 0 ? T.buy : T.sell },
          trade.status !== "PENDING" && { l: "RR ACHIEVED", v: trade.actual_rr ? `${trade.actual_rr}:1` : "—", c: T.accent },
          trade.status !== "PENDING" && { l: "TP HIT", v: trade.tp_hit ?? "—", c: T.buy },
        ].filter(Boolean).map((x: any, i: number) => (
          <div key={i} className="trade-field"><div className="trade-field-label">{x.l}</div><div className="trade-field-val" style={{ color: x.c }}>{x.v}</div></div>
        ))}
      </div>
      {(trade.confirmation || trade.invalidation) && (
        <div style={{ marginBottom: 8, borderRadius: 6, overflow: "hidden", border: `1px solid ${T.border}` }}>
          {trade.confirmation && <div style={{ display: "flex", gap: 8, padding: "7px 10px", background: "rgba(0,230,118,.05)", borderBottom: trade.invalidation ? `1px solid ${T.border}` : "none" }}><span style={{ color: T.buy, flexShrink: 0 }}>✅</span><span style={{ fontSize: 10, fontFamily: "monospace", color: T.text, lineHeight: 1.6 }}>{trade.confirmation}</span></div>}
          {trade.invalidation && <div style={{ display: "flex", gap: 8, padding: "7px 10px", background: "rgba(255,59,92,.05)" }}><span style={{ color: T.sell, flexShrink: 0 }}>✗</span><span style={{ fontSize: 10, fontFamily: "monospace", color: T.text, lineHeight: 1.6 }}>{trade.invalidation}</span></div>}
        </div>
      )}
      {trade.notes && <div style={{ fontSize: 10, fontFamily: "monospace", color: T.muted, marginBottom: 8, padding: "6px 10px", background: T.panel, borderRadius: 6 }}>📝 {trade.notes}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        {trade.status === "PENDING" && <button className="btn-confirm" onClick={() => onConfirm(trade)}>📝 INPUT RESULT</button>}
        <button className="btn-delete" onClick={() => onDelete(trade.id)}>🗑</button>
      </div>
    </div>
  );
}

function computeStats(trades: any[]) {
  const confirmed = trades.filter((t) => t.status !== "PENDING");
  const wins = confirmed.filter((t) => t.status === "WIN");
  const losses = confirmed.filter((t) => t.status === "LOSS");
  const be = confirmed.filter((t) => t.status === "BE");
  const totalPips = confirmed.reduce((s, t) => s + (t.actual_pips ?? 0), 0);
  const avgRR = wins.length ? (wins.reduce((s, t) => s + (t.actual_rr ?? 0), 0) / wins.length).toFixed(2) : "—";
  const accuracy = confirmed.length ? Math.round((wins.length / confirmed.length) * 100) : 0;
  const byDir = { BUY: { w: 0, l: 0, be: 0 }, SELL: { w: 0, l: 0, be: 0 } };
  const byPri = { HIGH: { w: 0, l: 0, be: 0 }, MEDIUM: { w: 0, l: 0, be: 0 }, LOW: { w: 0, l: 0, be: 0 } };
  confirmed.forEach((t) => {
    const d = byDir[t.direction as keyof typeof byDir];
    if (d) { if (t.status === "WIN") d.w++; else if (t.status === "LOSS") d.l++; else d.be++; }
    const p = byPri[t.priority as keyof typeof byPri];
    if (p) { if (t.status === "WIN") p.w++; else if (t.status === "LOSS") p.l++; else p.be++; }
  });
  return { total: confirmed.length, pending: trades.filter((t) => t.status === "PENDING").length, wins: wins.length, losses: losses.length, be: be.length, totalPips, avgRR, accuracy, byDir, byPri };
}

function TradeTracker({ trades, onConfirm, onDelete }: any) {
  const s = computeStats(trades);
  const SC = ({ label, value, sub, color, accent }: any) => (
    <div className={`stat-card accent-${accent}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={{ color }}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
  const BR = ({ label, data, color }: any) => {
    const total = data.w + data.l + data.be;
    const pct = total ? Math.round((data.w / total) * 100) : 0;
    return (
      <div className="breakdown-row">
        <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted, width: 60 }}>{label}</span>
        <div className="breakdown-bar-track"><div className="breakdown-bar-fill" style={{ width: `${pct}%`, background: color }} /></div>
        <span style={{ fontFamily: "monospace", fontSize: 11, color, minWidth: 36, textAlign: "right" }}>{pct}%</span>
        <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted, minWidth: 60, textAlign: "right" }}>{data.w}W/{data.l}L/{data.be}BE</span>
      </div>
    );
  };
  return (
    <div>
      <div className="stats-grid">
        <SC label="ACCURACY" value={`${s.accuracy}%`} sub={`${s.wins}W/${s.losses}L/${s.be}BE`} color={s.accuracy >= 60 ? T.buy : s.accuracy >= 40 ? T.accent : T.sell} accent="buy" />
        <SC label="TOTAL TRADES" value={s.total} sub={`${s.pending} pending`} color={T.white} accent="gold" />
        <SC label="NET PIPS" value={`${s.totalPips >= 0 ? "+" : ""}${s.totalPips}`} sub="net pips" color={s.totalPips >= 0 ? T.buy : T.sell} accent={s.totalPips >= 0 ? "buy" : "sell"} />
        <SC label="AVG RR" value={s.avgRR === "—" ? "—" : `${s.avgRR}:1`} sub="on wins" color={T.accent} accent="gold" />
      </div>
      {s.total > 0 && (
        <div className="smc-card" style={{ marginBottom: 20 }}>
          <div className="card-header"><div className="card-icon" style={{ background: "rgba(240,180,41,.1)" }}>📊</div><span className="card-title">ACCURACY BREAKDOWN</span></div>
          <div className="card-body">
            <div style={{ marginBottom: 12 }}><div className="modal-section-title" style={{ marginBottom: 8 }}>By Direction</div><BR label="BUY" data={s.byDir.BUY} color={T.buy} /><BR label="SELL" data={s.byDir.SELL} color={T.sell} /></div>
            <div><div className="modal-section-title" style={{ marginBottom: 8 }}>By Priority</div><BR label="HIGH" data={s.byPri.HIGH} color={T.accent} /><BR label="MEDIUM" data={s.byPri.MEDIUM} color="#64A0FF" /><BR label="LOW" data={s.byPri.LOW} color={T.muted} /></div>
          </div>
        </div>
      )}
      <div className="smc-card">
        <div className="card-header"><div className="card-icon" style={{ background: "rgba(240,180,41,.1)" }}>📋</div><span className="card-title">TRADE LOG</span><span className="card-badge" style={{ background: "rgba(240,180,41,.1)", color: T.accent, border: `1px solid rgba(240,180,41,.2)`, marginLeft: "auto" }}>{trades.length} ENTRIES</span></div>
        <div className="card-body">
          {trades.length === 0 ? <div className="empty-state"><div className="empty-icon">🎯</div><div className="empty-title">No trades logged yet</div><div className="empty-sub">Run SMC analysis dan save setups</div></div> : [...trades].reverse().map((t) => <TradeRow key={t.id} trade={t} onConfirm={onConfirm} onDelete={onDelete} />)}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const isDev = import.meta.env.MODE === "development";
  const apiBase = isDev ? "/api" : import.meta.env.VITE_API_URL?.replace(/\/+$/, "") || "https://gateway.codepilot.my.id/v1";
  const apiKey = import.meta.env.VITE_API_KEY || "";
  const defaultModel = import.meta.env.VITE_API_MODEL || "openai/Qwen3.6-35B";

  const [images, setImages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadStep, setLoadStep] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loadedAnalysisId, setLoadedAnalysisId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [pasteFlash, setPasteFlash] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<"analysis" | "history" | "tracker">("analysis");
  const [trades, setTrades] = useState<any[]>([]);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [confirmTarget, setConfirmTarget] = useState<any>(null);
  const [model, setModel] = useState<string>(defaultModel);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    load("smc:trades").then((v) => v && setTrades(v));
    load("smc:analyses").then((v) => v && setAnalyses(v));
  }, []);

  const persistTrades = async (next: any) => { setTrades(next); await save("smc:trades", next); };
  const persistAnalyses = async (next: any) => { setAnalyses(next); await save("smc:analyses", next); };
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2000); };

  const saveAnalysis = async (json: any) => {
    const entry = { id: uid(), date: new Date().toISOString(), result: json };
    const next = [...analyses, entry].slice(-20);
    await persistAnalyses(next);
    return entry.id;
  };

  const handleSaveTrade = async (setup: any) => {
    const sc = scoreConfluence(setup.confluence).score;
    if (sc < CONF_GATE) { showToast("🔒 SETUP DI BAWAH GATE — TIDAK DISIMPAN"); return; }
    const trade = {
      id: uid(), date: new Date().toISOString(), symbol: result?.symbol ?? "XAUUSD",
      direction: setup.direction, priority: setup.priority, poi: setup.poi,
      planned_entry: setup.entry, planned_sl: setup.sl,
      planned_tp1: setup.tp1, planned_tp2: setup.tp2, planned_tp3: setup.tp3,
      planned_rr: setup.rr_tp2,
      confluence_score: sc,
      confirmation: setup.confirmation ?? "",
      invalidation: setup.invalidation ?? "",
      bias: result?.htf_bias ?? "—", timeframe: result?.timeframe_analyzed ?? "—",
      status: "PENDING", actual_entry: null, actual_exit: null, actual_pips: null, actual_rr: null, tp_hit: null, notes: "",
    };
    await persistTrades([...trades, trade]);
    showToast("SETUP SAVED TO TRACKER");
  };

  const handleConfirmResult = async (filled: any) => {
    await persistTrades(trades.map((t) => t.id === filled.id ? filled : t));
    setConfirmTarget(null);
    showToast("RESULT CONFIRMED ✅");
  };

  const handleDeleteTrade = async (id: string) => persistTrades(trades.filter((t) => t.id !== id));
  const handleDeleteAnalysis = async (id: string) => {
    await persistAnalyses(analyses.filter((a) => a.id !== id));
    if (loadedAnalysisId === id) {
      setResult(null);
      setLoadedAnalysisId(null);
    }
  };
  const handleLoadAnalysis = (entry: any) => { setResult(entry.result); setLoadedAnalysisId(entry.id); setTab("analysis"); showToast("ANALYSIS LOADED ⚡"); };

  useEffect(() => {
    const h = (e: ClipboardEvent) => {
      const imgs = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith("image/"));
      if (!imgs.length) return;
      setImages((p) => [...p, ...imgs.map((i) => ({ file: i.getAsFile(), url: URL.createObjectURL(i.getAsFile() as File), name: "paste.png" }))].slice(0, 4));
      setPasteFlash(true); setTimeout(() => setPasteFlash(false), 700);
      showToast(imgs.length > 1 ? `${imgs.length} IMAGES PASTED` : "IMAGE PASTED");
    };
    window.addEventListener("paste", h);
    return () => window.removeEventListener("paste", h);
  }, []);

  const toBase64 = (file: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res((r.result as string).split(",")[1]); r.onerror = () => rej(new Error("Read failed")); r.readAsDataURL(file); });
  const addImages = useCallback((files: FileList | File[]) => {
    const valid = [...files].filter((f) => f.type.startsWith("image/")).slice(0, 4);
    valid.forEach((file) => setImages((p) => [...p, { file, url: URL.createObjectURL(file), name: file.name }].slice(0, 4)));
  }, []);

  const handleAnalyze = async () => {
    if (!images.length) return;
    setLoading(true); setError(null); setResult(null); setLoadedAnalysisId(null);
    try {
      setLoadStep("PREPARING REQUEST...");
      const prompt = "Analyze these XAUUSD chart images using full SMC framework. Score the 6-factor confluence honestly for every setup.";
      setLoadStep("SENDING REQUEST KE API GATEWAY...");
      if (!apiKey) throw new Error("API key tidak dikonfigurasi. Tambahkan VITE_API_KEY di .env.");
      const res = await fetch(`${apiBase}/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + apiKey,
        },
        body: JSON.stringify({
          model,
          input: prompt,
          max_output_tokens: 4000,
        }),
      });
      if (!res.ok) {
        const bodyText = await res.text();
        throw new Error(`Gateway error ${res.status}: ${bodyText}`);
      }
      setLoadStep("SCORING CONFLUENCE GATE...");
      const data = await res.json();
      const raw = data.content?.map((b: any) => b.text || "").join("") || "";
      const json = safeJson(raw);
      if (!json) throw new Error("Failed to parse SMC analysis. Try again.");
      setLoadStep("SAVING TO HISTORY...");
      const savedId = await saveAnalysis(json);
      setResult(json);
      setLoadedAnalysisId(savedId);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false); setLoadStep("");
    }
  };

  const now = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const setups = result?.trade_setups ?? [];
  const maxScore = setups.reduce((m: number, s: any) => Math.max(m, scoreConfluence(s.confluence).score), 0);
  const tradeableCount = setups.filter((s: any) => scoreConfluence(s.confluence).score >= CONF_GATE).length;

  return (
    <>
      <div className="scanline" style={{ minHeight: "100vh", background: T.bg }}>
        <div className="header">
          <div className="header-brand">
            <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#1a1a2e,#16213e)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" width="36" height="36">
                <polygon points="7,14 4,5 13,10" fill="#F0B429" />
                <polygon points="29,14 32,5 23,10" fill="#F0B429" />
                <polygon points="7,13 5.5,7 12,10.5" fill="#1a1a1a" />
                <polygon points="29,13 30.5,7 24,10.5" fill="#1a1a1a" />
                <ellipse cx="18" cy="19" rx="11" ry="10" fill="#1a1a1a" />
                <ellipse cx="13.5" cy="17" rx="2.5" ry="3" fill="#F0B429" />
                <ellipse cx="22.5" cy="17" rx="2.5" ry="3" fill="#F0B429" />
                <ellipse cx="13.5" cy="17" rx="1" ry="2.5" fill="#080A0D" />
                <ellipse cx="22.5" cy="17" rx="1" ry="2.5" fill="#080A0D" />
                <polygon points="18,21 16.5,22.5 19.5,22.5" fill="#FF6B9D" />
                <path d="M16.5 22.5 Q18 24 19.5 22.5" stroke="#FF6B9D" strokeWidth="0.7" fill="none" />
                <line x1="6" y1="21" x2="14" y2="22" stroke="#C8D6E5" strokeWidth="0.6" opacity="0.6" />
                <line x1="6" y1="23" x2="14" y2="23" stroke="#C8D6E5" strokeWidth="0.6" opacity="0.6" />
                <line x1="30" y1="21" x2="22" y2="22" stroke="#C8D6E5" strokeWidth="0.6" opacity="0.6" />
                <line x1="30" y1="23" x2="22" y2="23" stroke="#C8D6E5" strokeWidth="0.6" opacity="0.6" />
              </svg>
            </div>
            <div><div className="brand-name">BLACK CAT FUND</div><div className="brand-sub">Smart Money Concepts Analyzer</div></div>
          </div>
          <div className="header-right">
            <div className="status-dot" />
            <span>LIVE</span>
            <span style={{ color: T.border }}>|</span>
            <span className="mono">{now} WIB</span>
            <span style={{ color: T.border }}>|</span>
            <span style={{ color: T.accent }}>XAUUSD</span>
          </div>
        </div>

        <div className="ribbon">
          {[
            { label: "INSTRUMENT", value: "XAU / USD", color: T.white },
            { label: "HTF BIAS", value: result?.htf_bias ?? "—", color: result ? clr(result.htf_bias) : T.muted },
            { label: "POSITION", value: result?.premium_discount?.position ?? "—", color: result?.premium_discount?.position === "PREMIUM" ? T.sell : T.buy },
            { label: "MAX CONFLUENCE", value: result ? `${maxScore}/6` : "—", color: result ? scoreColor(maxScore) : T.muted },
            { label: "TRADEABLE", value: result ? `${tradeableCount}/${setups.length}` : "—", color: tradeableCount > 0 ? T.buy : "#8899AA" },
            { label: "ANALYSES", value: analyses.length, color: "#64A0FF" },
            { label: "ACCURACY", value: trades.filter((t) => t.status !== "PENDING").length ? `${computeStats(trades).accuracy}%` : "—", color: T.buy },
          ].map((r, i, arr) => (
            <span key={i} style={{ display: "contents" }}>
              <div className="ribbon-item"><span className="ribbon-label">{r.label}</span><span className="ribbon-value mono" style={{ color: r.color }}>{r.value}</span></div>
              {i < arr.length - 1 && <div className="ribbon-divider" />}
            </span>
          ))}
        </div>

        <div className="tab-nav">
          <button className={`tab-btn${tab === "analysis" ? " active" : ""}`} onClick={() => setTab("analysis")}>⚡ ANALYSIS</button>
          <button className={`tab-btn${tab === "history" ? " active" : ""}`} onClick={() => setTab("history")}>
            🗄️ HISTORY {analyses.length > 0 && <span className="tab-count">{analyses.length}</span>}
          </button>
          <button className={`tab-btn${tab === "tracker" ? " active" : ""}`} onClick={() => setTab("tracker")}>
            📋 TRACKER {trades.length > 0 && <span className="tab-count">{trades.length}</span>}
          </button>
        </div>

        <div className="main">
          {tab === "analysis" && (
            <>
              <div
                className={`upload-zone${drag ? " drag-over" : ""}${pasteFlash ? " paste-flash" : ""}`}
                onClick={() => inputRef.current?.click()}
                onDrop={(e) => { e.preventDefault(); setDrag(false); addImages(e.dataTransfer.files); }}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
              >
                <input ref={inputRef} type="file" accept="image/*" multiple className="upload-hidden" onChange={(e) => addImages(e.target.files!)} />
                {images.length === 0 ? (
                  <>
                    <div className="upload-icon">📊</div>
                    <div className="upload-title">Drop Chart Screenshots Here</div>
                    <div className="upload-sub mono" style={{ marginTop: 4 }}>Upload 1–4 TradingView charts (1H · 15M · 5M · 1M)</div>
                    <div style={{ marginTop: 14, display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                      <span className="paste-hint">⌨ Ctrl + V — Paste Screenshot</span>
                      <span className="paste-hint" style={{ color: T.accent, borderColor: "rgba(240,180,41,.25)", background: "rgba(240,180,41,.06)" }}>📂 Click — Browse File</span>
                    </div>
                  </>
                ) : (
                  <div onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted }}>{images.length}/4 CHARTS LOADED</span>
                      <span className="paste-hint">⌨ Ctrl+V to add more</span>
                    </div>
                    <div className="preview-grid">
                      {images.map((img, i) => (
                        <div className="preview-item" key={i}>
                          <img src={img.url} alt={img.name} />
                          <button className="preview-remove" onClick={() => setImages((p) => p.filter((_, j) => j !== i))}>×</button>
                          <span className="preview-badge">{["1H", "15M", "5M", "1M"][i] ?? `IMG ${i + 1}`}</span>
                        </div>
                      ))}
                      {images.length < 4 && (
                        <div style={{ border: `1.5px dashed ${T.border}`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", aspectRatio: "16/9", color: T.muted, fontSize: 22 }} onClick={() => inputRef.current?.click()}>+</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10, background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px" }}>
                <span style={{ fontFamily: "monospace", fontSize: 10, color: T.muted, letterSpacing: ".1em", flexShrink: 0 }}>⚙ MODEL</span>
                <div style={{ display: "flex", gap: 4, background: T.panel, borderRadius: 6, padding: 3, flex: 1 }}>
                  {[{ id: "openai/Qwen3.6-35B", label: "Qwen 3.6", sub: "OpenAI compatible", color: T.accent }].map((m) => {
                    const active = model === m.id;
                    return (
                      <button key={m.id} onClick={() => setModel(m.id)} style={{ flex: 1, padding: "6px 10px", background: active ? `${m.color}18` : "transparent", border: `1px solid ${active ? m.color : "transparent"}`, borderRadius: 5, cursor: "pointer", transition: "all .15s", outline: "none" }}>
                        <div style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, color: active ? m.color : T.muted, letterSpacing: ".06em" }}>{m.label}</div>
                        <div style={{ fontFamily: "monospace", fontSize: 9, color: active ? m.color : T.muted, opacity: .7, marginTop: 1 }}>{m.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10, background: T.surface, border: `1px solid rgba(240,180,41,.2)`, borderRadius: 8, padding: "8px 12px" }}>
                <span style={{ fontSize: 14 }}>⬡</span>
                <span style={{ fontFamily: "monospace", fontSize: 10, color: T.accent, letterSpacing: ".06em", flex: 1 }}>
                  CONFLUENCE GATE AKTIF — setup dengan skor &lt; {CONF_GATE}/6 otomatis jadi WAIT
                </span>
                <span style={{ fontFamily: "monospace", fontSize: 9, color: T.muted }}>6 FAKTOR SMC</span>
              </div>

              <button className="btn-analyze" disabled={images.length === 0 || loading} onClick={handleAnalyze}>
                {loading ? "⏳  ANALYZING..." : "⚡  RUN SMC ANALYSIS"}
              </button>

              {loading && (
                <div className="loading-block">
                  <div className="loading-spinner" />
                  <div className="loading-text">SMC ANALYSIS IN PROGRESS</div>
                  <div className="loading-step mono">{loadStep}</div>
                </div>
              )}

              {error && (
                <div style={{ background: "rgba(255,59,92,.08)", border: `1px solid rgba(255,59,92,.3)`, borderRadius: 10, padding: 16 }}>
                  <p style={{ color: T.sell, fontFamily: "monospace", fontSize: 12 }}>⚠ ERROR: {error}</p>
                </div>
              )}

              {result && loadedAnalysisId && !loading && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "rgba(100,160,255,.06)", border: `1px solid rgba(100,160,255,.2)`, borderRadius: 8 }}>
                  <span style={{ fontSize: 14 }}>🗄️</span>
                  <span style={{ fontFamily: "monospace", fontSize: 11, color: "#64A0FF" }}>
                    {analyses.find((a) => a.id === loadedAnalysisId) ? `Loaded from history · ${new Date(analyses.find((a) => a.id === loadedAnalysisId)?.date).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })} ${new Date(analyses.find((a) => a.id === loadedAnalysisId)?.date).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}` : "Analisis aktif"}
                  </span>
                  <button onClick={() => setTab("history")} style={{ marginLeft: "auto", padding: "4px 12px", background: "rgba(100,160,255,.12)", border: "1px solid rgba(100,160,255,.3)", borderRadius: 6, color: "#64A0FF", fontFamily: "monospace", fontSize: 10, cursor: "pointer" }}>LIHAT HISTORY →</button>
                </div>
              )}

              {result && <AnalysisPanel result={result} onSaveTrade={handleSaveTrade} />}
            </>
          )}

          {tab === "history" && (
            <AnalysisHistory analyses={analyses} loadedId={loadedAnalysisId} onLoad={handleLoadAnalysis} onDelete={handleDeleteAnalysis} />
          )}

          {tab === "tracker" && (
            <TradeTracker trades={trades} onConfirm={setConfirmTarget} onDelete={handleDeleteTrade} />
          )}
        </div>

        {confirmTarget && <ConfirmModal trade={confirmTarget} onClose={() => setConfirmTarget(null)} onSave={handleConfirmResult} />}

        <div className="footer">BLACK CAT FUND v1.3 · CONFLUENCE GATE {CONF_GATE}/6 · SMC FRAMEWORK · FOR EDUCATIONAL PURPOSE ONLY · NOT FINANCIAL ADVICE</div>

        {toast && <div className="paste-toast"><span>✅</span><span>{toast}</span></div>}
      </div>
    </>
  );
}
