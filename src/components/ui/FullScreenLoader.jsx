import { Anchor, Loader2 } from "lucide-react";
import { C } from "../../lib/theme";

export default function FullScreenLoader({
  message = "Restoring your session…"
}) {
  return <div style={{
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: C.bg,
    fontFamily: "Figtree, sans-serif",
    gap: 12,
    flexDirection: "column"
  }}>
      <div style={{
      width: 44,
      height: 44,
      borderRadius: 14,
      background: C.midnight,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }}>
        <Anchor size={20} color={C.canvas} strokeWidth={2} />
      </div>
      <div style={{
      display: "flex",
      alignItems: "center",
      gap: 8,
      color: C.slate,
      fontSize: 13,
      fontWeight: 600
    }}>
        <Loader2 size={14} style={{
        animation: "spin 0.8s linear infinite"
      }} />
        {message}
      </div>
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>;
}
