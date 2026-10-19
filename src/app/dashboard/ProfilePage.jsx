import { useState } from "react";
import { C, shadow } from "../../lib/theme";
import { initialsOf, formatShortDate } from "../../lib/utils";
import { OFFICE_NAME, OFFICE_ADDRESS } from "../../lib/office";
import {
  ShieldCheck, Mail, MapPin, Briefcase, Fingerprint, CalendarDays,
  UserCog, Users, Check, X, Pencil, Globe2
} from "lucide-react";

const ROLE_LABELS = {
  EMPLOYEE: "Employee",
  SUPERVISOR: "Supervisor",
  ADMIN: "Administrator",
  DEVELOPER: "Developer",
};

// Accent gradient. Deliberately used ONLY where no text or icon sits on top
// (the banner strip, the avatar ring, the progress stroke). Anything carrying
// a glyph or label uses a tinted surface with coloured text instead, because
// white on --signal is only ~2.6:1 in the light theme.
const ACCENT = `linear-gradient(135deg, ${C.signal} 0%, ${C.teal} 100%)`;

// A single definition row. Returns null when the value is missing, so fields
// with no data are dropped instead of rendering as a column of dashes.
function DetailRow({ icon: Icon, label, value, sub }) {
  if (!value) return null;
  return (
    <div style={{ display: "flex", gap: 11, alignItems: "flex-start", minWidth: 0 }}>
      <div style={{
        width: 34, height: 34, borderRadius: 10, flexShrink: 0,
        background: C.bg, border: `1px solid ${C.seaFog}`, color: C.slate,
        display: "flex", alignItems: "center", justifyContent: "center"
      }}>
        <Icon size={16} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.11em", color: C.slate, textTransform: "uppercase" }}>
          {label}
        </div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.midnight, marginTop: 1, wordBreak: "break-word" }}>
          {value}
        </div>
        {sub && <div style={{ fontSize: 11, color: C.slate, marginTop: 1, wordBreak: "break-word" }}>{sub}</div>}
      </div>
    </div>
  );
}

function StatePill({ on, onLabel, offLabel }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10, padding: "11px 13px",
      borderRadius: 12, background: C.bg, border: `1px solid ${C.seaFog}`
    }}>
      <span style={{
        width: 26, height: 26, borderRadius: 8, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: on ? C.tealTint : C.canvas,
        color: on ? C.teal : C.slate,
        border: `1px solid ${on ? "transparent" : C.seaFog}`
      }}>
        {on ? <Check size={13} /> : <X size={13} />}
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.midnight }}>{on ? onLabel : offLabel}</div>
        <div style={{ fontSize: 10.5, color: C.slate, fontWeight: 600 }}>
          {on ? "Enabled" : "Not enabled"}
        </div>
      </div>
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div style={{
      background: C.canvas, borderRadius: 18, boxShadow: shadow.card,
      border: `1px solid ${C.seaFog}`, overflow: "hidden", ...style
    }}>
      {children}
    </div>
  );
}

function CardHeader({ icon: Icon, title, subtitle }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10,
      padding: "15px 20px", borderBottom: `1px solid ${C.seaFog}`
    }}>
      <span style={{
        width: 30, height: 30, borderRadius: 9, flexShrink: 0,
        background: C.bg, color: C.signal, border: `1px solid ${C.seaFog}`,
        display: "flex", alignItems: "center", justifyContent: "center"
      }}>
        <Icon size={15} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: C.midnight, letterSpacing: "-0.01em" }}>{title}</div>
        {subtitle && <div style={{ fontSize: 11, color: C.slate, marginTop: 1 }}>{subtitle}</div>}
      </div>
    </div>
  );
}

export default function ProfilePage({ user, onSaveProfile }) {
  // Division and Office Location are HR facts, not self-service fields: the
  // division is set by an administrator and the office is a single fixed site.
  // So the only editable value left is the display name.
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName || "");

  const handleSave = () => {
    const trimmed = fullName.trim();
    if (!trimmed) return;
    if (onSaveProfile) onSaveProfile({ fullName: trimmed });
    setIsEditing(false);
  };

  const handleCancel = () => {
    setFullName(user.fullName || "");
    setIsEditing(false);
  };

  const stepsComplete = user.stepsComplete ?? 0;
  const stepsTotal = user.stepsTotal ?? 0;
  // Reuse the backend percentage so the ring can never disagree with the
  // dashboard; fall back to computing it when the field is absent.
  const progress = user.progressPercent
    ?? (stepsTotal > 0 ? Math.round((stepsComplete / stepsTotal) * 100) : 0);
  const pct = Math.min(100, Math.max(0, progress));

  const settings = user.settings || {};
  const roleLabel = ROLE_LABELS[user.role] || user.role || "";

  // Employment details, in reading order. Entries with no value are filtered out.
  const employmentDetails = [
    { icon: Fingerprint, label: "Employee ID", value: user.employeeId },
    { icon: Mail, label: "Government Email", value: user.email },
    // Read-only: administrators set the division in Users & Assignments.
    { icon: Briefcase, label: "Division", value: user.division },
    // Single-office deployment, so this is a constant rather than user data.
    { icon: MapPin, label: "Office Location", value: OFFICE_NAME, sub: OFFICE_ADDRESS },
    { icon: CalendarDays, label: "Official Start Date", value: user.startDate ? formatShortDate(user.startDate) : null },
    { icon: UserCog, label: "Line Manager", value: user.supervisor?.fullName, sub: user.supervisor?.email },
    { icon: Users, label: "Peer Partner", value: user.peerPartner?.fullName, sub: user.peerPartner?.email },
  ].filter(d => d.value);

  const circumference = 2 * Math.PI * 34;

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Page header */}
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <h1 style={{ fontSize: 27, fontWeight: 800, color: C.midnight, letterSpacing: "-0.035em", margin: 0 }}>
          My Profile
        </h1>
        <span style={{ fontSize: 12.5, color: C.slate, fontWeight: 600 }}>
          Your employment record and account settings at a glance
        </span>
      </div>

      {/* Identity banner -- full width, so the row is never half empty */}
      <Card style={{ marginBottom: 18 }}>
        <div style={{ height: 5, background: ACCENT }} />
        <div style={{
          padding: "22px 24px", display: "flex", alignItems: "center",
          gap: 22, flexWrap: "wrap"
        }}>
          <div style={{
            width: 84, height: 84, borderRadius: "50%", flexShrink: 0, padding: 4, background: ACCENT
          }}>
            <div style={{
              width: "100%", height: "100%", borderRadius: "50%", background: C.canvas,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 27, fontWeight: 800, color: C.midnight
            }}>
              {initialsOf(isEditing ? fullName : user.fullName)}
            </div>
          </div>

          <div style={{ flex: "1 1 220px", minWidth: 0 }}>
            {isEditing ? (
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoFocus
                aria-label="Full name"
                placeholder="Full Name"
                style={{
                  width: "100%", maxWidth: 340, padding: "10px 14px", borderRadius: 10,
                  border: `1.5px solid ${C.signal}`, fontFamily: "Figtree, sans-serif",
                  fontSize: 18, fontWeight: 800, color: C.midnight,
                  background: C.canvas, boxSizing: "border-box"
                }}
              />
            ) : (
              <>
                <div style={{ fontSize: 21, fontWeight: 800, color: C.midnight, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  {user.fullName}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7, flexWrap: "wrap" }}>
                  <span style={{
                    padding: "3px 10px", borderRadius: 999, fontSize: 10.5, fontWeight: 800,
                    letterSpacing: "0.07em", textTransform: "uppercase",
                    background: C.bg, color: C.signal, border: `1px solid ${C.seaFog}`
                  }}>
                    {roleLabel}
                  </span>
                  {user.employeeId && (
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.slate }}>{user.employeeId}</span>
                  )}
                </div>
              </>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              {isEditing ? (
                <>
                  <button
                    onClick={handleSave}
                    disabled={!fullName.trim()}
                    style={{
                      padding: "9px 20px", borderRadius: 999, border: "none",
                      background: C.midnight, color: C.canvas, fontFamily: "Figtree, sans-serif",
                      fontSize: 12.5, fontWeight: 700, cursor: fullName.trim() ? "pointer" : "not-allowed",
                      opacity: fullName.trim() ? 1 : 0.5
                    }}
                  >
                    Save
                  </button>
                  <button
                    onClick={handleCancel}
                    style={{
                      padding: "9px 20px", borderRadius: 999, border: `1.5px solid ${C.seaFog}`,
                      background: "transparent", color: C.slate, fontFamily: "Figtree, sans-serif",
                      fontSize: 12.5, fontWeight: 700, cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  style={{
                    padding: "9px 18px", borderRadius: 999, border: `1.5px solid ${C.seaFog}`,
                    background: "transparent", color: C.midnight, fontFamily: "Figtree, sans-serif",
                    fontSize: 12.5, fontWeight: 700, cursor: "pointer",
                    display: "inline-flex", alignItems: "center", gap: 6
                  }}
                >
                  <Pencil size={13} /> Edit Name
                </button>
              )}
            </div>
          </div>

          {/* Progress ring */}
          {stepsTotal > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
              <div style={{ position: "relative", width: 84, height: 84 }}>
                <svg width="84" height="84" viewBox="0 0 84 84" style={{ transform: "rotate(-90deg)" }}>
                  <circle cx="42" cy="42" r="34" fill="none" stroke={C.seaFog} strokeWidth="8" />
                  <circle
                    cx="42" cy="42" r="34" fill="none" stroke="url(#profileAccent)" strokeWidth="8" strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - pct / 100)}
                    style={{ transition: "stroke-dashoffset 700ms cubic-bezier(0.4,0,0.2,1)" }}
                  />
                  <defs>
                    <linearGradient id="profileAccent" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={C.signal} />
                      <stop offset="100%" stopColor={C.teal} />
                    </linearGradient>
                  </defs>
                </svg>
                <div style={{
                  position: "absolute", inset: 0, display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center"
                }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: C.midnight, lineHeight: 1 }}>{pct}%</div>
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.11em", color: C.slate, textTransform: "uppercase" }}>
                  Onboarding
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginTop: 3, whiteSpace: "nowrap" }}>
                  {stepsComplete} of {stepsTotal} steps
                </div>
                <div style={{ fontSize: 11, color: C.slate, marginTop: 1, whiteSpace: "nowrap" }}>
                  {pct >= 100 ? "All requirements met" : "In progress"}
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Two cards that fill the remaining width side by side */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
        <Card>
          <CardHeader icon={Briefcase} title="Employment Details" subtitle="Maintained by your administrator" />
          <div style={{ padding: "20px 20px 22px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "18px 20px" }}>
            <DetailRow icon={ShieldCheck} label="Role" value={roleLabel} />
            {employmentDetails.map(d => <DetailRow key={d.label} {...d} />)}
            {employmentDetails.length === 0 && !roleLabel && (
              <div style={{ fontSize: 13, color: C.slate }}>No employment details have been assigned yet.</div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader icon={ShieldCheck} title="Account & Security" subtitle="Change these any time under Settings" />
          <div style={{ padding: "20px 20px 22px", display: "flex", flexDirection: "column", gap: 10 }}>
            <StatePill
              on={Boolean(settings.twoFactorEnabled)}
              onLabel="Two-Factor Auth On"
              offLabel="Two-Factor Auth Off"
            />
            <StatePill
              on={Boolean(settings.emailNotifications)}
              onLabel="Email Notifications On"
              offLabel="Email Notifications Off"
            />
            <div style={{
              display: "flex", alignItems: "center", gap: 10, padding: "11px 13px",
              borderRadius: 12, background: C.bg, border: `1px solid ${C.seaFog}`
            }}>
              <span style={{
                width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
                background: C.canvas, color: C.slate, border: `1px solid ${C.seaFog}`
              }}>
                <Globe2 size={13} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.midnight }}>
                  {settings.timezone || "Not set"}
                </div>
                <div style={{ fontSize: 10.5, color: C.slate, fontWeight: 600 }}>Timezone</div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}