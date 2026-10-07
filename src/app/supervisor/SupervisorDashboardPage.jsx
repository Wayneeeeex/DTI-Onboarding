import { useState, useEffect } from "react";
import { Users, Calendar, CheckCircle2, ArrowRight, ShieldCheck, Play, ChevronLeft, ChevronRight, Video, X } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

function getEmbedInfo(url) {
  if (!url) return null;
  const cleanUrl = url.trim();

  const ytMatch = cleanUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const origin = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';
    return {
      type: 'iframe',
      url: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1${origin ? `&origin=${origin}` : ''}`
    };
  }

  const gdriveMatch = cleanUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^"&?\/\s]+)/i);
  if (gdriveMatch && gdriveMatch[1]) {
    return {
      type: 'iframe',
      url: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview`
    };
  }

  const vimeoMatch = cleanUrl.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'iframe',
      url: `https://player.vimeo.com/video/${vimeoMatch[1]}`
    };
  }

  return {
    type: 'video',
    url: cleanUrl
  };
}

export default function SupervisorDashboardPage({ user, token, onNavigate }) {
  const [supervisees, setSupervisees] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [learningVideos, setLearningVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeVideoModal, setActiveVideoModal] = useState(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const { isDark } = useTheme();

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const [superviseesRes, meetingsRes, videosRes] = await Promise.all([
          api.supervisor.getSupervisees(token),
          api.supervisor.getMeetings(token),
          api.supervisor.getLearningVideos(token).catch(() => ({ videos: [] }))
        ]);
        if (!cancelled) {
          setSupervisees(superviseesRes.supervisees || []);
          setMeetings(meetingsRes.meetings || []);
          setLearningVideos(videosRes.videos || []);
        }
      } catch (err) {
        console.warn("[supervisor] failed to load dashboard metrics:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, [token]);

  // Section 4.1 Glitch Fix: Robust meeting status and completion checking
  const isMeetingCompleted = (m) => m.status === 'COMPLETED' || (!!m.completedAt && m.completedAt !== '0000-00-00 00:00:00' && !String(m.completedAt).startsWith('0000'));
  const activeSuperviseesCount = supervisees.length;
  const completedMeetingsCount = meetings.filter(isMeetingCompleted).length;
  // Accurate count of scheduled / active meetings without date-string discrepancy
  const scheduledMeetingsCount = meetings.filter(m => m.status === 'SCHEDULED' || (!isMeetingCompleted(m) && m.status !== 'MISSED')).length;

  const statCards = [
    { label: "Active Supervisees", value: activeSuperviseesCount, icon: Users, color: C.signal, route: "supervisees" },
    { label: "Scheduled Meetings", value: scheduledMeetingsCount, icon: Calendar, color: C.teal, route: "meetings" },
    { label: "Completed Milestones", value: completedMeetingsCount, icon: CheckCircle2, color: C.midnight, route: "supervisees" }
  ];

  const actionCards = [
    {
      id: "supervisees",
      title: "Employee Progress Tracker",
      desc: "Check requirement checklists and evaluate phase advancement criteria for onboarding employees.",
      icon: Users,
      accent: C.signal
    },
    {
      id: "meetings",
      title: "Schedule & Complete Coaching",
      desc: "Log target setting and recurring coaching milestones to unblock progress criteria.",
      icon: Calendar,
      accent: C.teal
    }
  ];

  const getIconBg = (colorVal) => {
    if (colorVal === C.signal) {
      return isDark ? "rgba(109, 180, 240, 0.16)" : "rgba(78, 154, 217, 0.12)";
    }
    if (colorVal === C.teal) {
      return isDark ? "rgba(91, 201, 199, 0.16)" : "rgba(66, 179, 177, 0.12)";
    }
    return isDark ? "rgba(232, 240, 248, 0.16)" : "rgba(11, 54, 88, 0.12)";
  };

  // Video carousel navigation
  const prevSlide = () => {
    setCarouselIndex(prev => (prev === 0 ? Math.max(0, learningVideos.length - 1) : prev - 1));
  };
  const nextSlide = () => {
    setCarouselIndex(prev => (prev >= learningVideos.length - 1 ? 0 : prev + 1));
  };

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 4 }}>
          {new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h1 style={{ fontSize: 30, fontWeight: 800, color: C.midnight, letterSpacing: "-0.04em", margin: 0, lineHeight: 1.1 }}>
            Welcome, {(user.fullName || "Supervisor").split(" ")[0]}.
          </h1>
          <span style={{
            background: C.ice,
            color: C.signal,
            padding: "4px 10px",
            borderRadius: 20,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.03em",
            textTransform: "uppercase",
            display: "inline-flex",
            alignItems: "center",
            gap: 4
          }}>
            <ShieldCheck size={12} />
            Supervisor Mode
          </span>
        </div>
        <p style={{ fontSize: 14, color: C.slate, marginTop: 8, fontWeight: 400 }}>
          Track and mentor your onboarding team through target setting, journals, and phase advancement.
        </p>
      </div>

      {/* ── Clickable Stats Strip (Section 4.1) ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18, marginBottom: 32 }}>
        {statCards.map(s => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              onClick={() => onNavigate?.(s.route)}
              style={{
                background: C.canvas,
                borderRadius: 18,
                padding: "20px 24px",
                boxShadow: shadow.card,
                border: `1px solid ${C.seaFog}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = "translateY(-2px)";
                e.currentTarget.style.boxShadow = shadow.md;
                e.currentTarget.style.borderColor = s.color;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = shadow.card;
                e.currentTarget.style.borderColor = C.seaFog;
              }}
              title={`Click to view ${s.label}`}
            >
              <div>
                <div style={{ fontSize: 32, fontWeight: 800, color: s.color, letterSpacing: "-0.04em", lineHeight: 1, marginBottom: 6 }}>
                  {loading ? "—" : s.value}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.slate, display: "flex", alignItems: "center", gap: 4 }}>
                  <span>{s.label}</span>
                  <ArrowRight size={12} style={{ opacity: 0.5 }} />
                </div>
              </div>
              <div style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: getIconBg(s.color),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: s.color
              }}>
                <Icon size={20} strokeWidth={2.2} />
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Action Panel ── */}
      <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
        Quick Management Tools
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 18, marginBottom: 36 }}>
        {actionCards.map(({ id, icon: Icon, title, desc, accent }) => (
          <div key={id} onClick={() => onNavigate(id)} style={{
            background: C.canvas,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            padding: "24px 28px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 20,
            transition: "all 0.2s ease"
          }} onMouseEnter={e => {
            e.currentTarget.style.boxShadow = shadow.md;
            e.currentTarget.style.transform = "translateY(-2px)";
          }} onMouseLeave={e => {
            e.currentTarget.style.boxShadow = shadow.card;
            e.currentTarget.style.transform = "translateY(0)";
          }}>
            <div style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: getIconBg(accent),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}>
              <Icon size={22} color={accent} strokeWidth={2} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>{title}</div>
              <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.5 }}>{desc}</div>
            </div>
            <ArrowRight size={18} color={C.slate} />
          </div>
        ))}
      </div>

      {/* ── Supervisor Learning & Mentoring Video Carousel (New Feature 4.1) ── */}
      <div style={{ marginTop: 24, marginBottom: 40 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
              Supervisor Coaching & Mentoring Guides
            </h2>
            <p style={{ fontSize: 12, color: C.slate, margin: "4px 0 0" }}>
              Leadership, performance management, and effective onboarding coaching resources.
            </p>
          </div>
          {learningVideos.length > 2 && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={prevSlide}
                style={{
                  width: 32, height: 32, borderRadius: "50%", border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center"
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={nextSlide}
                style={{
                  width: 32, height: 32, borderRadius: "50%", border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center"
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>

        {learningVideos.length === 0 ? (
          <div style={{
            background: C.canvas, border: `1px dashed ${C.seaFog}`, borderRadius: 18,
            padding: "36px 24px", textAlign: "center", color: C.slate
          }}>
            <Video size={36} style={{ margin: "0 auto 8px", opacity: 0.5 }} />
            <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>No Learning Videos Configured Yet</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>System administrators can add leadership and coaching guides via Homepage Config.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
            {learningVideos.map((video) => (
              <div
                key={video.id}
                onClick={() => setActiveVideoModal(video)}
                style={{
                  background: C.canvas, borderRadius: 18, border: `1px solid ${C.seaFog}`,
                  boxShadow: shadow.card, overflow: "hidden", cursor: "pointer",
                  display: "flex", flexDirection: "column", transition: "all 0.2s ease"
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = "translateY(-3px)";
                  e.currentTarget.style.boxShadow = shadow.md;
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = shadow.card;
                }}
              >
                <div style={{
                  height: 140, background: "linear-gradient(135deg, #051427 0%, #0a2540 100%)",
                  display: "flex", alignItems: "center", justifyContent: "center", position: "relative"
                }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: "50%", background: "rgba(255,255,255,0.2)",
                    backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", boxShadow: "0 4px 14px rgba(0,0,0,0.3)"
                  }}>
                    <Play size={22} fill="#fff" style={{ marginLeft: 2 }} />
                  </div>
                  <span style={{
                    position: "absolute", bottom: 10, right: 12, background: "rgba(0,0,0,0.6)",
                    color: "#fff", fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 6
                  }}>
                    Guide Video
                  </span>
                </div>
                <div style={{ padding: "16px 18px", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                  <div>
                    <h3 style={{ fontSize: 14, fontWeight: 700, color: C.midnight, margin: "0 0 6px" }}>
                      {video.title}
                    </h3>
                    <p style={{ fontSize: 12, color: C.slate, margin: 0, lineHeight: 1.5 }}>
                      {video.description || "Coaching & mentorship video lesson."}
                    </p>
                  </div>
                  <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 6, color: C.signal, fontSize: 12, fontWeight: 700 }}>
                    Watch Guide <ArrowRight size={14} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Learning Video Player Modal ── */}
      {activeVideoModal && (
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 1200,
            background: "rgba(6, 13, 23, 0.75)", backdropFilter: "blur(8px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}
          onClick={() => setActiveVideoModal(null)}
        >
          <div
            style={{
              width: "100%", maxWidth: 800, background: isDark ? "#101d2b" : "#ffffff",
              borderRadius: 20, overflow: "hidden", border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.4)"
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{
              padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between",
              borderBottom: `1px solid ${C.seaFog}`
            }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                  {activeVideoModal.title}
                </h3>
                <div style={{ fontSize: 12, color: C.slate }}>{activeVideoModal.description}</div>
              </div>
              <button
                onClick={() => setActiveVideoModal(null)}
                style={{ background: "none", border: "none", color: C.slate, cursor: "pointer", padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, background: "#000" }}>
              {(() => {
                const info = getEmbedInfo(activeVideoModal.videoUrl);
                if (!info) return null;
                if (info.type === 'iframe') {
                  return (
                    <iframe
                      title={activeVideoModal.title}
                      src={info.url}
                      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  );
                }
                return (
                  <video
                    src={info.url}
                    controls
                    autoPlay
                    playsInline
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
