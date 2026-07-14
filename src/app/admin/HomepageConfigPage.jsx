import { useState, useEffect } from "react";
import { Save, Video, Link, ArrowLeft, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";

export default function HomepageConfigPage({ token, onNavigate }) {
  const [welcomeVideoUrl, setWelcomeVideoUrl] = useState("");
  const [tourVideoUrl, setTourVideoUrl] = useState("");
  const [historyVideoUrl, setHistoryVideoUrl] = useState("");
  const [hrisLink, setHrisLink] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadConfig() {
      setLoading(true);
      setError(null);
      try {
        const { config } = await api.admin.getHomepageConfig(token);
        if (!cancelled && config) {
          setWelcomeVideoUrl(config.welcomeVideoUrl || "");
          setTourVideoUrl(config.tourVideoUrl || "");
          setHistoryVideoUrl(config.historyVideoUrl || "");
          setHrisLink(config.hrisLink || "");
        }
      } catch (err) {
        console.error("[admin] getHomepageConfig failed:", err);
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load homepage configuration settings."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadConfig();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await api.admin.updateHomepageConfig(token, {
        welcomeVideoUrl,
        tourVideoUrl,
        historyVideoUrl,
        hrisLink,
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      console.error("[admin] updateHomepageConfig failed:", err);
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save homepage settings. Please verify the URL formats."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
        <Loader2 size={36} style={{ color: C.signal, animation: "spin 1s linear infinite" }} />
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28 }}>
        <button
          onClick={() => onNavigate?.("dashboard")}
          style={{
            background: C.canvas,
            border: `1px solid ${C.seaFog}`,
            borderRadius: "50%",
            width: 38,
            height: 38,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            color: C.midnight,
            boxShadow: shadow.card,
          }}
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
            Homepage Configuration
          </h1>
          <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
            Update videos and integration links shown on the employee onboarding dashboard.
          </p>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: C.redTint,
            border: "1px solid rgba(212,24,61,0.2)",
            borderRadius: 14,
            padding: "12px 18px",
            color: C.red,
            fontSize: 13,
            marginBottom: 20,
          }}
        >
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: C.tealTint,
            border: "1px solid rgba(78,154,217,0.2)",
            borderRadius: 14,
            padding: "12px 18px",
            color: C.teal,
            fontSize: 13,
            marginBottom: 20,
          }}
        >
          <CheckCircle2 size={16} />
          Homepage settings saved successfully! Changes are live on the dashboard.
        </div>
      )}

      {/* Form Card */}
      <form
        onSubmit={handleSave}
        style={{
          background: C.canvas,
          borderRadius: 20,
          border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card,
          padding: "28px 32px",
          maxWidth: 720,
        }}
      >
        <h2 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, marginBottom: 20 }}>
          Dashboard Content Resources
        </h2>

        {/* Welcome Video */}
        <div style={{ marginBottom: 20 }}>
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              color: C.midnight,
              marginBottom: 6,
            }}
          >
            Regional Director (RD) Welcome Video URL
          </label>
          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: C.slate,
              }}
            >
              <Video size={16} />
            </span>
            <input
              type="url"
              placeholder="e.g. https://www.youtube.com/watch?v=..."
              value={welcomeVideoUrl}
              onChange={(e) => setWelcomeVideoUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "12px 14px 12px 42px",
                borderRadius: 12,
                border: `1px solid ${C.seaFog}`,
                background: C.bg,
                fontSize: 13,
                outline: "none",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <p style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>
            Direct link to welcome video on YouTube, Vimeo, or generic MP4 path.
          </p>
        </div>

        {/* Tour Video */}
        <div style={{ marginBottom: 20 }}>
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              color: C.midnight,
              marginBottom: 6,
            }}
          >
            Virtual Tour of DTI 11 Video URL
          </label>
          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: C.slate,
              }}
            >
              <Video size={16} />
            </span>
            <input
              type="url"
              placeholder="e.g. https://www.youtube.com/watch?v=..."
              value={tourVideoUrl}
              onChange={(e) => setTourVideoUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "12px 14px 12px 42px",
                borderRadius: 12,
                border: `1px solid ${C.seaFog}`,
                background: C.bg,
                fontSize: 13,
                outline: "none",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <p style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>
            Tour of the DTI 11 facilities and office environment.
          </p>
        </div>

        {/* History Video */}
        <div style={{ marginBottom: 20 }}>
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              color: C.midnight,
              marginBottom: 6,
            }}
          >
            DTI History, Mandate & Management Video URL
          </label>
          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: C.slate,
              }}
            >
              <Video size={16} />
            </span>
            <input
              type="url"
              placeholder="e.g. https://www.youtube.com/watch?v=..."
              value={historyVideoUrl}
              onChange={(e) => setHistoryVideoUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "12px 14px 12px 42px",
                borderRadius: 12,
                border: `1px solid ${C.seaFog}`,
                background: C.bg,
                fontSize: 13,
                outline: "none",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <p style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>
            Orientation video explaining agency mandate and management structure.
          </p>
        </div>

        {/* HRIS Link */}
        <div style={{ marginBottom: 28 }}>
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              color: C.midnight,
              marginBottom: 6,
            }}
          >
            HRIS Integration Portal Link URL
          </label>
          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: C.slate,
              }}
            >
              <Link size={16} />
            </span>
            <input
              type="url"
              placeholder="e.g. https://hris.dti.gov.ph"
              value={hrisLink}
              onChange={(e) => setHrisLink(e.target.value)}
              style={{
                width: "100%",
                padding: "12px 14px 12px 42px",
                borderRadius: 12,
                border: `1px solid ${C.seaFog}`,
                background: C.bg,
                fontSize: 13,
                outline: "none",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <p style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>
            Destination URL for HRIS portal quick link button.
          </p>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={saving}
          style={{
            padding: "12px 24px",
            borderRadius: 12,
            background: C.signal,
            color: "#fff",
            fontSize: 14,
            fontWeight: 600,
            border: "none",
            cursor: saving ? "default" : "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 4px 16px rgba(78,154,217,0.3)",
            opacity: saving ? 0.7 : 1,
            transition: "background 0.2s",
          }}
        >
          {saving ? (
            <>
              <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
              Saving Settings...
            </>
          ) : (
            <>
              <Save size={16} />
              Save Configuration
            </>
          )}
        </button>
      </form>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
