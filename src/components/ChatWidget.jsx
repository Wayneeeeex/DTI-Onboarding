import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { api } from "../lib/api";

export default function ChatWidget({
  user,
  token
}) {
  const [open, setOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([{
    from: "bot",
    text: `Hello ${(user.fullName || "there").split(" ")[0]}! I am HeRO AI, your onboarding assistant. Ask me anything to get started.`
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
    try {
      // Ready to hit: POST /api/assistant/chat — backend can later stream
      // tokens from an LLM provider over this same route.
      const response = await fetch("http://localhost:8000/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: msg,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to contact AI server.");
      }

      const data = await response.json();
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: data.answer
      }]);
    } catch (err) {
      console.warn("[assistant] chat endpoint unavailable:", err);
      // Graceful fallback so the widget stays usable during front-end dev.
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: "Got it! Let me pull up the relevant documentation for you — one moment."
      }]);
    } finally {
      setBotTyping(false);
    }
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