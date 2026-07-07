import { FileText, ChevronRight, CheckCircle2 } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { moduleIconMap, moduleAccent } from "../lib/utils";
import StatusBadge from "./ui/StatusBadge";

export default function ModuleCard({
  mod,
  onOpen
}) {
  const Icon = moduleIconMap[mod.iconKey] || FileText;
  const accent = moduleAccent(mod.status);
  return <div onClick={() => onOpen(mod)} style={{
    background: C.canvas,
    borderRadius: 20,
    border: `1px solid ${C.seaFog}`,
    boxShadow: shadow.card,
    overflow: "hidden",
    transition: "box-shadow 0.2s, transform 0.2s",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column"
  }} onMouseEnter={e => {
    const el = e.currentTarget;
    el.style.boxShadow = shadow.md;
    el.style.transform = "translateY(-2px)";
  }} onMouseLeave={e => {
    const el = e.currentTarget;
    el.style.boxShadow = shadow.card;
    el.style.transform = "translateY(0)";
  }}>
      {/* header band */}
      <div style={{
      background: accent.bg,
      padding: "18px 18px 14px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      borderBottom: `1px solid ${accent.color}18`
    }}>
        <div style={{
        width: 42,
        height: 42,
        borderRadius: 12,
        background: C.canvas,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 2px 8px rgba(11,54,88,0.08)"
      }}>
          <Icon size={20} color={accent.color} strokeWidth={1.8} />
        </div>
        <StatusBadge type={mod.status} />
      </div>

      {/* body */}
      <div style={{
      padding: "16px 18px 18px",
      flex: 1,
      display: "flex",
      flexDirection: "column"
    }}>
        <h3 style={{
        fontSize: 16,
        fontWeight: 700,
        color: C.midnight,
        margin: "0 0 5px",
        letterSpacing: "-0.015em"
      }}>
          {mod.title}
        </h3>
        <p style={{
        fontSize: 12,
        color: C.slate,
        lineHeight: 1.55,
        margin: "0 0 14px",
        flex: 1,
        fontWeight: 400
      }}>
          {mod.desc}
        </p>

        {/* progress */}
        <div style={{
        marginBottom: 14
      }}>
          <div style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 5
        }}>
            <span style={{
            fontSize: 11,
            fontWeight: 600,
            color: C.slate
          }}>
              Progress
            </span>
            <span style={{
            fontSize: 11,
            fontWeight: 700,
            color: C.midnight
          }}>
              {mod.progress}%
            </span>
          </div>
          <div style={{
          height: 5,
          background: C.seaFog,
          borderRadius: 99,
          overflow: "hidden"
        }}>
            <div style={{
            width: `${mod.progress}%`,
            height: "100%",
            background: accent.color,
            borderRadius: 99,
            transition: "width 0.5s ease"
          }} />
          </div>
        </div>

        {/* footer row */}
        <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between"
      }}>
          <span style={{
          fontSize: 11,
          color: C.slate,
          fontWeight: 500
        }}>
            {mod.dueLabel}
          </span>
          {mod.status !== "completed" ? <button onClick={e => {
          e.stopPropagation();
          onOpen(mod);
        }} style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          padding: "6px 13px",
          borderRadius: 20,
          border: "none",
          background: mod.status === "action-required" ? C.red : C.signal,
          color: C.canvas,
          fontFamily: "Figtree, sans-serif",
          fontSize: 11,
          fontWeight: 600,
          cursor: "pointer"
        }}>
              {mod.status === "action-required" ? "Take Action" : "Continue"}
              <ChevronRight size={11} />
            </button> : <span style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          fontSize: 11,
          fontWeight: 700,
          color: C.teal
        }}>
              <CheckCircle2 size={13} />
              Done
            </span>}
        </div>
      </div>
    </div>;
}