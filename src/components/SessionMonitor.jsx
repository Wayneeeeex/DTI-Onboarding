import { useEffect, useState } from 'react';
import { api, getSessionToken } from '../lib/api';
import { getSessionDetails, SESSION_DETAILS_KEY, sessionDeadlines, tokenSessionId } from '../lib/sessionState';
import { SESSION_EXTENSION_MS, SESSION_WARNING_MS } from '../../shared/sessionPolicy';
import Dialog from './ui/Dialog';
import { C } from '../lib/theme';

export default function SessionMonitor({ token, onExpire }) {
  const [warning, setWarning] = useState(null);
  const [renewing, setRenewing] = useState(false);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState(null);
  const sessionId = tokenSessionId(token);

  useEffect(() => {
    let stopped = false;
    let checking = false;
    let sending = false;
    let expired = false;
    let lastSent = 0;
    let lastInteractionAt = 0;
    let activityPending = false;
    let warningVisible = false;

    const deadlines = () => {
      const session = getSessionDetails();
      return session?.sessionId === sessionId
        ? { ...sessionDeadlines(session), canExtend: Boolean(session.canExtend) }
        : null;
    };
    const endSession = message => {
      if (stopped || expired) return;
      expired = true;
      onExpire(message);
    };
    const check = async () => {
      if (stopped || expired) return;
      const limits = deadlines();
      if (!limits) return;
      const remaining = Math.min(limits.idle, limits.absolute) - Date.now();
      if (remaining <= 0) {
        if (checking) return;
        checking = true;
        try {
          // A different tab may have extended the server's idle deadline.
          // This check never records activity or extends the absolute deadline.
          await api.auth.me(getSessionToken());
          if (stopped) return;
          const fresh = deadlines();
          if (fresh && Date.now() < Math.min(fresh.idle, fresh.absolute)) return;
        } catch { /* Expiry is also enforced locally when offline. */ }
        finally { checking = false; }
        endSession(limits.absolute <= limits.idle
          ? 'Your session has ended. Please sign in again.'
          : 'You were signed out after 30 minutes of inactivity. Please sign in again.');
        return;
      }
      warningVisible = remaining <= SESSION_WARNING_MS;
      setWarning(warningVisible ? {
        seconds: Math.ceil(remaining / 1000),
        absolute: limits.absolute <= limits.idle,
        canExtend: limits.canExtend
      } : null);
    };
    const sendActivity = async () => {
      if (stopped || expired || warningVisible || sending || !activityPending || Date.now() - lastSent < 30000) return;
      // Never replay queued activity after sleep or keep retrying an old gesture
      // in the background. Only recent, real interaction may extend idle time.
      if (Date.now() - lastInteractionAt > 30000) { activityPending = false; return; }
      const limits = deadlines();
      if (!limits || Date.now() >= Math.min(limits.idle, limits.absolute)) { check(); return; }
      activityPending = false;
      sending = true;
      lastSent = Date.now();
      try { await api.auth.activity(getSessionToken()); }
      catch { /* A new gesture can retry; network retries are not user activity. */ }
      finally { sending = false; }
      if (!stopped) check();
    };
    const onActivity = event => {
      if (!event.isTrusted || document.visibilityState !== 'visible' || warningVisible) return;
      lastInteractionAt = Date.now();
      activityPending = true;
      sendActivity();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    const onStorage = event => { if (event.key === SESSION_DETAILS_KEY) check(); };
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
    for (const type of events) window.addEventListener(type, onActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    window.addEventListener('storage', onStorage);
    window.addEventListener('dti:session-updated', check);
    const timer = setInterval(() => { check(); sendActivity(); }, 1000);
    check();
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const type of events) window.removeEventListener(type, onActivity);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dti:session-updated', check);
    };
  }, [sessionId, onExpire]);

  async function staySignedIn() {
    setRenewing(true);
    setError(null);
    try {
      await api.auth.activity(getSessionToken());
      setWarning(null);
    } catch {
      setError('Unable to extend the session. Check your connection and try again.');
    } finally { setRenewing(false); }
  }

  async function extendSession() {
    setExtending(true);
    setError(null);
    try {
      await api.auth.extend(getSessionToken());
      setWarning(null);
    } catch {
      setError('Unable to extend the session. Check your connection and try again.');
    } finally { setExtending(false); }
  }

  if (!warning) return null;
  return <Dialog label="Session ending soon" dismissible={false} style={{ maxWidth: 440, padding: 24 }}>
    <h2 style={{ fontSize: 20, margin: '0 0 12px' }}>Session ending soon</h2>
    <p style={{ color: C.slate, lineHeight: 1.6 }}>
      {warning.absolute
        ? `Your session limit is approaching.${warning.canExtend ? ` You can extend it once by ${SESSION_EXTENSION_MS / 3600000} hours.` : ''} You will need to sign in again.`
        : 'You have been inactive. Select Stay signed in to continue.'}
      {' '}Signing out in {warning.seconds} seconds.
    </p>
    {error && <p role="alert" style={{ color: C.red }}>{error}</p>}
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
      <button type="button" className="ui-button-secondary" onClick={() => onExpire()}>Sign out now</button>
      {warning.absolute
        ? warning.canExtend && <button type="button" className="ui-button-primary" disabled={extending} onClick={extendSession}>
          {extending ? 'Extending…' : `Extend session (+${SESSION_EXTENSION_MS / 3600000} hours)`}
        </button>
        : <button type="button" className="ui-button-primary" disabled={renewing} onClick={staySignedIn}>
          {renewing ? 'Continuing…' : 'Stay signed in'}
        </button>}
    </div>
  </Dialog>;
}
