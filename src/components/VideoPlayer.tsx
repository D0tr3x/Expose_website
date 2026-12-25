"use client";

import { useEffect, useRef, useState } from "react";
import type { MediaAsset, VideoMode } from "@/lib/types";
import { videoUrl } from "./JustifiedGrid";
import { FullscreenIcon, PauseIcon, PlayIcon, VolumeOffIcon, VolumeOnIcon } from "./Icons";

export default function VideoPlayer({
  slug,
  asset,
  mode,
}: {
  slug: string;
  asset: MediaAsset;
  mode: VideoMode;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(mode === "muted-loop");
  const [muted, setMuted] = useState(mode === "muted-loop");
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (mode === "muted-loop") {
      v.muted = true;
      v.loop = true;
      setMuted(true);
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.loop = false;
      v.pause();
      setPlaying(false);
    }
  }, [mode, asset.id]);

  function togglePlay() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function toggleMute() {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }

  function seek(e: React.ChangeEvent<HTMLInputElement>) {
    const v = ref.current;
    if (!v || !duration) return;
    const pct = Number(e.target.value);
    v.currentTime = (pct / 100) * duration;
    setProgress(pct);
  }

  function fullscreen() {
    const v = ref.current;
    if (!v) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else v.requestFullscreen?.().catch(() => {});
  }

  const src = videoUrl(slug, asset);

  return (
    <div className="vp-wrap">
      <video
        ref={ref}
        src={src}
        className="vp-video"
        autoPlay={mode === "muted-loop"}
        loop={mode === "muted-loop"}
        muted={mode === "muted-loop"}
        playsInline
        preload="metadata"
        onClick={mode === "controls" ? togglePlay : undefined}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          const d = e.currentTarget.duration;
          if (d) setProgress((e.currentTarget.currentTime / d) * 100);
        }}
        onEnded={() => setPlaying(false)}
      />
      {mode === "controls" && (
        <div className={`vp-controls${!playing ? " is-visible" : ""}`}>
          <button type="button" className="vp-btn" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          </button>
          <input
            type="range"
            className="vp-range"
            min={0}
            max={100}
            step={0.1}
            value={progress}
            onChange={seek}
            aria-label="Seek video"
          />
          <button type="button" className="vp-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
            {muted ? <VolumeOffIcon size={15} /> : <VolumeOnIcon size={15} />}
          </button>
          <button type="button" className="vp-btn" onClick={fullscreen} aria-label="Fullscreen">
            <FullscreenIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
