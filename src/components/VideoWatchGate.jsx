import { useState } from "react";
import { C } from "../lib/theme";

// Returns the playable video URL for VIDEO-type modules, or null when
// there is nothing to gate on (non-video type, or no video-looking file).
// Falls back to ungated completion so employees can never get soft-locked.
export function getModuleVideoUrl(module) {
  if (!module || module.type !== "VIDEO") return null;
  const contentObj = typeof module.content === "string"
    ? (() => { try { return JSON.parse(module.content); } catch { return {}; } })()
    : (module.content || {});
  const attached = contentObj.attachedFile || (contentObj.fileName ? { fileUrl: contentObj.fileUrl } : null);
  const url = typeof attached === "string" ? attached : attached?.fileUrl;
  if (!url) return null;
  if (!/\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i.test(url)) return null;
  return url;
}

// Embedded player for VIDEO modules. Calls onWatched(module.id) once the
// video ends (or playback passes 90%, e.g. user scrubbed to near the end).
// Renders nothing when there is no playable video URL.
export default function VideoWatchGate({ module, onWatched }) {
  const [reported, setReported] = useState(false);
  const videoUrl = getModuleVideoUrl(module);
  if (!videoUrl) return null;

  const markWatched = () => {
    if (!reported) {
      setReported(true);
      onWatched?.(module.id);
    }
  };

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{
        fontSize: 11, fontWeight: 700, color: C.slate,
        letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 10
      }}>
        Watch Video
      </div>
      <video
        key={module.id}
        src={videoUrl}
        controls
        preload="metadata"
        playsInline
        onEnded={markWatched}
        onTimeUpdate={e => {
          const el = e.currentTarget;
          if (el.duration && el.currentTime / el.duration >= 0.9) markWatched();
        }}
        style={{
          width: "100%",
          borderRadius: 14,
          border: `1px solid ${C.seaFog}`,
          background: "#000",
          maxHeight: 380
        }}
      />
    </div>
  );
}
