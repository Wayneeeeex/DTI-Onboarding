import { useState, useEffect, useMemo } from "react";
import {
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  Loader2,
  Mail,
  CheckCircle2,
  ShieldCheck
} from "lucide-react";
import { C } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { OFFICE_LABEL } from "../../lib/office";

// Password rules enforced here AND in server changePassword (keep in sync).
const RULES = [
  { key: "length", label: "At least 8 characters", test: p => p.length >= 8 },
  { key: "upper", label: "One uppercase letter (A–Z)", test: p => /[A-Z]/.test(p) },
  { key: "lower", label: "One lowercase letter (a–z)", test: p => /[a-z]/.test(p) },
  { key: "number", label: "One number (0–9)", test: p => /[0-9]/.test(p) },
  { key: "special", label: "One special character (!@#$ …)", test: p => /[^A-Za-z0-9]/.test(p) }
];

function PasswordField({
  id, label, value, onChange, autoFocus
}) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label
        htmlFor={id}
        style={{
          display: "block",
          fontSize: 11,
          fontWeight: 700,
          color: C.slate,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          marginBottom: 8
        }}
      >
        {label}
      </label>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          borderRadius: 14,
          border: focused ? `2px solid ${C.signal}` : `1px solid ${C.seaFog}`,
          background: C.bg,
          paddingLeft: 14
        }}
      >
        <Lock size={16} color={C.slate} style={{ flexShrink: 0 }} />
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={id === "currentPassword" ? "current-password" : "new-password"}
          autoFocus={autoFocus}
          placeholder="••••••••"
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={e => onChange(e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            padding: "13px 12px",
            fontSize: 14,
            fontWeight: 600,
            border: "none",
            background: "transparent",
            color: C.midnight,
            outline: "none",
            fontFamily: "Figtree, sans-serif"
          }}
        />
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "0 14px",
            display: "flex",
            alignItems: "center",
            color: C.slate
          }}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
}

export default function ChangePasswordGate({ user, token, onSuccess }) {
  const { isDark } = useTheme();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const ruleStatus = useMemo(() => RULES.map(r => ({ label: r.label, pass: r.test(newPassword) })), [newPassword]);
  const allRulesPass = ruleStatus.every(r => r.pass);
  const passwordsMatch =
    confirmPassword.length > 0 ? confirmPassword === newPassword : false;
  const canSubmit = currentPassword.length > 0 && allRulesPass && passwordsMatch && !loading && !done;

  // Safety net: the forced ChangePasswordGate is only ever mounted while
  // mustChangePassword is still true; if that flips (e.g. an admin reset
  // happens underneath an open session), the parent drives onSuccess anyway.
  useEffect(() => {
    if (done && onSuccess) {
      const t = setTimeout(() => onSuccess(), 1200);
      return () => clearTimeout(t);
    }
  }, [done, onSuccess]);

  async function handleSubmit(e) {
    e?.preventDefault();
    setError(null);
    if (!currentPassword) {
      setError("Please enter your current (temporary) password.");
      return;
    }
    if (!allRulesPass) {
      setError("Your new password does not meet all the requirements yet.");
      return;
    }
    if (!passwordsMatch) {
      setError("The new password and confirmation do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.auth.changePassword(token, currentPassword, newPassword);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        console.warn("[auth] change-password request failed:", err);
        setError("Unable to reach the authentication server. Please check your network.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 1400,
          background: "rgba(6, 13, 23, 0.55)",
          backdropFilter: "blur(8px)",
          display: "flex",
          fontFamily: "Figtree, sans-serif",
          padding: 24,
          // overflow + margin:auto on the child = centered when the card fits,
          // and a scrollable overlay (never clipped) when the viewport is short.
          overflowY: "auto"
        }}
      >
        <div
          style={{
            margin: "auto",
            background: isDark ? "rgba(16, 29, 43, 0.9)" : "rgba(255, 255, 255, 0.95)",
            borderRadius: 28,
            boxShadow: "0 20px 48px rgba(11, 54, 88, 0.12)",
            border: isDark ? "1px solid rgba(255,255,255,0.08)" : `1px solid ${C.seaFog}`,
            padding: "48px 40px",
            maxWidth: 420,
            width: "100%",
            textAlign: "center"
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 22,
              background: C.tealTint,
              border: "1px solid rgba(66, 179, 177, 0.3)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16
            }}
          >
            <CheckCircle2 size={32} color={C.teal} strokeWidth={2.2} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: C.midnight, margin: "0 0 6px" }}>
            Password Updated
          </h2>
          <p style={{ fontSize: 13, color: C.slate, margin: 0, lineHeight: 1.6 }}>
            Taking you to your dashboard…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1400,
        background: "rgba(6, 13, 23, 0.55)",
        backdropFilter: "blur(8px)",
        display: "flex",
        fontFamily: "Figtree, sans-serif",
        padding: 24,
        // overflow + margin:auto on the card = centered when it fits, scrollable
        // overlay (never clipped) when the viewport is too short for the card.
        overflowY: "auto"
      }}
    >
      <div style={{ width: "100%", maxWidth: 460, margin: "auto", animation: "fadeInUp 0.4s ease-out" }}>
        {/* Form Header */}
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 18,
              background: "rgba(66, 179, 177, 0.12)",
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
            Set Your Password
          </h2>
          <p style={{ fontSize: 14, color: C.slate, margin: 0, lineHeight: 1.5 }}>
            Your account currently uses a temporary password issued by the system admin.
            Before continuing, choose a new password that meets the requirements below.
          </p>
        </div>

        {/* Elevated Glass Card */}
        <div
          style={{
            background: isDark ? "rgba(16, 29, 43, 0.85)" : "rgba(255, 255, 255, 0.95)",
            borderRadius: 28,
            boxShadow: isDark
              ? "0 20px 50px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255,255,255,0.08)"
              : "0 20px 48px rgba(11, 54, 88, 0.08), 0 1px 3px rgba(0,0,0,0.05)",
            padding: "28px 30px 26px",
            border: isDark ? "1px solid rgba(255,255,255,0.08)" : `1px solid ${C.seaFog}`,
            backdropFilter: "blur(16px)"
          }}
        >
          {/* Logged-in identity strip */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 14px",
              borderRadius: 12,
              background: isDark ? "rgba(78, 154, 217, 0.12)" : "#eef6fd",
              border: `1px solid ${isDark ? "rgba(109, 180, 240, 0.25)" : "rgba(78, 154, 217, 0.2)"}`,
              marginBottom: 14
            }}
          >
            <Mail size={15} color={C.signal} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: 12, color: C.slate }}>
              Signed in as <strong style={{ color: C.midnight }}>{user?.email}</strong>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <PasswordField
                id="currentPassword"
                label="Current (Temporary) Password"
                value={currentPassword}
                onChange={v => { setCurrentPassword(v); setError(null); }}
                autoFocus
              />
              <PasswordField
                id="newPassword"
                label="New Password"
                value={newPassword}
                onChange={v => { setNewPassword(v); setError(null); }}
              />
              <PasswordField
                id="confirmPassword"
                label="Confirm New Password"
                value={confirmPassword}
                onChange={v => { setConfirmPassword(v); setError(null); }}
              />

              {/* Live rule checklist */}
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: 14,
                  background: isDark ? "rgba(255,255,255,0.03)" : "#f8fafc",
                  border: `1px solid ${C.seaFog}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Password Requirements
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {ruleStatus.map(r => (
                    <div
                      key={r.key}
                      style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                    >
                      <CheckCircle2
                        size={14}
                        style={{ flexShrink: 0, transition: "color 0.2s" }}
                        color={r.pass ? C.teal : C.seaFog}
                      />
                      <span
                        style={{
                          color: r.pass ? C.teal : C.slate,
                          fontWeight: r.pass ? 700 : 500,
                          transition: "color 0.2s"
                        }}
                      >
                        {r.label}
                      </span>
                    </div>
                  ))}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <CheckCircle2
                      size={14}
                      style={{ flexShrink: 0, transition: "color 0.2s" }}
                      color={passwordsMatch ? C.teal : C.seaFog}
                    />
                    <span
                      style={{
                        color: passwordsMatch ? C.teal : C.slate,
                        fontWeight: passwordsMatch ? 700 : 500,
                        transition: "color 0.2s"
                      }}
                    >
                      Passwords match
                    </span>
                  </div>
                </div>
              </div>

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
                disabled={!canSubmit}
                style={{
                  width: "100%",
                  marginTop: 8,
                  padding: "15px 24px",
                  borderRadius: 16,
                  border: "none",
                  background: !canSubmit
                    ? (isDark ? "rgba(78,154,217,0.3)" : "#a2c9ea")
                    : "linear-gradient(135deg, #4e9ad9 0%, #3a87c5 100%)",
                  color: "#ffffff",
                  fontFamily: "Figtree, sans-serif",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: !canSubmit ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  transition: "background 0.2s"
                }}
              >
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading ? "Updating Password…" : "Update Password & Continue"}
              </button>
            </div>
          </form>
        </div>

        <p
          style={{
            textAlign: "center",
            marginTop: 18,
            fontSize: 11,
            color: C.slate,
            opacity: 0.8
          }}
        >
          {OFFICE_LABEL} • Password strength protects your account
        </p>
      </div>
    </div>
  );
}
