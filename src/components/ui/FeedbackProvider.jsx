import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { FeedbackContext } from "../../lib/feedback";
import { C, shadow } from "../../lib/theme";
import Dialog from "./Dialog";

export default function FeedbackProvider({ children }) {
  const [messages, setMessages] = useState([]);
  const [confirmations, setConfirmations] = useState([]);
  const pending = useRef([]);
  const timers = useRef(new Map());
  const nextId = useRef(0);
  const cancelButton = useRef(null);
  const titleId = useId();
  const messageId = useId();

  const dismiss = useCallback(id => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setMessages(current => current.filter(message => message.id !== id));
  }, []);

  const notify = useCallback((message, tone = 'error') => {
    const id = ++nextId.current;
    setMessages(current => [...current, { id, message: String(message), tone }]);
    // Errors stay available until dismissed; successful actions do not block work.
    if (tone !== 'error') timers.current.set(id, setTimeout(() => dismiss(id), 6000));
  }, [dismiss]);

  const confirmAction = useCallback(options => new Promise(resolve => {
    const request = { id: ++nextId.current, ...(typeof options === 'string' ? { message: options } : options), resolve };
    pending.current = [...pending.current, request];
    setConfirmations(pending.current);
  }), []);

  const resetFeedback = useCallback(() => {
    for (const timer of timers.current.values()) clearTimeout(timer);
    timers.current.clear();
    for (const request of pending.current) request.resolve(false);
    pending.current = [];
    setMessages([]);
    setConfirmations([]);
  }, []);

  const answer = value => {
    const [request, ...rest] = pending.current;
    pending.current = rest;
    setConfirmations(rest);
    request?.resolve(value);
  };

  useEffect(() => () => {
    for (const timer of timers.current.values()) clearTimeout(timer);
    for (const request of pending.current) request.resolve(false);
  }, []);

  const context = useMemo(() => ({ notify, confirmAction, resetFeedback }), [notify, confirmAction, resetFeedback]);
  const confirmation = confirmations[0];
  return <FeedbackContext.Provider value={context}>
    {children}
    {createPortal(
      <div className="ui-feedback-viewport" aria-label="Action feedback" style={{
        position: "fixed", bottom: 24, left: 24, width: 400, maxWidth: "calc(100vw - 48px)",
        maxHeight: "calc(100vh - 48px)", overflowY: "auto", zIndex: 3000,
        display: "flex", flexDirection: "column", gap: 10, pointerEvents: "none"
      }}>
        {messages.map(({ id, message, tone }) => {
          const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
          const color = tone === 'success' ? C.teal : tone === 'info' ? C.signalText : C.red;
          return <div key={id} role={tone === 'error' ? 'alert' : 'status'} aria-atomic="true" style={{
            display: "flex", alignItems: "flex-start", gap: 10, padding: "14px 16px", borderRadius: 12,
            background: C.canvas, border: `1px solid ${C.seaFog}`, borderLeft: `4px solid ${color}`,
            boxShadow: shadow.md, color: C.midnight, fontSize: 13, lineHeight: 1.5, pointerEvents: "auto"
          }}>
            <Icon size={18} color={color} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span style={{ flex: 1, overflowWrap: "anywhere" }}>{message}</span>
            <button type="button" onClick={() => dismiss(id)} aria-label="Dismiss message" style={{
              display: "flex", padding: 3, border: "none", background: "transparent", color: C.slate, cursor: "pointer"
            }}><X size={16} aria-hidden="true" /></button>
          </div>;
        })}
      </div>, document.body
    )}
    {confirmation && <Dialog key={confirmation.id} labelledBy={titleId} describedBy={messageId}
      onClose={() => answer(false)} initialFocusRef={cancelButton} style={{ maxWidth: 480, padding: 24 }}>
      <h2 id={titleId} style={{ fontSize: 20, margin: "0 0 12px" }}>{confirmation.title || "Confirm action"}</h2>
      <p id={messageId} style={{ color: C.slate, fontSize: 14, lineHeight: 1.6, margin: "0 0 24px" }}>{confirmation.message}</p>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button ref={cancelButton} type="button" onClick={() => answer(false)} className="ui-button-secondary">Cancel</button>
        <button type="button" onClick={() => answer(true)} className="ui-button-primary"
          style={confirmation.danger ? { background: C.red } : undefined}>
          {confirmation.confirmLabel || "Continue"}
        </button>
      </div>
    </Dialog>}
  </FeedbackContext.Provider>;
}
