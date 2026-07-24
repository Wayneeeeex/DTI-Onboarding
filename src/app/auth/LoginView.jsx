import { useState } from "react";
import { 
  Shield, 
  FileText, 
  TrendingUp, 
  MapPin, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  AlertTriangle, 
  Loader2,
  Mail,
  Lock,
  Sun,
  Moon,
  X,
  HelpCircle
} from "lucide-react";
import { C, shadow, brand } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import Input from "../../components/ui/Input";
import logo from "../../assets/logo.png";

export default function LoginView({ onAuthSuccess }) {
  const { isDark, toggleTheme } = useTheme();
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [focused, setFocused] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  async function handleSubmit(e) {
    e?.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter both your government email and password.");
      return;
    }
    setLoading(true);
    try {
      const result = await api.auth.login(email.trim(), password);
      onAuthSuccess(result.accessToken || result.token, result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        console.warn("[auth] request failed:", err);
        setError("Unable to reach authentication server. Please check your network.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        fontFamily: "Figtree, -apple-system, sans-serif",
        background: isDark ? "#060d17" : "#f4f8fb",
        position: "relative",
        overflow: "hidden"
      }}
    >
      {/* ── Floating Top Control Bar ── */}
      <div
        style={{
          position: "absolute",
          top: 20,
          right: 24,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          gap: 12
        }}
      >
        {/* Operational Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 14px",
            borderRadius: 20,
            background: isDark ? "rgba(16, 185, 129, 0.12)" : "rgba(16, 185, 129, 0.1)",
            border: "1px solid rgba(16, 185, 129, 0.25)",
            fontSize: 12,
            fontWeight: 600,
            color: "#10b981",
            backdropFilter: "blur(8px)"
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: "#10b981",
              boxShadow: "0 0 8px #10b981"
            }}
          />
          System Operational • 256-bit AES
        </div>

        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 38,
            height: 38,
            borderRadius: 12,
            border: isDark ? "1px solid rgba(255,255,255,0.15)" : "1px solid rgba(11,54,88,0.15)",
            background: isDark ? "rgba(15, 27, 44, 0.8)" : "rgba(255, 255, 255, 0.8)",
            color: isDark ? "#fbbf24" : "#4e9ad9",
            cursor: "pointer",
            backdropFilter: "blur(8px)",
            transition: "all 0.2s ease"
          }}
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {/* ── Left Ambient Hero Panel ── */}
      <div
        className="login-grid-bg"
        style={{
          width: "46%",
          minHeight: "100vh",
          background: "linear-gradient(145deg, #051427 0%, #0a2540 50%, #07192e 100%)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 56px 44px",
          position: "relative",
          overflow: "hidden",
          flexShrink: 0
        }}
      >
        {/* Animated Glow Orbs */}
        <div
          style={{
            position: "absolute",
            top: "-10%",
            left: "-10%",
            width: 420,
            height: 420,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(78, 154, 217, 0.22) 0%, rgba(78, 154, 217, 0) 70%)",
            animation: "floatGlow 12s ease-in-out infinite",
            pointerEvents: "none"
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "5%",
            right: "-15%",
            width: 500,
            height: 500,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(66, 179, 177, 0.2) 0%, rgba(66, 179, 177, 0) 70%)",
            animation: "floatGlow 15s ease-in-out infinite reverse",
            pointerEvents: "none"
          }}
        />

        {/* Concentric Geometric Rings */}
        {[560, 400, 260].map((size, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              bottom: -size * 0.35,
              right: -size * 0.35,
              width: size,
              height: size,
              borderRadius: "50%",
              border: `1px solid rgba(78,154,217,${0.05 + i * 0.04})`,
              pointerEvents: "none"
            }}
          />
        ))}

        {/* Animated Moving Onboarding Flow SVG Lines */}
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            opacity: 0.22,
            pointerEvents: "none",
            zIndex: 1
          }}
          viewBox="0 0 600 800"
          fill="none"
        >
          <path
            d="M -50 150 Q 150 250 300 180 T 650 320"
            stroke="#4e9ad9"
            strokeWidth="2.5"
            strokeDasharray="8 8"
            style={{ animation: "dashMove 20s linear infinite" }}
          />
          <path
            d="M -50 450 Q 200 350 400 500 T 650 420"
            stroke="#42b3b1"
            strokeWidth="2"
            strokeDasharray="12 6"
            style={{ animation: "dashMove 15s linear infinite reverse" }}
          />
          <path
            d="M -50 680 Q 250 580 450 650 T 650 580"
            stroke="#4e9ad9"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            style={{ animation: "dashMove 25s linear infinite" }}
          />
          {/* Workflow Node Pulse Dots */}
          <circle cx="150" cy="215" r="5" fill="#4e9ad9" style={{ animation: "pulseNode 3s ease-in-out infinite" }} />
          <circle cx="300" cy="180" r="5" fill="#42b3b1" style={{ animation: "pulseNode 3s ease-in-out infinite 1s" }} />
          <circle cx="200" cy="380" r="5" fill="#4e9ad9" style={{ animation: "pulseNode 3s ease-in-out infinite 2s" }} />
          <circle cx="400" cy="500" r="5" fill="#42b3b1" style={{ animation: "pulseNode 3s ease-in-out infinite 1.5s" }} />
        </svg>

        {/* Top Header & Emblem */}
        <div style={{ position: "relative", zIndex: 10, animation: "fadeInUp 0.6s ease-out" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "8px 16px",
              borderRadius: 20,
              background: "rgba(255, 255, 255, 0.07)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              backdropFilter: "blur(12px)",
              marginBottom: 28
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 0 20px rgba(78,154,217,0.3)"
              }}
            >
              <img src={logo} alt="DTI Logo" style={{ width: 28, height: 28, objectFit: "contain" }} />
            </div>
            <div>
              <div
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: "0.18em",
                  color: "#4e9ad9",
                  textTransform: "uppercase"
                }}
              >
                Republic of the Philippines
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#ffffff" }}>
                Department of Trade & Industry
              </div>
            </div>
          </div>

          <h1
            style={{
              fontSize: 36,
              fontWeight: 800,
              color: "#ffffff",
              letterSpacing: "-0.04em",
              lineHeight: 1.15,
              margin: "0 0 16px"
            }}
          >
            Empowering Your <br />
            <span
              style={{
                background: "linear-gradient(135deg, #4e9ad9 0%, #42b3b1 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent"
              }}
            >
              Onboarding Journey
            </span>
          </h1>
          <p
            style={{
              fontSize: 14,
              color: "rgba(255,255,255,0.68)",
              lineHeight: 1.65,
              maxWidth: 340,
              fontWeight: 400,
              margin: 0
            }}
          >
            Official Staff Portal for Region XI — unified induction, electronic document submission, and security compliance management.
          </p>
        </div>

        {/* Bottom Hero Footer with 4 Features & Legal Notice */}
        <div style={{ position: "relative", zIndex: 10, marginTop: "auto", paddingTop: 32 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
              marginBottom: 20,
              padding: "16px 18px",
              borderRadius: 18,
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              backdropFilter: "blur(12px)"
            }}
          >
            {[
              { icon: Shield, title: "AES Security", desc: "Gov-grade protection" },
              { icon: FileText, title: "E-Documents", desc: "Digital verification" },
              { icon: TrendingUp, title: "Milestones", desc: "Live induction tracking" },
              { icon: MapPin, title: "Region XI Center", desc: "Davao headquarters" }
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    background: "rgba(78, 154, 217, 0.15)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <Icon size={15} color="#4e9ad9" strokeWidth={2.2} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#ffffff", lineHeight: 1.2 }}>{title}</div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.48)", lineHeight: 1.25 }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: 11,
              color: "rgba(255,255,255,0.38)",
              lineHeight: 1.6
            }}
          >
            © 2026 Department of Trade and Industry • All rights reserved.
            <br />
            Government Staff Induction & Authentication System.
          </div>
        </div>
      </div>

      {/* ── Right Glassmorphic Form Panel ── */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 32px",
          position: "relative",
          zIndex: 10
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{
            width: "100%",
            maxWidth: 440,
            animation: "fadeInUp 0.5s ease-out"
          }}
        >
          {/* Form Header */}
          <div style={{ textAlign: "center", marginBottom: 28 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                background: isDark ? "rgba(78,154,217,0.15)" : "rgba(78,154,217,0.1)",
                border: "1px solid rgba(78,154,217,0.25)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12
              }}
            >
              <Lock size={22} color={C.signal} strokeWidth={2.2} />
            </div>
            <h2
              style={{
                fontSize: 26,
                fontWeight: 800,
                color: C.midnight,
                letterSpacing: "-0.035em",
                margin: "0 0 6px"
              }}
            >
              Welcome Back
            </h2>
            <p
              style={{
                fontSize: 14,
                color: C.slate,
                margin: 0,
                fontWeight: 400,
                lineHeight: 1.5
              }}
            >
              Sign in with your government email to access your onboarding dashboard.
            </p>
          </div>

          {/* Elevated Glass Card */}
          <div
            style={{
              background: isDark
                ? "rgba(16, 29, 43, 0.85)"
                : "rgba(255, 255, 255, 0.95)",
              borderRadius: 28,
              boxShadow: isDark
                ? "0 20px 50px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255,255,255,0.08)"
                : "0 20px 48px rgba(11, 54, 88, 0.08), 0 1px 3px rgba(0,0,0,0.05)",
              padding: "36px 32px 32px",
              border: isDark
                ? "1px solid rgba(255,255,255,0.08)"
                : `1px solid ${C.seaFog}`,
              backdropFilter: "blur(16px)"
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <Input
                id="email"
                label="Government Email"
                type="email"
                placeholder="user@dti.gov.ph"
                value={email}
                onChange={setEmail}
                icon={Mail}
                focused={focused}
                setFocused={setFocused}
                loading={loading}
              />

              <Input
                id="password"
                label="Password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••••••"
                value={password}
                onChange={setPassword}
                icon={Lock}
                suffix={
                  showPassword ? (
                    <EyeOff size={18} color={C.slate} />
                  ) : (
                    <Eye size={18} color={C.slate} />
                  )
                }
                onSuffixClick={() => setShowPassword(v => !v)}
                focused={focused}
                setFocused={setFocused}
                loading={loading}
              />
            </div>

            {/* Options Row: Remember Me & Forgot Password */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 16
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  color: C.slate,
                  cursor: "pointer",
                  userSelect: "none"
                }}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                  style={{
                    width: 16,
                    height: 16,
                    accentColor: C.signal,
                    borderRadius: 4,
                    cursor: "pointer"
                  }}
                />
                Remember this device
              </label>

              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: 13,
                  color: C.signal,
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: 0
                }}
              >
                Forgot password?
              </button>
            </div>

            {/* Error Callout */}
            {error && (
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginTop: 20,
                  padding: "12px 16px",
                  borderRadius: 14,
                  background: C.redTint,
                  border: "1px solid rgba(212,24,61,0.25)",
                  color: C.red,
                  fontSize: 13,
                  lineHeight: 1.5,
                  fontWeight: 500,
                  animation: "fadeInUp 0.3s ease-out"
                }}
              >
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>{error}</div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              style={{
                width: "100%",
                marginTop: 24,
                padding: "15px 24px",
                borderRadius: 16,
                border: "none",
                background: loading
                  ? "#7fb3de"
                  : "linear-gradient(135deg, #4e9ad9 0%, #3a87c5 100%)",
                color: "#ffffff",
                fontFamily: "Figtree, sans-serif",
                fontSize: 15,
                fontWeight: 700,
                cursor: loading ? "default" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                boxShadow: "0 6px 20px rgba(78,154,217,0.35)",
                transition: "all 0.2s ease"
              }}
              onMouseEnter={e => {
                if (loading) return;
                e.currentTarget.style.transform = "translateY(-1px)";
                e.currentTarget.style.boxShadow = "0 8px 25px rgba(78,154,217,0.48)";
              }}
              onMouseLeave={e => {
                if (loading) return;
                e.currentTarget.style.transform = "translateY(0px)";
                e.currentTarget.style.boxShadow = "0 6px 20px rgba(78,154,217,0.35)";
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} style={{ animation: "spin 0.8s linear infinite" }} />
                  Verifying Credentials...
                </>
              ) : (
                <>
                  Sign In to Onboarding Portal
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>

          {/* Footer Security Notice */}
          <div style={{ textAlign: "center", marginTop: 24 }}>
            <p style={{ fontSize: 12, color: C.slate, margin: 0, lineHeight: 1.6 }}>
              Protected under the Philippine Government Digital Identity Framework v3.2.
              <br />
              Authorized personnel only. All login activities are logged.
            </p>
          </div>
        </form>
      </div>

      {/* ── Forgot Password Modal ── */}
      {showForgotModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(6, 13, 23, 0.7)",
            backdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            animation: "fadeInUp 0.25s ease-out"
          }}
          onClick={() => setShowForgotModal(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              background: isDark ? "#101d2b" : "#ffffff",
              borderRadius: 24,
              padding: 28,
              border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.3)",
              position: "relative"
            }}
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setShowForgotModal(false)}
              style={{
                position: "absolute",
                top: 16,
                right: 16,
                background: "none",
                border: "none",
                color: C.slate,
                cursor: "pointer",
                padding: 4
              }}
            >
              <X size={20} />
            </button>

            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: "rgba(78, 154, 217, 0.12)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16
              }}
            >
              <HelpCircle size={22} color={C.signal} />
            </div>

            <h3 style={{ fontSize: 20, fontWeight: 800, color: C.midnight, margin: "0 0 8px" }}>
              Account Recovery
            </h3>
            <p style={{ fontSize: 13, color: C.slate, lineHeight: 1.6, margin: "0 0 18px" }}>
              If you have lost access to your DTI account, please follow the protocol below:
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 }}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: isDark ? "rgba(255,255,255,0.04)" : C.bg,
                  fontSize: 13,
                  color: C.midnight
                }}
              >
                <strong>1. HR / Supervisor Request</strong>
                <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>
                  Contact your Region XI onboarding officer or supervisor to issue a temporary password reset token.
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: isDark ? "rgba(255,255,255,0.04)" : C.bg,
                  fontSize: 13,
                  color: C.midnight
                }}
              >
                <strong>2. IT Helpdesk Email</strong>
                <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>
                  Send an official email from your agency domain to <code>support@dti.gov.ph</code> with your Employee ID.
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowForgotModal(false)}
              style={{
                width: "100%",
                padding: "12px 20px",
                borderRadius: 14,
                border: "none",
                background: C.signal,
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer"
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}