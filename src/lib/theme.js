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
  // Text-weight variant of `signal`. #4e9ad9 on canvas is only 3.02:1 and
  // fails WCAG AA for small text, so labels should prefer `signalText` while
  // fills, borders and icons keep using `signal`.
  signalText: "var(--signal-text)",
  white: "var(--canvas, #ffffff)"
};
// Shadows resolve through CSS custom properties so the dark theme can swap in
// neutral black elevation -- the light-theme navy is invisible on the dark
// canvas, which flattened every card in dark mode.
export const shadow = {
  card: "var(--shadow-card)",
  md: "var(--shadow-md)",
  xl: "var(--shadow-xl)",
  xxl: "var(--shadow-xxl)"
};

export const brand = {
  navy: "#0b3658",
  white: "#ffffff"
};