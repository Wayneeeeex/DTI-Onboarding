// Talks to the Express/Node backend.
import { saveSessionDetails, clearSessionDetails, tokenSessionId } from './sessionState.js';
// Set VITE_API_BASE_URL in your .env to point at the real backend.
const API_BASE_URL = typeof import.meta !== "undefined" && import.meta?.env?.VITE_API_BASE_URL || "/api";
export class ApiError extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
let currentToken;
let sessionRevision = 0;
let pendingRefresh = null;

export function getSessionToken() {
  if (currentToken !== undefined) return currentToken;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistToken(token) {
  currentToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Sessions still work when browser storage is unavailable.
  }
}

export function setSessionToken(token) {
  sessionRevision += 1;
  persistToken(token);
  if (!token) clearSessionDetails();
}

// Storage events come from other tabs, not the tab that wrote the value.
export function syncSessionToken(token) {
  const sameSession = token && tokenSessionId(token) && tokenSessionId(token) === tokenSessionId(currentToken);
  if (!sameSession) sessionRevision += 1;
  currentToken = token;
  return sameSession;
}

async function readResponse(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function refreshAccessToken(revision) {
  if (pendingRefresh?.revision === revision) return pendingRefresh.promise;
  const refresh = { revision };
  const tokenAtStart = currentToken;
  const performRefresh = async () => {
    if (revision !== sessionRevision) throw new ApiError("Session has changed", 401);
    // Another tab may have refreshed while we waited for its Web Lock.
    let stored;
    try { stored = window.localStorage.getItem(TOKEN_STORAGE_KEY); } catch { /* storage unavailable */ }
    if (stored && stored !== tokenAtStart && tokenSessionId(stored) === tokenSessionId(tokenAtStart)) {
      persistToken(stored);
      window.dispatchEvent(new CustomEvent("dti:token-refreshed", { detail: stored }));
      return stored;
    }
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST", credentials: "include"
    });
    const payload = await readResponse(res);
    if (!res.ok) throw new ApiError(payload?.error || "Unable to refresh session", res.status);
    if (revision !== sessionRevision) throw new ApiError("Session has changed", 401);
    if (!payload?.accessToken) throw new ApiError("Invalid refresh response", 502);
    persistToken(payload.accessToken);
    if (payload.session) saveSessionDetails(payload.session);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dti:token-refreshed", { detail: payload.accessToken }));
    }
    return payload.accessToken;
  };
  // Serializes rotating refresh cookies across tabs in supported browsers.
  refresh.promise = (typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request('dti-session-refresh', performRefresh)
    : performRefresh()).finally(() => {
    if (pendingRefresh === refresh) pendingRefresh = null;
  });
  pendingRefresh = refresh;
  return refresh.promise;
}

function signalUnauthorized(revision) {
  if (revision === sessionRevision && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dti:unauthorized"));
  }
}

async function request(path, options = {}) {
  const revision = sessionRevision;
  const authenticated = !!options.headers?.Authorization;
  let token = getSessionToken() || options.headers?.Authorization?.slice(7);
  if (authenticated && currentToken === null) throw new ApiError("Session has ended", 401);
  const send = () => fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
      ...(authenticated ? { Authorization: `Bearer ${token}` } : {})
    }
  });
  let res = await send();
  if (res.status === 401 && authenticated && revision === sessionRevision) {
    try {
      // A concurrent request may already have replaced the expired token.
      const latest = getSessionToken();
      token = latest && latest !== token ? latest : await refreshAccessToken(revision);
    } catch (error) {
      if (error.status === 401) signalUnauthorized(revision);
      throw error;
    }
    if (revision !== sessionRevision) throw new ApiError("Session has changed", 401);
    res = await send();
  }
  const payload = await readResponse(res);
  if (!res.ok) {
    if (res.status === 401 && authenticated) signalUnauthorized(revision);
    const message = payload?.message || payload?.error || `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }
  if (payload?.session && revision === sessionRevision) saveSessionDetails(payload.session);
  return payload;
}
function authHeader(token) {
  return token ? {
    Authorization: `Bearer ${token}`
  } : {};
}

// Builds a query string from a param object, dropping empty values so call
// sites can pass options without hand-assembling URLs (used by paged list
// endpoints — see server/utils/paging.js for the matching convention).
function qs(params) {
  const search = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return search ? `?${search}` : "";
}
export const api = {
  auth: {
    logout: async () => {
      const inFlightRefresh = pendingRefresh?.promise;
      setSessionToken(null);
      // Wait for an older refresh response before clearing its cookies.
      if (inFlightRefresh) await inFlightRefresh.catch(() => {});
      return request("/auth/logout", { method: "POST" });
    },
    // POST /api/auth/login  { email, password } -> { token, user }
    login: (email, password) => request("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password
      })
    }),
    // POST /api/auth/register { fullName, email, employeeId, password } -> { token, user }
    register: payload => request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
    // POST /api/auth/verify-2fa { twoFactorToken, code } -> { token, user }
    verifyTwoFactor: (twoFactorToken, code) => request("/auth/verify-2fa", {
      method: "POST",
      body: JSON.stringify({
        twoFactorToken,
        code
      })
    }),
    // POST /api/auth/resend-2fa { twoFactorToken } -> { success, message }
    resendTwoFactor: twoFactorToken => request("/auth/resend-2fa", {
      method: "POST",
      body: JSON.stringify({
        twoFactorToken
      })
    }),
    // GET /api/auth/me -> { user }  (used to rehydrate a session from a stored JWT)
    me: token => request("/auth/me", {
      method: "GET",
      headers: authHeader(token)
    }),
    activity: token => request("/auth/activity", {
      method: "POST",
      headers: authHeader(token)
    }),
    // POST /api/auth/extend -> { session } (one 3-hour extension, 8-hour total cap)
    extend: token => request("/auth/extend", {
      method: "POST",
      headers: authHeader(token)
    }),
    // POST /api/auth/change-password { currentPassword, newPassword } -> { message }
    // Only succeeds while mustChangePassword is still set (forced first change);
    // afterwards password changes go through a system admin.
    changePassword: (token, currentPassword, newPassword) => request("/auth/change-password", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({
        currentPassword,
        newPassword
      })
    })
  },
  onboarding: {
    // GET /api/modules -> { modules: ModuleItem[] }
    getModules: token => request("/modules", {
      method: "GET",
      headers: authHeader(token)
    }),
    // POST /api/modules/:id/progress -> { progress }
    updateProgress: (token, id, payload) => request(`/modules/${id}/progress`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // POST /api/modules/reset-progress -> { message }
    resetProgress: token => request("/modules/reset-progress", {
      method: "POST",
      headers: authHeader(token)
    })
  },
  assistant: {
    // POST /api/assistant/chat { message, history } -> { reply }
    // Backend route is expected to eventually stream from an LLM provider;
    // this client treats it as a standard request/response for now.
    sendMessage: (token, message, history) => request("/assistant/chat", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({
        message,
        history
      })
    })
  },
  settings: {
    // GET /api/users/me/settings -> { settings }
    get: token => request("/users/me/settings", {
      method: "GET",
      headers: authHeader(token)
    }),
    // PATCH /api/users/me/settings { ...toggles } -> { settings }
    update: (token, settings) => request("/users/me/settings", {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(settings)
    })
  },
  admin: {
    // Users & Roles
    // Ready to hit: POST /api/admin/users { fullName, email, employeeId, password, role, supervisorId, division }
    // -> { user: { id, fullName, email, role } }
    createUser: (token, payload) => request("/admin/users", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    getPdfImportConfig: (token, signal) => request('/admin/user-imports/config', {
      headers: authHeader(token), signal
    }),
    previewPdfUser: (token, file, mode = 'auto', signal) => request(`/admin/user-imports/preview?ocr=${mode}`, {
      method: 'POST', headers: { ...authHeader(token), 'Content-Type': 'application/pdf' }, body: file, signal
    }),
    confirmPdfUser: (token, draftId, payload, signal) => request(`/admin/user-imports/${encodeURIComponent(draftId)}/confirm`, {
      method: 'POST', headers: authHeader(token), body: JSON.stringify(payload), signal
    }),
    discardPdfUser: (token, draftId) => request(`/admin/user-imports/${encodeURIComponent(draftId)}`, {
      method: 'DELETE', headers: authHeader(token), signal: AbortSignal.timeout(5000)
    }),
    // Ready to hit: GET /api/admin/users
    // -> { users: [{ id, fullName, email, employeeId, role, division, supervisor, peerPartner, onboardingRecord }] }
    // Ready to hit: GET /api/admin/users?page=1&q=&role=&tempPassword= -> { users, page, pageSize, total, hasMore }
    // Without ?page the endpoint returns the legacy full list.
    getUsers: (token, params = {}) => request(`/admin/users${qs(params)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // Complete lightweight roster for assignment dropdowns (no paging).
    getUserRoster: token => request("/admin/users/roster", {
      method: "GET",
      headers: authHeader(token)
    }),
    // Ready to hit: PATCH /api/admin/users/:id { fullName, email, employeeId, division, role, password } -> { user }
    updateUser: (token, userId, payload) => request(`/admin/users/${userId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: DELETE /api/admin/users/:id -> { message }
    deleteUser: (token, userId) => request(`/admin/users/${userId}`, {
      method: "DELETE",
      headers: authHeader(token)
    }),
    // Ready to hit: PATCH /api/admin/users/:id/supervisor { supervisorId } -> { user }
    assignSupervisor: (token, userId, supervisorId) => request(`/admin/users/${userId}/supervisor`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify({ supervisorId })
    }),
    // Ready to hit: POST /api/admin/users/:id/peer-partner { peerPartnerId } -> { user }
    assignPeerPartner: (token, userId, peerPartnerId) => request(`/admin/users/${userId}/peer-partner`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ peerPartnerId })
    }),
    // Ready to hit: POST /api/admin/users/:userId/onboarding-kit { title, fileUrl } -> { kitFile }
    pushOnboardingKitFile: (token, userId, payload) => request(`/admin/users/${userId}/onboarding-kit`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),

    // User deletion audit (paginated / purge policy)
    // Ready to hit: GET /api/admin/user-deletion-audits?page=1 -> { audits, page, total, hasMore, retentionDays }
    getDeletedUsers: (token, page = 1) => request(`/admin/user-deletion-audits?page=${encodeURIComponent(page)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // Ready to hit: POST /api/admin/user-deletion-audits/:auditId/restore -> { message }
    restoreDeletedUser: (token, auditId) => request(`/admin/user-deletion-audits/${auditId}/restore`, {
      method: "POST",
      headers: authHeader(token)
    }),

    // Training Records
    // Ready to hit: PATCH /api/admin/training-records/:id -> { record }
    markTrainingAttended: (token, recordId) => request(`/admin/training-records/${recordId}`, {
      method: "PATCH",
      headers: authHeader(token)
    }),

    // Phases (Dynamic CRUD) — fully implemented
    // Ready to hit: POST /api/admin/phases { name, description, order } -> { phase }
    createPhase: (token, payload) => request("/admin/phases", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: GET /api/admin/phases -> { phases: [{ id, name, description, order, criteria: [] }] }
    getPhases: (token, archived = false) => request(`/admin/phases${archived ? "?archived=true" : ""}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // Ready to hit: PATCH /api/admin/phases/:id { name, description, order } -> { phase }
    updatePhase: (token, phaseId, payload) => request(`/admin/phases/${phaseId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: DELETE /api/admin/phases/:id -> { message, phase } (soft-delete/archive)
    archivePhase: (token, phaseId) => request(`/admin/phases/${phaseId}`, {
      method: "DELETE",
      headers: authHeader(token)
    }),
    // Ready to hit: PATCH /api/admin/phases/:id { isArchived: false } -> { phase } (restore)
    restorePhase: (token, phaseId) => request(`/admin/phases/${phaseId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify({ isArchived: false })
    }),
    // Ready to hit: DELETE /api/admin/phases/:id/permanent -> { message } (permanent hard delete)
    deletePhasePermanent: (token, phaseId) => request(`/admin/phases/${phaseId}/permanent`, {
      method: "DELETE",
      headers: authHeader(token)
    }),

    // Phase Criteria — fully implemented
    // Ready to hit: GET /api/admin/phases/:id/criteria -> { criteria: [{ id, phaseId, type, targetRef, minCount }] }
    getPhaseCriteria: (token, phaseId) => request(`/admin/phases/${phaseId}/criteria`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // Ready to hit: POST /api/admin/phases/:id/criteria { type, targetRef, minCount } -> { criterion }
    createPhaseCriterion: (token, phaseId, payload) => request(`/admin/phases/${phaseId}/criteria`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: PATCH /api/admin/criteria/:id { type, targetRef, minCount } -> { criterion }
    updatePhaseCriterion: (token, criterionId, payload) => request(`/admin/criteria/${criterionId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: DELETE /api/admin/criteria/:id -> { message }
    deletePhaseCriterion: (token, criterionId) => request(`/admin/criteria/${criterionId}`, {
      method: "DELETE",
      headers: authHeader(token)
    }),

    // Onboarding Modules — Admin CRUD
    // Ready to hit: POST /api/admin/modules { title, description, type, content, order, openAt } -> { module }
    createModule: (token, payload) => request("/admin/modules", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: GET /api/admin/modules -> { modules: [{ id, title, description, type, order, openAt, requirements }] }
    getModules: (token, archived = false) => request(`/admin/modules${archived ? "?archived=true" : ""}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // Ready to hit: PATCH /api/admin/modules/:id { ...fields } -> { module }
    updateModule: (token, moduleId, payload) => request(`/admin/modules/${moduleId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    // Ready to hit: DELETE /api/admin/modules/:id -> { message, module } (soft-delete/archive)
    archiveModule: (token, moduleId) => request(`/admin/modules/${moduleId}`, {
      method: "DELETE",
      headers: authHeader(token)
    }),
    // Ready to hit: DELETE /api/admin/modules/:id/permanent -> { message } (permanent hard delete)
    deleteModulePermanent: (token, moduleId) => request(`/admin/modules/${moduleId}/permanent`, {
      method: "DELETE",
      headers: authHeader(token)
    }),
    getModuleUploadUrl: (token, fileName) => request("/admin/modules/upload-url", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ fileName })
    }),

    // ── Admin requirements / review / metrics ──
    createRequirement: (token, payload) => request("/admin/requirements", {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    getRequirements: (token) => request("/admin/requirements", {
      method: "GET", headers: authHeader(token)
    }),
    deleteRequirement: (token, requirementId) => request(`/admin/requirements/${requirementId}`, {
      method: "DELETE", headers: authHeader(token)
    }),
    getEmployeeChecklist: (token, userId) => request(`/admin/requirements/${userId}`, {
      method: "GET", headers: authHeader(token)
    }),
    reviewSubmission: (token, submissionId, payload) => request(`/admin/submissions/${submissionId}`, {
      method: "PATCH", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    setMilestone: (token, userId, payload) => request(`/admin/milestones/${userId}`, {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    getMetrics: token => request("/admin/dashboard/metrics", {
      method: "GET", headers: authHeader(token)
    }),
    getHomepageConfig: token => request("/admin/homepage-config", {
      method: "GET", headers: authHeader(token)
    }),
    updateHomepageConfig: (token, payload) => request("/admin/homepage-config", {
      method: "PATCH", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    getQuiz: (token, moduleId) => request(`/admin/modules/${moduleId}/quiz`, {
      method: "GET", headers: authHeader(token)
    }),
    saveQuiz: (token, moduleId, title, questions) => request(`/admin/modules/${moduleId}/quiz`, {
      method: "PUT",
      headers: authHeader(token),
      body: JSON.stringify({ title, questions })
    }),
    getTrainingRecords: (token, params = {}) => request(`/admin/training-records${qs(params)}`, {
      method: "GET", headers: authHeader(token)
    }),
    reviewTrainingRecord: (token, id, payload) => request(`/admin/training-records/${id}/review`, {
      method: "PATCH", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    getMeetingTypes: token => request("/admin/meeting-types", {
      method: "GET", headers: authHeader(token)
    }),
    createMeetingType: (token, payload) => request("/admin/meeting-types", {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    deleteMeetingType: (token, id) => request(`/admin/meeting-types/${id}`, {
      method: "DELETE", headers: authHeader(token)
    }),
    getLearningVideos: token => request("/admin/learning-videos", {
      method: "GET", headers: authHeader(token)
    }),
    createLearningVideo: (token, payload) => request("/admin/learning-videos", {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    deleteLearningVideo: (token, id) => request(`/admin/learning-videos/${id}`, {
      method: "DELETE", headers: authHeader(token)
    }),
    getFeedbackResponses: (token, params = {}) => request(`/admin/feedback-responses${qs(params)}`, {
      method: "GET", headers: authHeader(token)
    }),
    getSupervisorTracker: (token, params = {}) => request(`/admin/supervisor-tracker${qs(params)}`, {
      method: "GET", headers: authHeader(token)
    })
  },
  supervisor: {
    getMeetingTypes: token => request("/supervisor/meeting-types", {
      method: "GET", headers: authHeader(token)
    }),
    createMeetingType: (token, payload) => request("/supervisor/meeting-types", {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    deleteMeetingType: (token, id) => request(`/supervisor/meeting-types/${id}`, {
      method: "DELETE", headers: authHeader(token)
    }),
    getLearningVideos: token => request("/supervisor/learning-videos", {
      method: "GET", headers: authHeader(token)
    }),
    createLearningVideo: (token, payload) => request("/supervisor/learning-videos", {
      method: "POST", headers: authHeader(token), body: JSON.stringify(payload)
    }),
    deleteLearningVideo: (token, id) => request(`/supervisor/learning-videos/${id}`, {
      method: "DELETE", headers: authHeader(token)
    }),
    getSupervisees: (token, params = {}) => request(`/supervisor/supervisees${qs(params)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    getSuperviseeChecklist: (token, userId) => request(`/supervisor/supervisees/${userId}/checklist`, {
      method: "GET",
      headers: authHeader(token)
    }),
    // GET /supervisor/meetings?page= -> { meetings, page, pageSize, total, hasMore }
    // Without ?page the legacy full history is returned.
    getMeetings: (token, params = {}) => request(`/supervisor/meetings${qs(params)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    scheduleMeeting: (token, payload) => request("/supervisor/meetings", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    completeMeeting: (token, meetingId) => request(`/supervisor/meetings/${meetingId}/complete`, {
      method: "PATCH",
      headers: authHeader(token)
    }),
    markMeetingMissed: (token, meetingId) => request(`/supervisor/meetings/${meetingId}/missed`, {
      method: "PATCH",
      headers: authHeader(token)
    }),
    postponeMeeting: (token, meetingId, scheduledAt) => request(`/supervisor/meetings/${meetingId}/postpone`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify({ scheduledAt })
    }),
    // GET /supervisor/notifications?page= -> merged feed slice with
    // { notifications, page, pageSize, hasMore }. Without ?page the legacy
    // top-20 feed is returned.
    getNotifications: (token, params = {}) => request(`/supervisor/notifications${qs(params)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    reviewSubmission: (token, submissionId, payload) => request(`/supervisor/submissions/${submissionId}`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    })
  },
  employee: {
    getChecklist: token => request("/me/checklist", {
      method: "GET",
      headers: authHeader(token)
    }),
    getUploadUrl: (token, requirementId, fileName) => request(`/me/requirements/${requirementId}/upload-url`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ fileName })
    }),
    uploadDirectFile: (token, requirementId, payload) => request(`/me/requirements/${requirementId}/upload`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    submitRequirement: (token, requirementId, filePath) => request(`/me/requirements/${requirementId}/submit`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ filePath })
    }),
    submitJournal: (token, payload) => request("/me/journal", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    getJournals: token => request("/me/journal", {
      method: "GET",
      headers: authHeader(token)
    }),
    getQuiz: (token, quizId) => request(`/me/quiz/${quizId}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    submitQuiz: (token, quizId, payload) => request(`/me/quiz/${quizId}/submit`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(payload)
    }),
    requestTraining: (token, title) => request("/me/trainings", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ title })
    }),
    getTrainings: token => request("/me/trainings", {
      method: "GET",
      headers: authHeader(token)
    }),
    // GET /me/meetings?page= -> { meetings, page, pageSize, total, hasMore }
    // Without ?page the legacy full history is returned.
    getMeetings: (token, params = {}) => request(`/me/meetings${qs(params)}`, {
      method: "GET",
      headers: authHeader(token)
    }),
    updateMeetingNotes: (token, meetingId, notes) => request(`/me/meetings/${meetingId}/notes`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify({ notes })
    }),
    updateProfile: (token, data) => request(`/me/profile`, {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(data)
    }),
    getPeerPartner: token => request("/me/peer-partner", {
      method: "GET",
      headers: authHeader(token)
    }),
    qaReset: token => request("/me/qa/reset", {
      method: "POST",
      headers: authHeader(token)
    }),
    qaCompletePhase: (token, phaseName) => request("/me/qa/complete-phase", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({ phaseName })
    }),
    getHomepageConfig: token => request("/me/homepage-config", {
      method: "GET",
      headers: authHeader(token)
    }),
    qaCompleteModule: token => request("/me/qa/complete-module", {
      method: "POST",
      headers: authHeader(token)
    }),
    qaRejectRequirement: token => request("/me/qa/reject-requirement", {
      method: "POST",
      headers: authHeader(token)
    }),
    getCalendarEvents: (token) => request(`/me/calendar-events`, {
      method: "GET",
      headers: authHeader(token)
    }),
    createCalendarEvent: (token, data) => request(`/me/calendar-events`, {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify(data)
    }),
    deleteCalendarEvent: (token, id) => request(`/me/calendar-events/${id}`, {
      method: "DELETE",
      headers: authHeader(token)
    }),
  },
  files: {
    getSignedUrl: (token, path) => request(`/files/signed-url?path=${encodeURIComponent(path)}`, {
      method: "GET",
      headers: authHeader(token)
    })
  }
};
export const TOKEN_STORAGE_KEY = "dti_onboarding_token";
