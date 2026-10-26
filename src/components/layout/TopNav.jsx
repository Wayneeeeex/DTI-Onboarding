import { useState } from "react";
import { Bell, X, ChevronDown, Loader2, LogOut, Sun, Moon, Menu } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { useTheme } from "../../lib/ThemeContext";
import { initialsOf } from "../../lib/utils";

export default function TopNav({
  user,
  notifications = [],
  notificationsMeta,
  notificationsLoadingMore = false,
  onNotificationsLoadMore,
  onLogout,
  onToggleSidebar,
  isMobile
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();
  return <header style={{
    height: 64,
    background: C.canvas,
    borderBottom: `1px solid ${C.seaFog}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: isMobile ? "0 16px" : "0 28px",
    position: "sticky",
    top: 0,
    zIndex: 20,
    fontFamily: "Figtree, sans-serif"
  }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {isMobile && (
          <button
            onClick={onToggleSidebar}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              display: "flex",
              color: C.midnight,
              padding: 0
            }}
          >
            <Menu size={20} />
          </button>
        )}
        <div>
          <div style={{
            fontSize: isMobile ? 13 : 16,
            fontWeight: 800,
            color: C.midnight,
            letterSpacing: "-0.025em",
            lineHeight: 1.2
          }}>
            {isMobile ? "DTI Region 11" : "Department of Trade and Industry Region 11"}
          </div>
        </div>
      </div>

      <div style={{
      display: "flex",
      alignItems: "center",
      gap: 10
    }}>

        {/* dark mode toggle */}
        <button
          onClick={toggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          style={{
            width: 38,
            height: 38,
            borderRadius: 11,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: C.slate
          }}
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* notifications */}
        <div style={{
        position: "relative"
      }}>
          <button onClick={() => setNotifOpen(v => !v)} style={{
          width: 38,
          height: 38,
          borderRadius: 11,
          border: `1px solid ${C.seaFog}`,
          background: C.canvas,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: C.slate,
          position: "relative"
        }}>
            <Bell size={16} />
            {notifications.length > 0 && <span style={{
            position: "absolute",
            top: 7,
            right: 7,
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: C.red,
            border: `2px solid ${C.canvas}`
          }} />}
          </button>

          {notifOpen && <div style={{
          position: "absolute",
          top: "calc(100% + 8px)",
          right: 0,
          width: 300,
          background: C.canvas,
          borderRadius: 16,
          boxShadow: shadow.xl,
          border: `1px solid ${C.seaFog}`,
          overflow: "hidden",
          zIndex: 100
        }}>
              <div style={{
            padding: "14px 18px 10px",
            borderBottom: `1px solid ${C.seaFog}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
          }}>
                <span style={{
              fontSize: 13,
              fontWeight: 700,
              color: C.midnight
            }}>
                  Notifications
                </span>
                <button onClick={() => setNotifOpen(false)} style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: C.slate,
              display: "flex"
            }}>
                  <X size={14} />
                </button>
              </div>
              {notifications.length === 0 ? <div style={{
            padding: "24px 18px",
            textAlign: "center",
            fontSize: 12,
            color: C.slate
          }}>
                  You're all caught up. No notifications yet.
                </div> : notifications.map((n, i) => <div key={i} style={{
            padding: "12px 18px",
            borderBottom: i < notifications.length - 1 ? `1px solid ${C.seaFog}` : "none",
            display: "flex",
            gap: 10,
            alignItems: "flex-start"
          }}>
                  <div style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: n.urgent ? C.red : C.signal,
              marginTop: 4,
              flexShrink: 0
            }} />
                  <div style={{
              flex: 1
            }}>
                    <div style={{
                fontSize: 12,
                color: C.midnight,
                lineHeight: 1.45,
                fontWeight: 400
              }}>
                      {n.text}
                    </div>
                    <div style={{
                fontSize: 11,
                color: C.slate,
                marginTop: 3
              }}>
                      {n.time}
                    </div>
                  </div>
                </div>)}
              {notificationsMeta?.hasMore && (
                <div style={{
                  padding: "10px 18px",
                  borderTop: `1px solid ${C.seaFog}`,
                  textAlign: "center"
                }}>
                  <button
                    onClick={() => onNotificationsLoadMore?.(notificationsMeta)}
                    disabled={notificationsLoadingMore}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: notificationsLoadingMore ? "wait" : "pointer",
                      color: C.midnight,
                      fontSize: 12,
                      fontWeight: 700,
                      fontFamily: "Figtree, sans-serif",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6
                    }}
                  >
                    {notificationsLoadingMore
                      ? <Loader2 className="animate-spin" size={13} />
                      : <ChevronDown size={13} />}
                    {notificationsLoadingMore ? "Loading..." : "Load older"}
                  </button>
                </div>
              )}
            </div>}
        </div>

        {/* avatar */}
        <div style={{
        position: "relative"
      }}>
          <div onClick={() => setProfileOpen(v => !v)} style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "5px 12px 5px 5px",
          borderRadius: 32,
          border: `1px solid ${C.seaFog}`,
          cursor: "pointer"
        }}>
            <div style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            background: C.signal,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
            fontWeight: 800,
            color: C.canvas,
            flexShrink: 0
          }}>
              {initialsOf(user.fullName)}
            </div>
            <div>
              <div style={{
              fontSize: 12,
              fontWeight: 700,
              color: C.midnight,
              lineHeight: 1.2
            }}>
                {user.fullName || "—"}
              </div>
              <div style={{
              fontSize: 10,
              color: C.slate
            }}>
                {/* Division when the account has one; admins/supervisors sit
                    outside divisions, so they show their role instead of the
                    bare dash. */}
                {user.division ||
                  ((user.role === "ADMIN" || user.role === "SUPERVISOR")
                    ? user.role.charAt(0) + user.role.slice(1).toLowerCase()
                    : "—")}
              </div>
            </div>
            <ChevronDown size={12} color={C.slate} style={{
            marginLeft: 2,
            transform: profileOpen ? "rotate(180deg)" : "none",
            transition: "transform 0.15s"
          }} />
          </div>

          {profileOpen && <>
              {/* click-away layer */}
              <div onClick={() => setProfileOpen(false)} style={{
            position: "fixed",
            inset: 0,
            zIndex: 99
          }} />
              <div style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            width: 180,
            background: C.canvas,
            borderRadius: 14,
            boxShadow: shadow.xl,
            border: `1px solid ${C.seaFog}`,
            overflow: "hidden",
            zIndex: 100
          }}>
                <button onClick={() => {
              setProfileOpen(false);
              onLogout?.();
            }} style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              width: "100%",
              padding: "12px 16px",
              border: "none",
              background: "none",
              cursor: "pointer",
              fontFamily: "Figtree, sans-serif",
              fontSize: 13,
              fontWeight: 600,
              color: C.red,
              textAlign: "left"
            }} onMouseEnter={e => {
              e.currentTarget.style.background = C.bg;
            }} onMouseLeave={e => {
              e.currentTarget.style.background = "none";
            }}>
                  <LogOut size={15} />
                  Sign Out
                </button>
              </div>
            </>}
        </div>
      </div>
    </header>;
}