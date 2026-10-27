import { C } from "../../lib/theme";

export default function Input({
  id,
  label,
  type = "text",
  placeholder,
  value,
  onChange,
  icon: Icon,
  suffix,
  suffixLabel = "Toggle input action",
  onSuffixClick,
  focused,
  setFocused,
  loading,
  error,
  autoComplete,
  required = false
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
      <div style={{ position: "relative" }}>
        {Icon && (
          <div
            style={{
              position: "absolute",
              left: 16,
              top: "50%",
              transform: "translateY(-50%)",
              color: active ? C.signal : C.slate,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
              transition: "color 0.2s ease",
              zIndex: 2
            }}
          >
            <Icon size={18} strokeWidth={2} />
          </div>
        )}
        <input
          className="ui-input"
          id={id}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setFocused && setFocused(id)}
          onBlur={() => setFocused && setFocused(null)}
          disabled={loading}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          style={{
            width: "100%",
            padding: "14px 20px",
            paddingLeft: Icon ? 46 : 20,
            paddingRight: suffix ? 46 : 20,
            borderRadius: 16,
            border: `1.5px solid ${error ? C.red : active ? C.signal : C.seaFog}`,
            outline: "none",
            fontSize: 14,
            fontFamily: "Figtree, sans-serif",
            fontWeight: 500,
            color: C.midnight,
            background: loading ? C.bg : C.canvas,
            transition: "all 0.2s ease",
            boxShadow: active
              ? `0 0 0 4px rgba(78, 154, 217, 0.18)`
              : "0 1px 2px rgba(0,0,0,0.03)",
            boxSizing: "border-box"
          }}
        />
        {suffix && (
          <button
            type="button"
            disabled={loading}
            style={{
              position: "absolute",
              right: 16,
              top: "50%",
              transform: "translateY(-50%)",
              color: C.slate,
              display: "flex",
              alignItems: "center",
              cursor: "pointer",
              padding: 4,
              borderRadius: 6,
              transition: "color 0.15s ease",
              background: "transparent",
              border: "none"
            }}
            onClick={onSuffixClick}
            aria-label={suffixLabel}
          >
            {suffix}
          </button>
        )}
      </div>
      {error && (
        <span id={`${id}-error`} role="alert" style={{
          display: "block",
          fontSize: 11,
          fontWeight: 500,
          color: C.red,
          marginTop: 5
        }}>
          {error}
        </span>
      )}
    </div>
  );
}


