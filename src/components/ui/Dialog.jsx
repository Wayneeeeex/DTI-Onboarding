import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { C, shadow } from "../../lib/theme";

const dialogs = [];
let originalOverflow;
let backgroundRoot;
let originalRootInert;
let originalFocus;
const focusableSelector = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function focusableElements(element) {
  return [...element.querySelectorAll(focusableSelector)].filter(node =>
    !node.matches(':disabled') && node.tabIndex >= 0 && node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== 'hidden');
}

// Shared desktop dialog behavior; visuals can be supplied by existing screens.
export default function Dialog({
  open = true, label, labelledBy, describedBy, onClose, dismissible = true,
  busy = false, initialFocusRef, children, style, backdropStyle, className = ""
}) {
  const panel = useRef(null);
  const overlay = useRef(null);
  const latest = useRef({ onClose, dismissible, busy });
  const beganOnBackdrop = useRef(false);
  latest.current = { onClose, dismissible, busy };

  useLayoutEffect(() => {
    if (!open) return;
    const element = panel.current;
    const previousFocus = document.activeElement;
    const entry = { element };
    if (dialogs.length === 0) {
      originalOverflow = document.body.style.overflow;
      originalFocus = previousFocus;
      document.body.style.overflow = 'hidden';
      backgroundRoot = document.getElementById('root');
      originalRootInert = backgroundRoot?.inert;
      if (backgroundRoot) backgroundRoot.inert = true;
    }
    const previousDialog = dialogs.at(-1)?.element;
    if (previousDialog) previousDialog.inert = true;
    overlay.current.style.zIndex = String(1500 + dialogs.length * 2);
    dialogs.push(entry);
    const isTop = () => dialogs.at(-1) === entry;
    const focusInside = () => {
      const target = initialFocusRef?.current || element.querySelector('[data-dialog-title]') ||
        focusableElements(element)[0] || element;
      target.focus({ preventScroll: true });
    };
    if (!element.contains(document.activeElement)) focusInside();

    const handleKeyDown = event => {
      if (!isTop()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (latest.current.dismissible && !latest.current.busy) latest.current.onClose?.();
      }
      if (event.key === 'Tab') {
        const items = focusableElements(element);
        const index = items.indexOf(document.activeElement);
        if (items.length === 0) {
          event.preventDefault();
          element.focus();
        } else if (index === -1 || (event.shiftKey && index === 0) || (!event.shiftKey && index === items.length - 1)) {
          event.preventDefault();
          items[event.shiftKey ? items.length - 1 : 0].focus();
        }
      }
    };
    const handleFocus = event => {
      if (isTop() && !element.contains(event.target)) focusInside();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocus);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocus);
      const wasTop = isTop();
      dialogs.splice(dialogs.indexOf(entry), 1);
      const next = dialogs.at(-1)?.element;
      if (next) next.inert = false;
      if (dialogs.length === 0) {
        document.body.style.overflow = originalOverflow;
        if (backgroundRoot) backgroundRoot.inert = originalRootInert;
      }
      if (wasTop) {
        if (previousFocus?.isConnected && (!next || next.contains(previousFocus))) {
          previousFocus.focus({ preventScroll: true });
        } else if (next) {
          (focusableElements(next)[0] || next).focus({ preventScroll: true });
        } else if (originalFocus?.isConnected) {
          originalFocus.focus({ preventScroll: true });
        }
      }
    };
  }, [open, initialFocusRef]);

  if (!open) return null;
  return createPortal(
    <div ref={overlay} className="ui-dialog-overlay" style={{
      position: "fixed", inset: 0, zIndex: 1500, display: "flex", padding: 24,
      overflowY: "auto", background: "rgba(11,54,88,0.42)", ...backdropStyle
    }} onPointerDown={event => { beganOnBackdrop.current = event.target === event.currentTarget; }}
    onClick={event => {
      if (event.target === event.currentTarget && beganOnBackdrop.current && dismissible && !busy) onClose?.();
    }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy} aria-describedby={describedBy} aria-busy={busy || undefined}
        tabIndex={-1} className={`ui-dialog ${className}`} style={{
          margin: "auto", width: "100%", maxWidth: 560, maxHeight: "calc(100vh - 48px)",
          background: C.canvas, color: C.midnight, border: `1px solid ${C.seaFog}`,
          borderRadius: 20, boxShadow: shadow.xxl, overflowY: "auto", fontFamily: "inherit", ...style
        }}>
        {children}
      </div>
    </div>, document.body
  );
}
