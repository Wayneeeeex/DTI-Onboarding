import { useState, useEffect } from "react";
import {
  Waves,
  FileText,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Play,
  Loader2,
  Laptop,
  ExternalLink,
  Sparkles,
  MessageSquare,
  Video
} from "lucide-react";
import { C, shadow, brand } from "../../lib/theme";
import { api } from "../../lib/api";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";
import ModuleCard from "../../components/ModuleCard";

function getEmbedUrl(url) {
  if (!url) return null;
  const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
  if (ytMatch && ytMatch[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }
  const vimeoMatch = url.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }
  return url;
}

export default function DashboardPage({
  user,
  token,
  modules,
  meetings = [],
  loadingModules,
  modulesError,
  onOpenModule,
  onViewAllModules
}) {
  const hasModules = modules.length > 0;
  const urgentCount = modules.filter(m => m.status === "action-required").length;
  const completedCount = modules.filter(m => m.status === "completed").length;
  const firstUrgent = modules.find(m => m.status === "action-required");
  const hasProgress = typeof user.progressPercent === "number";

  const upcomingMeetings = meetings.filter(m => m.completedAt === null);
  const sortedUpcoming = [...upcomingMeetings].sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
  const nextMeeting = sortedUpcoming[0];

  const [activeVideoTab, setActiveVideoTab] = useState("welcome");
  const [isNarrow, setIsNarrow] = useState(window.innerWidth < 992);
  const [config, setConfig] = useState(null);
  const [loadingConfig, setLoadingConfig] = useState(true);

  useEffect(() => {
    const handleResize = () => {
      setIsNarrow(window.innerWidth < 992);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    async function loadConfig() {
      try {
        const { config: fetched } = await api.employee.getHomepageConfig(token);
        if (!cancelled) setConfig(fetched);
      } catch (err) {
        console.warn("Failed to load homepage config on dashboard:", err);
      } finally {
        if (!cancelled) setLoadingConfig(false);
      }
    }
    loadConfig();
    return () => { cancelled = true; };
  }, [token]);

  const activeVideoUrl = activeVideoTab === "welcome"
    ? config?.welcomeVideoUrl
    : activeVideoTab === "tour"
    ? config?.tourVideoUrl
    : config?.historyVideoUrl;

  const activeEmbedUrl = getEmbedUrl(activeVideoUrl);

  return <div style={{
    fontFamily: "Figtree, sans-serif"
  }}>
      {/* welcome header */}
      <div style={{
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "space-between",
      marginBottom: 28,
      flexWrap: "wrap",
      gap: 12
    }}>
        <div>
          <div style={{
          fontSize: 12,
          fontWeight: 600,
          color: C.slate,
          marginBottom: 4
        }}>
            {new Date().toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
          })}
          </div>
          <h1 style={{
          fontSize: 30,
          fontWeight: 800,
          color: C.midnight,
          letterSpacing: "-0.04em",
          margin: 0,
          lineHeight: 1.1
        }}>
            Good morning, {(user.fullName || "there").split(" ")[0]}.
          </h1>
          <p style={{
          fontSize: 14,
          color: C.slate,
          marginTop: 6,
          fontWeight: 400
        }}>
            {loadingModules ? "Loading your onboarding status…" : hasModules ? <>
                You have{" "}
                <strong style={{
              color: C.red,
              fontWeight: 700
            }}>
                  {urgentCount} urgent action{urgentCount === 1 ? "" : "s"}
                </strong>{" "}
                requiring your attention.
              </> : "No onboarding modules have been assigned to you yet."}
          </p>
        </div>
        <div style={{
        padding: "10px 18px",
        borderRadius: 12,
        background: C.ice,
        border: `1px solid ${C.seaFog}`,
        fontSize: 12,
        color: C.midnight,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        gap: 7,
        whiteSpace: "nowrap"
      }}>
          <Waves size={14} color={C.signal} />
          Start Date: {user.startDate || "—"}
        </div>
      </div>

      {/* meeting notification banner */}
      {nextMeeting && (
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: C.ice,
          borderLeft: `5px solid ${C.signal}`,
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 28,
          boxShadow: shadow.card,
          gap: 12,
          flexWrap: "wrap"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              background: "rgba(78,154,217,0.16)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: C.signal
            }}>
              <Video size={18} />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                Upcoming Scheduled Onboarding Meeting
              </div>
              <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>
                You have an <strong>{nextMeeting.meetingType.replace('_', ' ')}</strong> scheduled with <strong>{nextMeeting.organizer?.fullName || "your Supervisor"}</strong> on <strong>{new Date(nextMeeting.scheduledAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>.
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <a 
              href="https://meet.google.com" 
              target="_blank" 
              rel="noreferrer"
              style={{
                background: C.signal,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "8px 16px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 6
              }}
            >
              Join Meeting <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

      {/* stat strip */}
      <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(4, 1fr)",
      gap: 14,
      marginBottom: 28
    }}>
        {[{
        label: "Tasks Complete",
        value: hasModules ? `${completedCount}` : "—",
        sub: hasModules ? `of ${modules.length} modules` : "no modules yet",
        color: C.teal,
        bar: hasModules ? completedCount / modules.length * 100 : 0
      }, {
        label: "Urgent Actions",
        value: hasModules ? `${urgentCount}` : "—",
        sub: hasModules ? "need attention" : "no modules yet",
        color: C.red,
        bar: hasModules ? urgentCount / modules.length * 100 : 0
      }, {
        label: "Completion Rate",
        value: hasProgress ? `${user.progressPercent}%` : "—",
        sub: hasProgress ? "above cohort avg." : "not available yet",
        color: C.midnight,
        bar: hasProgress ? user.progressPercent : 0
      }, {
        label: "Steps Complete",
        value: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? `${user.stepsComplete}/${user.stepsTotal}` : "—",
        sub: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? "overall onboarding" : "not available yet",
        color: C.signal,
        bar: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? user.stepsComplete / Math.max(user.stepsTotal, 1) * 100 : 0
      }].map(s => <div key={s.label} style={{
        background: C.canvas,
        borderRadius: 18,
        padding: "18px 20px",
        boxShadow: shadow.card,
        border: `1px solid ${C.seaFog}`
      }}>
            <div style={{
          fontSize: 30,
          fontWeight: 800,
          color: loadingModules ? C.slate : s.color,
          letterSpacing: "-0.04em",
          lineHeight: 1,
          marginBottom: 4
        }}>
              {loadingModules ? "—" : s.value}
            </div>
            <div style={{
          fontSize: 12,
          fontWeight: 700,
          color: C.midnight
        }}>
              {s.label}
            </div>
            <div style={{
          fontSize: 11,
          color: C.slate,
          marginTop: 1,
          marginBottom: 10
        }}>
              {loadingModules ? "loading…" : s.sub}
            </div>
            <div style={{
          height: 3,
          background: C.seaFog,
          borderRadius: 99,
          overflow: "hidden"
        }}>
              <div style={{
            width: `${loadingModules ? 0 : s.bar}%`,
            height: "100%",
            background: s.color,
            borderRadius: 99,
            transition: "width 0.5s ease"
          }} />
            </div>
          </div>)}
      </div>

      {/* ── Welcome Videos & Quick Links Section ── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: isNarrow ? "1fr" : "2.5fr 1.2fr",
        gap: 20,
        marginBottom: 28
      }}>
        {/* Left Column: Orientation Videos Playlist */}
        <div style={{
          background: C.canvas,
          borderRadius: 20,
          border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card,
          padding: 24,
          display: "flex",
          flexDirection: "column",
          gap: 16
        }}>
          <div>
            <h2 style={{
              fontSize: 16,
              fontWeight: 700,
              color: C.midnight,
              margin: 0,
              letterSpacing: "-0.02em"
            }}>
              Orientation & Welcome Videos
            </h2>
            <p style={{ fontSize: 12, color: C.slate, margin: "4px 0 0" }}>
              Watch these videos to get familiar with our team, space, and culture.
            </p>
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns: isNarrow ? "1fr" : "1.2fr 2fr",
            gap: 16,
            minHeight: 260
          }}>
            {/* Playlist Sidebar */}
            <div style={{
              display: "flex",
              flexDirection: isNarrow ? "row" : "column",
              gap: 8,
              flexWrap: "wrap",
              alignContent: "flex-start"
            }}>
              {[
                { id: "welcome", label: "RD Welcome Video", desc: "Regional Director message" },
                { id: "tour", label: "Tour of DTI 11", desc: "Virtual office walkthrough" },
                { id: "history", label: "DTI History & Mandate", desc: "Our history and purpose" }
              ].map(item => {
                const isActive = activeVideoTab === item.id;
                const hasUrl = item.id === "welcome" ? config?.welcomeVideoUrl : item.id === "tour" ? config?.tourVideoUrl : config?.historyVideoUrl;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveVideoTab(item.id)}
                    style={{
                      flex: isNarrow ? "1 1 120px" : "none",
                      width: isNarrow ? "auto" : "100%",
                      textAlign: "left",
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: `1px solid ${isActive ? C.signal : C.seaFog}`,
                      background: isActive ? C.ice : C.canvas,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                      transition: "all 0.15s",
                      position: "relative",
                      boxSizing: "border-box"
                    }}
                  >
                    <span style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: isActive ? C.signal : C.midnight,
                      display: "flex",
                      alignItems: "center",
                      gap: 6
                    }}>
                      <Play size={10} fill={isActive ? C.signal : "none"} />
                      {item.label}
                    </span>
                    <span style={{ fontSize: 10, color: C.slate }}>
                      {item.desc}
                    </span>
                    {!hasUrl && !loadingConfig && (
                      <span style={{
                        position: "absolute",
                        top: 6,
                        right: 8,
                        fontSize: 9,
                        color: C.red,
                        fontWeight: 600,
                        background: C.redTint,
                        padding: "1px 5px",
                        borderRadius: 4
                      }}>
                        Pending
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Video Player Frame */}
            <div style={{
              background: C.bg,
              borderRadius: 14,
              border: `1px solid ${C.seaFog}`,
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              aspectRatio: "16/9"
            }}>
              {loadingConfig ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, color: C.slate }}>
                  <Loader2 size={24} style={{ animation: "spin 1s linear infinite" }} />
                  <span style={{ fontSize: 11 }}>Loading videos...</span>
                </div>
              ) : activeEmbedUrl ? (
                activeEmbedUrl.includes("://") ? (
                  <iframe
                    title={activeVideoTab}
                    src={activeEmbedUrl}
                    style={{ border: "none", width: "100%", height: "100%", position: "absolute", top: 0, left: 0 }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video
                    src={activeEmbedUrl}
                    controls
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                )
              ) : (
                <div style={{
                  padding: 24,
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  height: "100%",
                  boxSizing: "border-box"
                }}>
                  <div style={{
                    width: 42,
                    height: 42,
                    borderRadius: "50%",
                    background: `${C.slate}15`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: C.slate
                  }}>
                    <Video size={20} />
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>Video not uploaded yet</div>
                  <div style={{ fontSize: 11, color: C.slate, maxWidth: 220 }}>
                    Our administrators are preparing this content. Please check back shortly!
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Quick Links & HeRO AI */}
        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 16
        }}>
          {/* HRIS Card */}
          <div style={{
            background: C.canvas,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            padding: 20,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flex: 1,
            position: "relative",
            overflow: "hidden"
          }}>
            {/* Background elements */}
            <div style={{
              position: "absolute",
              right: -10,
              bottom: -10,
              width: 90,
              height: 90,
              borderRadius: "50%",
              background: `${C.signal}05`,
              pointerEvents: "none"
            }} />
            
            <div>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: `${C.signal}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: C.signal,
                marginBottom: 12
              }}>
                <Laptop size={18} />
              </div>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>
                HRIS Portal
              </h3>
              <p style={{ fontSize: 11, color: C.slate, margin: 0, lineHeight: 1.4 }}>
                Access your official employee profile, attendance sheets, and benefits portal.
              </p>
            </div>
            
            <a
              href={config?.hrisLink || "#"}
              target={config?.hrisLink ? "_blank" : "_self"}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!config?.hrisLink) {
                  e.preventDefault();
                  alert("HRIS integration link is not configured yet.");
                }
              }}
              style={{
                marginTop: 14,
                width: "100%",
                padding: "10px 0",
                borderRadius: 10,
                border: "none",
                background: config?.hrisLink ? C.signal : C.seaFog,
                color: config?.hrisLink ? "#fff" : C.slate,
                fontSize: 12,
                fontWeight: 600,
                cursor: config?.hrisLink ? "pointer" : "default",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                textDecoration: "none",
                textAlign: "center",
                boxShadow: config?.hrisLink ? "0 4px 12px rgba(78,154,217,0.2)" : "none"
              }}
            >
              Open HRIS Portal <ExternalLink size={12} />
            </a>
          </div>

          {/* HeRO AI Card */}
          <div style={{
            background: `linear-gradient(135deg, ${C.canvas} 0%, ${C.ice} 100%)`,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            padding: 20,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            flex: 1,
            position: "relative",
            overflow: "hidden"
          }}>
            {/* Sparkles background effect */}
            <div style={{
              position: "absolute",
              right: 12,
              top: 12,
              color: `${C.signal}18`,
              pointerEvents: "none"
            }}>
              <Sparkles size={28} />
            </div>

            <div>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "rgba(212,24,61,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: C.red,
                marginBottom: 12
              }}>
                <Sparkles size={18} />
              </div>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>
                Ask HeRO AI
              </h3>
              <p style={{ fontSize: 11, color: C.slate, margin: 0, lineHeight: 1.4 }}>
                Get instant answers about requirements, department guides, and onboarding tasks.
              </p>
            </div>

            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open-hero-ai"))}
              style={{
                marginTop: 14,
                width: "100%",
                padding: "10px 0",
                borderRadius: 10,
                border: `1px solid ${C.seaFog}`,
                background: C.canvas,
                color: C.midnight,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                transition: "all 0.15s"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = C.ice;
                e.currentTarget.style.borderColor = C.signal;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = C.canvas;
                e.currentTarget.style.borderColor = C.seaFog;
              }}
            >
              Chat with HeRO AI <MessageSquare size={12} />
            </button>
          </div>

          {/* Upcoming Meetings Card */}
          <div style={{
            background: C.canvas,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            padding: 20,
            display: "flex",
            flexDirection: "column",
            gap: 12
          }}>
            <h3 style={{
              fontSize: 14,
              fontWeight: 800,
              color: C.midnight,
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 6
            }}>
              <Video size={16} color={C.signal} /> Upcoming Meetings
            </h3>

            {upcomingMeetings.length === 0 ? (
              <div style={{
                fontSize: 12,
                color: C.slate,
                padding: "8px 0",
                fontStyle: "italic"
              }}>
                No meetings scheduled.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {sortedUpcoming.slice(0, 3).map(m => (
                  <div key={m.id} style={{
                    padding: 12,
                    borderRadius: 10,
                    background: C.ice,
                    border: `1px solid ${C.seaFog}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: C.midnight }}>
                        {m.meetingType.replace('_', ' ')}
                      </span>
                      <span style={{
                        fontSize: 10,
                        background: C.signal,
                        color: "#fff",
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontWeight: 700
                      }}>
                        Scheduled
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: C.slate }}>
                      Organizer: {m.organizer?.fullName || "Supervisor"}
                    </div>
                    <div style={{ fontSize: 11, color: C.midnight, fontWeight: 600 }}>
                      {new Date(m.scheduledAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>

      {/* module grid heading */}
      <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 16
    }}>
        <h2 style={{
        fontSize: 17,
        fontWeight: 700,
        color: C.midnight,
        margin: 0,
        letterSpacing: "-0.02em"
      }}>
          Onboarding Modules
        </h2>
        <span onClick={onViewAllModules} style={{
        fontSize: 12,
        color: C.signal,
        fontWeight: 600,
        cursor: "pointer"
      }}>
          View all →
        </span>
      </div>

      {/* module cards */}
      {modulesError ? <div style={{
      background: C.canvas,
      border: "1px solid rgba(212,24,61,0.22)",
      borderRadius: 18,
      padding: "20px 24px",
      color: C.red,
      fontSize: 13,
      fontWeight: 500,
      marginBottom: 28
    }}>
          {modulesError}
        </div> : !loadingModules && !hasModules ? <div style={{
      background: C.canvas,
      border: `1px dashed ${C.seaFog}`,
      borderRadius: 20,
      padding: "40px 24px",
      textAlign: "center",
      marginBottom: 28
    }}>
          <div style={{
        fontSize: 14,
        fontWeight: 700,
        color: C.midnight,
        marginBottom: 4
      }}>
            No onboarding modules yet
          </div>
          <div style={{
        fontSize: 12,
        color: C.slate
      }}>
            Once your modules are assigned, they'll show up here.
          </div>
        </div> : <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: 18,
      marginBottom: 28,
      opacity: loadingModules ? 0.6 : 1,
      transition: "opacity 0.2s"
    }}>
        {modules.map(mod => <ModuleCard key={mod.id} mod={mod} onOpen={onOpenModule} />)}
      </div>}

      {/* ── Dark CTA Banner ── */}
      <div style={{
      background: brand.navy,
      borderRadius: 20,
      padding: "0",
      display: "flex",
      alignItems: "stretch",
      overflow: "hidden",
      position: "relative",
      minHeight: 140,
      boxShadow: shadow.xxl,
    }}>
        <div style={{
        width: 6,
        background: C.signal,
        flexShrink: 0
      }} />

        <div style={{
        flex: 1,
        padding: "32px 36px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24,
        position: "relative",
        zIndex: 1,
        flexWrap: "wrap"
      }}>
          {[280, 200, 130].map((d, i) => <div key={i} style={{
          position: "absolute",
          right: 60 + i * -20,
          top: "50%",
          transform: "translateY(-50%)",
          width: d,
          height: d,
          borderRadius: "50%",
          border: `1px solid rgba(78,154,217,${0.05 + i * 0.03})`,
          pointerEvents: "none"
        }} />)}

          <div style={{
          maxWidth: 560
        }}>
            <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 11px",
            borderRadius: 20,
            background: "rgba(212,24,61,0.18)",
            border: "1px solid rgba(212,24,61,0.25)",
            color: "#f8899e",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.10em",
            textTransform: "uppercase",
            marginBottom: 12
          }}>
              <AlertCircle size={9} />
              {firstUrgent ? `Action Required — ${firstUrgent.title}` : hasModules ? "You're all caught up" : "Nothing to show yet"}
            </div>
            <h2 style={{
            fontSize: 22,
            fontWeight: 800,
            color: brand.white,
            letterSpacing: "-0.035em",
            margin: "0 0 8px",
            lineHeight: 1.2
          }}>
              {firstUrgent ? firstUrgent.title : hasModules ? "Every milestone is on track" : "Your onboarding modules will appear here"}
            </h2>
            <p style={{
            fontSize: 13,
            color: C.slate,
            margin: 0,
            lineHeight: 1.6,
            fontWeight: 400
          }}>
              {firstUrgent ? firstUrgent.desc : hasModules ? "Keep checking back for new modules as your onboarding progresses." : "Once your team assigns onboarding tasks, they'll be listed above."}
              {user.startDate && <>
                  {" "}Your start date is{" "}
                  <strong style={{
                color: C.midnight,
                fontWeight: 600
              }}>
                    {user.startDate}
                  </strong>
                  .
                </>}
            </p>
          </div>

          {firstUrgent && <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flexShrink: 0
        }}>
            <button style={{
            padding: "14px 28px",
            borderRadius: 24,
            border: `1px solid ${C.seaFog}`,
            background: C.signal,
            color: brand.white,
            fontFamily: "Figtree, sans-serif",
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 4px 20px rgba(78,154,217,0.40)",
            whiteSpace: "nowrap",
            transition: "all 0.18s"
          }} onMouseEnter={e => {
            e.currentTarget.style.background = "#3a87c5";
          }} onMouseLeave={e => {
            e.currentTarget.style.background = C.signal;
          }}>
              Take Action <ArrowRight size={15} />
            </button>
            <button style={{
            padding: "10px 28px",
            borderRadius: 24,
            border: "1px solid rgba(255,255,255,0.16)",
            background: "transparent",
            color: "rgba(255,255,255,0.60)",
            fontFamily: "Figtree, sans-serif",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap"
          }}>
              Remind me later
            </button>
          </div>}
        </div>
      </div>

      {/* Developer QA Testing Controls */}
      {user.role === "DEVELOPER" && (
        <div style={{
          marginTop: 28,
          padding: 24,
          background: C.canvas,
          border: `1px dashed ${C.seaFog}`,
          borderRadius: 18,
          boxShadow: shadow.card
        }}>
          <h4 style={{ fontSize: 14, fontWeight: 800, color: C.midnight, margin: "0 0 4px", display: "flex", alignItems: "center", gap: 6 }}>
            <AlertCircle size={16} color={C.signal} /> Developer QA Controls (Dashboard Panel)
          </h4>
          <p style={{ fontSize: 12, color: C.slate, margin: "0 0 16px" }}>
            Use these controls to test your progress bars, dashboard metrics, and onboarding flows.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button
              onClick={async () => {
                if (confirm("Reset all onboarding data (submissions, journals, meetings, modules) and start over?")) {
                  try {
                    await api.employee.qaReset(token);
                    alert("Onboarding progress reset successfully!");
                    window.location.reload();
                  } catch {
                    alert("Reset failed.");
                  }
                }
              }}
              style={{
                background: C.red, color: "#fff", border: "none", borderRadius: 8,
                padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer",
                boxShadow: "0 2px 6px rgba(212,24,61,0.2)"
              }}
            >
              Reset All Progress
            </button>

            <button
              onClick={async () => {
                try {
                  const { checklist: phasesList } = await api.employee.getChecklist(token);
                  const current = phasesList?.find(p => p.isCurrent);
                  if (current) {
                    await api.employee.qaCompletePhase(token, current.name);
                    alert(`Completed criteria for phase: ${current.name}`);
                    window.location.reload();
                  } else {
                    alert("No active phase found (onboarding may be complete).");
                  }
                } catch {
                  alert("Failed to advance phase.");
                }
              }}
              style={{
                background: C.canvas, border: `1px solid ${C.seaFog}`, color: C.midnight,
                borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer"
              }}
            >
              Complete Current Phase
            </button>

            <button
              onClick={async () => {
                try {
                  await api.employee.qaCompleteModule(token);
                  alert("Completed the next onboarding module!");
                  window.location.reload();
                } catch {
                  alert("Failed to complete module.");
                }
              }}
              style={{
                background: C.canvas, border: `1px solid ${C.seaFog}`, color: C.midnight,
                borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer"
              }}
            >
              Complete Next Module
            </button>

            <button
              onClick={async () => {
                try {
                  await api.employee.qaRejectRequirement(token);
                  alert("Rejected first requirement! The corresponding module will now show 'Action Required' status.");
                  window.location.reload();
                } catch {
                  alert("Failed to reject requirement.");
                }
              }}
              style={{
                background: C.canvas, border: `1px solid ${C.seaFog}`, color: C.midnight,
                borderRadius: 8, padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer"
              }}
            >
              Reject First Req (Set Urgent)
            </button>
          </div>
        </div>
      )}
    </div>;
}