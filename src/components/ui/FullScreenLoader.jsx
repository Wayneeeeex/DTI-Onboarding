import { Anchor, Loader2 } from "lucide-react";
import { C } from "../../lib/theme";
import logo from "../../assets/logo.png";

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
      background: C.canvas,
      boarder: `1px solid ${C.seaFog}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }}>
        <img src={logo} alt="Company logo" style={{
        width: 28,
        height: 28,
        objectFit: "contain"
      }} />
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