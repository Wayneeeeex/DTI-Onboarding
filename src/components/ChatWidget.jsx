import { useState, useRef, useEffect } from "react";
import { 
  MessageCircle, X, Send, Loader2, RotateCcw, Settings, Check, 
  Sparkles, FileText, ExternalLink, HelpCircle, AlertCircle, ChevronRight
} from "lucide-react";
import { C, shadow } from "../lib/theme";

// Clean up raw PDF filenames into readable citations
function formatSourceName(source) {
  if (!source) return "Policy Document";
  let name = source.replace(/\.pdf$/i, "").replace(/\.txt$/i, "");
  name = name.replace(/^reconstructed_/i, "");
  name = name.replace(/_/g, " ");
  return name.trim();
}

const STARTER_PROMPTS = [
  { icon: "⏰", text: "What is the policy on attendance & tardiness?" },
  { icon: "🏖️", text: "How do vacation and sick leave credits work?" },
  { icon: "📑", text: "What are the rules on RATA & transportation allowances?" }
];

export default function ChatWidget({ user, token }) {
  const [open, setOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [sessionId, setSessionId] = useState(() => "session_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7));
  
  // Dynamic API Base URL detection
  const [apiBaseUrl, setApiBaseUrl] = useState(() => {
    const saved = localStorage.getItem("heroai_api_url");
    if (saved && !saved.includes("192.168.1.24")) return saved;
    const host = typeof window !== "undefined" && window.location ? window.location.hostname : "localhost";
    return `http://${host}:8002`;
  });
  
  // ollamaUrl is managed centrally on the server; with resilient local fallback
  const [ollamaUrl, setOllamaUrl] = useState(() => {
    try {
      return localStorage.getItem("heroai_ollama_url") || "";
    } catch {
      return "";
    }
  });
  const [showSettings, setShowSettings] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [chatMessages, setChatMessages] = useState([{
    from: "bot",
    text: `Hello ${(user?.fullName || "there").split(" ")[0]}! I am HeRO AI, your official DTI onboarding & policy assistant. How can I help you today?`,
    sources: [],
    followups: [],
    escalated: false
  }]);
  
  const [botTyping, setBotTyping] = useState(false);
  const messagesEndRef = useRef(null);

  // Strictly check if current logged-in user is an administrator
  const isAdmin = Boolean(
    user?.role?.toUpperCase() === "ADMIN" || 
    user?.role?.toUpperCase() === "DEVELOPER" || 
    user?.isAdmin === true
  );



  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener("open-hero-ai", handleOpen);
    return () => window.removeEventListener("open-hero-ai", handleOpen);
  }, []);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, botTyping, open]);

  // Load config only when Admin explicitly opens the settings drawer
  useEffect(() => {
    if (showSettings && isAdmin) {
      const endpoints = ["/api/heroai/config", `${apiBaseUrl.replace(/\/$/, "")}/api/config`];
      (async () => {
        for (const ep of endpoints) {
          try {
            const res = await fetch(ep, {
              signal: AbortSignal.timeout ? AbortSignal.timeout(2000) : undefined
            });
            if (res.ok) {
              const data = await res.json();
              if (data && data.ollama_server_url) {
                setOllamaUrl(data.ollama_server_url);
                localStorage.setItem("heroai_ollama_url", data.ollama_server_url);
              }
              break;
            }
          } catch (e) {
            // ignore & try next
          }
        }
      })();
    }
  }, [showSettings, isAdmin, apiBaseUrl]);

  async function resetSession() {
    try {
      const endpoints = ["/api/heroai/clear_session", `${apiBaseUrl.replace(/\/$/, "")}/api/clear_session`];
      for (const ep of endpoints) {
        try {
          await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: sessionId }),
            signal: AbortSignal.timeout ? AbortSignal.timeout(1500) : undefined
          });
          break;
        } catch (e) {}
      }
    } catch (err) {
      console.warn("Failed to clear session on backend:", err);
    }
    const newId = "session_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    setSessionId(newId);
    setChatMessages([{
      from: "bot",
      text: `Conversation reset. Hello ${(user?.fullName || "there").split(" ")[0]}! What questions do you have about DTI onboarding, civil service policies, or benefits?`,
      sources: [],
      followups: [],
      escalated: false
    }]);
  }

  async function saveSettings() {
    setSavingConfig(true);
    setSaveSuccess(false);
    setSaveError("");
    try {
      const cleanOllamaUrl = ollamaUrl.trim();
      const cleanApiUrl = apiBaseUrl.trim().replace(/\/$/, "");
      const hostName = typeof window !== "undefined" && window.location ? window.location.hostname : "localhost";
      
      // Try Express proxy first, then direct candidates
      const candidateEndpoints = [
        "/api/heroai/config",
        `${cleanApiUrl}/api/config`,
        "http://localhost:8002/api/config",
        `http://${hostName}:8002/api/config`
      ];

      let savedOk = false;
      for (const ep of candidateEndpoints) {
        try {
          const res = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ollama_server_url: cleanOllamaUrl || undefined,
            }),
            signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined,
          });
          if (res.ok) {
            savedOk = true;
            break;
          }
        } catch (err) {}
      }

      // Always persist in browser localStorage as immediate client fallback
      try {
        if (cleanOllamaUrl) {
          localStorage.setItem("heroai_ollama_url", cleanOllamaUrl);
        } else {
          localStorage.removeItem("heroai_ollama_url");
        }
      } catch (e) {}

      if (savedOk) {
        setSaveSuccess(true);
        setTimeout(() => {
          setSaveSuccess(false);
          setShowSettings(false);
        }, 1500);
      } else {
        // If backend was completely unreachable, notify user but acknowledge client cache
        setSaveError("Backend offline: tunnel saved locally in browser.");
      }
    } catch (err) {
      console.error("Failed to save settings:", err);
      setSaveError("Could not reach backend to save settings.");
    } finally {
      setSavingConfig(false);
    }
  }

  async function sendMessage(textToSend) {
    const queryText = (typeof textToSend === "string" ? textToSend : chatInput).trim();
    if (!queryText || botTyping) return;

    const nextHistory = [...chatMessages, {
      from: "user",
      text: queryText
    }];
    setChatMessages(nextHistory);
    setChatInput("");
    setBotTyping(true);

    const cleanApiUrl = apiBaseUrl.trim().replace(/\/$/, "");
    const hostName = typeof window !== "undefined" && window.location ? window.location.hostname : "localhost";
    
    // Primary: Express reverse proxy (/api/heroai/chat) which works everywhere across LAN & intranet
    // Fallback: Direct Python port 8002 if running standalone
    const candidateEndpoints = [
      "/api/heroai/chat",
      `${cleanApiUrl}/api/chat`,
      "http://localhost:8002/api/chat",
      `http://${hostName}:8002/api/chat`
    ];

    let lastError = null;
    let data = null;

    for (const endpoint of candidateEndpoints) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: queryText,
            session_id: sessionId
          }),
          signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined
        });

        if (response.ok) {
          data = await response.json();
          break;
        } else {
          const errData = await response.json().catch(() => ({}));
          lastError = new Error(errData.detail || `Server status ${response.status}`);
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (data && data.answer) {
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: data.answer,
        sources: Array.isArray(data.sources) ? data.sources : [],
        followups: Array.isArray(data.suggested_followups) ? data.suggested_followups : [],
        escalated: Boolean(data.escalated)
      }]);
    } else {
      console.warn("[HeRO AI] All chat endpoints failed:", lastError);
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: "I'm temporarily having trouble reaching the policy knowledge base. Please check back in a moment or contact HR directly at hr@dti.gov.ph.",
        sources: [],
        followups: [],
        escalated: true
      }]);
    }

    setBotTyping(false);
  }

  return (
    <>
      {/* Floating Chat Container */}
      {open && (
        <div
          style={{
            position: "fixed",
            bottom: 92,
            right: 24,
            width: 380,
            maxWidth: "calc(100vw - 48px)",
            height: 540,
            maxHeight: "calc(100vh - 120px)",
            background: C.canvas,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.xxl,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            zIndex: 1000,
            fontFamily: "Figtree, sans-serif",
            animation: "heroai-fade-in 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "12px 16px",
              background: "linear-gradient(135deg, #0b3658 0%, #104c7d 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid rgba(255,255,255,0.1)",
              flexShrink: 0
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: "rgba(255,255,255,0.15)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff"
                }}
              >
                <Sparkles size={16} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#ffffff", display: "flex", alignItems: "center", gap: 6 }}>
                  HeRO AI
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 600,
                      padding: "1px 6px",
                      borderRadius: 10,
                      background: "rgba(34, 197, 94, 0.2)",
                      color: "#4ade80",
                      border: "1px solid rgba(34, 197, 94, 0.3)"
                    }}
                  >
                    Active
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)" }}>
                  DTI & Civil Service Policy Assistant
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {/* Reset session button */}
              <button
                onClick={resetSession}
                title="Start New Conversation"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  border: "none",
                  background: "rgba(255,255,255,0.1)",
                  color: "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "background 0.15s"
                }}
              >
                <RotateCcw size={14} />
              </button>

              {/* Admin-only configuration drawer toggle */}
              {isAdmin && (
                <button
                  onClick={() => setShowSettings(v => !v)}
                  title="Server & Model Settings (Admin Only)"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    border: "none",
                    background: showSettings ? C.signal : "rgba(255,255,255,0.1)",
                    color: "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "background 0.15s"
                  }}
                >
                  <Settings size={14} />
                </button>
              )}

              {/* Close widget */}
              <button
                onClick={() => setOpen(false)}
                title="Close HeRO AI"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  border: "none",
                  background: "rgba(255,255,255,0.1)",
                  color: "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "background 0.15s"
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Admin Settings Drawer (Only visible when toggled by Admin) */}
          {showSettings && isAdmin && (
            <div
              style={{
                padding: "12px 14px",
                background: C.bg,
                borderBottom: `1px solid ${C.seaFog}`,
                display: "flex",
                flexDirection: "column",
                gap: 10,
                flexShrink: 0
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: C.midnight, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  ⚙️ Admin LLM Configuration
                </span>
                <span style={{ fontSize: 10, color: C.teal, fontWeight: 600 }}>
                  Active Port: 8002
                </span>
              </div>

              <div>
                <label style={{ fontSize: 10, fontWeight: 600, color: C.slate, display: "block", marginBottom: 3 }}>
                  Ollama Tunnel URL (trycloudflare / LAN)
                </label>
                <input
                  type="text"
                  placeholder="https://xxx.trycloudflare.com"
                  value={ollamaUrl}
                  onChange={e => setOllamaUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "6px 8px",
                    borderRadius: 6,
                    border: `1px solid ${C.seaFog}`,
                    fontSize: 11,
                    fontFamily: "Figtree, sans-serif",
                    color: C.midnight,
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  onClick={saveSettings}
                  disabled={savingConfig}
                  style={{
                    flex: 1,
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "none",
                    background: C.signal,
                    color: C.canvas,
                    fontWeight: 600,
                    fontSize: 11,
                    cursor: savingConfig ? "default" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6
                  }}
                >
                  {savingConfig ? (
                    <Loader2 size={12} style={{ animation: "spin 0.8s linear infinite" }} />
                  ) : saveSuccess ? (
                    <>
                      <Check size={12} /> Saved!
                    </>
                  ) : (
                    "Save & Apply"
                  )}
                </button>
                <button
                  onClick={() => setShowSettings(false)}
                  style={{
                    padding: "6px 10px",
                    borderRadius: 6,
                    border: `1px solid ${C.seaFog}`,
                    background: C.bg,
                    color: C.midnight,
                    fontSize: 11,
                    cursor: "pointer"
                  }}
                >
                  Dismiss
                </button>
              </div>
              {saveError && (
                <div style={{ fontSize: 10, color: C.red, fontWeight: 500, lineHeight: 1.3 }}>
                  {saveError}
                </div>
              )}
            </div>
          )}

          {/* Messages Scroll Area */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
              background: C.bg
            }}
          >
            {chatMessages.map((msg, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: msg.from === "user" ? "flex-end" : "flex-start",
                  gap: 4,
                  maxWidth: "92%",
                  alignSelf: msg.from === "user" ? "flex-end" : "flex-start"
                }}
              >
                {/* Main Message Bubble */}
                <div
                  style={{
                    padding: "10px 14px",
                    borderRadius: msg.from === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                    background: msg.from === "user" ? C.signal : C.canvas,
                    color: msg.from === "user" ? C.canvas : C.midnight,
                    border: msg.from === "user" ? "none" : `1px solid ${C.seaFog}`,
                    fontSize: 13,
                    lineHeight: 1.5,
                    boxShadow: msg.from === "user" ? "0 2px 8px rgba(78,154,217,0.25)" : shadow.card,
                    whiteSpace: "pre-wrap"
                  }}
                >
                  {msg.text}
                </div>

                {/* Official Sources Cited (When available) */}
                {msg.from === "bot" && msg.sources && msg.sources.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 4,
                      marginTop: 2,
                      paddingLeft: 4
                    }}
                  >
                    <span style={{ fontSize: 10, fontWeight: 700, color: C.slate, display: "flex", alignItems: "center", gap: 3 }}>
                      <FileText size={11} /> Source:
                    </span>
                    {msg.sources.map((src, idx) => (
                      <span
                        key={idx}
                        title={src}
                        style={{
                          fontSize: 10,
                          fontWeight: 500,
                          background: C.bg,
                          color: C.slate,
                          padding: "2px 6px",
                          borderRadius: 6,
                          border: `1px solid ${C.seaFog}`
                        }}
                      >
                        {formatSourceName(src)}
                      </span>
                    ))}
                  </div>
                )}

                {/* Escalation to HR Card (If AI couldn't find answer in policy docs) */}
                {msg.from === "bot" && msg.escalated && (
                  <div
                    style={{
                      width: "100%",
                      marginTop: 4,
                      padding: "8px 10px",
                      background: C.redTint,
                      border: `1px solid ${C.red}`,
                      borderRadius: 8,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.red }}>
                      <HelpCircle size={14} />
                      <span>Need official approval or review?</span>
                    </div>
                    <a
                      href="mailto:hr@dti.gov.ph?subject=Employee%20Policy%20Inquiry"
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        color: C.red,
                        textDecoration: "underline"
                      }}
                    >
                      Email HR
                    </a>
                  </div>
                )}

                {/* Clickable Suggested Follow-up Prompts */}
                {msg.from === "bot" && msg.followups && msg.followups.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      marginTop: 4,
                      width: "100%"
                    }}
                  >
                    <span style={{ fontSize: 10, fontWeight: 600, color: C.slate, paddingLeft: 4 }}>
                      Suggested follow-ups:
                    </span>
                    {msg.followups.map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => sendMessage(q)}
                        disabled={botTyping}
                        style={{
                          textAlign: "left",
                          padding: "6px 10px",
                          borderRadius: 8,
                          border: `1px solid ${C.seaFog}`,
                          background: C.canvas,
                          fontSize: 11,
                          color: C.midnight,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          transition: "all 0.15s",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)"
                        }}
                        onMouseEnter={e => {
                          e.currentTarget.style.borderColor = C.signal;
                          e.currentTarget.style.background = C.ice;
                        }}
                        onMouseLeave={e => {
                          e.currentTarget.style.borderColor = C.seaFog;
                          e.currentTarget.style.background = C.canvas;
                        }}
                      >
                        <span>{q}</span>
                        <ChevronRight size={12} color={C.slate} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Starter Prompts on First Load */}
            {chatMessages.length <= 1 && (
              <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: C.slate, paddingLeft: 4 }}>
                  Popular topics:
                </div>
                {STARTER_PROMPTS.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => sendMessage(item.text)}
                    disabled={botTyping}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 10,
                      border: `1px solid ${C.seaFog}`,
                      background: C.canvas,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      fontSize: 11,
                      fontWeight: 500,
                      color: C.midnight,
                      textAlign: "left",
                      boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                      transition: "all 0.15s"
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.borderColor = C.signal;
                      e.currentTarget.style.background = C.ice;
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.borderColor = C.seaFog;
                      e.currentTarget.style.background = C.canvas;
                    }}
                  >
                    <span style={{ fontSize: 14 }}>{item.icon}</span>
                    <span style={{ flex: 1 }}>{item.text}</span>
                    <ChevronRight size={12} color={C.slate} />
                  </button>
                ))}
              </div>
            )}

            {/* Typing Indicator */}
            {botTyping && (
              <div
                style={{
                  alignSelf: "flex-start",
                  padding: "8px 14px",
                  borderRadius: "16px 16px 16px 4px",
                  background: C.canvas,
                  border: `1px solid ${C.seaFog}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  color: C.slate,
                  fontSize: 11
                }}
              >
                <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                <span>Consulting policy documents...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div
            style={{
              padding: "10px 12px",
              borderTop: `1px solid ${C.seaFog}`,
              background: C.canvas,
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexShrink: 0
            }}
          >
            <input
              type="text"
              placeholder="Ask about policies, leaves, benefits..."
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && sendMessage()}
              disabled={botTyping}
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: 20,
                border: `1px solid ${C.seaFog}`,
                background: C.bg,
                fontFamily: "Figtree, sans-serif",
                fontSize: 12,
                color: C.midnight,
                outline: "none"
              }}
            />
            <button
              onClick={() => sendMessage()}
              disabled={botTyping || !chatInput.trim()}
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                border: "none",
                background: C.signal,
                color: C.canvas,
                cursor: botTyping || !chatInput.trim() ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                opacity: botTyping || !chatInput.trim() ? 0.5 : 1,
                boxShadow: "0 2px 8px rgba(78,154,217,0.30)",
                transition: "opacity 0.15s"
              }}
            >
              {botTyping ? (
                <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
              ) : (
                <Send size={13} />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        onClick={() => setOpen(v => !v)}
        title="HeRO AI Assistant"
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          width: 54,
          height: 54,
          borderRadius: "50%",
          border: "none",
          background: "linear-gradient(135deg, #0b3658 0%, #104c7d 100%)",
          color: "#ffffff",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 6px 20px rgba(11,54,88,0.35)",
          zIndex: 1000,
          transition: "transform 0.15s, box-shadow 0.15s"
        }}
        onMouseEnter={e => {
          e.currentTarget.style.transform = "scale(1.06)";
        }}
        onMouseLeave={e => {
          e.currentTarget.style.transform = "scale(1)";
        }}
      >
        {open ? <X size={20} /> : <MessageCircle size={22} />}
      </button>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes heroai-fade-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
      `}</style>
    </>
  );
}