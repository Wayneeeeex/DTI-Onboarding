import { C } from "../../lib/theme";

export default function Textarea({
  id,
  label,
  placeholder,
  value,
  onChange,
  rows = 3,
  focused,
  setFocused,
  loading,
  style
}) {
  const active = focused === id;
  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          style={{
            display: "block",
            fontSize: 12,
            fontWeight: 700,
            color: active ? C.signal : C.slate,
            marginBottom: 7,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            transition: "color 0.2s ease"
          }}
        >
          {label}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused && setFocused(id)}
        onBlur={() => setFocused && setFocused(null)}
        disabled={loading}
        style={{
          width: "100%",
          padding: "12px 18px",
          borderRadius: 16,
          border: `1.5px solid ${active ? C.signal : C.seaFog}`,
          outline: "none",
          fontSize: 13,
          lineHeight: 1.5,
          fontFamily: "Figtree, sans-serif",
          fontWeight: 500,
          color: C.midnight,
          background: loading ? C.bg : C.canvas,
          transition: "all 0.2s ease",
          boxShadow: active
            ? `0 0 0 4px rgba(78, 154, 217, 0.18)`
            : "0 1px 2px rgba(0,0,0,0.03)",
          boxSizing: "border-box",
          resize: "vertical",
          minHeight: 72,
          ...style
        }}
      />
    </div>
  );
}
