import { C } from "../../lib/theme";

export default function Input({
  id,
  label,
  type = "text",
  placeholder,
  value,
  onChange,
  suffix,
  onSuffixClick,
  focused,
  setFocused,
  loading
}) {
  const active = focused === id;
  return <div>
      <label style={{
      display: "block",
      fontSize: 12,
      fontWeight: 700,
      color: active ? C.midnight : C.slate,
      marginBottom: 6,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      transition: "color 0.15s"
    }}>
        {label}
      </label>
      <div style={{
      position: "relative"
    }}>
        <input type={type} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} onFocus={() => setFocused(id)} onBlur={() => setFocused(null)} disabled={loading} style={{
        width: "100%",
        padding: "14px 20px",
        paddingRight: suffix ? 48 : 20,
        borderRadius: 24,
        border: `1.5px solid ${active ? C.teal : C.seaFog}`,
        outline: "none",
        fontSize: 14,
        fontFamily: "Figtree, sans-serif",
        fontWeight: 400,
        color: C.midnight,
        background: loading ? C.bg : C.canvas,
        transition: "border-color 0.18s, box-shadow 0.18s",
        boxShadow: active ? `0 0 0 3px rgba(66,179,177,0.14)` : "none",
        boxSizing: "border-box"
      }} />
        {suffix && <div style={{
        position: "absolute",
        right: 16,
        top: "50%",
        transform: "translateY(-50%)",
        color: C.slate,
        display: "flex",
        alignItems: "center",
        cursor: "pointer"
      }} onClick={onSuffixClick}>
            {suffix}
          </div>}
      </div>
    </div>;
}

