import { useFeedback } from "../../lib/feedback";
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
  Video,
  MapPin,
  Users,
  TrendingUp,
  Layers
} from "lucide-react";
import { C, shadow, brand } from "../../lib/theme";
import { api } from "../../lib/api";
import { moduleIconMap, moduleAccent, formatShortDate } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";
import ModuleCard from "../../components/ModuleCard";
import { useTheme } from "../../lib/ThemeContext";
import { greetingForTime, selectNextStep, upcomingMeetings as getUpcomingMeetings } from "../../lib/employeeJourney";

function getEmbedInfo(url) {
  if (!url) return null;
  const cleanUrl = url.trim();

  // YouTube
  const ytMatch = cleanUrl.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const origin = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';
    return {
      type: 'iframe',
      url: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1${origin ? `&origin=${origin}` : ''}`
    };
  }

  // Google Drive
  const gdriveMatch = cleanUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^"&?/\s]+)/i);
  if (gdriveMatch && gdriveMatch[1]) {
    return {
      type: 'iframe',
      url: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview`
    };
  }

  // Vimeo
  const vimeoMatch = cleanUrl.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'iframe',
      url: `https://player.vimeo.com/video/${vimeoMatch[1]}`
    };
  }

  // Direct video file (.mp4, .webm, etc.) or storage path
  const isDirect = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(cleanUrl) || cleanUrl.startsWith('/uploads') || cleanUrl.includes('/storage/v1/object/public/');
  if (isDirect) {
    return {
      type: 'video',
      url: cleanUrl
    };
  }

  if (cleanUrl.includes('embed') || cleanUrl.includes('player')) {
    return {
      type: 'iframe',
      url: cleanUrl
    };
  }

  return {
    type: 'video',
    url: cleanUrl
  };
}

export default function DashboardPage({
  user,
  token,
  modules,
  meetings = [],
  checklist = [],
  loadingModules,
  modulesError,
  onOpenModule,
  onViewAllModules,
  onNavigate,
  onNextStep
}) {
  const { notify } = useFeedback();
  const { isDark } = useTheme();
  const hasModules = modules.length > 0;
  const now = new Date();
  const currentPhase = checklist.find(phase => phase.isCurrent);
  const requirements = checklist.filter(phase => phase.order <= (currentPhase?.order ?? 0)).flatMap(phase => phase.requirements || []);
  const revisions = requirements.filter(requirement => requirement.status === "REJECTED_NEEDS_REVISION");
  const revisedModuleIds = new Set(revisions.map(requirement => requirement.moduleId).filter(Boolean));
  const nextStep = selectNextStep({ modules, meetings, checklist, now });
  // Missed/postponed sessions are actionable too, so they belong alongside
  // rejected-requirement modules in Urgent Actions rather than sitting in the
  // meetings table unnoticed.
  const missedMeetings = meetings.filter(m =>
    !m.completedAt && ((m.status || "").toUpperCase() === "MISSED" ||
      ((m.status || "").toUpperCase() === "POSTPONED" && new Date(String(m.scheduledAt || "").replace(" ", "T")) < now))
  );
  const urgentModules = modules.filter(m => m.status === "action-required");
  const urgentCount = revisions.length + urgentModules.filter(module => !revisedModuleIds.has(module.id)).length + missedMeetings.length;
  const completedCount = modules.filter(m => m.status === "completed").length;
  const firstUrgent = (revisions[0] ? { title: revisions[0].title, desc: revisions[0].feedback || "Review the requested changes in your checklist." } : null) || urgentModules[0] || (missedMeetings[0] ? { title: missedMeetings[0].meetingType, desc: `This session was marked ${(missedMeetings[0].status || "").toLowerCase()}. Ask your supervisor to reschedule it.` } : null);
  const hasProgress = typeof user.progressPercent === "number";

  const upcomingMeetings = getUpcomingMeetings(meetings, now);
  const sortedUpcoming = upcomingMeetings;
  const nextMeeting = sortedUpcoming[0];

  const [activeVideoTab, setActiveVideoTab] = useState("welcome");
  const [isNarrow, setIsNarrow] = useState(window.innerWidth < 992);
  const [config, setConfig] = useState(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [filterUrgent, setFilterUrgent] = useState(false);

  const openUrgentActions = () => {
    if (revisions.length > 0) {
      if (onNextStep) onNextStep({ target: "checklist", requirementId: revisions[0].id });
      else onNavigate?.("checklist");
    } else if (urgentModules.length > 0) {
      setFilterUrgent(true);
      document.getElementById("modules-section")?.scrollIntoView({ behavior: "smooth" });
    } else {
      onNavigate?.(missedMeetings.length > 0 ? "meetings" : "checklist");
    }
  };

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

  const activeEmbedInfo = getEmbedInfo(activeVideoUrl);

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
          {greetingForTime(now)}, {(user.fullName || "there").split(" ")[0]}.
        </h1>
        <p style={{
          fontSize: 14,
          color: C.slate,
          marginTop: 6,
          fontWeight: 400
        }}>
          {loadingModules ? "Loading your onboarding status…" : urgentCount > 0 ? <>
            You have{" "}
            <strong 
              role="button" tabIndex={0}
              onClick={openUrgentActions}
              onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openUrgentActions(); } }}
              style={{
                color: C.red,
                fontWeight: 700,
                cursor: "pointer",
                textDecoration: "underline"
              }}
              title="Click to view urgent action items"
            >
              {urgentCount} urgent action{urgentCount === 1 ? "" : "s"}
            </strong>{" "}
            requiring your attention.
          </> : hasModules || checklist.length > 0 ? "Check your next step below to continue onboarding." : "Your onboarding team will assign your tasks here."}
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
        Start Date: {user.startDate ? formatShortDate(user.startDate) : "Not yet set"}
      </div>
    </div>
    <section aria-label="Your next step" style={{
      background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18,
      padding: "22px 24px", marginBottom: 28, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24
    }}>
      <div style={{ minWidth: 0 }}>
        <h2 style={{ fontSize: 13, fontWeight: 700, color: C.slate, margin: "0 0 8px" }}>Your next step</h2>
        <h3 style={{ fontSize: 19, color: C.midnight, margin: "0 0 6px", overflowWrap: "anywhere" }}>
          {loadingModules ? "Loading your next step…" : modulesError ? "Your onboarding details are unavailable" : nextStep.title}
        </h3>
        <p style={{ fontSize: 13, color: C.slate, lineHeight: 1.6, margin: 0 }}>
          {loadingModules ? "Checking your assigned tasks and submissions." : modulesError ? "Please reload your dashboard to try again." : nextStep.description}
        </p>
      </div>
      {!loadingModules && !modulesError && <button type="button" className="ui-button-primary"
        style={{ flexShrink: 0 }} onClick={() => onNextStep ? onNextStep(nextStep) : onNavigate?.(nextStep.target)}>
        {nextStep.label}
      </button>}
    </section>
    {/* stat strip */}
    <div style={{
      display: "grid",
      gridTemplateColumns: isNarrow ? "repeat(2, 1fr)" : "repeat(4, 1fr)",
      gap: 16,
      marginBottom: 28
    }}>
      {[{
        label: "Modules Complete",
        value: hasModules ? `${completedCount}` : "—",
        sub: hasModules ? `of ${modules.length} modules` : "no modules yet",
        color: C.teal,
        bar: hasModules ? completedCount / modules.length * 100 : 0,
        icon: CheckCircle2,
        onClick: () => {
          if (onViewAllModules) onViewAllModules();
          else onNavigate?.("modules");
        },
        title: "Click to view modules"
      }, {
        label: "Urgent Actions",
        value: `${urgentCount}`,
        sub: urgentCount > 0 ? "view items needing attention" : "no urgent actions",
        color: C.red,
        bar: Math.min(100, urgentCount / Math.max(1, modules.length + requirements.length + missedMeetings.length) * 100),
        icon: AlertCircle,
        onClick: openUrgentActions,
        title: "Click to filter urgent actions"
      }, {
        label: "Completion Rate",
        value: hasProgress ? `${user.progressPercent}%` : "—",
        sub: hasProgress ? "overall onboarding progress" : "not available yet",
        color: C.signal,
        bar: hasProgress ? user.progressPercent : 0,
        icon: TrendingUp,
        onClick: () => onNavigate?.("checklist"),
        title: "Click to open checklist and progress"
      }, {
        label: "Steps Complete",
        value: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? `${user.stepsComplete} / ${user.stepsTotal}` : "—",
        sub: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? `${Math.max(0, user.stepsTotal - user.stepsComplete)} steps remaining` : "not available yet",
        color: C.teal,
        bar: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? user.stepsComplete / Math.max(user.stepsTotal, 1) * 100 : 0,
        icon: Layers,
        onClick: () => onNavigate?.("checklist"),
        title: "Click to view detailed checklist steps"
      }].map(s => {
        const StatIcon = s.icon;
        return (
          <div 
            key={s.label} 
            className="glass-card-elevated" 
            onClick={s.onClick}
            title={s.title}
            style={{
              padding: "20px 22px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              cursor: s.onClick ? "pointer" : "default",
              transition: "transform 0.15s ease, box-shadow 0.15s ease"
            }}
            onMouseEnter={e => {
              if (s.onClick) {
                e.currentTarget.style.transform = "translateY(-2px)";
              }
            }}
            onMouseLeave={e => {
              if (s.onClick) {
                e.currentTarget.style.transform = "translateY(0)";
              }
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <div style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: C.slate,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em"
                }}>
                  {s.label}
                </div>
                <div style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  background: `${s.color}15`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}>
                  <StatIcon size={16} color={s.color} />
                </div>
              </div>

              <div style={{
                fontSize: 32,
                fontWeight: 800,
                color: loadingModules ? C.slate : s.color,
                letterSpacing: "-0.04em",
                lineHeight: 1,
                marginBottom: 6
              }}>
                {loadingModules ? "—" : s.value}
              </div>

              <div style={{
                fontSize: 11,
                color: C.slate,
                marginBottom: 14,
                fontWeight: 500
              }}>
                {loadingModules ? "loading…" : s.sub}
              </div>
            </div>

            <div style={{
              height: 4,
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
          </div>
        );
      })}
    </div>

    {/* ── Welcome Videos & Quick Links Section ── */}
    <div style={{
      display: "grid",
      gridTemplateColumns: isNarrow ? "1fr" : "2.5fr 1.2fr",
      gap: 20,
      marginBottom: 28
    }}>
      {/* Left Column: Orientation Videos Playlist */}
      <div className="glass-card-elevated" style={{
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
            ) : activeEmbedInfo ? (
              activeEmbedInfo.type === 'iframe' ? (
                <iframe
                  title={activeVideoTab}
                  src={activeEmbedInfo.url}
                  style={{ border: "none", width: "100%", height: "100%", position: "absolute", top: 0, left: 0 }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={activeEmbedInfo.url}
                  controls
                  playsInline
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
                  background: C.bg,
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
        <div className="glass-card-elevated" style={{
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
            background: C.ice,
            pointerEvents: "none"
          }} />

          <div>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: C.ice,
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
                notify("HRIS integration link is not configured yet.", "info");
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
        <div className="glass-card-elevated" style={{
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
            color: isDark ? "rgba(255, 255, 255, 1)" : C.ice,
            pointerEvents: "none"
          }}>
            <Sparkles size={28} />
          </div>

          <div>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: isDark ? "rgba(255,255,255,0.15)" : "rgba(212,24,61,0.1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: isDark ? "#ffffff" : C.red,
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
        <div className="glass-card-elevated" style={{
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
                      color: C.canvas,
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
    {(() => {
      const displayedModules = filterUrgent ? modules.filter(m => m.status === "action-required") : modules;

      return (
        <>
          <div id="modules-section" style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{
                fontSize: 17,
                fontWeight: 700,
                color: C.midnight,
                margin: 0,
                letterSpacing: "-0.02em"
              }}>
                {filterUrgent ? "Needed Actions (Urgent Modules)" : "Onboarding Modules"}
              </h2>
              {filterUrgent && (
                <span style={{
                  background: C.redTint, color: C.red, padding: "3px 10px", borderRadius: 12,
                  fontSize: 11, fontWeight: 700, border: "1px solid rgba(212,24,61,0.25)"
                }}>
                  {displayedModules.length} Required
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {filterUrgent && (
                <span onClick={() => setFilterUrgent(false)} style={{
                  fontSize: 12, color: C.slate, fontWeight: 600, cursor: "pointer", textDecoration: "underline"
                }}>
                  Show All Modules ({modules.length})
                </span>
              )}
              <span onClick={onViewAllModules} style={{
                fontSize: 12,
                color: C.signalText,
                fontWeight: 600,
                cursor: "pointer"
              }}>
                View all →
              </span>
            </div>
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
          </div> : !loadingModules && displayedModules.length === 0 ? <div style={{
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
              {filterUrgent ? "No urgent action items required" : "No onboarding modules yet"}
            </div>
            <div style={{
              fontSize: 12,
              color: C.slate
            }}>
              {filterUrgent ? "You have no rejected or pending action items requiring immediate revision." : "Once your modules are assigned, they'll show up here."}
            </div>
          </div> : <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 18,
            marginBottom: 28,
            opacity: loadingModules ? 0.6 : 1,
            transition: "opacity 0.2s"
          }}>
            {displayedModules.map(mod => <ModuleCard key={mod.id} mod={mod} onOpen={onOpenModule} />)}
          </div>}
        </>
      );
    })()}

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
            {firstUrgent ? `Action Required — ${firstUrgent.title}` : hasModules ? "Your onboarding" : "Nothing to show yet"}
          </div>
          <h2 style={{
            fontSize: 22,
            fontWeight: 800,
            color: brand.white,
            letterSpacing: "-0.035em",
            margin: "0 0 8px",
            lineHeight: 1.2
          }}>
            {firstUrgent ? firstUrgent.title : hasModules ? "Review your onboarding checklist" : "Your onboarding modules will appear here"}
          </h2>
          <p style={{
            fontSize: 13,
            color: "rgba(255, 255, 255, 0.78)",
            margin: 0,
            lineHeight: 1.6,
            fontWeight: 400
          }}>
            {firstUrgent ? (firstUrgent.desc || firstUrgent.description || "Review your checklist for the requested changes.") : hasModules ? "Keep checking back for new modules as your onboarding progresses." : "Once your team assigns onboarding tasks, they'll be listed above."}
          </p>
          {/* Always rendered: the whole sentence used to be hidden behind a null check,
            leaving a blank gap for accounts with no recorded start date. */}
          <div style={{
            marginTop: 10,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "rgba(255, 255, 255, 0.12)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            padding: "4px 12px",
            borderRadius: 8,
            fontSize: 12,
            color: "#ffffff"
          }}>
            <span style={{ color: "rgba(255, 255, 255, 0.7)" }}>Official Start Date:</span>
            <strong style={{ color: user.startDate ? "#38bdf8" : "rgba(255,255,255,0.55)", fontWeight: 700 }}>
              {user.startDate ? formatShortDate(user.startDate) : "Not yet set"}
            </strong>
          </div>
        </div>

        {firstUrgent && <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flexShrink: 0
        }}>
          <button type="button" onClick={openUrgentActions} style={{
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


  </div>;
}
