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
