import { C } from "../../lib/theme";

export default function Toggle({
  on,
  onToggle,
  labelledBy,
  describedBy,
  label,
  disabled = false
}) {
  return <button type="button" role="switch" aria-checked={!!on}
    aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy}
    onClick={onToggle} disabled={disabled} style={{
    width: 46,
    height: 26,
    borderRadius: 13,
    border: "none",
    background: on ? C.signal : C.seaFog,
    cursor: disabled ? "default" : "pointer",
    opacity: disabled ? 0.6 : 1,
    position: "relative",
    transition: "background 0.2s",
    flexShrink: 0
  }}>
      <div style={{
      position: "absolute",
      top: 3,
      left: on ? 23 : 3,
      width: 20,
      height: 20,
      borderRadius: "50%",
      background: C.canvas,
      transition: "left 0.2s",
      boxShadow: "0 1px 4px rgba(0,0,0,0.18)"
    }} />
    </button>;
}
