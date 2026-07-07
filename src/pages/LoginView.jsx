import { useState } from "react";
import { Shield, FileText, TrendingUp, MapPin, Eye, EyeOff, ArrowRight, AlertTriangle, Loader2 } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { api, ApiError } from "../lib/api";
import Input from "../components/Input";
import logo from "../assets/logo.png";

export default function LoginView({
  onAuthSuccess
}) {
  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  function switchMode(m) {
    setMode(m);
    setError(null);
  }
  async function handleSubmit(e) {
    e?.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please fill in your email and password.");
      return;
    }
    if (mode === "register" && (!name.trim() || !employeeId.trim())) {
      setError("Full name and Employee ID are required to register.");
      return;
    }
    setLoading(true);
try {
      // TEMPORARY: bypassing the real API call so the Dashboard can be
      // previewed before the backend is ready. Remove this block and
      // uncomment the code below it once /api/auth is live.
      const result = {
        token: "dev-preview-token",
        user: {
          fullName: name.trim() || "Preview User",
          email: email.trim(),
          employeeId: employeeId.trim() || "DTI-PREVIEW-0000"
        }
      };

      // let result;
      // if (mode === "login") {
      //   // Ready to hit: POST /api/auth/login
      //   result = await api.auth.login(email.trim(), password);
      // } else {
      //   // Ready to hit: POST /api/auth/register
      //   result = await api.auth.register({
      //     fullName: name.trim(),
      //     email: email.trim(),
      //     employeeId: employeeId.trim(),
      //     password
      //   });
      // }
      onAuthSuccess(result.token, result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        console.warn("[auth] request failed:", err);
        setError("Unable to reach the server. Please try again shortly.");
      }
    } finally {
      setLoading(false);
    }
  }
  return <div style={{
    minHeight: "100vh",
    display: "flex",
    fontFamily: "Figtree, sans-serif",
    background: C.bg
  }}>
      {/* ── Left branding panel ── */}
      <div style={{
      width: "44%",
      minHeight: "100vh",
      background: C.midnight,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "52px 52px 44px",
      position: "relative",
      overflow: "hidden",
      flexShrink: 0
    }}>
        {[500, 360, 240].map((size, i) => <div key={i} style={{
        position: "absolute",
        bottom: -size * 0.35,
        right: -size * 0.35,
        width: size,
        height: size,
        borderRadius: "50%",
        border: `1px solid rgba(78,154,217,${0.06 + i * 0.04})`,
        pointerEvents: "none"
      }} />)}
        <svg style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        opacity: 0.06
      }} viewBox="0 0 400 180" width="400" height="180" fill="none">
          <path d="M0 90 Q100 20 200 90 Q300 160 400 90" stroke="#4e9ad9" strokeWidth="2" />
          <path d="M0 120 Q100 50 200 120 Q300 190 400 120" stroke="#4e9ad9" strokeWidth="1.5" />
          <path d="M0 60 Q100 -10 200 60 Q300 130 400 60" stroke="#4e9ad9" strokeWidth="1" />
        </svg>

        <div>
          <div style={{
          width: 52,
          height: 52,
          borderRadius: 16,
          background: C.canvas,
          boarder: "1px solid rgba(255,255,255,0.15)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 20,
          border: "1px solid rgba(78,154,217,0.28)"
        }}>
            <img src={logo} alt="Company logo" style={{
            width: 40,
            height: 40,
            objectFit: "contain"
          }} />
          </div>
          <div style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.18em",
          color: "rgba(255,255,255,0.45)",
          textTransform: "uppercase",
          marginBottom: 10
        }}>
            The Philippine Government
          </div>
          <h1 style={{
          fontSize: 32,
          fontWeight: 800,
          color: "#ffffff",
          letterSpacing: "-0.04em",
          lineHeight: 1.15,
          margin: 0
        }}>
            Department of
            <br />
            Trade and Industry
          </h1>
          <p style={{
          fontSize: 14,
          color: "rgba(255,255,255,0.52)",
          marginTop: 14,
          lineHeight: 1.65,
          maxWidth: 280,
          fontWeight: 400
        }}>
            Staff Onboarding Portal — a secure, centralized system for
            completing your induction, credentials, and compliance
            requirements.
          </p>
        </div>

        <div style={{
        display: "flex",
        flexDirection: "column",
        gap: 14,
        marginTop: 40
      }}>
          {[{
          icon: Shield,
          text: "Government-grade identity verification"
        }, {
          icon: FileText,
          text: "Digital document submission"
        }, {
          icon: TrendingUp,
          text: "Real-time onboarding progress"
        }, {
          icon: MapPin,
          text: "Region XI facility orientation"
        }].map(({
          icon: Icon,
          text
        }) => <div key={text} style={{
          display: "flex",
          alignItems: "center",
          gap: 12
        }}>
              <div style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            background: "rgba(78,154,217,0.12)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
                <Icon size={14} color={C.signal} strokeWidth={2} />
              </div>
              <span style={{
            fontSize: 13,
            color: "rgba(255,255,255,0.65)",
            fontWeight: 400
          }}>
                {text}
              </span>
            </div>)}
        </div>

        <div style={{
        fontSize: 11,
        color: "rgba(255,255,255,0.28)",
        marginTop: 40,
        lineHeight: 1.6
      }}>
          © 2026 Department of Trade and Industry
          <br />
          All access is monitored under the Government.
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "40px 48px",
      background: C.bg
    }}>
        <form onSubmit={handleSubmit} style={{
        width: "100%",
        maxWidth: 420
      }}>
          {/* mode toggle */}
          <div style={{
          display: "flex",
          background: C.seaFog,
          borderRadius: 32,
          padding: 4,
          marginBottom: 36
        }}>
            {["login", "register"].map(m => <button key={m} type="button" onClick={() => switchMode(m)} style={{
            flex: 1,
            padding: "10px 0",
            borderRadius: 28,
            border: "none",
            cursor: "pointer",
            fontFamily: "Figtree, sans-serif",
            fontSize: 14,
            fontWeight: 600,
            transition: "all 0.2s",
            background: mode === m ? C.canvas : "transparent",
            color: mode === m ? C.midnight : C.slate,
            boxShadow: mode === m ? shadow.md : "none"
          }}>
                {m === "login" ? "Sign In" : "Create Account"}
              </button>)}
          </div>

          {/* heading */}
          <div style={{
          marginBottom: 32
        }}>
            <h2 style={{
            fontSize: 26,
            fontWeight: 800,
            color: C.midnight,
            letterSpacing: "-0.035em",
            margin: "0 0 6px"
          }}>
              {mode === "login" ? "Welcome back" : "Start your onboarding"}
            </h2>
            <p style={{
            fontSize: 14,
            color: C.slate,
            margin: 0,
            fontWeight: 400,
            lineHeight: 1.55
          }}>
              {mode === "login" ? "Sign in with your credentials to access the portal." : "Create your account using your assigned employee ID and work email."}
            </p>
          </div>

          {/* card */}
          <div style={{
          background: C.canvas,
          borderRadius: 24,
          boxShadow: shadow.xl,
          padding: "32px 32px 28px",
          border: `1px solid ${C.seaFog}`
        }}>
            <div style={{
            display: "flex",
            flexDirection: "column",
            gap: 18
          }}>
              {mode === "register" && <Input id="name" label="Full Name" placeholder="Your Name" value={name} onChange={setName} focused={focused} setFocused={setFocused} loading={loading} />}
              <Input id="email" label="Government Email" type="email" placeholder="user@dti.gov.ph" value={email} onChange={setEmail} focused={focused} setFocused={setFocused} loading={loading} />
              {mode === "register" && <Input id="employeeId" label="Employee ID" placeholder="DTI-2024-0471" value={employeeId} onChange={setEmployeeId} focused={focused} setFocused={setFocused} loading={loading} />}
              <Input id="password" label="Password" type={showPassword ? "text" : "password"} placeholder="••••••••••••" value={password} onChange={setPassword} suffix={showPassword ? <EyeOff size={16} /> : <Eye size={16} />} onSuffixClick={() => setShowPassword(v => !v)} focused={focused} setFocused={setFocused} loading={loading} />
            </div>

            {mode === "login" && <div style={{
            textAlign: "right",
            marginTop: 10
          }}>
                <span style={{
              fontSize: 12,
              color: C.signal,
              cursor: "pointer",
              fontWeight: 600
            }}>
                  Forgot your password?
                </span>
              </div>}

            {error && <div style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            marginTop: 18,
            padding: "11px 14px",
            borderRadius: 14,
            background: "#fdf0f2",
            border: "1px solid rgba(212,24,61,0.22)",
            color: C.red,
            fontSize: 12,
            lineHeight: 1.5,
            fontWeight: 500
          }}>
                <AlertTriangle size={14} style={{
              flexShrink: 0,
              marginTop: 1
            }} />
                {error}
              </div>}

            <button type="submit" disabled={loading} style={{
            width: "100%",
            marginTop: 24,
            padding: "15px 24px",
            borderRadius: 24,
            border: "none",
            background: loading ? "#7fb3de" : C.signal,
            color: C.canvas,
            fontFamily: "Figtree, sans-serif",
            fontSize: 15,
            fontWeight: 600,
            cursor: loading ? "default" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            boxShadow: "0 4px 18px rgba(78,154,217,0.32)",
            transition: "all 0.18s"
          }} onMouseEnter={e => {
            if (loading) return;
            e.currentTarget.style.background = "#3a87c5";
            e.currentTarget.style.boxShadow = "0 6px 24px rgba(78,154,217,0.44)";
          }} onMouseLeave={e => {
            if (loading) return;
            e.currentTarget.style.background = C.signal;
            e.currentTarget.style.boxShadow = "0 4px 18px rgba(78,154,217,0.32)";
          }}>
              {loading ? <>
                  <Loader2 size={16} style={{
                animation: "spin 0.8s linear infinite"
              }} />
                  {mode === "login" ? "Signing in…" : "Creating account…"}
                </> : <>
                  {mode === "login" ? "Sign In to Portal" : "Create Account"}
                  <ArrowRight size={16} />
                </>}
            </button>
          </div>

          <p style={{
          textAlign: "center",
          fontSize: 12,
          color: C.slate,
          marginTop: 20,
          lineHeight: 1.6
        }}>
            Protected under the Government Digital Identity Framework v3.2.
            <br />
            Unauthorised access is a criminal offence.
          </p>
        </form>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>;
}