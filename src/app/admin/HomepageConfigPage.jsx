import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import {
  Save, Video, Link, ArrowLeft, Loader2, AlertCircle, CheckCircle2,
  Calendar, Award, Download, Plus, Trash2, ExternalLink, HelpCircle
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { usePagedList } from "../../hooks/usePagedList";

export default function HomepageConfigPage({ token, onNavigate }) {
  const { notify, confirmAction } = useFeedback();
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState("general"); // "general" | "meetings" | "videos" | "feedback"

  // General Config State
  const [welcomeVideoUrl, setWelcomeVideoUrl] = useState("");
  const [tourVideoUrl, setTourVideoUrl] = useState("");
  const [historyVideoUrl, setHistoryVideoUrl] = useState("");
  const [hrisLink, setHrisLink] = useState("");
  const [feedbackFormUrl, setFeedbackFormUrl] = useState("");

  // Dynamic Meeting Types State
  const [meetingTypes, setMeetingTypes] = useState([]);
  const [newMeetingLabel, setNewMeetingLabel] = useState("");
  const [addingMeetingType, setAddingMeetingType] = useState(false);

  // Supervisor Videos State
  const [learningVideos, setLearningVideos] = useState([]);
  const [newVideoTitle, setNewVideoTitle] = useState("");
  const [newVideoCategory, setNewVideoCategory] = useState("Coaching & Mentoring");
  const [newVideoDesc, setNewVideoDesc] = useState("");
  const [newVideoUrl, setNewVideoUrl] = useState("");
  const [addingVideo, setAddingVideo] = useState(false);

  // Feedback Responses State — server-paged (opt-in ?page=), 15 per batch
  // with a "Show more" row inside the responses modal.
  const feedbackList = usePagedList({
    loaderFn: (page, pageSize) => api.admin.getFeedbackResponses(token, { page, pageSize }),
    itemsKey: "responses",
    pageSize: 15
  });
  const feedbackResponses = feedbackList.items;

  // Global State
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [configRes, meetingRes, videosRes] = await Promise.all([
        api.admin.getHomepageConfig(token),
        api.admin.getMeetingTypes(token).catch(() => ({ meetingTypes: [] })),
        api.admin.getLearningVideos(token).catch(() => ({ videos: [] })),
        feedbackList.reset().catch(() => null)
      ]);

      if (configRes?.config) {
        setWelcomeVideoUrl(configRes.config.welcomeVideoUrl || "");
        setTourVideoUrl(configRes.config.tourVideoUrl || "");
        setHistoryVideoUrl(configRes.config.historyVideoUrl || "");
        setHrisLink(configRes.config.hrisLink || "");
        setFeedbackFormUrl(configRes.config.feedbackFormUrl || "");
      }
      setMeetingTypes(meetingRes.meetingTypes || []);
      setLearningVideos(videosRes.videos || []);
      /* feedback page 1 is loaded separately below via feedbackList */
    } catch (err) {
      console.error("[admin] loadData failed:", err);
      setError("Failed to load configuration settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  async function handleSaveGeneral(e) {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await api.admin.updateHomepageConfig(token, {
        welcomeVideoUrl,
        tourVideoUrl,
        historyVideoUrl,
        hrisLink,
        feedbackFormUrl
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  // Meeting Type CRUD
  async function handleAddMeetingType(e) {
    e.preventDefault();
    if (!newMeetingLabel.trim()) return;
    setAddingMeetingType(true);
    try {
      await api.admin.createMeetingType(token, { label: newMeetingLabel.trim() });
      setNewMeetingLabel("");
      const res = await api.admin.getMeetingTypes(token);
      setMeetingTypes(res.meetingTypes || []);
    } catch (err) {
      notify(err.message || "Failed to add meeting type.", "error");
    } finally {
      setAddingMeetingType(false);
    }
  }

  async function handleDeleteMeetingType(id) {
    const type = meetingTypes.find(t => t.id === id);
    if (!(await confirmAction({ title: "Delete meeting type?", message: `Remove "${type?.label || "this meeting type"}" from the available meeting types?`, confirmLabel: "Delete meeting type", danger: true }))) return;
    try {
      await api.admin.deleteMeetingType(token, id);
      const res = await api.admin.getMeetingTypes(token);
      setMeetingTypes(res.meetingTypes || []);
    } catch (err) {
      notify(err.message || "Failed to delete meeting type.", "error");
    }
  }

  // Learning Video CRUD
  async function handleAddVideo(e) {
    e.preventDefault();
    if (!newVideoTitle.trim() || !newVideoUrl.trim()) return;
    setAddingVideo(true);
    try {
      await api.admin.createLearningVideo(token, {
        title: newVideoTitle.trim(),
        category: newVideoCategory.trim() || "Coaching & Mentoring",
        description: newVideoDesc.trim(),
        videoUrl: newVideoUrl.trim(),
        order: learningVideos.length + 1
      });
      setNewVideoTitle("");
      setNewVideoDesc("");
      setNewVideoUrl("");
      const res = await api.admin.getLearningVideos(token);
      setLearningVideos(res.videos || []);
    } catch (err) {
      notify(err.message || "Failed to add video guide.", "error");
    } finally {
      setAddingVideo(false);
    }
  }

  async function handleDeleteVideo(id) {
    const video = learningVideos.find(v => v.id === id);
    if (!(await confirmAction({ title: "Remove learning guide?", message: `Remove "${video?.title || "this learning guide"}" from the shared guide library?`, confirmLabel: "Remove guide", danger: true }))) return;
    try {
      await api.admin.deleteLearningVideo(token, id);
      const res = await api.admin.getLearningVideos(token);
      setLearningVideos(res.videos || []);
    } catch (err) {
      notify(err.message || "Failed to delete video.", "error");
    }
  }

  function handleExportCsv() {
    window.open(`/api/admin/feedback-responses/export`, "_blank");
  }

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
        <Loader2 size={36} style={{ color: C.signal, animation: "spin 1s linear infinite" }} />
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <button
          onClick={() => onNavigate?.("dashboard")}
          style={{
            background: C.canvas,
            border: `1px solid ${C.seaFog}`,
            borderRadius: "50%",
            width: 38,
            height: 38,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            color: C.midnight,
            boxShadow: shadow.card,
          }}
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
            System Configuration & Feedback Engine
          </h1>
          <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
            Configure videos, dynamic coaching types, supervisor guides, and MS Form feedback links.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 10, marginBottom: 24, borderBottom: `1px solid ${C.seaFog}`, paddingBottom: 10 }}>
        {[
          { id: "general", label: "Orientation & Portals", icon: Video },
          { id: "meetings", label: "Dynamic Meeting Types", icon: Calendar },
          { id: "videos", label: "Supervisor Learning Videos", icon: Award },
          { id: "feedback", label: "Feedback Engine & Export", icon: Download }
        ].map(t => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "8px 16px", borderRadius: 12, border: "none",
                background: active ? C.signal : "transparent",
                color: active ? C.canvas : C.slate,
                fontWeight: active ? 700 : 500, fontSize: 13,
                cursor: "pointer", transition: "all 0.15s"
              }}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Messages */}
      {error && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          background: C.redTint, border: "1px solid rgba(212,24,61,0.22)", borderRadius: 14,
          padding: "12px 18px", fontSize: 13, color: C.red, marginBottom: 20
        }}>
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {success && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          background: C.tealTint, border: `1px solid ${C.teal}`, borderRadius: 14,
          padding: "12px 18px", fontSize: 13, color: C.teal, marginBottom: 20
        }}>
          <CheckCircle2 size={16} />
          Configuration saved successfully!
        </div>
      )}

      {/* ── TAB 1: Orientation & Portals ── */}
      {activeTab === "general" && (
        <form onSubmit={handleSaveGeneral} style={{ maxWidth: 740, display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 16px" }}>Orientation Videos</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 6, textTransform: "uppercase" }}>
                  RD Welcome Video URL
                </label>
                <input
                  type="url"
                  value={welcomeVideoUrl}
                  onChange={e => setWelcomeVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or .mp4 link"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 6, textTransform: "uppercase" }}>
                  Tour of DTI 11 Video URL
                </label>
                <input
                  type="url"
                  value={tourVideoUrl}
                  onChange={e => setTourVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or .mp4 link"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 6, textTransform: "uppercase" }}>
                  DTI History & Mandate Video URL
                </label>
                <input
                  type="url"
                  value={historyVideoUrl}
                  onChange={e => setHistoryVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or .mp4 link"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
                />
              </div>
            </div>
          </div>

          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 16px" }}>Portal Links & Feedback Form</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 6, textTransform: "uppercase" }}>
                  Official HRIS Portal Link
                </label>
                <input
                  type="url"
                  value={hrisLink}
                  onChange={e => setHrisLink(e.target.value)}
                  placeholder="https://hris.dti.gov.ph"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 6, textTransform: "uppercase" }}>
                  MS Form Embed / Employee Feedback Survey URL (Section 3.5)
                </label>
                <input
                  type="url"
                  value={feedbackFormUrl}
                  onChange={e => setFeedbackFormUrl(e.target.value)}
                  placeholder="https://forms.office.com/r/... or internal feedback link"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
                />
                <div style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>
                  Sent automatically in the Certificate of Completion email upon reaching 100% onboarding milestone.
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "12px 28px", borderRadius: 14, border: "none",
              background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 14,
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              boxShadow: "0 4px 14px rgba(78,154,217,0.3)", width: "fit-content"
            }}
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Save Configuration
          </button>
        </form>
      )}

      {/* ── TAB 2: Dynamic Meeting Types (Section 3.3) ── */}
      {activeTab === "meetings" && (
        <div style={{ maxWidth: 740, display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 8px" }}>Add Custom Meeting Type</h3>
            <p style={{ fontSize: 12, color: C.slate, margin: "0 0 16px" }}>
              Configure custom meeting or coaching sessions. These dynamically populate the supervisor scheduling dropdown.
            </p>

            <form onSubmit={handleAddMeetingType} style={{ display: "flex", gap: 10 }}>
              <input
                type="text"
                required
                value={newMeetingLabel}
                onChange={e => setNewMeetingLabel(e.target.value)}
                placeholder="e.g. 1 on 1 Orientation with Onboarding Partner"
                style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
              />
              <button
                type="submit"
                disabled={addingMeetingType || !newMeetingLabel.trim()}
                style={{
                  padding: "10px 18px", borderRadius: 10, border: "none",
                  background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13,
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 6
                }}
              >
                {addingMeetingType ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                Add Type
              </button>
            </form>
          </div>

          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 16px" }}>Active Meeting Types</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {meetingTypes.map(m => (
                <div
                  key={m.id}
                  style={{
                    padding: "12px 16px", borderRadius: 12, border: `1px solid ${C.seaFog}`,
                    background: isDark ? "rgba(255,255,255,0.03)" : C.bg,
                    display: "flex", alignItems: "center", justifyContent: "space-between"
                  }}
                >
                  <div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{m.label}</span>
                    <span style={{ fontSize: 11, color: C.slate, marginLeft: 8 }}>({m.code})</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{
                      padding: "2px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700,
                      background: m.isSystem ? C.ice : C.tealTint,
                      color: m.isSystem ? C.signal : C.teal
                    }}>
                      {m.isSystem ? "System Default" : "Custom"}
                    </span>
                    {!m.isSystem && (
                      <button
                        onClick={() => handleDeleteMeetingType(m.id)}
                        style={{ background: "none", border: "none", color: C.red, cursor: "pointer", padding: 4 }}
                        title="Delete custom meeting type"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: Supervisor Learning Video Guides (Section 4.1) ── */}
      {activeTab === "videos" && (
        <div style={{ maxWidth: 740, display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 8px" }}>Add Supervisor Learning Guide Video</h3>
            <p style={{ fontSize: 12, color: C.slate, margin: "0 0 16px" }}>
              These videos are displayed in the interactive video carousel on the Supervisor Dashboard for coaching and leadership training.
            </p>

            <form onSubmit={handleAddVideo} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <input
                type="text"
                required
                value={newVideoTitle}
                onChange={e => setNewVideoTitle(e.target.value)}
                placeholder="Video Title (e.g. Effective Coaching & Mentoring Framework)"
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
              />
              <select
                value={newVideoCategory}
                onChange={e => setNewVideoCategory(e.target.value)}
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight, outline: "none" }}
              >
                <option value="Coaching & Mentoring">Coaching & Mentoring</option>
                <option value="Effective Leadership">Effective Leadership</option>
                <option value="Target Setting & Evaluation">Target Setting & Evaluation</option>
                <option value="Workplace Integration">Workplace Integration</option>
                <option value="General Guidance">General Guidance</option>
              </select>
              <input
                type="text"
                value={newVideoDesc}
                onChange={e => setNewVideoDesc(e.target.value)}
                placeholder="Brief description of the lesson or key takeaways"
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
              />
              <input
                type="url"
                required
                value={newVideoUrl}
                onChange={e => setNewVideoUrl(e.target.value)}
                placeholder="Video URL (YouTube, Vimeo, Google Drive preview, or MP4 link)"
                style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`, background: C.canvas, fontSize: 13, color: C.midnight }}
              />
              <button
                type="submit"
                disabled={addingVideo || !newVideoTitle.trim() || !newVideoUrl.trim()}
                style={{
                  padding: "10px 18px", borderRadius: 10, border: "none",
                  background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13,
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 6, width: "fit-content"
                }}
              >
                {addingVideo ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                Add Guide Video
              </button>
            </form>
          </div>

          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 16px" }}>Configured Supervisor Videos</h3>
            {learningVideos.length === 0 ? (
              <div style={{ textAlign: "center", padding: 24, color: C.slate, fontSize: 13 }}>
                No learning videos added yet. Use the form above to add your first guide.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {learningVideos.map(v => (
                  <div
                    key={v.id}
                    style={{
                      padding: 16, borderRadius: 12, border: `1px solid ${C.seaFog}`,
                      background: isDark ? "rgba(255,255,255,0.03)" : C.bg,
                      display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: C.ice, color: C.signal, textTransform: "uppercase" }}>
                          {v.category || "Coaching & Mentoring"}
                        </span>
                        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{v.title}</div>
                      </div>
                      <div style={{ fontSize: 12, color: C.slate, marginTop: 4 }}>{v.description}</div>
                      <div style={{ fontSize: 11, color: C.signal, marginTop: 4, wordBreak: "break-all" }}>{v.videoUrl}</div>
                    </div>
                    <button
                      onClick={() => handleDeleteVideo(v.id)}
                      style={{ background: "none", border: "none", color: C.red, cursor: "pointer", padding: 4 }}
                      title="Remove video"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: Feedback Form Engine & CSV Export (Section 3.5) ── */}
      {activeTab === "feedback" && (
        <div style={{ maxWidth: 840, display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, padding: 24, boxShadow: shadow.card }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: 0 }}>
                  Employee Feedback Survey Responses
                </h3>
                <p style={{ fontSize: 12, color: C.slate, margin: "4px 0 0" }}>
                  Gathered feedback from completed employee onboarding cohorts.
                </p>
              </div>
              <button
                onClick={handleExportCsv}
                style={{
                  padding: "10px 18px", borderRadius: 12, border: "none",
                  background: C.teal, color: C.canvas, fontWeight: 700, fontSize: 13,
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
                  boxShadow: "0 4px 12px rgba(66,179,177,0.3)"
                }}
              >
                <Download size={15} />
                Export to Excel / CSV
              </button>
            </div>

            {feedbackResponses.length === 0 ? (
              <div style={{ textAlign: "center", padding: 36, color: C.slate, fontSize: 13 }}>
                No feedback responses recorded yet. Once employees reach 100% completion and submit their review, responses will be visible here.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${C.seaFog}` }}>
                      <th style={{ padding: "10px 12px", color: C.slate }}>Employee</th>
                      <th style={{ padding: "10px 12px", color: C.slate }}>Division</th>
                      <th style={{ padding: "10px 12px", color: C.slate }}>Submission Date</th>
                      <th style={{ padding: "10px 12px", color: C.slate }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feedbackResponses.map(r => (
                      <tr key={r.id} style={{ borderBottom: `1px solid ${C.seaFog}` }}>
                        <td style={{ padding: "12px", fontWeight: 700, color: C.midnight }}>
                          {r.employeeName || "Employee"}
                          <div style={{ fontSize: 11, color: C.slate, fontWeight: 400 }}>{r.email}</div>
                        </td>
                        <td style={{ padding: "12px", color: C.midnight }}>{r.division || "—"}</td>
                        <td style={{ padding: "12px", color: C.slate }}>{new Date(r.submittedAt).toLocaleDateString()}</td>
                        <td style={{ padding: "12px", color: C.midnight }}>
                          <span style={{ fontSize: 11, color: C.signal, background: C.ice, padding: "2px 8px", borderRadius: 6 }}>
                            {Object.keys(r.responses || {}).length} questions answered
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!feedbackList.loading && feedbackResponses.length > 0 && feedbackList.meta.hasMore && (
              <div style={{ display: "flex", justifyContent: "center", padding: "12px 0 0" }}>
                <button
                  onClick={() => feedbackList.loadMore()}
                  disabled={feedbackList.loadingMore}
                  style={{
                    padding: "8px 18px", borderRadius: 999, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, color: C.midnight, fontSize: 12.5, fontWeight: 700,
                    fontFamily: "Figtree, sans-serif", cursor: feedbackList.loadingMore ? "wait" : "pointer",
                    display: "inline-flex", alignItems: "center", gap: 6
                  }}
                >
                  {feedbackList.loadingMore ? "Loading..." : `Show more (${feedbackList.meta.total - feedbackResponses.length} of ${feedbackList.meta.total} remaining)`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
