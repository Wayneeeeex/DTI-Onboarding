import { useState, useEffect, useRef, useCallback } from "react";
import { Loader2, Check } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import Toggle from "../../components/ui/Toggle";

const defaultSettings = {
  email: true,
  twofa: true,
  emailNotifications: true,
  twoFactorEnabled: true,
};

export default function SettingsPage({ token, onUpdateUser }) {
  const [vals, setVals] = useState(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedRecently, setSavedRecently] = useState(false);
  const saveTimer = useRef(null);
  const feedbackTimer = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSettings() {
      try {
        const res = await api.settings.get(token);
        if (!cancelled && res?.settings) {
          const s = res.settings;
          setVals({
            ...defaultSettings,
            ...s,
            email: s.emailNotifications !== undefined ? s.emailNotifications : (s.email !== undefined ? s.email : true),
            twofa: s.twoFactorEnabled !== undefined ? s.twoFactorEnabled : (s.twofa !== undefined ? s.twofa : true)
          });
        }
      } catch (err) {
        console.warn("[settings] settings endpoint error:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSettings();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const persist = useCallback(next => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSaving(true);
      setSavedRecently(false);
      try {
        const res = await api.settings.update(token, {
          emailNotifications: next.email,
          twoFactorEnabled: next.twofa,
          email: next.email,
          twofa: next.twofa
        });
        setSavedRecently(true);
        if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
        feedbackTimer.current = setTimeout(() => setSavedRecently(false), 2500);
        // Keep the shared user copy (Profile pills) in sync immediately
        // instead of waiting for the next /auth/me refetch.
        const updated = res?.settings;
        if (updated && onUpdateUser) onUpdateUser(prev => ({
          ...prev,
          settings: { ...prev.settings, ...updated }
        }));
      } catch (err) {
        console.warn("[settings] failed to update settings:", err);
      } finally {
        setSaving(false);
      }
    }, 400);
  }, [token, onUpdateUser]);

  const toggle = k => setVals(v => {
    const nextVal = !v[k];
    const next = {
      ...v,
      [k]: nextVal,
      ...(k === "email" ? { emailNotifications: nextVal } : {}),
      ...(k === "twofa" ? { twoFactorEnabled: nextVal } : {})
    };
    persist(next);
    return next;
  });

  const rows = [
    {
      key: "email",
      label: "Email Notifications",
      sub: "Receive automated alerts about scheduled meetings, requirement reviews, and onboarding milestones via your email"
    },
    {
      key: "twofa",
      label: "Two-Factor Authentication (2FA)",
      sub: "Require a single-use 6-digit security code sent to your registered email when signing in"
    }
  ];

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
          flexWrap: "wrap",
          gap: 12
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: C.midnight,
              letterSpacing: "-0.035em",
              margin: 0
            }}
          >
            Settings
          </h1>
          <p style={{ fontSize: 13, color: C.slate, margin: "4px 0 0" }}>
            Manage your account security and communication preferences.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 24 }}>
          {saving && (
            <span
              style={{
                fontSize: 12,
                color: C.slate,
                display: "flex",
                alignItems: "center",
                gap: 6
              }}
            >
              <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
              Saving changes…
            </span>
          )}
          {savedRecently && !saving && (
            <span
              style={{
                fontSize: 12,
                color: C.teal,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 5
              }}
            >
              <Check size={14} />
              Saved
            </span>
          )}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          opacity: loading ? 0.6 : 1,
          transition: "opacity 0.2s"
        }}
      >
        {rows.map(row => (
          <div
            key={row.key}
            style={{
              background: C.canvas,
              borderRadius: 18,
              boxShadow: shadow.card,
              border: `1px solid ${C.seaFog}`,
              padding: "18px 22px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  color: C.midnight
                }}
              >
                {row.label}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.slate,
                  marginTop: 3,
                  lineHeight: 1.45
                }}
              >
                {row.sub}
              </div>
            </div>
            <Toggle on={!!vals[row.key]} onToggle={() => toggle(row.key)} disabled={loading} />
          </div>
        ))}
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

