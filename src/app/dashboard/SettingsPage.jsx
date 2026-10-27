import { useState, useEffect, useRef, useCallback, useId } from "react";
import { Loader2, Check } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import Toggle from "../../components/ui/Toggle";
import FeedbackBanner from "../../components/ui/FeedbackBanner";

function preferences(settings) {
  return {
    email: !!(settings.emailNotifications ?? settings.email ?? true),
    twofa: !!(settings.twoFactorEnabled ?? settings.twofa ?? true)
  };
}

const rows = [
  { key: "email", label: "Email Notifications", sub: "Receive automated alerts about scheduled meetings, requirement reviews, and onboarding milestones via your email" },
  { key: "twofa", label: "Two-Factor Authentication (2FA)", sub: "Require a single-use 6-digit security code sent to your registered email when signing in" }
];

export default function SettingsPage({ token, onUpdateUser }) {
  const [vals, setVals] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [failedChange, setFailedChange] = useState(null);
  const confirmed = useRef(null);
  const mounted = useRef(false);
  const requestInFlight = useRef(false);
  const tokenRef = useRef(token);
  const updateUserRef = useRef(onUpdateUser);
  const labelPrefix = useId();
  tokenRef.current = token;
  updateUserRef.current = onUpdateUser;

  const loadSettings = useCallback(async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await api.settings.get(tokenRef.current);
      if (!res?.settings) throw new Error("The server did not return your settings.");
      if (mounted.current) {
        confirmed.current = preferences(res.settings);
        setVals(confirmed.current);
      }
    } catch (err) {
      if (mounted.current) setError(err.message || "Unable to load your settings. Please try again.");
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    loadSettings();
    return () => { mounted.current = false; };
  }, [loadSettings]);

  async function persist(next) {
    if (requestInFlight.current || !confirmed.current) return;
    requestInFlight.current = true;
    setVals(next);
    setSaving(true);
    setSaved(false);
    setError(null);
    setFailedChange(null);
    try {
      const res = await api.settings.update(tokenRef.current, {
        emailNotifications: next.email, twoFactorEnabled: next.twofa,
        email: next.email, twofa: next.twofa
      });
      if (!res?.settings) throw new Error("The server did not confirm your settings.");
      if (mounted.current) {
        confirmed.current = preferences(res.settings);
        setVals(confirmed.current);
        setSaved(true);
        updateUserRef.current?.(previous => previous ? ({
          ...previous, settings: { ...previous.settings, ...res.settings }
        }) : previous);
      }
    } catch (err) {
      if (mounted.current) {
        setVals(confirmed.current);
        setFailedChange(next);
        setError(`${err.message || "Unable to save your settings."} Your last confirmed settings are shown below.`);
      }
    } finally {
      requestInFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, gap: 12 }}>
      <div>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: C.midnight, letterSpacing: "-0.035em", margin: 0 }}>Settings</h1>
        <p style={{ fontSize: 13, color: C.slate, margin: "4px 0 0" }}>Manage your account security and communication preferences.</p>
      </div>
      <div role="status" aria-atomic="true" style={{ minHeight: 24, fontSize: 12, color: C.slate }}>
        {saving ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Saving changes…
        </span> : saved ? <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Check size={14} aria-hidden="true" /> All changes saved
        </span> : null}
      </div>
    </div>

    {error && <FeedbackBanner onRetry={failedChange ? () => persist(failedChange) : loadSettings}
      retryLabel={failedChange ? "Retry saving" : "Retry loading"} busy={loading || saving}>{error}</FeedbackBanner>}

    {loading && <div role="status" style={{ display: "flex", alignItems: "center", gap: 8, color: C.slate, fontSize: 13 }}>
      <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading your preferences…
    </div>}

    {vals && <div aria-busy={saving || undefined} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {rows.map(row => <div key={row.key} style={{
        background: C.canvas, borderRadius: 18, boxShadow: shadow.card, border: `1px solid ${C.seaFog}`,
        padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20
      }}>
        <div>
          <div id={`${labelPrefix}-${row.key}`} style={{ fontSize: 14, fontWeight: 600, color: C.midnight }}>{row.label}</div>
          <div id={`${labelPrefix}-${row.key}-help`} style={{ fontSize: 12, color: C.slate, marginTop: 3, lineHeight: 1.45 }}>{row.sub}</div>
        </div>
        <Toggle on={vals[row.key]} labelledBy={`${labelPrefix}-${row.key}`} describedBy={`${labelPrefix}-${row.key}-help`}
          onToggle={() => persist({ ...confirmed.current, [row.key]: !confirmed.current[row.key] })} disabled={loading || saving} />
      </div>)}
    </div>}
  </div>;
}
