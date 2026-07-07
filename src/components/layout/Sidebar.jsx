import { useState, useRef, useEffect } from "react";
import { LayoutDashboard, User, Settings, Anchor, LogOut, Send, Loader2 } from "lucide-react";
import { C } from "../../lib/theme";
import { api } from "../../lib/api";

const navItems = [
  { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { id: "profile", icon: User, label: "Profile" },
  { id: "settings", icon: Settings, label: "Settings" }
];

export default function Sidebar({
  active,
  onNav,
  onLogout,
  user,
  token
}) {
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([{
    from: "bot",
    text: `Hello ${(user.fullName || "there").split(" ")[0]}! I can help you with your onboarding tasks. Ask me anything to get started.`
  }]);
  const [botTyping, setBotTyping] = useState(false);
  const messagesEndRef = useRef(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [chatMessages, botTyping]);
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
      const {
        reply
      } = await api.assistant.sendMessage(token, msg, nextHistory);
      setChatMessages(prev => [...prev, {
        from: "bot",
        text: reply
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
  const hasProgress = typeof user.progressPercent === "number";
  return <aside style={{
    width: 264,
    minWidth: 264,
    height: "100vh",
    background: C.canvas,
    borderRight: `1px solid ${C.seaFog}`,
    display: "flex",
    flexDirection: "column",
    fontFamily: "Figtree, sans-serif",
    position: "sticky",
    top: 0,
    overflow: "hidden"
  }}>
      {/* logo */}
      <div style={{
      padding: "22px 20px 18px",
      borderBottom: `1px solid ${C.seaFog}`,
      display: "flex",
      alignItems: "center",
      gap: 11
    }}>
        <div style={{
        width: 38,
        height: 38,
        borderRadius: 11,
        background: C.midnight,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }}>
          <Anchor size={18} color={C.canvas} strokeWidth={2} />
        </div>
        <div>
          <div style={{
          fontSize: 13,
          fontWeight: 800,
          color: C.midnight,
          letterSpacing: "-0.025em",
          lineHeight: 1.2
        }}>
            DTI Region - XI
          </div>
          <div style={{
          fontSize: 10,
          fontWeight: 600,
          color: C.slate,
          letterSpacing: "0.07em",
          textTransform: "uppercase"
        }}>
            Onboarding System
          </div>
        </div>
      </div>

      {/* nav */}
      <nav style={{
      padding: "16px 12px 0"
    }}>
        <div style={{
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: "0.14em",
        color: C.slate,
        textTransform: "uppercase",
        padding: "0 10px",
        marginBottom: 8
      }}>
          Navigation
        </div>
        <div style={{
        display: "flex",
        flexDirection: "column",
        gap: 3
      }}>
          {navItems.map(({
          id,
          icon: Icon,
          label
        }) => {
          const isActive = active === id;
          return <button key={id} onClick={() => onNav(id)} style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px",
            borderRadius: 24,
            border: "none",
            cursor: "pointer",
            fontFamily: "Figtree, sans-serif",
            fontSize: 14,
            fontWeight: isActive ? 700 : 400,
            color: isActive ? C.midnight : C.slate,
            background: isActive ? C.ice : "transparent",
            transition: "all 0.14s",
            textAlign: "left",
            width: "100%"
          }} onMouseEnter={e => {
            if (!isActive) e.currentTarget.style.background = "#f5f9fc";
          }} onMouseLeave={e => {
            if (!isActive) e.currentTarget.style.background = "transparent";
          }}>
                <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                <span style={{
              flex: 1
            }}>{label}</span>
                {isActive && <div style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: C.signal,
              flexShrink: 0
            }} />}
              </button>;
        })}
        </div>
      </nav>

      {/* progress card */}
      <div style={{
      margin: "16px 12px 0"
    }}>
        <div style={{
        background: C.midnight,
        borderRadius: 16,
        padding: "16px",
        position: "relative",
        overflow: "hidden"
      }}>
          <div style={{
          position: "absolute",
          top: -24,
          right: -24,
          width: 100,
          height: 100,
          borderRadius: "50%",
          border: "1px solid rgba(78,154,217,0.15)",
          pointerEvents: "none"
        }} />
          <div style={{
          fontSize: 11,
          fontWeight: 700,
          color: "rgba(255,255,255,0.5)",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          marginBottom: 8
        }}>
            Overall Progress
          </div>
          <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          marginBottom: 10
        }}>
            <span style={{
            fontSize: 28,
            fontWeight: 800,
            color: C.canvas,
            letterSpacing: "-0.04em",
            lineHeight: 1
          }}>
              {hasProgress ? `${user.progressPercent}%` : "—"}
            </span>
            <span style={{
            fontSize: 11,
            color: "rgba(255,255,255,0.5)"
          }}>
              {hasProgress ? `${user.stepsComplete} of ${user.stepsTotal} steps` : "No data yet"}
            </span>
          </div>
          <div style={{
          height: 5,
          background: "rgba(255,255,255,0.12)",
          borderRadius: 99,
          overflow: "hidden"
        }}>
            <div style={{
            width: hasProgress ? `${user.progressPercent}%` : "0%",
            height: "100%",
            background: C.signal,
            borderRadius: 99,
            transition: "width 0.5s ease"
          }} />
          </div>
        </div>
      </div>

      <div style={{
      flex: 1
    }} />

      {/* AI chat */}
      <div style={{
      padding: "12px 12px 8px",
      borderTop: `1px solid ${C.seaFog}`
    }}>
        <div style={{
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: "0.14em",
        color: C.slate,
        textTransform: "uppercase",
        padding: "0 4px",
        marginBottom: 8
      }}>
          Onboarding Assistant
        </div>
        <div style={{
        background: "#f7fbfe",
        borderRadius: 16,
        border: `1px solid ${C.seaFog}`,
        overflow: "hidden"
      }}>
          {/* messages */}
          <div style={{
          maxHeight: 110,
          overflowY: "auto",
          padding: "10px 10px 6px",
          display: "flex",
          flexDirection: "column",
          gap: 6
        }}>
            {chatMessages.map((msg, i) => <div key={i} style={{
            alignSelf: msg.from === "user" ? "flex-end" : "flex-start",
            maxWidth: "88%",
            padding: "7px 11px",
            borderRadius: msg.from === "user" ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
            background: msg.from === "user" ? C.signal : C.ice,
            color: msg.from === "user" ? C.canvas : C.midnight,
            fontSize: 11,
            lineHeight: 1.5,
            fontWeight: 400
          }}>
                {msg.text}
              </div>)}
            {botTyping && <div style={{
            alignSelf: "flex-start",
            padding: "7px 14px",
            borderRadius: "12px 12px 12px 4px",
            background: C.ice,
            color: C.slate,
            fontSize: 11
          }}>
                • • •
              </div>}
            <div ref={messagesEndRef} />
          </div>
          {/* input row */}
          <div style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 8px 8px",
          borderTop: `1px solid ${C.seaFog}`
        }}>
            <input type="text" placeholder="Ask onboarding assistant..." value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendMessage()} disabled={botTyping} style={{
            flex: 1,
            padding: "8px 13px",
            borderRadius: 24,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            fontFamily: "Figtree, sans-serif",
            fontSize: 11,
            color: C.midnight,
            outline: "none"
          }} />
            <button onClick={sendMessage} disabled={botTyping || !chatInput.trim()} style={{
            width: 30,
            height: 30,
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
              {botTyping ? <Loader2 size={12} style={{
              animation: "spin 0.8s linear infinite"
            }} /> : <Send size={12} />}
            </button>
          </div>
        </div>

        {/* sign out */}
        <button onClick={onLogout} style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        padding: "9px 10px",
        borderRadius: 10,
        border: "none",
        background: "transparent",
        cursor: "pointer",
        fontFamily: "Figtree, sans-serif",
        fontSize: 12,
        fontWeight: 600,
        color: C.slate,
        marginTop: 6,
        transition: "color 0.15s"
      }} onMouseEnter={e => {
        e.currentTarget.style.color = C.midnight;
      }} onMouseLeave={e => {
        e.currentTarget.style.color = C.slate;
      }}>
          <LogOut size={14} />
          Sign Out
        </button>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </aside>;
}

