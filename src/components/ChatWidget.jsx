import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Loader2, RotateCcw, Settings, Check } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { api } from "../lib/api";

export default function ChatWidget({
  user,
  token
}) {
  const [open, setOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [sessionId, setSessionId] = useState(() => "session_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7));
  const [apiBaseUrl, setApiBaseUrl] = useState(() => localStorage.getItem("heroai_api_url") || "http://192.168.1.24:8002");
  const [ollamaUrl, setOllamaUrl] = useState(() => localStorage.getItem("heroai_ollama_url") || "");
  const [showSettings, setShowSettings] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [chatMessages, setChatMessages] = useState([{
    from: "bot",
    text: `Hello ${(user?.fullName || "there").split(" ")[0]}! I am HeRO AI, your onboarding assistant. Ask me anything to get started.`
  }]);
  const [botTyping, setBotTyping] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener("open-hero-ai", handleOpen);
    return () => window.removeEventListener("open-hero-ai", handleOpen);
  }, []);

  useEffect(() => {
    if (open) messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [chatMessages, botTyping, open]);

  const isAdmin = user?.role?.toUpperCase() === "ADMIN" || user?.isAdmin === true || !user;

  // Load backend config when settings panel opens
  useEffect(() => {
    if (showSettings && isAdmin && apiBaseUrl) {
      fetch(`${apiBaseUrl.replace(/\/$/, "")}/api/config`)
        .then(res => res.json())
        .then(data => {
          if (data && data.ollama_server_url) {
            setOllamaUrl(data.ollama_server_url);
            localStorage.setItem("heroai_ollama_url", data.ollama_server_url);
          }
        })
        .catch(err => console.warn("Could not fetch API config:", err));
    }
  }, [showSettings, isAdmin, apiBaseUrl]);

  async function resetSession() {
    try {
      await fetch(`${apiBaseUrl.replace(/\/$/, "")}/api/clear_session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId })
      });
    } catch (err) {
      console.warn("Failed to clear session on backend:", err);
    }
    const newId = "session_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);
    setSessionId(newId);
    setChatMessages([{
      from: "bot",
      text: `Hello ${(user?.fullName || "there").split(" ")[0]}! I am HeRO AI, your onboarding assistant. Ask me anything to get started.`
    }]);
  }

  async function saveSettings() {
    setSavingConfig(true);
    setSaveSuccess(false);
    try {
      const cleanApiUrl = apiBaseUrl.trim().replace(/\/$/, "");
      const cleanOllamaUrl = ollamaUrl.trim();
      const hostName = typeof window !== "undefined" && window.location ? window.location.hostname : "localhost";
      const candidateUrls = [...new Set([
        cleanApiUrl,
        "http://127.0.0.1:8002",
        "http://localhost:8002",
        `http://${hostName}:8002`
      ])].filter(Boolean);

      let savedOk = false;
      for (const url of candidateUrls) {
        try {
          const res = await fetch(`${url}/api/config`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ollama_server_url: cleanOllamaUrl || undefined,
            }),
          });
          if (res.ok) {
            savedOk = true;
            if (url !== cleanApiUrl) {
              setApiBaseUrl(url);
              localStorage.setItem("heroai_api_url", url);
            }
            break;
          }
        } catch (err) {
          // ignore & try next candidate
        }
      }

      if (cleanOllamaUrl) {
        localStorage.setItem("heroai_ollama_url", cleanOllamaUrl);
      }

      if (savedOk) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
      }
    } catch (err) {
      console.error("Failed to save settings:", err);
    } finally {
      setSavingConfig(false);
    }
  }

  async function sendMessage() {
    const msg = chatInput.trim();
    if (!msg || botTyping) return;
    const nextHistory = [...chatMessages, {
      from: "user",
      text: msg
    }];
    setChatMessages(nextHistory);
    setChatInput("");
    setBotTyping(true);

    const cleanApiUrl = apiBaseUrl.trim().replace(/\/$/, "");
    const hostName = typeof window !== "undefined" && window.location ? window.location.hostname : "localhost";
    const candidateUrls = [...new Set([
      cleanApiUrl,
      "http://127.0.0.1:8002",
      "http://localhost:8002",
      `http://${hostName}:8002`
    ])].filter(Boolean);

    let lastError = null;
    let data = null;

    for (const url of candidateUrls) {
      try {
        const response = await fetch(`${url}/api/chat`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: msg,
            session_id: sessionId,
            ollama_server_url: ollamaUrl.trim() || undefined,
          }),
        });

        if (response.ok) {
          data = await response.json();
          // Update working apiBaseUrl if failover succeeded
          if (url !== cleanApiUrl) {
            setApiBaseUrl(url);
            localStorage.setItem("heroai_api_url", url);
          }
          break;
        } else {
          const errData = await response.json().catch(() => ({}));
          lastError = new Error(errData.detail || `Server returned status ${response.status}`);
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (data && data.answer) {
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: data.answer
      }]);
    } else {
      console.warn("[assistant] all chat endpoints failed:", lastError);
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: `⚠️ Could not reach HeroAI API (${lastError?.message || "Connection refused"}). Please verify web_api.py is running on port 8002 or check the Server Settings ⚙️.`
      }]);
    }

    setBotTyping(false);
  }
  return <>
    {/* floating panel */}
    {open && <div style={{
      position: "fixed",
      bottom: 92,
      right: 24,
      width: 340,
      maxHeight: 460,
      background: C.canvas,
      borderRadius: 20,
      border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.xxl,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      zIndex: 1000,
      fontFamily: "Figtree, sans-serif"
    }}>
      {/* header */}
      <div style={{
        padding: "14px 16px",
        borderBottom: `1px solid ${C.seaFog}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: C.midnight
      }}>
        <div>
          <div style={{
            fontSize: 13,
            fontWeight: 700,
            color: C.canvas
          }}>
            HeRO AI Assistant
          </div>
          <div style={{
            fontSize: 10,
            color: "rgba(255,255,255,0.5)"
          }}>
            Usually replies instantly
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {isAdmin && (
            <button onClick={() => setShowSettings(v => !v)} title="Server Settings (Admin Only)" style={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              border: "none",
              background: showSettings ? C.signal : "rgba(255,255,255,0.12)",
              color: C.canvas,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              transition: "background 0.15s"
            }}>
              <Settings size={13} />
            </button>
          )}
          <button onClick={resetSession} title="New Chat Session" style={{
            width: 26,
            height: 26,
            borderRadius: "50%",
            border: "none",
            background: "rgba(255,255,255,0.12)",
            color: C.canvas,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <RotateCcw size={13} />
          </button>
          <button onClick={() => setOpen(false)} style={{
            width: 26,
            height: 26,
            borderRadius: "50%",
            border: "none",
            background: "rgba(255,255,255,0.12)",
            color: C.canvas,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <X size={14} />
          </button>
        </div>
      </div>

      {/* settings panel overlay */}
      {showSettings ? (
        <div style={{
          flex: 1,
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          background: C.bg,
          overflowY: "auto"
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
            ⚙️ Server & Ollama Settings
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: C.slate, display: "block", marginBottom: 4 }}>
              Ollama Server URL
            </label>
            <input
              type="text"
              placeholder="e.g. http://192.168.1.100:11434"
              value={ollamaUrl}
              onChange={e => setOllamaUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: 8,
                border: `1px solid ${C.seaFog}`,
                fontSize: 12,
                fontFamily: "Figtree, sans-serif",
                color: C.midnight,
                boxSizing: "border-box"
              }}
            />
            <span style={{ fontSize: 10, color: C.slate, marginTop: 2, display: "block" }}>
              URL of your Ollama LLM server (Cloudflare, local IP, or NAS container).
            </span>
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: C.slate, display: "block", marginBottom: 4 }}>
              HeroAI API Server URL
            </label>
            <input
              type="text"
              placeholder="e.g. http://192.168.1.24:8002"
              value={apiBaseUrl}
              onChange={e => setApiBaseUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: 8,
                border: `1px solid ${C.seaFog}`,
                fontSize: 12,
                fontFamily: "Figtree, sans-serif",
                color: C.midnight,
                boxSizing: "border-box"
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
            <button
              onClick={saveSettings}
              disabled={savingConfig}
              style={{
                flex: 1,
                padding: "9px 12px",
                borderRadius: 8,
                border: "none",
                background: C.signal,
                color: C.canvas,
                fontWeight: 600,
                fontSize: 12,
                cursor: savingConfig ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6
              }}
            >
              {savingConfig ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : (saveSuccess ? <Check size={14} /> : "Save Settings")}
            </button>
            <button
              onClick={() => setShowSettings(false)}
              style={{
                padding: "9px 12px",
                borderRadius: 8,
                border: `1px solid ${C.seaFog}`,
                background: C.canvas,
                color: C.midnight,
                fontSize: 12,
                cursor: "pointer"
              }}
            >
              Back
            </button>
          </div>
          {saveSuccess && (
            <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600, textAlign: "center" }}>
              ✅ Settings saved successfully!
            </div>
          )}
        </div>
      ) : null}

      {/* messages */}
      <div style={{
        flex: 1,
        overflowY: "auto",
        padding: "14px 14px 8px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        minHeight: 220
      }}>
        {chatMessages.map((msg, i) => <div key={i} style={{
          alignSelf: msg.from === "user" ? "flex-end" : "flex-start",
          maxWidth: "85%",
          padding: "9px 13px",
          borderRadius: msg.from === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
          background: msg.from === "user" ? C.signal : C.ice,
          color: msg.from === "user" ? C.canvas : C.midnight,
          fontSize: 13,
          lineHeight: 1.5,
          fontWeight: 400
        }}>
          {msg.text}
        </div>)}
        {botTyping && <div style={{
          alignSelf: "flex-start",
          padding: "9px 16px",
          borderRadius: "14px 14px 14px 4px",
          background: C.ice,
          color: C.slate,
          fontSize: 13
        }}>
          • • •
        </div>}
        <div ref={messagesEndRef} />
      </div>

      {/* input row */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "10px 12px 12px",
        borderTop: `1px solid ${C.seaFog}`
      }}>
        <input type="text" placeholder="Ask HeRO AI..." value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendMessage()} disabled={botTyping} style={{
          flex: 1,
          padding: "10px 14px",
          borderRadius: 24,
          border: `1px solid ${C.seaFog}`,
          background: C.bg,
          fontFamily: "Figtree, sans-serif",
          fontSize: 13,
          color: C.midnight,
          outline: "none"
        }} />
        <button onClick={sendMessage} disabled={botTyping || !chatInput.trim()} style={{
          width: 34,
          height: 34,
          borderRadius: "50%",
          border: "none",
          background: C.signal,
          color: C.canvas,
          cursor: botTyping ? "default" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          opacity: botTyping || !chatInput.trim() ? 0.6 : 1,
          boxShadow: "0 2px 8px rgba(78,154,217,0.30)"
        }}>
          {botTyping ? <Loader2 size={14} style={{
            animation: "spin 0.8s linear infinite"
          }} /> : <Send size={14} />}
        </button>
      </div>
    </div>}

    {/* floating toggle button */}
    <button onClick={() => setOpen(v => !v)} style={{
      position: "fixed",
      bottom: 24,
      right: 24,
      width: 56,
      height: 56,
      borderRadius: "50%",
      border: "none",
      background: C.signal,
      color: C.canvas,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "0 6px 20px rgba(78,154,217,0.45)",
      zIndex: 1000,
      transition: "transform 0.15s"
    }} onMouseEnter={e => {
      e.currentTarget.style.transform = "scale(1.06)";
    }} onMouseLeave={e => {
      e.currentTarget.style.transform = "scale(1)";
    }}>
      {open ? <X size={22} /> : <MessageCircle size={22} />}
    </button>

    <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
  </>;
}