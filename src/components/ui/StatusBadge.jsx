import { CheckCircle2, Clock, AlertCircle, MoreHorizontal, Lock } from "lucide-react";
import { C } from "../../lib/theme";

const statusConfig = {
  completed: {
    label: "Completed",
    color: C.teal,
    bg: C.tealTint,
    Icon: ({
      size = 11
    }) => <CheckCircle2 size={size} />
  },
  "in-progress": {
    label: "In Progress",
    color: C.signal,
    bg: C.ice,
    Icon: ({
      size = 11
    }) => <Clock size={size} />
  },
  "action-required": {
    label: "Action Required",
    color: C.red,
    bg: C.redTint,
    Icon: ({
      size = 11
    }) => <AlertCircle size={size} />
  },
  locked: {
    label: "Locked",
    color: C.slate,
    bg: C.bg,
    Icon: ({
      size = 11
    }) => <Lock size={size} />
  },
  "not-started": {
    label: "Not Started",
    color: C.slate,
    bg: C.seaFog,
    Icon: ({
      size = 11
    }) => <MoreHorizontal size={size} />
  }
};

export default function StatusBadge({
  type,
  status
}) {
  const sKey = (type || status || "").toString().toLowerCase().replace(/_/g, "-");
  const badgeConfig = statusConfig[sKey] || statusConfig["not-started"];
  const {
    label,
    color,
    bg,
    Icon
  } = badgeConfig;
  return <span style={{
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 10px 4px 8px",
    borderRadius: 5,
    background: bg,
    color,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.01em",
    border: `1px solid ${color}22`,
    whiteSpace: "nowrap"
  }}>
      <Icon size={11} />
      {label}
    </span>;
}
