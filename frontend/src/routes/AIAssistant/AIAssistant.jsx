import { useState, useRef, useEffect } from "react";

// Fix #2: use env var so non-local deployments can configure the AI server
const AI_SERVER = import.meta.env.VITE_AI_SERVER ?? "http://localhost:8000";

const AUTONOMY_LABEL = { auto: "自动", need_review: "人工确认" };
const AUTONOMY_COLOR = { auto: "#28a745", need_review: "#e6a817" };

const SPINNER_CHARS = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

// Fix #10: isolated child component — only this re-renders every 120ms, not the parent
function Spinner() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 120);
    return () => clearInterval(id);
  }, []);
  return (
    <span style={{ display: "inline-block", minWidth: 12 }}>
      {SPINNER_CHARS[tick % SPINNER_CHARS.length]}
    </span>
  );
}

export default function AIAssistant() {
  const [phase, setPhase] = useState("idle"); // idle | routing | waiting | decomposing | done | error
  const [requirement, setRequirement] = useState("");
  const [threadId, setThreadId] = useState(null);
  const [events, setEvents] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answer, setAnswer] = useState("");
  const [changePlan, setChangePlan] = useState(null);
  const [reviewing, setReviewing] = useState({}); // {file: bool} for need_review items
  const [decomposeRunning, setDecomposeRunning] = useState(false);

  const logRef = useRef(null);

  function addEvent(ev) {
    setEvents((prev) => [...prev, ev]);
    setTimeout(() => logRef.current?.scrollTo({ top: 9999, behavior: "smooth" }), 50);
  }

  async function readSSEStream(resp) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n\n");
      buf = lines.pop();
      for (const line of lines) {
        const dataLine = line.replace(/^data: /, "").trim();
        if (!dataLine) continue;
        try {
          const ev = JSON.parse(dataLine);
          handleEvent(ev);
        } catch (_) { /* ignore malformed */ }
      }
    }
    // Fix #6: flush any remaining data after stream ends (handles missing trailing \n\n)
    if (buf.trim()) {
      try { handleEvent(JSON.parse(buf.replace(/^data: /, "").trim())); } catch (_) {}
    }
  }

  function handleEvent(ev) {
    addEvent(ev);
    if (ev.type === "route") {
      setPhase("routing");
    } else if (ev.type === "need-clarify") {
      setThreadId(ev.thread_id);
      setQuestions(ev.questions);
      setPhase("waiting");
    } else if (ev.type === "clarify-done") {
      setPhase("decomposing");
    } else if (ev.type === "decompose-progress") {
      setDecomposeRunning(true);
      setPhase("decomposing");
    } else if (ev.type === "decompose-done") {
      setDecomposeRunning(false);
      setChangePlan(ev.change_plan);
      const init = {};
      for (const c of ev.change_plan?.changes ?? []) {
        if (c.autonomy === "need_review") init[c.file] = false;
      }
      setReviewing(init);
      setPhase("done");
    } else if (ev.type === "error") {
      setPhase("error");
    }
  }

  // Fix #9: shared helper eliminates duplicated fetch+SSE pattern
  async function callSSE(url, body) {
    const resp = await fetch(`${AI_SERVER}${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await readSSEStream(resp);
  }

  async function handleStart() {
    if (!requirement.trim()) return;
    setPhase("routing");
    setEvents([]);
    setChangePlan(null);
    setQuestions([]);
    setThreadId(null);

    try {
      await callSSE("/ai/start", { requirement });
    } catch (e) {
      addEvent({ type: "error", message: String(e) });
      setPhase("error");
    }
  }

  async function handleAnswer() {
    if (!answer.trim() || !threadId) return;
    const sent = answer;
    setAnswer("");
    setPhase("decomposing");
    addEvent({ type: "pm-answer", content: sent });

    try {
      await callSSE("/ai/answer", { thread_id: threadId, answer: sent });
    } catch (e) {
      addEvent({ type: "error", message: String(e) });
      setPhase("error");
    }
  }

  // Fix #4: guard against vacuous truth on empty reviewing object
  function allReviewsDone() {
    const keys = Object.keys(reviewing);
    return keys.length > 0 && keys.every((k) => reviewing[k]);
  }

  return (
    <div style={{ maxWidth: 780, margin: "40px auto", padding: "0 16px", fontFamily: "monospace" }}>
      <h2 style={{ marginBottom: 4 }}>AI 需求助手</h2>
      <p style={{ color: "#666", marginBottom: 20, fontSize: 13 }}>
        输入需求，AI 自动路由 → 澄清 → 生成改动方案
      </p>

      {/* ── 输入区 ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        <input
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleStart()}
          placeholder="例如：给文章加个数据"
          disabled={phase !== "idle" && phase !== "done" && phase !== "error"}
          style={{ flex: 1, padding: "8px 12px", border: "1px solid #ccc", borderRadius: 4 }}
        />
        <button
          onClick={phase === "done" || phase === "error" ? () => { setPhase("idle"); setRequirement(""); } : handleStart}
          disabled={phase === "routing" || phase === "decomposing" || phase === "waiting"}
          style={{
            padding: "8px 16px", borderRadius: 4, border: "none", cursor: "pointer",
            background: phase === "done" || phase === "error" ? "#6c757d" : "#5cb85c",
            color: "white",
          }}
        >
          {phase === "done" || phase === "error" ? "重置" : phase === "routing" || phase === "decomposing" ? "运行中…" : "提交"}
        </button>
      </div>

      {/* ── 事件日志 ── */}
      <div
        ref={logRef}
        style={{
          background: "#1e1e1e", color: "#d4d4d4", padding: 12, borderRadius: 6,
          height: 200, overflowY: "auto", fontSize: 12, marginBottom: 16,
        }}
      >
        {events.length === 0 && !decomposeRunning && (
          <span style={{ color: "#666" }}>等待输入…</span>
        )}
        {events.map((ev, i) => (
          <div key={i} style={{ marginBottom: 4 }}>
            {ev.type === "route" && (
              <span>
                <span style={{ color: "#4ec9b0" }}>[route]</span>{" "}
                命中 skill: <span style={{ color: "#dcdcaa" }}>{ev.skill}</span>{" "}
                <span style={{ color: "#888" }}>— {ev.reason?.slice(0, 60)}</span>
              </span>
            )}
            {ev.type === "need-clarify" && (
              <span>
                <span style={{ color: "#ce9178" }}>[need-clarify]</span>{" "}
                thread={ev.thread_id} | {ev.questions?.length} 个问题
              </span>
            )}
            {ev.type === "pm-answer" && (
              <span>
                <span style={{ color: "#569cd6" }}>[pm-answer]</span>{" "}
                「{ev.content}」
              </span>
            )}
            {ev.type === "clarify-done" && (
              <span style={{ color: "#b5cea8" }}>[clarify-done] DSL 已就绪，进入 decompose…</span>
            )}
            {ev.type === "decompose-progress" && (
              <span style={{ color: "#b5cea8" }}>[decompose-progress] {ev.message}</span>
            )}
            {ev.type === "decompose-done" && (
              <span style={{ color: "#4ec9b0" }}>
                [decompose-done] {ev.change_plan?.changes?.length} 个文件改动方案已就绪
              </span>
            )}
            {ev.type === "done" && (
              <span style={{ color: "#4ec9b0" }}>[done] ✓ 流程结束</span>
            )}
            {ev.type === "error" && (
              <span style={{ color: "#f44747" }}>[error] {ev.message}</span>
            )}
          </div>
        ))}
        {decomposeRunning && (
          <div style={{ color: "#dcdcaa", marginTop: 4 }}>
            <Spinner />{" "}调用 LLM 分析改动范围，约 10–20s…
          </div>
        )}
      </div>

      {/* ── 追问区 ── */}
      {phase === "waiting" && questions.length > 0 && (
        <div style={{ border: "1px solid #e6a817", borderRadius: 6, padding: 16, marginBottom: 16 }}>
          <p style={{ fontWeight: "bold", marginBottom: 8, color: "#e6a817" }}>
            📋 AI 需要你补充以下信息：
          </p>
          <ul style={{ marginBottom: 12, paddingLeft: 20 }}>
            {questions.map((q, i) => <li key={i} style={{ marginBottom: 4 }}>{q}</li>)}
          </ul>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAnswer()}
              placeholder="输入你的回答，回车提交"
              style={{ flex: 1, padding: "8px 12px", border: "1px solid #ccc", borderRadius: 4 }}
              autoFocus
            />
            <button
              onClick={handleAnswer}
              style={{ padding: "8px 16px", background: "#e6a817", color: "white", border: "none", borderRadius: 4, cursor: "pointer" }}
            >
              回答
            </button>
          </div>
        </div>
      )}

      {/* ── 方案展示 + 人工审查面板 ── */}
      {changePlan && (
        <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 16 }}>
          <h3 style={{ marginBottom: 4 }}>改动方案</h3>
          <p style={{ color: "#666", fontSize: 12, marginBottom: 12 }}>{changePlan.summary}</p>
          {changePlan.changes?.map((c, i) => (
            <div
              key={i}
              style={{
                border: `1px solid ${c.autonomy === "need_review" ? "#e6a817" : "#ddd"}`,
                borderRadius: 4, padding: 10, marginBottom: 8,
                background: c.autonomy === "need_review" ? "#fffdf0" : "transparent",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span
                  style={{
                    background: AUTONOMY_COLOR[c.autonomy],
                    color: "white", fontSize: 11, padding: "2px 6px", borderRadius: 3,
                  }}
                >
                  {AUTONOMY_LABEL[c.autonomy]}
                </span>
                <span style={{ fontWeight: "bold", fontSize: 13 }}>{c.file}</span>
                <span style={{ color: "#999", fontSize: 11 }}>{c.action}</span>
              </div>
              <div style={{ fontSize: 12, color: "#555", marginBottom: c.review_reason ? 6 : 0 }}>
                {c.intent}
              </div>
              {c.review_reason && (
                <div style={{ fontSize: 11, color: "#e6a817", marginBottom: 6 }}>
                  ⚠ {c.review_reason}
                </div>
              )}
              {c.autonomy === "need_review" && (
                <button
                  onClick={() => setReviewing((prev) => ({ ...prev, [c.file]: true }))}
                  disabled={reviewing[c.file]}
                  style={{
                    padding: "4px 12px", fontSize: 12, borderRadius: 3, border: "none", cursor: reviewing[c.file] ? "default" : "pointer",
                    background: reviewing[c.file] ? "#28a745" : "#e6a817", color: "white",
                  }}
                >
                  {reviewing[c.file] ? "✓ 已确认" : "人工确认"}
                </button>
              )}
            </div>
          ))}
          {!allReviewsDone() && (
            <p style={{ color: "#e6a817", fontSize: 12, marginTop: 8 }}>
              请确认所有「人工确认」项后才能进入代码生成阶段
            </p>
          )}
          {allReviewsDone() && (
            <div
              style={{
                marginTop: 12, padding: 10, background: "#f0fff4",
                border: "1px solid #28a745", borderRadius: 4, fontSize: 13, color: "#28a745",
              }}
            >
              ✅ 所有改动项已审查通过，方案确认完毕。（generate_node 可接力执行）
            </div>
          )}
        </div>
      )}
    </div>
  );
}
