import { useState, useEffect, useRef, useCallback } from "react";
import { Loader2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import Toggle from "../../components/ui/Toggle";

const defaultSettings = {
  email: false,
  sms: false,
  twofa: false,
  weekly: false,
  darkMode: false
};
export default function SettingsPage({
  token
}) {
  const [vals, setVals] = useState(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef(null);
  useEffect(() => {
    let cancelled = false;
    async function loadSettings() {
      try {
        // Ready to hit: GET /api/users/me/settings
        const {
          settings
        } = await api.settings.get(token);
        if (!cancelled && settings) setVals({
          ...defaultSettings,
          ...settings
        });
      } catch (err) {
        console.warn("[settings] settings endpoint unavailable:", err);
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
      try {
        // Ready to hit: PATCH /api/users/me/settings
        await api.settings.update(token, next);
      } catch (err) {
        console.warn("[settings] update endpoint unavailable:", err);
      } finally {
        setSaving(false);
      }
    }, 500);
  }, [token]);
  const toggle = k => setVals(v => {
    const next = {
      ...v,
      [k]: !v[k]
    };
    persist(next);
    return next;
  });
  const rows = [{
    key: "email",
    label: "Email Notifications",
    sub: "Receive updates about onboarding progress via government email"
  }, {
    key: "sms",
    label: "SMS Alerts",
    sub: "Receive urgent alerts via SMS for critical deadlines"
  }, {
    key: "twofa",
    label: "Two-Factor Authentication",
    sub: "Add an extra security layer using your government authenticator app"
  }, {
    key: "weekly",
    label: "Weekly Progress Digest",
    sub: "A summary of completed tasks and upcoming deadlines every Monday"
  }, {
    key: "darkMode",
    label: "Dark Mode Interface",
    sub: "Switch to a dark theme for low-light environments"
  }];
  return <div style={{
    fontFamily: "Figtree, sans-serif"
  }}>
      <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 24
    }}>
        <h1 style={{
        fontSize: 28,
        fontWeight: 800,
        color: C.midnight,
        letterSpacing: "-0.035em",
        margin: 0
      }}>
          Settings
        </h1>
        {saving && <span style={{
        fontSize: 12,
        color: C.slate,
        display: "flex",
        alignItems: "center",
        gap: 6
      }}>
            <Loader2 size={13} style={{
          animation: "spin 0.8s linear infinite"
        }} />
            Saving…
          </span>}
      </div>
      <div style={{
      display: "flex",
      flexDirection: "column",
      gap: 12,
      opacity: loading ? 0.6 : 1,
      transition: "opacity 0.2s"
    }}>
        {rows.map(row => <div key={row.key} style={{
        background: C.canvas,
        borderRadius: 18,
        boxShadow: shadow.card,
        border: `1px solid ${C.seaFog}`,
        padding: "18px 22px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 20
      }}>
            <div>
              <div style={{
            fontSize: 14,
            fontWeight: 600,
            color: C.midnight
          }}>
                {row.label}
              </div>
              <div style={{
            fontSize: 12,
            color: C.slate,
            marginTop: 2,
            lineHeight: 1.45
          }}>
                {row.sub}
              </div>
            </div>
            <Toggle on={vals[row.key]} onToggle={() => toggle(row.key)} disabled={loading} />
          </div>)}
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>;
}

