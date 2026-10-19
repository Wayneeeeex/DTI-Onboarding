import { useState, useEffect } from "react";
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
  HelpCircle,
  Sparkles,
  Compass,
  CheckCircle2,
  ShieldCheck,
  RotateCcw,
  ArrowLeft
} from "lucide-react";
import { C, shadow, brand } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import Input from "../../components/ui/Input";
import logo from "../../assets/logo.png";
import { OFFICE_LABEL, OFFICE_ADDRESS } from "../../lib/office";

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

  // 2FA Email Verification States
  const [step, setStep] = useState("credentials"); // "credentials" | "twoFactor"
  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [twoFactorEmailMasked, setTwoFactorEmailMasked] = useState("");
  const [devOtpCode, setDevOtpCode] = useState(null);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  async function handleSubmit(e) {
    e?.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter both your government email and password.");
      return;
    }
    setLoading(true);
    try {
      const result = await api.auth.login(email.trim().toLowerCase(), password);
      if (result.requiresTwoFactor) {
        setTwoFactorToken(result.twoFactorToken);
        setTwoFactorEmailMasked(result.emailMasked);
        setDevOtpCode(result.devOtpCode || null);
        setStep("twoFactor");
        setResendCooldown(60);
        return;
      }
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

  async function handleVerifyOtp(e) {
    e?.preventDefault();
    setError(null);
    const cleanCode = otpCode.trim().replace(/\s+/g, "");
    if (!cleanCode || cleanCode.length < 6) {
      setError("Please enter the complete 6-digit security code.");
      return;
    }
    setVerifyingOtp(true);
    try {
      const result = await api.auth.verifyTwoFactor(twoFactorToken, cleanCode);
      onAuthSuccess(result.accessToken || result.token, result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Failed to verify code. Please check your connection and try again.");
      }
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleResendCode() {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    setResendSuccess(null);
    try {
      const res = await api.auth.resendTwoFactor(twoFactorToken);
      if (res.devOtpCode) setDevOtpCode(res.devOtpCode);
      setResendSuccess("A new security code has been sent to your email.");
      setResendCooldown(60);
      setOtpCode("");
    } catch (err) {
      setError(err.message || "Failed to resend code.");
    } finally {
      setResending(false);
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
              marginBottom: 24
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
                Department of Trade and Industry 11
              </div>
            </div>
          </div>

          <h1
            style={{
              fontSize: 34,
              fontWeight: 800,
              color: "#ffffff",
              letterSpacing: "-0.04em",
              lineHeight: 1.18,
              margin: "0 0 14px"
            }}
          >
            Welcome to DTI 11 <br />
            <span
              style={{
                background: "linear-gradient(135deg, #4e9ad9 0%, #42b3b1 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent"
              }}
            >
              Your Journey Starts Here
            </span>
          </h1>
          <p
            style={{
              fontSize: 14,
              color: "rgba(255,255,255,0.78)",
              lineHeight: 1.65,
              maxWidth: 420,
              fontWeight: 400,
              margin: 0
            }}
          >
            This is your official gateway to a smooth, secure, and guided onboarding experience, designed to help every new employee become DTI 11-ready from Day One.
          </p>
        </div>

        {/* Bottom Hero Footer with Unified Staff Gateway (Original 2x2 Grid Format) & Legal Notice */}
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
              { icon: FileText, title: "Employee Induction & Requirements", desc: "Complete your onboarding checklist, access essential information, and submit your required documents electronically.", color: "#42b3b1" },
              { icon: TrendingUp, title: "Supervisor Hub", desc: "Coaching & review", color: "#4e9ad9" },
              { icon: Shield, title: "Admin Governance", desc: "System & user control", color: "#a78bfa" },
              { icon: MapPin, title: OFFICE_LABEL, desc: OFFICE_ADDRESS, color: "#42b3b1" }
            ].map(({ icon: Icon, title, desc, color }) => (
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
                  <Icon size={15} color={color} strokeWidth={2.2} />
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
            © 2026 Department of Trade and Industry - Region XI. All rights reserved. | DTI 11 Employee Onboarding & Authentication System.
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
        {step === "twoFactor" ? (
          <form
            onSubmit={handleVerifyOtp}
            style={{
              width: "100%",
              maxWidth: 440,
              animation: "fadeInUp 0.4s ease-out"
            }}
          >
            {/* Form Header */}
            <div style={{ textAlign: "center", marginBottom: 28 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 18,
                  background: isDark ? "rgba(66, 179, 177, 0.15)" : "rgba(66, 179, 177, 0.12)",
                  border: "1px solid rgba(66, 179, 177, 0.3)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 12
                }}
              >
                <ShieldCheck size={26} color={C.teal} strokeWidth={2.2} />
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
                Two-Factor Security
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
                Enter the 6-digit verification code sent to:
                <br />
                <strong style={{ color: C.midnight }}>{twoFactorEmailMasked}</strong>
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
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {devOtpCode && (
                  <div
                    style={{
                      background: isDark ? "rgba(78, 154, 217, 0.15)" : "#eef6fd",
                      border: `1px dashed ${isDark ? "#6db4f0" : "#4e9ad9"}`,
                      borderRadius: 12,
                      padding: "10px 14px",
                      fontSize: 12,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      color: C.signal
                    }}
                  >
                    <span>
                      Dev Code: <strong style={{ letterSpacing: 1.5 }}>{devOtpCode}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(devOtpCode)}
                      style={{
                        background: "none",
                        border: "none",
                        color: C.signal,
                        fontWeight: 700,
                        cursor: "pointer",
                        textDecoration: "underline",
                        fontSize: 11
                      }}
                    >
                      Auto-fill
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="otpCode"
                    style={{
                      display: "block",
                      fontSize: 11,
                      fontWeight: 700,
                      color: C.slate,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      marginBottom: 8,
                      textAlign: "center"
                    }}
                  >
                    6-Digit Security Code
                  </label>
                  <input
                    id="otpCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    placeholder="••••••"
                    value={otpCode}
                    onChange={e => {
                      const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                      setOtpCode(val);
                      setError(null);
                    }}
                    style={{
                      width: "100%",
                      padding: "14px",
                      fontSize: 26,
                      fontWeight: 800,
                      letterSpacing: "12px",
                      textAlign: "center",
                      fontFamily: "monospace",
                      borderRadius: 14,
                      border: isDark ? "1px solid rgba(255,255,255,0.18)" : `1px solid ${C.seaFog}`,
                      background: isDark ? "rgba(255,255,255,0.04)" : "#f8fafc",
                      color: C.midnight,
                      outline: "none",
                      boxShadow: "inset 0 2px 4px rgba(0,0,0,0.04)"
                    }}
                  />
                  <div style={{ textAlign: "center", fontSize: 11, color: C.slate, marginTop: 6 }}>
                    Expires in 10 minutes • Single-use code
                  </div>
                </div>

                {resendSuccess && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 14px",
                      borderRadius: 12,
                      background: C.tealTint,
                      border: `1px solid rgba(66, 179, 177, 0.25)`,
                      color: C.teal,
                      fontSize: 12,
                      fontWeight: 600
                    }}
                  >
                    <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                    <div>{resendSuccess}</div>
                  </div>
                )}

                {error && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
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

                <button
                  type="submit"
                  disabled={verifyingOtp || otpCode.length < 6}
                  style={{
                    width: "100%",
                    marginTop: 8,
                    padding: "15px 24px",
                    borderRadius: 16,
                    border: "none",
                    background: verifyingOtp || otpCode.length < 6
                      ? (isDark ? "rgba(78,154,217,0.3)" : "#a2c9ea")
                      : "linear-gradient(135deg, #4e9ad9 0%, #3a87c5 100%)",
                    color: "#ffffff",
                    fontFamily: "Figtree, sans-serif",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: verifyingOtp || otpCode.length < 6 ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    boxShadow: "0 6px 20px rgba(78,154,217,0.35)",
                    transition: "all 0.2s ease"
                  }}
                >
                  {verifyingOtp ? (
                    <>
                      <Loader2 size={18} style={{ animation: "spin 0.8s linear infinite" }} />
                      Verifying Security Code...
                    </>
                  ) : (
                    <>
                      Verify & Sign In
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 12,
                    borderTop: `1px solid ${C.seaFog}`
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStep("credentials");
                      setOtpCode("");
                      setError(null);
                      setResendSuccess(null);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: 13,
                      color: C.slate,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: 0
                    }}
                  >
                    <ArrowLeft size={14} />
                    Back to Sign In
                  </button>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resending}
                    onClick={handleResendCode}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: 13,
                      color: resendCooldown > 0 || resending ? C.slate : C.signal,
                      fontWeight: 700,
                      cursor: resendCooldown > 0 || resending ? "not-allowed" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: 0,
                      opacity: resendCooldown > 0 || resending ? 0.6 : 1
                    }}
                  >
                    {resending ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <RotateCcw size={13} />
                    )}
                    {resendCooldown > 0 ? `Resend Code (${resendCooldown}s)` : "Resend Code"}
                  </button>
                </div>
              </div>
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
        ) : (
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
                  color: C.signalText,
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
                  ? C.ice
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
        )}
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
              If you have lost access to your DTI 11 onboarding account, please follow the instructions below:
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 }}>
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: isDark ? "rgba(255,255,255,0.04)" : C.bg,
                  fontSize: 13,
                  color: C.midnight
                }}
              >
                <strong style={{ display: "block", marginBottom: 4, color: C.signal }}>Admin Request</strong>
                <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.5 }}>
                  Please log in to your HRIS account and proceed to the "Request Form" to submit a reset request. If you are unable to access your HRIS account, you may contact the HR Team through email, Viber, or Messenger for assistance.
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
                color: C.canvas,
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
