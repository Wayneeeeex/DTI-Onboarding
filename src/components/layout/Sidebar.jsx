import { useState, useRef, useEffect } from "react";
import { Anchor, LogOut, Send, Loader2 } from "lucide-react";
import { C, brand } from "../../lib/theme";
import { navItemsForRole } from "../../lib/navConfig";
import { api } from "../../lib/api";
import logo from "../../assets/logo.png";

export default function Sidebar({
  active,
  onNav,
  onLogout,
  user,
  simulatedRole,
  setSimulatedRole
}) {
  const activeRole = (user.role === "DEVELOPER" && simulatedRole && simulatedRole !== "DEVELOPER") ? simulatedRole : user.role;
  const hasProgress = typeof user.progressPercent === "number";
  const navItems = navItemsForRole(activeRole);

  return <aside style={{
    width: 264,
    minWidth: 264,
    height: "100vh",
    background: C.canvas,
    borderRight: `1px solid ${C.seaFog}`,
    display: "flex",
    flexDirection: "column",
    fontFamily: "Figtree, sans-serif",
    position: "sticky",
    top: 0,
    overflow: "hidden"
  }}>
    {/* logo */}
    <div style={{
      padding: "22px 20px 18px",
      borderBottom: `1px solid ${C.seaFog}`,
      display: "flex",
      alignItems: "center",
      gap: 11
    }}>
      <div style={{
        width: 38,
        height: 38,
        borderRadius: 11,
        background: C.canvas,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }}>
        <img src={logo} alt="Company logo" style={{
          width: 34,
          height: 34,
          objectFit: "contain"
        }} />
      </div>
      <div>
        <div style={{
          fontSize: 14,
          fontWeight: 800,
          color: C.midnight,
          letterSpacing: "-0.025em",
          lineHeight: 1.2
        }}>
          DTI Region - XI
        </div>
        <div style={{
          fontSize: 10,
          fontWeight: 600,
          color: C.slate,
          letterSpacing: "0.07em",
          textTransform: "uppercase"
        }}>
          Onboarding System
        </div>
      </div>
    </div>

    {/* Role Switcher for Developer */}
    {user.role === "DEVELOPER" && (
      <div style={{
        padding: "10px 12px 14px",
        borderBottom: `1px solid ${C.seaFog}`,
        display: "flex", flexDirection: "column", gap: 8
      }}>
        <label style={{ fontSize: 10, fontWeight: 800, color: C.slate, textTransform: "uppercase", display: "block" }}>
          ⚙️ Superdev Testing Tools
        </label>
        <select
          value={simulatedRole}
          onChange={(e) => {
            setSimulatedRole(e.target.value);
            // Reset active page to dashboard to avoid rendering a missing page
            sessionStorage.setItem("dti_onboarding_active_page", "dashboard");
            window.location.reload();
          }}
          style={{
            width: "100%", padding: "6px 10px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
            fontSize: 12, fontWeight: 700, background: C.canvas, color: C.midnight, cursor: "pointer"
          }}
        >
          <option value="DEVELOPER">Developer (All Access)</option>
          <option value="EMPLOYEE">Simulate: Employee</option>
          <option value="SUPERVISOR">Simulate: Supervisor</option>
          <option value="ADMIN">Simulate: Admin</option>
        </select>
        <button
          onClick={async () => {
            if (!window.confirm("🔄 Reset your test onboarding progress back to 0% for testing?")) return;
            try {
              const token = localStorage.getItem("dti_onboarding_token");
              if (token) {
                await api.onboarding.resetProgress(token);
              }
              alert("✅ Test progress reset to 0%! Page will now refresh.");
              window.location.reload();
            } catch (err) {
              alert("Failed to reset test progress.");
            }
          }}
          style={{
            width: "100%", padding: "6px 10px", borderRadius: 8,
            border: `1px dashed ${C.signal}`, background: C.ice,
            color: C.signal, fontSize: 11.5, fontWeight: 700,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6
          }}
        >
          🔄 Reset My Test Progress
        </button>
      </div>
    )}

    {/* nav */}
    <nav style={{
      padding: "16px 12px 0"
    }}>
      <div style={{
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: "0.14em",
        color: C.slate,
        textTransform: "uppercase",
        padding: "0 10px",
        marginBottom: 8
      }}>
        Navigation
      </div>
      <div style={{
        display: "flex",
        flexDirection: "column",
        gap: 3
      }}>
        {navItems.map(({
          id,
          icon: Icon,
          label
        }) => {
          const isActive = active === id;
          return <button key={id} onClick={() => onNav(id)} style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px",
            borderRadius: 24,
            border: "none",
            cursor: "pointer",
            fontFamily: "Figtree, sans-serif",
            fontSize: 14,
            fontWeight: isActive ? 700 : 400,
            color: isActive ? C.midnight : C.slate,
            background: isActive ? C.ice : "transparent",
            transition: "all 0.14s",
            textAlign: "left",
            width: "100%"
          }} onMouseEnter={e => {
            if (!isActive) e.currentTarget.style.background = "#f5f9fc";
          }} onMouseLeave={e => {
            if (!isActive) e.currentTarget.style.background = "transparent";
          }}>
            <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
            <span style={{
              flex: 1
            }}>{label}</span>
            {isActive && <div style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: C.signal,
              flexShrink: 0
            }} />}
          </button>;
        })}
      </div>
    </nav>

    {/* progress card */}
    {activeRole?.toUpperCase() === "EMPLOYEE" && (
      <div style={{
        margin: "16px 12px 0"
      }}>
        <div style={{
          background: brand.navy,
          borderRadius: 16,
          padding: "16px",
          position: "relative",
          overflow: "hidden"
        }}>
          <div style={{
            position: "absolute",
            top: -24,
            right: -24,
            width: 100,
            height: 100,
            borderRadius: "50%",
            border: "1px solid rgba(78,154,217,0.15)",
            pointerEvents: "none"
          }} />
          <div style={{
            fontSize: 11,
            fontWeight: 700,
            color: "rgba(255,255,255,0.5)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: 8
          }}>
            Overall Progress
          </div>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginBottom: 10
          }}>
            <span style={{
              fontSize: 28,
              fontWeight: 800,
              color: brand.white,
              letterSpacing: "-0.04em",
              lineHeight: 1
            }}>
              {hasProgress ? `${user.progressPercent}%` : "—"}
            </span>
            <span style={{
              fontSize: 11,
              color: "rgba(255,255,255,0.5)"
            }}>
              {hasProgress ? `${user.stepsComplete} of ${user.stepsTotal} steps` : "No data yet"}
            </span>
          </div>
          <div style={{
            height: 5,
            background: "rgba(255,255,255,0.12)",
            borderRadius: 99,
            overflow: "hidden"
          }}>
            <div style={{
              width: hasProgress ? `${user.progressPercent}%` : "0%",
              height: "100%",
              background: C.signal,
              borderRadius: 99,
              transition: "width 0.5s ease"
            }} />
          </div>
        </div>
      </div>
    )}

    <div style={{
      flex: 1
    }} />

    <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
  </aside>;
}