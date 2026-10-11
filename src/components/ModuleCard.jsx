import { FileText, ChevronRight, CheckCircle2, Lock } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { moduleIconMap, moduleAccent } from "../lib/utils";
import StatusBadge from "./ui/StatusBadge";

export default function ModuleCard({
  mod,
  onOpen
}) {
  const Icon = moduleIconMap[mod.iconKey] || moduleIconMap[mod.type?.toLowerCase()] || FileText;
  const accent = moduleAccent(mod.status) || { color: C.signal, bg: C.ice };
  const isLocked = mod.status === "locked";
  return <div onClick={() => !isLocked && onOpen(mod)} className="glass-card-elevated" style={{
    borderRadius: 20,
    overflow: "hidden",
    cursor: isLocked ? "not-allowed" : "pointer",
    display: "flex",
    flexDirection: "column",
    opacity: isLocked ? 0.75 : 1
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
          {mod.desc || mod.description}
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
              {mod.progress ?? 0}%
            </span>
          </div>
          <div style={{
          height: 5,
          background: C.seaFog,
          borderRadius: 99,
          overflow: "hidden"
        }}>
            <div style={{
            width: `${mod.progress ?? 0}%`,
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
            {mod.dueLabel || (mod.openAt ? `Available ${new Date(mod.openAt).toLocaleDateString()}` : "")}
          </span>
          {mod.status === "completed" ? (
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontSize: 11,
              fontWeight: 700,
              color: C.teal
            }}>
              <CheckCircle2 size={13} />
              Done
            </span>
          ) : isLocked ? (
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              color: C.slate
            }}>
              <Lock size={12} />
              Locked
            </span>
          ) : (
            <button onClick={e => {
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
            </button>
          )}
        </div>
      </div>
    </div>;
}