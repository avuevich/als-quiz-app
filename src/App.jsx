import { useState, useEffect, useCallback } from "react";
import { DOMAINS, QUESTIONS } from "./lib/questions";
import {
  registerParticipant, loadWrongIds, saveWrongIds,
  saveSession, fetchLeaderboard, fetchAllSessions,
} from "./lib/db";

const INSTRUCTOR_PIN = process.env.REACT_APP_INSTRUCTOR_PIN || "1234";

// ─── UTILS ────────────────────────────────────────────────────────────────────
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pct = (c, t) => (t > 0 ? Math.round((c / t) * 100) : 0);
const scoreColor = (p) => (p >= 75 ? "#2ecc8a" : p >= 50 ? "#f0a044" : "#e05260");
const fmt = (ts) => {
  if (!ts) return "—";
  const d = new Date(ts);
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) +
    " " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
};

// ─── SHARED STYLES ─────────────────────────────────────────────────────────
const S = {
  screen: {
    minHeight: "100vh", background: "#0d0f12", color: "#e8eaf0",
    fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    display: "flex", flexDirection: "column", alignItems: "center",
    justifyContent: "center", padding: "2rem 1.5rem",
  },
  badge: {
    display: "inline-block", fontFamily: "monospace", fontSize: 10,
    letterSpacing: "0.12em", color: "#4f8ef7",
    background: "rgba(79,142,247,0.1)", border: "1px solid rgba(79,142,247,0.25)",
    borderRadius: 6, padding: "3px 10px", marginBottom: 12,
  },
  card: {
    background: "#161920", border: "1px solid #2a3040", borderRadius: 14,
    padding: "18px 18px", display: "flex", flexDirection: "column", gap: 10,
  },
  label: { fontSize: 11, color: "#7a8299", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.06em" },
  input: {
    width: "100%", fontSize: 15, padding: "10px 12px", borderRadius: 10,
    border: "1px solid #2a3040", background: "#0d0f12", color: "#e8eaf0",
    outline: "none", fontFamily: "inherit",
  },
  btnPrimary: {
    width: "100%", padding: "13px", borderRadius: 12, border: "none",
    background: "#4f8ef7", color: "#fff", fontFamily: "inherit",
    fontSize: 14, fontWeight: 500, cursor: "pointer",
  },
  btnSecondary: {
    width: "100%", padding: "13px", borderRadius: 12,
    border: "1px solid #2a3040", background: "#161920", color: "#e8eaf0",
    fontFamily: "inherit", fontSize: 14, fontWeight: 500, cursor: "pointer",
  },
  modeBtn: {
    width: "100%", padding: "13px 15px", borderRadius: 12,
    border: "1px solid #2a3040", background: "#161920", color: "#e8eaf0",
    fontFamily: "inherit", fontSize: 14, fontWeight: 500, cursor: "pointer",
    display: "flex", alignItems: "center", gap: 12,
  },
  optionBtn: {
    width: "100%", padding: "12px 14px", borderRadius: 11,
    border: "1px solid #2a3040", background: "#161920", color: "#e8eaf0",
    fontFamily: "inherit", fontSize: 13, lineHeight: 1.4, textAlign: "left",
    cursor: "pointer", display: "flex", alignItems: "flex-start", gap: 11,
  },
  sectionLabel: {
    fontSize: 11, fontFamily: "monospace", letterSpacing: "0.07em",
    textTransform: "uppercase", color: "#7a8299", marginBottom: 10,
  },
};

// ─── DOMAIN CHIP ──────────────────────────────────────────────────────────────
function DomainChip({ domain, selected, count, onToggle }) {
  return (
    <button
      onClick={() => onToggle(domain)}
      style={{
        padding: "5px 11px", borderRadius: 999, border: "1px solid",
        borderColor: selected ? "rgba(79,142,247,0.4)" : "#2a3040",
        background: selected ? "rgba(79,142,247,0.12)" : "#161920",
        color: selected ? "#4f8ef7" : "#7a8299",
        fontSize: 11, fontFamily: "monospace", cursor: "pointer",
        display: "flex", alignItems: "center", gap: 5,
        transition: "all 0.15s", userSelect: "none",
      }}
    >
      {domain}
      <span style={{ opacity: 0.6, fontSize: 10 }}>{count}</span>
    </button>
  );
}

// ─── APP ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [view, setView]           = useState("landing");
  const [userName, setUserName]   = useState("");
  const [nameInput, setNameInput] = useState("");
  const [pinInput, setPinInput]   = useState("");
  const [pinError, setPinError]   = useState(false);
  const [saving, setSaving]       = useState(false);
  const [saveError, setSaveError] = useState(null);

  const [selectedDomains, setSelectedDomains] = useState(new Set(DOMAINS));
  const [wrongIds, setWrongIds]   = useState(new Set());

  // Quiz state
  const [questions, setQuestions] = useState([]);
  const [qIdx, setQIdx]           = useState(0);
  const [answered, setAnswered]   = useState(false);
  const [chosen, setChosen]       = useState(null);
  const [scores, setScores]       = useState({ correct: 0, wrong: 0, skip: 0 });
  const [sessionWrong, setSessionWrong] = useState([]);
  const [domainStats, setDomainStats]   = useState({});

  // Instructor
  const [leaderboard, setLeaderboard]   = useState([]);
  const [lbLoading, setLbLoading]       = useState(false);
  const [lbError, setLbError]           = useState(null);

  // ── Helpers ────────────────────────────────────────────────────────────
  const countForDomain = (d) => QUESTIONS.filter((q) => q.tags.includes(d)).length;

  const poolFor = useCallback((mode) =>
    QUESTIONS.filter((q, i) => {
      const domainOk = q.tags.some((t) => selectedDomains.has(t));
      if (mode === "wrong") return wrongIds.has(i) && domainOk;
      return domainOk;
    }),
    [selectedDomains, wrongIds]
  );

  const allPool   = poolFor("all");
  const wrongPool = poolFor("wrong");

  // ── Name submit ────────────────────────────────────────────────────────
  async function handleNameSubmit() {
    const n = nameInput.trim();
    if (!n) return;
    setSaving(true);
    setSaveError(null);
    const { error } = await registerParticipant(n);
    if (error) { setSaveError("Could not connect to database. Check Supabase config."); setSaving(false); return; }
    const ids = await loadWrongIds(n);
    setWrongIds(new Set(ids));
    setUserName(n);
    setSaving(false);
    setView("home");
  }

  // ── Instructor ─────────────────────────────────────────────────────────
  async function handleInstructorPin() {
    if (pinInput === INSTRUCTOR_PIN) {
      setPinError(false);
      setView("instructor");
      loadLb();
    } else {
      setPinError(true);
    }
  }

  async function loadLb() {
    setLbLoading(true);
    setLbError(null);
    try {
      const data = await fetchLeaderboard();
      setLeaderboard(data);
    } catch (e) {
      setLbError("Failed to load leaderboard. Check Supabase connection.");
    }
    setLbLoading(false);
  }

  // ── Domain toggle ──────────────────────────────────────────────────────
  function toggleDomain(d) {
    setSelectedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d); else next.add(d);
      return next;
    });
  }
  function toggleAllDomains() {
    setSelectedDomains((prev) =>
      prev.size === DOMAINS.length ? new Set() : new Set(DOMAINS)
    );
  }

  // ── Quiz ───────────────────────────────────────────────────────────────
  function startQuiz(mode) {
    let pool = poolFor(mode);
    if (!pool.length) return;
    pool = shuffle(pool);
    if (mode === "quick") pool = pool.slice(0, 20);
    setQuestions(pool);
    setQIdx(0);
    setAnswered(false);
    setChosen(null);
    setScores({ correct: 0, wrong: 0, skip: 0 });
    setSessionWrong([]);
    setDomainStats({});
    setView("quiz");
  }

  function selectAnswer(i) {
    if (answered) return;
    setAnswered(true);
    setChosen(i);
    const q = questions[qIdx];
    const origIdx = QUESTIONS.indexOf(q);
    const correct = i === q.ans;

    setScores((prev) => ({ ...prev, correct: prev.correct + (correct ? 1 : 0), wrong: prev.wrong + (correct ? 0 : 1) }));
    setWrongIds((prev) => { const n = new Set(prev); correct ? n.delete(origIdx) : n.add(origIdx); return n; });
    if (!correct) setSessionWrong((prev) => [...prev, q]);
    setDomainStats((prev) => {
      const next = { ...prev };
      q.tags.forEach((t) => {
        const s = next[t] ? { ...next[t] } : { correct: 0, total: 0 };
        s.total++;
        if (correct) s.correct++;
        next[t] = s;
      });
      return next;
    });
  }

  function skipQuestion() {
    if (answered) return;
    const q = questions[qIdx];
    const origIdx = QUESTIONS.indexOf(q);
    setAnswered(true);
    setChosen(-1);
    setScores((prev) => ({ ...prev, skip: prev.skip + 1 }));
    setWrongIds((prev) => { const n = new Set(prev); n.add(origIdx); return n; });
    setSessionWrong((prev) => [...prev, q]);
    setDomainStats((prev) => {
      const next = { ...prev };
      q.tags.forEach((t) => {
        const s = next[t] ? { ...next[t] } : { correct: 0, total: 0 };
        s.total++;
        next[t] = s;
      });
      return next;
    });
  }

  async function nextQuestion() {
    if (qIdx + 1 >= questions.length) {
      await finishQuiz();
    } else {
      setQIdx((p) => p + 1);
      setAnswered(false);
      setChosen(null);
    }
  }

  async function finishQuiz() {
    const total = questions.length;
    const scorePct = pct(scores.correct, total);
    // Save to Supabase
    await saveWrongIds(userName, wrongIds);
    await saveSession({
      name: userName,
      scorePct,
      correct: scores.correct,
      wrong: scores.wrong,
      skipped: scores.skip,
      total,
      mode: "quiz",
      domainStats,
    });
    setView("results");
  }

  // ── LANDING ───────────────────────────────────────────────────────────
  if (view === "landing") return (
    <div style={S.screen}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={S.badge}>Salesforce Certified</div>
        <div style={{ fontSize: "clamp(28px,8vw,40px)", fontWeight: 300, letterSpacing: "-0.02em", lineHeight: 1.15 }}>
          Agentforce<br /><span style={{ color: "#4f8ef7", fontWeight: 500 }}>Life Sciences</span>
        </div>
        <div style={{ marginTop: 6, fontSize: 12, color: "#7a8299", fontFamily: "monospace" }}>ALS-Con-201 · Team Practice Quiz</div>
      </div>

      <div style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={S.card}>
          <div style={S.label}>Enter your name to begin</div>
          <input style={S.input} value={nameInput} placeholder="e.g. Ana Vasquez"
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleNameSubmit()} autoFocus />
          {saveError && <div style={{ fontSize: 11, color: "#e05260" }}>{saveError}</div>}
          <button style={{ ...S.btnPrimary, opacity: !nameInput.trim() || saving ? 0.5 : 1 }}
            onClick={handleNameSubmit} disabled={!nameInput.trim() || saving}>
            {saving ? "Connecting…" : "Start →"}
          </button>
        </div>

        <div style={S.card}>
          <div style={S.label}>Instructor access</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input style={{ ...S.input, flex: 1, borderColor: pinError ? "#e05260" : undefined }}
              value={pinInput} type="password" placeholder="PIN"
              onChange={(e) => { setPinInput(e.target.value); setPinError(false); }}
              onKeyDown={(e) => e.key === "Enter" && handleInstructorPin()} />
            <button style={{ ...S.btnSecondary, flex: "none", padding: "10px 16px", width: "auto" }}
              onClick={handleInstructorPin}>Open</button>
          </div>
          {pinError && <div style={{ fontSize: 11, color: "#e05260" }}>Incorrect PIN</div>}
        </div>
      </div>
    </div>
  );

  // ── HOME ──────────────────────────────────────────────────────────────
  if (view === "home") return (
    <div style={{ ...S.screen, justifyContent: "flex-start", overflowY: "auto", padding: "2rem 1.5rem 3rem" }}>
      <div style={{ textAlign: "center", marginBottom: 24 }}>
        <div style={S.badge}>ALS-Con-201</div>
        <div style={{ fontSize: 22, fontWeight: 300 }}>
          Welcome, <span style={{ color: "#4f8ef7", fontWeight: 500 }}>{userName}</span>
        </div>
        <div style={{ fontSize: 12, color: "#7a8299", marginTop: 4, fontFamily: "monospace" }}>
          {wrongIds.size} questions in your missed list
        </div>
      </div>

      <div style={{ width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 9, marginBottom: 24 }}>
        {[
          { mode: "all",   icon: "🎯", label: "Full exam simulation",  sub: "All questions from selected domains", count: allPool.length },
          { mode: "wrong", icon: "🔁", label: "Missed questions only", sub: "Questions you got wrong or skipped",   count: wrongPool.length },
          { mode: "quick", icon: "⚡", label: "Quick 20-question drill",sub: "Random sample from selected domains", count: Math.min(20, allPool.length) },
        ].map(({ mode, icon, label, sub, count }) => (
          <button key={mode} onClick={() => startQuiz(mode)} disabled={count === 0}
            style={{
              ...S.modeBtn,
              ...(mode === "all"   ? { background: "#4f8ef7", borderColor: "#4f8ef7", color: "#fff" } : {}),
              ...(mode === "wrong" ? { background: "rgba(124,92,191,0.15)", borderColor: "rgba(124,92,191,0.35)" } : {}),
              opacity: count === 0 ? 0.4 : 1,
            }}>
            <span style={{ fontSize: 18 }}>{icon}</span>
            <span style={{ flex: 1, textAlign: "left" }}>
              <span style={{ display: "block", fontWeight: 500 }}>{label}</span>
              <span style={{ display: "block", fontSize: 11, opacity: 0.65, marginTop: 1 }}>{sub}</span>
            </span>
            <span style={{ fontFamily: "monospace", fontSize: 12, opacity: 0.7 }}>{count} q</span>
          </button>
        ))}
      </div>

      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={S.label}>Filter by domain</div>
          <button onClick={toggleAllDomains} style={{ fontSize: 11, color: "#4f8ef7", background: "none", border: "none", cursor: "pointer", fontFamily: "monospace" }}>
            {selectedDomains.size === DOMAINS.length ? "Deselect all" : "Select all"}
          </button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {DOMAINS.map((d) => (
            <DomainChip key={d} domain={d} selected={selectedDomains.has(d)} count={countForDomain(d)} onToggle={toggleDomain} />
          ))}
        </div>
        <div style={{ marginTop: 10, fontSize: 11, color: "#555", fontFamily: "monospace" }}>
          <span style={{ color: "#f0a044" }}>{allPool.length}</span> questions match ·{" "}
          <span style={{ color: "#f0a044" }}>{QUESTIONS.filter((q) => q.tags.length > 1 && q.tags.some((t) => selectedDomains.has(t))).length}</span> span multiple domains
        </div>
      </div>
    </div>
  );

  // ── QUIZ ──────────────────────────────────────────────────────────────
  if (view === "quiz") {
    if (!questions.length) { setView("home"); return null; }
    const q = questions[qIdx];
    const letters = ["A", "B", "C"];

    return (
      <div style={{ position: "fixed", inset: 0, background: "#0d0f12", display: "flex", flexDirection: "column", color: "#e8eaf0", fontFamily: "inherit" }}>
        {/* Header */}
        <div style={{ padding: "12px 16px 10px", display: "flex", alignItems: "center", gap: 10, borderBottom: "1px solid #1e2330", flexShrink: 0 }}>
          <button onClick={() => setView("home")} style={{ background: "none", border: "none", color: "#7a8299", fontSize: 20, cursor: "pointer", padding: 4 }}>←</button>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#7a8299", fontFamily: "monospace", marginBottom: 5 }}>
              <span>{qIdx + 1} / {questions.length}</span>
              <span style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.tags[0]}</span>
            </div>
            <div style={{ height: 3, background: "#1e2330", borderRadius: 999, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${(qIdx / questions.length) * 100}%`, background: "linear-gradient(90deg,#4f8ef7,#7c5cbf)", transition: "width 0.3s" }} />
            </div>
          </div>
          <div style={{ fontFamily: "monospace", fontSize: 11, padding: "3px 9px", borderRadius: 999, border: "1px solid #1e2330", background: "#161920", color: "#7a8299", whiteSpace: "nowrap" }}>
            ✓{scores.correct} ✗{scores.wrong}
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "18px 16px 8px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 12 }}>
            {q.tags.map((t, i) => (
              <span key={t} style={{ fontSize: 10, fontFamily: "monospace", padding: "2px 7px", borderRadius: 5, border: "1px solid", textTransform: "uppercase", borderColor: i === 0 ? "rgba(79,142,247,0.3)" : "rgba(124,92,191,0.3)", background: i === 0 ? "rgba(79,142,247,0.09)" : "rgba(124,92,191,0.09)", color: i === 0 ? "#4f8ef7" : "#9b7fd4" }}>{t}</span>
            ))}
          </div>
          <div style={{ fontSize: 16, fontWeight: 300, lineHeight: 1.55, marginBottom: 20, letterSpacing: "-0.01em" }}>{q.q}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: 14 }}>
            {q.opts.map((opt, i) => {
              let extra = {};
              if (answered) {
                if (i === q.ans) extra = { background: "rgba(46,204,138,0.11)", borderColor: "#2ecc8a" };
                else if (i === chosen && chosen !== q.ans) extra = { background: "rgba(224,82,96,0.11)", borderColor: "#e05260" };
                else extra = { background: "rgba(46,204,138,0.04)", borderColor: "rgba(46,204,138,0.28)" };
              }
              return (
                <button key={i} disabled={answered} onClick={() => selectAnswer(i)}
                  style={{ ...S.optionBtn, ...extra, cursor: answered ? "default" : "pointer" }}>
                  <span style={{ fontFamily: "monospace", fontSize: 11, color: answered && i === q.ans ? "#2ecc8a" : answered && i === chosen ? "#e05260" : "#7a8299", flexShrink: 0, marginTop: 1, width: 14 }}>{letters[i]}</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
          {answered && (
            <div style={{ background: "#1e2330", borderLeft: "3px solid #4f8ef7", borderRadius: "0 8px 8px 0", padding: "12px 14px", fontSize: 12, lineHeight: 1.65, color: "#7a8299", marginBottom: 14 }}>
              {q.exp}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: "10px 16px 18px", display: "flex", gap: 9, borderTop: "1px solid #1e2330", flexShrink: 0 }}>
          {!answered && <button onClick={skipQuestion} style={{ ...S.btnSecondary, flex: "none", padding: "13px 16px", width: "auto", background: "rgba(240,160,68,0.1)", borderColor: "rgba(240,160,68,0.3)", color: "#f0a044" }}>Skip</button>}
          {answered && <button onClick={nextQuestion} style={{ ...S.btnPrimary, flex: 1 }}>{qIdx + 1 >= questions.length ? "See results →" : "Next →"}</button>}
        </div>
      </div>
    );
  }

  // ── RESULTS ───────────────────────────────────────────────────────────
  if (view === "results") {
    const total = questions.length;
    const p = pct(scores.correct, total);
    const color = scoreColor(p);
    const circumference = 345;
    const offset = circumference - (circumference * p) / 100;
    const uniqueMissed = [...new Set(sessionWrong)];
    const domainRows = Object.entries(domainStats).sort((a, b) => pct(a[1].correct, a[1].total) - pct(b[1].correct, b[1].total));

    return (
      <div style={{ ...S.screen, justifyContent: "flex-start", overflowY: "auto" }}>
        <div style={{ maxWidth: 440, margin: "0 auto", padding: "2rem 1.5rem 3rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: "monospace", fontSize: 10, letterSpacing: "0.1em", color: "#7a8299", textTransform: "uppercase", marginBottom: 8 }}>Session complete</div>

          <div style={{ position: "relative", width: 130, height: 130, margin: "0 0 1.5rem" }}>
            <svg width="130" height="130" viewBox="0 0 130 130" style={{ transform: "rotate(-90deg)" }}>
              <circle fill="none" stroke="#1e2330" strokeWidth="10" cx="65" cy="65" r="55" />
              <circle fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" cx="65" cy="65" r="55"
                strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 1s ease" }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <div style={{ fontFamily: "monospace", fontSize: 26, fontWeight: 500 }}>{p}%</div>
              <div style={{ fontSize: 11, color: "#7a8299" }}>correct</div>
            </div>
          </div>

          <div style={{ fontSize: 20, fontWeight: 300, marginBottom: 5 }}>{p >= 80 ? "Excellent work! 🎯" : p >= 65 ? "Good progress 📈" : "Keep studying 💪"}</div>
          <div style={{ fontSize: 13, color: "#7a8299", marginBottom: 20, textAlign: "center" }}>Score saved to leaderboard.</div>

          <div style={{ display: "flex", gap: 9, width: "100%", marginBottom: 20 }}>
            {[["Correct", scores.correct, "#2ecc8a"], ["Wrong", scores.wrong, "#e05260"], ["Skipped", scores.skip, "#f0a044"]].map(([label, val, col]) => (
              <div key={label} style={{ flex: 1, background: "#161920", border: "1px solid #2a3040", borderRadius: 12, padding: "12px 8px", textAlign: "center" }}>
                <div style={{ fontFamily: "monospace", fontSize: 20, fontWeight: 500, color: col }}>{val}</div>
                <div style={{ fontSize: 10, color: "#7a8299", textTransform: "uppercase", letterSpacing: "0.06em", marginTop: 3 }}>{label}</div>
              </div>
            ))}
          </div>

          {domainRows.length > 0 && (
            <div style={{ width: "100%", marginBottom: 20 }}>
              <div style={S.sectionLabel}>Score by domain</div>
              {domainRows.map(([name, stat]) => {
                const dp = pct(stat.correct, stat.total);
                return (
                  <div key={name} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <div style={{ fontSize: 11, color: "#e8eaf0", width: 130, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
                    <div style={{ flex: 1, height: 5, background: "#1e2330", borderRadius: 999, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: dp + "%", background: scoreColor(dp), borderRadius: 999, transition: "width 0.8s" }} />
                    </div>
                    <div style={{ fontFamily: "monospace", fontSize: 11, color: "#7a8299", width: 32, textAlign: "right", flexShrink: 0 }}>{dp}%</div>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 9, marginBottom: 24 }}>
            <button style={{ ...S.btnPrimary, opacity: wrongIds.size === 0 ? 0.4 : 1 }} disabled={wrongIds.size === 0} onClick={() => startQuiz("wrong")}>Review missed questions ({wrongIds.size})</button>
            <button style={S.btnSecondary} onClick={() => startQuiz("all")}>New full session</button>
            <button style={S.btnSecondary} onClick={() => setView("home")}>Back to home</button>
          </div>

          {uniqueMissed.length > 0 && (
            <div style={{ width: "100%" }}>
              <div style={S.sectionLabel}>Missed this session ({uniqueMissed.length})</div>
              {uniqueMissed.map((q, i) => (
                <div key={i} style={{ background: "#161920", border: "1px solid #2a3040", borderRadius: 10, padding: "11px 13px", marginBottom: 7 }}>
                  <div style={{ fontSize: 12, color: "#e8eaf0", lineHeight: 1.4, marginBottom: 4 }}>{q.q}</div>
                  <div style={{ fontSize: 11, color: "#2ecc8a", fontFamily: "monospace" }}>✓ {["A", "B", "C"][q.ans]}: {q.opts[q.ans]}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── INSTRUCTOR ────────────────────────────────────────────────────────
  if (view === "instructor") {
    const sorted = [...leaderboard].sort((a, b) => (b.best_score || 0) - (a.best_score || 0));

    // Most-missed across all participants
    const missedCount = {};
    leaderboard.forEach((entry) => {
      (entry.wrong_ids || []).forEach((idx) => { missedCount[idx] = (missedCount[idx] || 0) + 1; });
    });
    const topMissed = Object.entries(missedCount)
      .sort((a, b) => b[1] - a[1]).slice(0, 15)
      .map(([idx, count]) => ({ q: QUESTIONS[parseInt(idx)], count }))
      .filter((x) => x.q);

    // Domain weakness across all
    const domainAgg = {};
    leaderboard.forEach((entry) => {
      Object.entries(entry.domain_stats || {}).forEach(([domain, stat]) => {
        if (!domainAgg[domain]) domainAgg[domain] = { correct: 0, total: 0 };
        domainAgg[domain].correct += stat.correct || 0;
        domainAgg[domain].total   += stat.total   || 0;
      });
    });
    const domainWeakness = Object.entries(domainAgg)
      .map(([d, s]) => ({ domain: d, pct: pct(s.correct, s.total), total: s.total }))
      .sort((a, b) => a.pct - b.pct);

    return (
      <div style={{ ...S.screen, justifyContent: "flex-start", overflowY: "auto" }}>
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "1.5rem 1.5rem 3rem", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={S.badge}>Instructor view</div>
              <div style={{ fontSize: 22, fontWeight: 300, marginTop: 4 }}>Team dashboard</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={loadLb} style={{ ...S.btnSecondary, padding: "8px 14px", fontSize: 12, width: "auto" }}>
                {lbLoading ? "Loading…" : "↻ Refresh"}
              </button>
              <button onClick={() => setView("landing")} style={{ ...S.btnSecondary, padding: "8px 14px", fontSize: 12, width: "auto" }}>← Exit</button>
            </div>
          </div>

          {lbError && <div style={{ color: "#e05260", fontSize: 13, marginBottom: 16 }}>{lbError}</div>}

          {/* Summary stats */}
          <div style={{ display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap" }}>
            {[
              ["Participants", leaderboard.length, "#4f8ef7"],
              ["Avg score", leaderboard.length ? Math.round(leaderboard.reduce((s, e) => s + (e.last_score || 0), 0) / leaderboard.length) + "%" : "—", "#2ecc8a"],
              ["≥75% passing", leaderboard.filter((e) => (e.best_score || 0) >= 75).length, "#2ecc8a"],
              ["<50% needs work", leaderboard.filter((e) => (e.last_score || 0) < 50).length, "#e05260"],
            ].map(([label, val, col]) => (
              <div key={label} style={{ flex: 1, minWidth: 90, background: "#161920", border: "1px solid #2a3040", borderRadius: 12, padding: "14px 12px", textAlign: "center" }}>
                <div style={{ fontFamily: "monospace", fontSize: 20, fontWeight: 500, color: col }}>{val}</div>
                <div style={{ fontSize: 10, color: "#7a8299", textTransform: "uppercase", letterSpacing: "0.06em", marginTop: 3 }}>{label}</div>
              </div>
            ))}
          </div>

          {/* Participant table */}
          <div style={{ marginBottom: 28 }}>
            <div style={S.sectionLabel}>Participant scores</div>
            {sorted.length === 0 ? (
              <div style={{ color: "#7a8299", fontSize: 13, padding: "20px 0" }}>No data yet. Participants need to complete at least one session.</div>
            ) : (
              <div style={{ background: "#161920", border: "1px solid #2a3040", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 70px 70px 70px 130px", padding: "8px 14px", borderBottom: "1px solid #2a3040" }}>
                  {["Name", "Last", "Best", "Sessions", "Last activity"].map((h) => (
                    <div key={h} style={{ fontSize: 10, fontFamily: "monospace", color: "#555", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</div>
                  ))}
                </div>
                {sorted.map((entry, i) => (
                  <div key={entry.name} style={{ display: "grid", gridTemplateColumns: "1fr 70px 70px 70px 130px", padding: "10px 14px", borderBottom: i < sorted.length - 1 ? "1px solid #1a1e28" : "none", alignItems: "center" }}>
                    <div style={{ fontSize: 13, color: "#e8eaf0" }}>{entry.name}</div>
                    <div style={{ fontFamily: "monospace", fontSize: 14, color: scoreColor(entry.last_score || 0), fontWeight: 500 }}>{entry.last_score ?? "—"}%</div>
                    <div style={{ fontFamily: "monospace", fontSize: 14, color: scoreColor(entry.best_score || 0) }}>{entry.best_score ?? "—"}%</div>
                    <div style={{ fontFamily: "monospace", fontSize: 13, color: "#7a8299" }}>{entry.session_count || 0}</div>
                    <div style={{ fontSize: 11, color: "#555", fontFamily: "monospace" }}>{fmt(entry.last_date)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Domain weakness */}
          {domainWeakness.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={S.sectionLabel}>Domain difficulty — team average (weakest first)</div>
              <div style={{ background: "#161920", border: "1px solid #2a3040", borderRadius: 12, padding: "14px 16px" }}>
                {domainWeakness.map(({ domain, pct: dp, total }) => (
                  <div key={domain} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <div style={{ fontSize: 12, color: "#e8eaf0", width: 180, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{domain}</div>
                    <div style={{ flex: 1, height: 6, background: "#1e2330", borderRadius: 999, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: dp + "%", background: scoreColor(dp), borderRadius: 999, transition: "width 0.8s" }} />
                    </div>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: scoreColor(dp), width: 36, textAlign: "right", flexShrink: 0 }}>{dp}%</div>
                    <div style={{ fontSize: 10, color: "#555", width: 46, textAlign: "right", flexShrink: 0 }}>{total} ans</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Most-missed questions */}
          {topMissed.length > 0 && (
            <div>
              <div style={S.sectionLabel}>Most-missed questions — clarify in your next webinar</div>
              {topMissed.map(({ q, count }, i) => (
                <div key={i} style={{ background: "#161920", border: "1px solid #2a3040", borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 6 }}>
                    <div style={{ fontSize: 12, color: "#e8eaf0", lineHeight: 1.45, flex: 1 }}>{q.q}</div>
                    <div style={{ fontFamily: "monospace", fontSize: 13, color: "#e05260", flexShrink: 0 }}>{count} ✗</div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6 }}>
                    {q.tags.map((t) => (
                      <span key={t} style={{ fontSize: 10, fontFamily: "monospace", padding: "1px 6px", borderRadius: 4, border: "1px solid rgba(79,142,247,0.25)", color: "#4f8ef7", background: "rgba(79,142,247,0.08)" }}>{t}</span>
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: "#2ecc8a", fontFamily: "monospace" }}>✓ {["A", "B", "C"][q.ans]}: {q.opts[q.ans]}</div>
                </div>
              ))}
            </div>
          )}

          {leaderboard.length === 0 && !lbLoading && (
            <div style={{ textAlign: "center", padding: "3rem 0", color: "#555", fontSize: 14 }}>
              No quiz data yet. Ask participants to complete their first session.
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
