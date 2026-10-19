import { Shield, FileText, Building2, Settings, Star, User } from "lucide-react";
import { C } from "./theme";

// Maps a module's `iconKey` (from the backend) to a lucide-react icon.
export const moduleIconMap = {
  shield: Shield,
  file: FileText,
  building: Building2,
  settings: Settings,
  star: Star,
  user: User
};

export function moduleAccent(status) {
  const s = (status || "").toString().toLowerCase().replace(/_/g, "-");
  if (s === "action-required") return {
    color: C.red,
    bg: C.redTint
  };
  if (s === "completed") return {
    color: C.teal,
    bg: C.tealTint
  };
  return {
    color: C.signal,
    bg: C.ice
  };
}

// Formats a backend 'YYYY-MM-DD' (or 'YYYY-MM-DD HH:MM:SS') string for display.
// Built from parts rather than `new Date(str)`, which would parse the value as
// UTC and shift the day backwards for users east of Greenwich.
export function formatShortDate(value) {
  if (!value) return "";
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(value);
  const [, y, mo, d] = m;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthName = months[Number(mo) - 1] || mo;
  return `${monthName} ${Number(d)}, ${y}`;
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

// Splits a backend 'YYYY-MM-DD...' string into numeric month/year without any
// Date parsing (which would re-interpret the value as UTC and can shift the
// month/year across a boundary for users east of Greenwich).
export function monthYearOf(value) {
  if (!value) return { month: null, year: null };
  const m = String(value).match(/^(\d{4})-(\d{2})/);
  if (!m) return { month: null, year: null };
  return { month: Number(m[2]), year: Number(m[1]) };
}

export function initialsOf(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function cls(...s) {
  return s.filter(Boolean).join(" ");
}
