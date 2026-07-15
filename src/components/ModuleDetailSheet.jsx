import { FileText, X, ChevronRight } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { moduleIconMap, moduleAccent } from "../lib/utils";
import StatusBadge from "./ui/StatusBadge";

export default function ModuleDetailSheet({
  module,
  onClose,
  onViewFullDetails,
  onStartQuiz
}) {
  if (!module) return null;
  const Icon = moduleIconMap[module.iconKey] || FileText;
  const accent = moduleAccent(module.status);
  return <>
      {/* backdrop */}
      <div onClick={onClose} style={{
      position: "fixed",
      inset: 0,
      background: "rgba(11,54,88,0.32)",
      zIndex: 1200
    }} />

      {/* sheet */}
      <div style={{
      position: "fixed",
      left: 0,
      right: 0,
      bottom: 0,
      background: C.canvas,
      borderRadius: "24px 24px 0 0",
      boxShadow: shadow.xxl,
      zIndex: 1201,
      maxHeight: "72vh",
      display: "flex",
      flexDirection: "column",
      fontFamily: "Figtree, sans-serif",
      margin: "0 auto",
      maxWidth: 720,
      width: "100%"
    }}>
        {/* drag handle */}
        <div style={{
        display: "flex",
        justifyContent: "center",
        padding: "10px 0 0"
      }}>
          <div style={{
          width: 40,
          height: 4,
          borderRadius: 99,
          background: C.seaFog
        }} />
        </div>

        {/* header */}
        <div style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        padding: "16px 24px 0"
      }}>
          <div style={{
          display: "flex",
          alignItems: "center",
          gap: 14
        }}>
            <div style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            background: accent.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
              <Icon size={22} color={accent.color} strokeWidth={1.8} />
            </div>
            <div>
              <h2 style={{
              fontSize: 19,
              fontWeight: 800,
              color: C.midnight,
              margin: "0 0 4px",
              letterSpacing: "-0.02em"
            }}>
                {module.title}
              </h2>
              <StatusBadge type={module.status} />
            </div>
          </div>
          <button onClick={onClose} style={{
          width: 32,
          height: 32,
          borderRadius: "50%",
          border: "none",
          background: C.bg,
          color: C.slate,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0
        }}>
            <X size={16} />
          </button>
        </div>

        {/* scrollable body */}
        <div style={{
        overflowY: "auto",
        padding: "22px 24px 28px"
      }}>
          <p style={{
          fontSize: 13.5,
          color: C.slate,
          lineHeight: 1.65,
          margin: "0 0 22px",
          fontWeight: 400
        }}>
            {module.desc}
          </p>

          {/* full progress stats */}
          <div style={{
          background: C.bg,
          border: `1px solid ${C.seaFog}`,
          borderRadius: 16,
          padding: "16px 18px",
          marginBottom: 20
        }}>
            <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginBottom: 10
          }}>
              <span style={{
              fontSize: 11,
              fontWeight: 700,
              color: C.slate,
              letterSpacing: "0.06em",
              textTransform: "uppercase"
            }}>
                Your Progress
              </span>
              <span style={{
              fontSize: 22,
              fontWeight: 800,
              color: accent.color,
              letterSpacing: "-0.03em"
            }}>
                {module.progress}%
              </span>
            </div>
            <div style={{
            height: 6,
            background: C.seaFog,
            borderRadius: 99,
            overflow: "hidden"
          }}>
              <div style={{
              width: `${module.progress}%`,
              height: "100%",
              background: accent.color,
              borderRadius: 99,
              transition: "width 0.5s ease"
            }} />
            </div>
            {module.dueLabel && <div style={{
            fontSize: 11.5,
            color: C.slate,
            marginTop: 10,
            fontWeight: 500
          }}>
                {module.dueLabel}
              </div>}
          </div>

          {/* lessons / contents — populated once the backend provides them */}
          <div style={{
          marginBottom: 24
        }}>
            <div style={{
            fontSize: 11,
            fontWeight: 700,
            color: C.slate,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            marginBottom: 10
          }}>
              Module Contents
            </div>
            {Array.isArray(module.tasks) && module.tasks.length > 0 ? <div style={{
            display: "flex",
            flexDirection: "column",
            gap: 8
          }}>
                {module.tasks.map((task, i) => <div key={i} style={{
              padding: "10px 14px",
              borderRadius: 12,
              border: `1px solid ${C.seaFog}`,
              fontSize: 13,
              color: C.midnight,
              fontWeight: 500
            }}>
                    {typeof task === "string" ? task : task.title}
                  </div>)}
              </div> : <div style={{
            padding: "18px 16px",
            borderRadius: 14,
            border: `1px dashed ${C.seaFog}`,
            textAlign: "center",
            fontSize: 12,
            color: C.slate
          }}>
                No individual lessons have been listed for this module yet.
              </div>}
          </div>

          {/* actions */}
          <div style={{
          display: "flex",
          gap: 10
        }}>
            <button onClick={() => onViewFullDetails(module)} style={{
            flex: 1,
            padding: "13px 20px",
            borderRadius: 24,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            color: C.midnight,
            fontFamily: "Figtree, sans-serif",
            fontSize: 13.5,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6
          }}>
              View Full Details
              <ChevronRight size={14} />
            </button>
            {module.status !== "completed" && (
              <button 
                onClick={() => {
                  if (module.type === "QUIZ") {
                    onStartQuiz?.(module.id);
                  }
                }}
                style={{
                  flex: 1,
                  padding: "13px 20px",
                  borderRadius: 24,
                  border: "none",
                  background: module.status === "action-required" ? C.red : C.signal,
                  color: C.canvas,
                  fontFamily: "Figtree, sans-serif",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  textAlign: "center"
                }}
              >
                {module.type === "QUIZ" ? "Take Quiz" : (module.status === "action-required" ? "Take Action" : "Continue")}
              </button>
            )}
          </div>
        </div>
      </div>
    </>;
}