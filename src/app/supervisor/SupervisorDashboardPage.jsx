import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import {
  Users, Calendar, CheckCircle2, ArrowRight, ShieldCheck, Play,
  ChevronLeft, ChevronRight, Video, X, Plus, Trash2, ExternalLink,
  Sparkles, Loader2
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

function getEmbedInfo(url) {
  if (!url) return null;
  const cleanUrl = url.trim();

  const ytMatch = cleanUrl.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i);
  if (ytMatch && ytMatch[1]) {
    const origin = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';
    return {
      type: 'iframe',
      url: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1${origin ? `&origin=${origin}` : ''}`
    };
  }

  const gdriveMatch = cleanUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^"&?/\s]+)/i);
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
  const { notify, confirmAction } = useFeedback();
  // Coaching guides are curated content for the whole supervisor group, so
  // only admins may add or remove them. Supervisors keep read/watch access.
  const canManageVideos = user?.role === "ADMIN" || user?.role === "DEVELOPER";
  const [supervisees, setSupervisees] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [learningVideos, setLearningVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeVideoModal, setActiveVideoModal] = useState(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const { isDark } = useTheme();

  // Add Video Modal state
  const [isAddVideoOpen, setIsAddVideoOpen] = useState(false);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoCategory, setVideoCategory] = useState("Coaching & Mentoring");
  const [videoDesc, setVideoDesc] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [addingVideo, setAddingVideo] = useState(false);
  const [deletingVideoId, setDeletingVideoId] = useState(null);

  async function loadData() {
    try {
      const [superviseesRes, meetingsRes, videosRes] = await Promise.all([
        api.supervisor.getSupervisees(token),
        api.supervisor.getMeetings(token),
        api.supervisor.getLearningVideos(token).catch(() => ({ videos: [] }))
      ]);
      setSupervisees(superviseesRes.supervisees || []);
      setMeetings(meetingsRes.meetings || []);
      setLearningVideos(videosRes.videos || []);
    } catch (err) {
      console.warn("[supervisor] failed to load dashboard metrics:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  // Section 4.1 & Item 19 Alignment: Meeting status and completion checking
  const isMeetingCompleted = (m) => {
    if (!m) return false;
    const status = (m.status || "").toUpperCase();
    if (status === "COMPLETED") return true;
    if (m.completedAt && m.completedAt !== "0000-00-00 00:00:00" && !String(m.completedAt).startsWith("0000")) return true;
    return false;
  };

  // The supervisor:employee ratio is 1:1, so the dashboard is always scoped
  // to the single assigned supervisee rather than aggregating a team. This
  // makes the numbers identical to what that employee sees on their own
  // dashboard. Admins/developers can still have many supervisees, so the
  // first one is used as the default scope.
  const assigned = supervisees[0] || null;
  const assignedId = assigned?.id || null;

  // Only meetings belonging to the assigned supervisee (a supervisor may also
  // be the organizer on meetings for others, which would otherwise leak in).
  const scopedMeetings = assignedId
    ? meetings.filter(m => m.employeeId === assignedId || m.emp_id === assignedId)
    : [];

  const completedMeetingsCount = scopedMeetings.filter(isMeetingCompleted).length;
  const missedMeetingsCount = scopedMeetings.filter(m => (m.status || "").toUpperCase() === "MISSED").length;

  // Active = scheduled but neither completed, missed nor postponed.
  const scheduledMeetingsCount = scopedMeetings.filter(m => {
    const isCompleted = isMeetingCompleted(m);
    const status = (m.status || "").toUpperCase();
    return !isCompleted && status !== "MISSED" && status !== "POSTPONED";
  }).length;

  // Checklist milestones for this supervisee only — sourced from the shared
  // progress figure so it can never disagree with the employee's own view.
  const completedSteps = Number(assigned?.stepsComplete) || 0;
  const totalSteps = Number(assigned?.stepsTotal) || 0;
  const progressPercent = Number(assigned?.progressPercent) || 0;

  const statCards = [
    {
      label: "Assigned Supervisee",
      value: assigned ? assigned.fullName : "—",
      subtext: assigned
        ? `${assigned.position || "Employee"} · ${assigned.currentPhase || "PREPARATION"}`
        : "No employee assigned yet",
      icon: Users,
      color: C.signal,
      route: "supervisees"
    },
    {
      label: "Onboarding Progress",
      value: totalSteps > 0 ? `${progressPercent}%` : "—",
      subtext: totalSteps > 0 ? `${completedSteps} of ${totalSteps} steps completed` : "No checklist items yet",
      icon: CheckCircle2,
      color: progressPercent === 100 ? C.teal : C.signal,
      route: "supervisees"
    },
    {
      label: "Coaching Sessions",
      value: completedMeetingsCount,
      subtext: missedMeetingsCount > 0
        ? `${scheduledMeetingsCount} scheduled · ${missedMeetingsCount} missed`
        : `${scheduledMeetingsCount} scheduled`,
      icon: Calendar,
      color: missedMeetingsCount > 0 ? C.red : C.teal,
      route: "meetings"
    }
  ];

  const actionCards = [
    {
      id: "supervisees",
      title: "Employee Progress Tracker",
      desc: "Check requirement checklists, approve documents, and evaluate phase advancement criteria.",
      icon: Users,
      accent: C.signal,
      onClick: () => onNavigate?.("supervisees")
    },
    {
      id: "meetings",
      title: "Schedule & Complete Coaching",
      desc: "Log target setting, orientations, and recurring coaching milestones for supervisees.",
      icon: Calendar,
      accent: C.teal,
      onClick: () => onNavigate?.("meetings")
    },
    // Admins curate the shared guide library; supervisors only consume it.
    ...(canManageVideos ? [{
      id: "add-video",
      title: "Add Video Learning Material",
      desc: "Share leadership tips, coaching techniques, or mentoring videos with your supervisor team.",
      icon: Video,
      accent: "#9333ea",
      onClick: () => setIsAddVideoOpen(true)
    }] : [])
  ];

  const getIconBg = (colorVal) => {
    if (colorVal === C.signal) {
      return isDark ? "rgba(109, 180, 240, 0.16)" : "rgba(78, 154, 217, 0.12)";
    }
    if (colorVal === C.teal) {
      return isDark ? "rgba(91, 201, 199, 0.16)" : "rgba(66, 179, 177, 0.12)";
    }
    if (colorVal === "#9333ea") {
      return isDark ? "rgba(147, 51, 234, 0.18)" : "rgba(147, 51, 234, 0.12)";
    }
    return isDark ? "rgba(232, 240, 248, 0.16)" : "rgba(11, 54, 88, 0.12)";
  };

  // Video carousel navigation: display 2 items at a time
  const itemsPerView = 2;
  const maxIndex = Math.max(0, learningVideos.length - itemsPerView);

  const prevSlide = () => {
    setCarouselIndex(prev => (prev <= 0 ? maxIndex : prev - 1));
  };
  const nextSlide = () => {
    setCarouselIndex(prev => (prev >= maxIndex ? 0 : prev + 1));
  };

  const visibleVideos = learningVideos.slice(carouselIndex, carouselIndex + itemsPerView);

  // Add Video Handler
  async function handleAddVideoSubmit(e) {
    e.preventDefault();
    if (!videoTitle.trim() || !videoUrl.trim()) {
      notify("Please provide both a Title and Video URL.", "error");
      return;
    }
    setAddingVideo(true);
    try {
      await api.supervisor.createLearningVideo(token, {
        title: videoTitle.trim(),
        category: videoCategory.trim() || "Coaching & Mentoring",
        description: videoDesc.trim(),
        videoUrl: videoUrl.trim(),
        order: learningVideos.length + 1
      });
      setVideoTitle("");
      setVideoDesc("");
      setVideoUrl("");
      setIsAddVideoOpen(false);
      await loadData();
    } catch (err) {
      notify(err.message || "Failed to add learning video.", "error");
    } finally {
      setAddingVideo(false);
    }
  }

  // Delete Video Handler
  async function handleDeleteVideo(id, e) {
    e.stopPropagation();
    const video = learningVideos.find(v => v.id === id);
    if (!(await confirmAction({ title: "Remove learning guide?", message: `Remove "${video?.title || "this video guide"}" from the shared guide library?`, confirmLabel: "Remove guide", danger: true }))) return;
    setDeletingVideoId(id);
    try {
      await api.supervisor.deleteLearningVideo(token, id);
      await loadData();
    } catch (err) {
      notify(err.message || "Failed to delete video.", "error");
    } finally {
      setDeletingVideoId(null);
    }
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* ── Header ── */}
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

      {/* ── Clickable Stats Strip (Item 19) ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginBottom: 32 }}>
        {statCards.map(s => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              onClick={() => onNavigate?.(s.route)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onNavigate?.(s.route); }}
              style={{
                background: C.canvas,
                borderRadius: 18,
                padding: "20px 24px",
                boxShadow: shadow.card,
                border: `1.5px solid ${C.seaFog}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = "translateY(-3px)";
                e.currentTarget.style.boxShadow = shadow.md;
                e.currentTarget.style.borderColor = s.color;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = shadow.card;
                e.currentTarget.style.borderColor = C.seaFog;
              }}
              title={`Click to open ${s.label}`}
            >
              <div>
                <div style={{ fontSize: 32, fontWeight: 800, color: s.color, letterSpacing: "-0.04em", lineHeight: 1, marginBottom: 6 }}>
                  {loading ? "—" : s.value}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 4 }}>
                  <span>{s.label}</span>
                  <ArrowRight size={13} style={{ color: s.color }} />
                </div>
                <div style={{ fontSize: 11, color: C.slate, marginTop: 3 }}>
                  {s.subtext}
                </div>
              </div>
              <div style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: getIconBg(s.color),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: s.color,
                flexShrink: 0
              }}>
                <Icon size={22} strokeWidth={2.2} />
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Quick Management Tools & Video Learning Section (Item 20) ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
          Quick Management Tools
        </h2>
        <span style={{ fontSize: 12, color: C.slate }}>
          Quick actions for supervisee management and leadership resources
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, marginBottom: 36 }}>
        {actionCards.map(({ id, icon: Icon, title, desc, accent, onClick }) => (
          <div
            key={id}
            onClick={onClick}
            style={{
              background: C.canvas,
              borderRadius: 20,
              border: `1px solid ${C.seaFog}`,
              boxShadow: shadow.card,
              padding: "22px 24px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 16,
              transition: "all 0.2s ease"
            }}
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = shadow.md;
              e.currentTarget.style.borderColor = accent;
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = shadow.card;
              e.currentTarget.style.borderColor = C.seaFog;
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <div style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: getIconBg(accent),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}>
              <Icon size={20} color={accent} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>{title}</div>
              <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.45 }}>{desc}</div>
            </div>
            <ArrowRight size={16} color={C.slate} />
          </div>
        ))}
      </div>

      {/* ── Supervisor Learning & Mentoring Video Carousel (Item 20: Carousel Display & Add Video) ── */}
      <div style={{
        marginTop: 10,
        marginBottom: 44,
        background: isDark ? "rgba(16, 29, 43, 0.6)" : "rgba(248, 250, 252, 0.8)",
        borderRadius: 24,
        border: `1px solid ${C.seaFog}`,
        padding: "24px 28px",
        boxShadow: shadow.card
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14, marginBottom: 20 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles size={18} color="#9333ea" />
              <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
                Supervisor Coaching & Mentoring Guides
              </h2>
            </div>
            <p style={{ fontSize: 12.5, color: C.slate, margin: "4px 0 0" }}>
              Video tips on how to become effective leaders, conduct meaningful coaching, and mentor new personnel.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* Quick Add Video Button (as many as we want) — admin only */}
            {canManageVideos && (
            <button
              onClick={() => setIsAddVideoOpen(true)}
              style={{
                background: "#9333ea",
                color: "#ffffff",
                border: "none",
                borderRadius: 12,
                padding: "8px 14px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 2px 10px rgba(147, 51, 234, 0.25)"
              }}
            >
              <Plus size={14} /> Add Video Tip
            </button>
            )}

            {/* Carousel navigation arrows */}
            {learningVideos.length > itemsPerView && (
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={prevSlide}
                  title="Previous guide"
                  style={{
                    width: 32, height: 32, borderRadius: "50%", border: `1px solid ${C.seaFog}`,
                    background: C.canvas, color: C.midnight, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center"
                  }}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={nextSlide}
                  title="Next guide"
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
        </div>

        {learningVideos.length === 0 ? (
          <div style={{
            background: C.canvas, border: `1.5px dashed ${C.seaFog}`, borderRadius: 20,
            padding: "40px 24px", textAlign: "center", color: C.slate
          }}>
            <Video size={40} style={{ margin: "0 auto 10px", opacity: 0.5, color: "#9333ea" }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight }}>No Learning Videos Configured Yet</div>
            <div style={{ fontSize: 12.5, marginTop: 4, maxWidth: 440, margin: "4px auto 16px" }}>
              {canManageVideos
                ? "Add video materials on effective leadership and coaching tips for your supervisor team."
                : "Video materials on effective leadership and coaching tips will appear here once an administrator publishes them."}
            </div>
            {canManageVideos && (
            <button
              onClick={() => setIsAddVideoOpen(true)}
              style={{
                background: C.signal, color: C.canvas, border: "none", borderRadius: 10,
                padding: "8px 18px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6
              }}
            >
              <Plus size={14} /> Add First Video
            </button>
            )}
          </div>
        ) : (
          <div>
            {/* Carousel Slides Container */}
            <div style={{
              display: "grid",
              gridTemplateColumns: visibleVideos.length === 1 ? "1fr" : "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 18
            }}>
              {visibleVideos.map((video) => (
                <div
                  key={video.id}
                  onClick={() => setActiveVideoModal(video)}
                  style={{
                    background: C.canvas,
                    borderRadius: 18,
                    border: `1px solid ${C.seaFog}`,
                    boxShadow: shadow.card,
                    overflow: "hidden",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    transition: "all 0.22s ease",
                    position: "relative"
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.transform = "translateY(-3px)";
                    e.currentTarget.style.boxShadow = shadow.md;
                    e.currentTarget.style.borderColor = "#9333ea";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow = shadow.card;
                    e.currentTarget.style.borderColor = C.seaFog;
                  }}
                >
                  <div style={{
                    height: 150,
                    background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0369a1 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative"
                  }}>
                    <div style={{
                      width: 52,
                      height: 52,
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.22)",
                      backdropFilter: "blur(6px)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#fff",
                      boxShadow: "0 6px 16px rgba(0,0,0,0.35)",
                      transition: "transform 0.2s"
                    }}>
                      <Play size={24} fill="#fff" style={{ marginLeft: 3 }} />
                    </div>

                    <span style={{
                      position: "absolute",
                      top: 12,
                      left: 12,
                      background: "rgba(0,0,0,0.65)",
                      backdropFilter: "blur(4px)",
                      color: "#38bdf8",
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "3px 8px",
                      borderRadius: 6,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em"
                    }}>
                      {video.category || "Coaching & Mentoring"}
                    </span>

                    {/* Delete button — admin only */}
                    {canManageVideos && (
                    <button
                      onClick={(e) => handleDeleteVideo(video.id, e)}
                      title="Delete video tip"
                      style={{
                        position: "absolute",
                        top: 10,
                        right: 10,
                        background: "rgba(0,0,0,0.6)",
                        border: "none",
                        color: "#ef4444",
                        width: 28,
                        height: 28,
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer"
                      }}
                    >
                      {deletingVideoId === video.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                    )}
                  </div>

                  <div style={{ padding: "18px 20px", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 800, color: C.midnight, margin: "0 0 6px", lineHeight: 1.3 }}>
                        {video.title}
                      </h3>
                      <p style={{ fontSize: 12, color: C.slate, margin: 0, lineHeight: 1.5 }}>
                        {video.description || "Video learning lesson for supervisors and mentors."}
                      </p>
                    </div>
                    <div style={{ marginTop: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 5, color: C.signalText, fontSize: 12.5, fontWeight: 700 }}>
                        Watch Video Guide <ArrowRight size={14} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Carousel Dots Indicator */}
            {learningVideos.length > itemsPerView && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 18 }}>
                {Array.from({ length: Math.ceil(learningVideos.length - itemsPerView + 1) }).map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCarouselIndex(idx)}
                    style={{
                      width: carouselIndex === idx ? 20 : 8,
                      height: 8,
                      borderRadius: 99,
                      border: "none",
                      background: carouselIndex === idx ? "#9333ea" : C.seaFog,
                      cursor: "pointer",
                      padding: 0,
                      transition: "all 0.2s ease"
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Modal 1: Add Video Learning Material ── */}
      {isAddVideoOpen && canManageVideos && (
        <Dialog label="Add video learning material" onClose={() => setIsAddVideoOpen(false)} busy={addingVideo} backdropStyle={{
            position: "fixed", inset: 0, zIndex: 1300,
            background: "rgba(6, 13, 23, 0.75)", backdropFilter: "blur(6px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }} style={{
              width: "100%", maxWidth: 560, background: C.canvas,
              borderRadius: 22, overflow: "hidden", border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.35)", padding: "26px 28px"
            }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, borderBottom: `1px solid ${C.seaFog}`, paddingBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0 }}>
                  Add Video Learning Material
                </h3>
                <p style={{ fontSize: 12, color: C.slate, margin: "2px 0 0" }}>
                  Provide leadership tips, coaching techniques, or onboarding mentorship materials.
                </p>
              </div>
              <button aria-label="Close add video learning material" disabled={addingVideo}
                onClick={() => setIsAddVideoOpen(false)}
                style={{ background: "none", border: "none", color: C.slate, cursor: "pointer", padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddVideoSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.midnight, marginBottom: 5 }}>
                  Video Title *
                </label>
                <input disabled={addingVideo}
                  type="text"
                  required
                  value={videoTitle}
                  onChange={e => setVideoTitle(e.target.value)}
                  placeholder="e.g. Effective Coaching & Mentoring Framework"
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 10,
                    border: `1px solid ${C.seaFog}`, background: C.canvas,
                    fontSize: 13, color: C.midnight, outline: "none", boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.midnight, marginBottom: 5 }}>
                  Category / Topic *
                </label>
                <select disabled={addingVideo}
                  value={videoCategory}
                  onChange={e => setVideoCategory(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 10,
                    border: `1px solid ${C.seaFog}`, background: C.canvas,
                    fontSize: 13, color: C.midnight, outline: "none", boxSizing: "border-box"
                  }}
                >
                  <option value="Coaching & Mentoring">Coaching & Mentoring</option>
                  <option value="Effective Leadership">Effective Leadership</option>
                  <option value="Target Setting & Evaluation">Target Setting & Evaluation</option>
                  <option value="Workplace Integration">Workplace Integration</option>
                  <option value="General Guidance">General Guidance</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.midnight, marginBottom: 5 }}>
                  Video URL (YouTube, Vimeo, Google Drive preview, or direct MP4 link) *
                </label>
                <input disabled={addingVideo}
                  type="url"
                  required
                  value={videoUrl}
                  onChange={e => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 10,
                    border: `1px solid ${C.seaFog}`, background: C.canvas,
                    fontSize: 13, color: C.midnight, outline: "none", boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.midnight, marginBottom: 5 }}>
                  Description / Key Takeaways
                </label>
                <textarea disabled={addingVideo}
                  value={videoDesc}
                  onChange={e => setVideoDesc(e.target.value)}
                  placeholder="Brief summary of the video tips and why supervisors should watch it..."
                  rows={3}
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 10,
                    border: `1px solid ${C.seaFog}`, background: C.canvas,
                    fontSize: 13, color: C.midnight, outline: "none", boxSizing: "border-box",
                    fontFamily: "Figtree, sans-serif", resize: "vertical"
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button aria-label="Close add video learning material" disabled={addingVideo}
                  type="button"
                  onClick={() => setIsAddVideoOpen(false)}
                  style={{
                    padding: "9px 18px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                    background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingVideo}
                  style={{
                    padding: "9px 20px", borderRadius: 10, border: "none",
                    background: "#9333ea", color: "#ffffff", fontWeight: 700, fontSize: 13,
                    cursor: "pointer", display: "flex", alignItems: "center", gap: 6
                  }}
                >
                  {addingVideo ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  Add Video
                </button>
              </div>
            </form>
          </Dialog>
      )}

      {/* ── Modal 2: Learning Video Player Modal ── */}
      {activeVideoModal && (
        <Dialog label="Learning video player" onClose={() => setActiveVideoModal(null)} busy={false} backdropStyle={{
            position: "fixed", inset: 0, zIndex: 1350,
            background: "rgba(6, 13, 23, 0.8)", backdropFilter: "blur(8px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }} style={{
              width: "100%", maxWidth: 840, background: isDark ? "#101d2b" : "#ffffff",
              borderRadius: 22, overflow: "hidden", border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.45)"
            }}>
            <div style={{
              padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between",
              borderBottom: `1px solid ${C.seaFog}`
            }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{
                    padding: "2px 8px", borderRadius: 6, background: C.ice, color: C.signal,
                    fontSize: 10.5, fontWeight: 700, textTransform: "uppercase"
                  }}>
                    {activeVideoModal.category || "Coaching Guide"}
                  </span>
                  <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                    {activeVideoModal.title}
                  </h3>
                </div>
                {activeVideoModal.description && (
                  <div style={{ fontSize: 12, color: C.slate, marginTop: 4 }}>{activeVideoModal.description}</div>
                )}
              </div>
              <button aria-label="Close learning video player"
                onClick={() => setActiveVideoModal(null)}
                style={{ background: "none", border: "none", color: C.slate, cursor: "pointer", padding: 6, borderRadius: "50%" }}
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
          </Dialog>
      )}
    </div>
  );
}
