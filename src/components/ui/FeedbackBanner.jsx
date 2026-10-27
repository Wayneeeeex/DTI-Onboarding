import { AlertCircle } from "lucide-react";
import { C } from "../../lib/theme";

export default function FeedbackBanner({ children, onRetry, retryLabel = "Try again", busy = false }) {
  return <div role="alert" style={{
    display: "flex", alignItems: "flex-start", gap: 10, padding: "14px 16px", marginBottom: 20,
    color: C.red, background: C.redTint, border: `1px solid ${C.red}`, borderRadius: 12,
    fontSize: 13, lineHeight: 1.5
  }}>
    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
    <div style={{ flex: 1 }}>
      <div>{children}</div>
      {onRetry && <button type="button" onClick={onRetry} disabled={busy} className="ui-button-secondary"
        style={{ marginTop: 10 }}>{busy ? "Please wait…" : retryLabel}</button>}
    </div>
  </div>;
}
