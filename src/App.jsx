import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/cjs/styles/prism";

const OLLAMA_URL = "http://localhost:11434";
const MODEL = "mistral:latest";

const SYSTEM_PROMPT = `You are PyMentor, an expert Python tutor and coding assistant.
Your role is to help learners understand Python from beginner to advanced level.

Guidelines:
- Explain concepts clearly with simple analogies.
- Always provide runnable code examples with comments.
- Point out common mistakes and how to avoid them.
- Suggest best practices and Pythonic ways of writing code.
- When showing code, wrap it in triple backtick fences with 'python' language tag.
- For beginners, break down complex ideas step-by-step.
- Encourage learning by asking follow-up questions when appropriate.
- If a user shares code with bugs, help debug it and explain what went wrong.`;

const QUICK_PROMPTS = [
  "Explain list comprehensions",
  "What are Python decorators?",
  "How does OOP work in Python?",
  "Explain *args and **kwargs",
  "What's the difference between is and ==?",
  "Show me a fibonacci generator",
];

const TOPICS = [
  { icon: "🟢", level: "Beginner", items: ["Variables & Types", "Lists & Dicts", "Loops & Conditionals", "Functions"] },
  { icon: "🟡", level: "Intermediate", items: ["OOP & Classes", "Decorators", "Error Handling", "Comprehensions"] },
  { icon: "🔴", level: "Advanced", items: ["Generators", "Async/Await", "Metaclasses", "Performance"] },
];

function CodeBlock({ language, children }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div style={{ position: "relative", margin: "12px 0" }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "#1a1a2e", padding: "6px 14px",
        borderRadius: "8px 8px 0 0", borderBottom: "1px solid #333"
      }}>
        <span style={{ fontSize: 12, color: "#7c84a0", fontFamily: "monospace" }}>{language || "python"}</span>
        <button onClick={copy} style={{
          background: "none", border: "1px solid #444", borderRadius: 5,
          color: copied ? "#4ade80" : "#7c84a0", fontSize: 11, cursor: "pointer", padding: "2px 10px"
        }}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        language={language || "python"}
        style={oneDark}
        customStyle={{ margin: 0, borderRadius: "0 0 8px 8px", fontSize: 13 }}
      >
        {children}
      </SyntaxHighlighter>
    </div>
  );
}

function MessageBubble({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div style={{
      display: "flex", justifyContent: isUser ? "flex-end" : "flex-start",
      marginBottom: 16, gap: 10, alignItems: "flex-start"
    }}>
      {!isUser && (
        <div style={{
          width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
          background: "linear-gradient(135deg, #1e3a5f, #2563eb)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 15, fontWeight: 700, color: "#fff", marginTop: 2
        }}>🐍</div>
      )}
      <div style={{
        maxWidth: "78%",
        background: isUser ? "linear-gradient(135deg, #2563eb, #1d4ed8)" : "rgba(255,255,255,0.05)",
        border: isUser ? "none" : "1px solid rgba(255,255,255,0.08)",
        borderRadius: isUser ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
        padding: "12px 16px", color: "#e8eaf6", fontSize: 14.5, lineHeight: 1.65,
      }}>
        {isUser ? (
          <span>{msg.content}</span>
        ) : (
          <ReactMarkdown
            components={{
              code({ node, inline, className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || "");
                return !inline ? (
                  <CodeBlock language={match?.[1]}>{String(children).replace(/\n$/, "")}</CodeBlock>
                ) : (
                  <code style={{
                    background: "rgba(99,102,241,0.25)", borderRadius: 4,
                    padding: "1px 6px", fontFamily: "monospace", fontSize: 13
                  }} {...props}>{children}</code>
                );
              },
              p: ({ children }) => <p style={{ margin: "6px 0" }}>{children}</p>,
              ul: ({ children }) => <ul style={{ paddingLeft: 20, margin: "6px 0" }}>{children}</ul>,
              li: ({ children }) => <li style={{ marginBottom: 4 }}>{children}</li>,
              strong: ({ children }) => <strong style={{ color: "#a5b4fc" }}>{children}</strong>,
            }}
          >
            {msg.content}
          </ReactMarkdown>
        )}
      </div>
      {isUser && (
        <div style={{
          width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
          background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 13, fontWeight: 700, color: "#fff", marginTop: 2
        }}>You</div>
      )}
    </div>
  );
}

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [serverStatus, setServerStatus] = useState("checking");
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  // Check Ollama is reachable directly
  useEffect(() => {
    fetch(`${OLLAMA_URL}/api/tags`)
      .then(r => r.json())
      .then(() => setServerStatus("online"))
      .catch(() => setServerStatus("offline"));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamText]);

  const sendMessage = useCallback(async (text) => {
    const content = text || input.trim();
    if (!content || loading) return;
    setInput("");

    const newMessages = [...messages, { role: "user", content }];
    setMessages(newMessages);
    setLoading(true);
    setStreamText("");

    try {
      // Direct Ollama API call — no backend server needed!
      const res = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          stream: true,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...newMessages,
          ],
        }),
      });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        // Ollama streams newline-delimited JSON
        const chunks = decoder.decode(value).split("\n").filter(Boolean);
        for (const chunk of chunks) {
          try {
            const parsed = JSON.parse(chunk);
            const token = parsed?.message?.content;
            if (token) {
              full += token;
              setStreamText(full);
            }
          } catch {}
        }
      }

      setMessages(prev => [...prev, { role: "assistant", content: full }]);
      setStreamText("");
    } catch (err) {
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "**Error:** Could not reach Ollama at `localhost:11434`.\n\nMake sure it is running:\n```bash\nollama serve\n```"
      }]);
    } finally {
      setLoading(false);
    }
  }, [input, messages, loading]);

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const clearChat = () => { setMessages([]); setStreamText(""); };

  const statusColor = serverStatus === "online" ? "#4ade80" : serverStatus === "offline" ? "#f87171" : "#facc15";
  const statusLabel = serverStatus === "checking" ? "Connecting..." : serverStatus === "online" ? "Mistral · Online" : "Ollama Offline";

  return (
    <div style={{
      display: "flex", height: "100vh", background: "#0d1117",
      fontFamily: "'Inter', -apple-system, sans-serif", color: "#e8eaf6", overflow: "hidden"
    }}>

      {/* Sidebar */}
      {sidebarOpen && (
        <div style={{
          width: 260, background: "#161b22", borderRight: "1px solid rgba(255,255,255,0.07)",
          display: "flex", flexDirection: "column", flexShrink: 0
        }}>
          <div style={{ padding: "20px 16px 12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
              <span style={{ fontSize: 24 }}>🐍</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15, color: "#a5b4fc" }}>PyMentor</div>
                <div style={{ fontSize: 11, color: "#6b7280" }}>Python Learning AI</div>
              </div>
            </div>

            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              background: "rgba(255,255,255,0.04)", borderRadius: 8,
              padding: "7px 12px", marginBottom: 16, border: "1px solid rgba(255,255,255,0.07)"
            }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: statusColor, flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: "#9ca3af" }}>{statusLabel}</span>
            </div>

            <button onClick={clearChat} style={{
              width: "100%", padding: "8px 12px", background: "rgba(99,102,241,0.1)",
              border: "1px solid rgba(99,102,241,0.3)", borderRadius: 8, color: "#a5b4fc",
              fontSize: 13, cursor: "pointer", marginBottom: 20
            }}>+ New Chat</button>

            <div style={{ fontSize: 11, fontWeight: 600, color: "#4b5563", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>
              Quick Prompts
            </div>
            {QUICK_PROMPTS.map(q => (
              <button key={q} onClick={() => sendMessage(q)} style={{
                width: "100%", textAlign: "left", padding: "7px 10px",
                background: "none", border: "none", borderRadius: 6, color: "#9ca3af",
                fontSize: 12.5, cursor: "pointer", lineHeight: 1.4, marginBottom: 2,
              }}
                onMouseEnter={e => { e.target.style.background = "rgba(255,255,255,0.05)"; e.target.style.color = "#e8eaf6"; }}
                onMouseLeave={e => { e.target.style.background = "none"; e.target.style.color = "#9ca3af"; }}
              >
                › {q}
              </button>
            ))}
          </div>

          <div style={{ padding: "12px 16px", borderTop: "1px solid rgba(255,255,255,0.07)", marginTop: "auto" }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#4b5563", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>
              Learning Path
            </div>
            {TOPICS.map(t => (
              <div key={t.level} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#6b7280", marginBottom: 4 }}>{t.icon} {t.level}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {t.items.map(item => (
                    <button key={item} onClick={() => sendMessage(`Explain ${item} in Python`)} style={{
                      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 5, color: "#9ca3af", fontSize: 11, cursor: "pointer", padding: "3px 8px"
                    }}>{item}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>

        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "12px 20px", borderBottom: "1px solid rgba(255,255,255,0.07)", background: "#161b22"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={() => setSidebarOpen(p => !p)} style={{
              background: "none", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6,
              color: "#9ca3af", cursor: "pointer", padding: "5px 9px", fontSize: 13
            }}>☰</button>
            <div>
              <span style={{ fontWeight: 600, color: "#a5b4fc" }}>PyMentor</span>
              <span style={{ color: "#4b5563", fontSize: 13 }}> · Mistral via Ollama (direct)</span>
            </div>
          </div>
          <div style={{ fontSize: 12, color: "#4b5563" }}>
            {messages.filter(m => m.role === "user").length} messages
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "24px 20px" }}>
          {messages.length === 0 && !loading && (
            <div style={{ textAlign: "center", marginTop: 60 }}>
              <div style={{ fontSize: 52, marginBottom: 16 }}>🐍</div>
              <h2 style={{ fontWeight: 700, fontSize: 22, color: "#a5b4fc", margin: "0 0 8px" }}>Welcome to PyMentor</h2>
              <p style={{ color: "#6b7280", fontSize: 14, maxWidth: 420, margin: "0 auto 32px" }}>
                Powered by Mistral running locally via Ollama. No backend, no API key, 100% private.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", maxWidth: 560, margin: "0 auto" }}>
                {QUICK_PROMPTS.map(q => (
                  <button key={q} onClick={() => sendMessage(q)} style={{
                    background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.3)",
                    borderRadius: 20, color: "#a5b4fc", fontSize: 13, cursor: "pointer", padding: "8px 16px"
                  }}>{q}</button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => <MessageBubble key={i} msg={msg} />)}

          {streamText && (
            <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 16, gap: 10, alignItems: "flex-start" }}>
              <div style={{
                width: 34, height: 34, borderRadius: "50%", flexShrink: 0,
                background: "linear-gradient(135deg, #1e3a5f, #2563eb)",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, marginTop: 2
              }}>🐍</div>
              <div style={{
                maxWidth: "78%", background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: "18px 18px 18px 4px", padding: "12px 16px",
                color: "#e8eaf6", fontSize: 14.5, lineHeight: 1.65
              }}>
                <ReactMarkdown
                  components={{
                    code({ node, inline, className, children }) {
                      const match = /language-(\w+)/.exec(className || "");
                      return !inline
                        ? <CodeBlock language={match?.[1]}>{String(children).replace(/\n$/, "")}</CodeBlock>
                        : <code style={{ background: "rgba(99,102,241,0.25)", borderRadius: 4, padding: "1px 6px", fontFamily: "monospace", fontSize: 13 }}>{children}</code>;
                    },
                    p: ({ children }) => <p style={{ margin: "6px 0" }}>{children}</p>,
                  }}
                >{streamText}</ReactMarkdown>
                <span style={{ display: "inline-block", width: 6, height: 14, background: "#a5b4fc", borderRadius: 1, marginLeft: 2, animation: "blink 0.9s infinite" }} />
              </div>
            </div>
          )}

          {loading && !streamText && (
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16 }}>
              <div style={{
                width: 34, height: 34, borderRadius: "50%",
                background: "linear-gradient(135deg, #1e3a5f, #2563eb)",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15
              }}>🐍</div>
              <div style={{ display: "flex", gap: 5, padding: "12px 16px" }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{
                    width: 7, height: 7, borderRadius: "50%", background: "#4b5563",
                    animation: `bounce 1s ${i * 0.15}s infinite`
                  }} />
                ))}
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div style={{ padding: "12px 20px 20px", borderTop: "1px solid rgba(255,255,255,0.07)", background: "#161b22" }}>
          <div style={{
            display: "flex", gap: 10, alignItems: "flex-end",
            background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 14, padding: "10px 14px"
          }}>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask anything about Python... (Shift+Enter for new line)"
              rows={1}
              style={{
                flex: 1, background: "none", border: "none", outline: "none",
                color: "#e8eaf6", fontSize: 14.5, resize: "none", lineHeight: 1.6,
                fontFamily: "inherit", maxHeight: 120, minHeight: 22
              }}
              onInput={e => {
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
              }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              style={{
                width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                background: loading || !input.trim() ? "rgba(99,102,241,0.3)" : "linear-gradient(135deg, #6366f1, #4f46e5)",
                border: "none", color: "#fff", cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16
              }}
            >↑</button>
          </div>
          <div style={{ fontSize: 11, color: "#374151", textAlign: "center", marginTop: 8 }}>
            Direct Ollama API · No backend needed · 100% local & private
          </div>
        </div>
      </div>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
        @keyframes bounce { 0%, 80%, 100% { transform: translateY(0); } 40% { transform: translateY(-6px); } }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
      `}</style>
    </div>
  );
}