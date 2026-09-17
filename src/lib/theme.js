// Design tokens shared across the app
// Values reference CSS custom properties so dark mode can flip them
// instantly (see index.css for the actual hex values per theme).
export const C = {
  midnight: "var(--midnight)",
  signal: "var(--signal)",
  teal: "var(--teal)",
  ice: "var(--ice)",
  seaFog: "var(--sea-fog)",
  slate: "var(--slate)",
  canvas: "var(--canvas)",
  bg: "var(--bg)",
  red: "var(--red)",
  redTint: "var(--red-tint)",
  tealTint: "var(--teal-tint)",
  white: "var(--canvas, #ffffff)"
};
export const shadow = {
  card: "0 2px 12px rgba(11,54,88,0.06), 0 1px 3px rgba(11,54,88,0.04)",
  md: "0 4px 20px rgba(11,54,88,0.08)",
  xl: "0 12px 48px rgba(11,54,88,0.10)",
  xxl: "0 24px 64px rgba(11,54,88,0.14)"
};

export const brand = {
  navy: "#0b3658",
  white: "#ffffff"
};