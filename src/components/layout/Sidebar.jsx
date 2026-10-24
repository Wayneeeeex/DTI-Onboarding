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
          DTI Region 11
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
        {(() => {
          // Insert a section header the first time each `group` label appears
          const shownGroups = [];
          const rows = [];
          navItems.forEach(({ id, icon: Icon, label, group }) => {
            if (group && !shownGroups.includes(group)) {
              shownGroups.push(group);
              rows.push({ header: group, key: `group-${group}` });
            }
            rows.push({ item: { id, icon: Icon, label } });
          });
          return rows.map(row => {
            if (row.header) {
              return <div key={row.key} style={{
                fontSize: 9,
                fontWeight: 700,
                letterSpacing: "0.14em",
                color: C.slate,
                textTransform: "uppercase",
                padding: "0 10px",
                margin: "14px 0 6px"
              }}>
                {row.header}
              </div>;
            }
            const { id, icon: Icon, label } = row.item;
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
            if (!isActive) e.currentTarget.style.background = C.ice;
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
          })
        })()}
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