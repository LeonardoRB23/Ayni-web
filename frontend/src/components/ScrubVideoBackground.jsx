import React, { useCallback, useEffect, useRef } from "react";
const VIDEO_SRC = `${import.meta.env.BASE_URL}assets/ayni-inicio.mp4`;
const SENSITIVITY = 0.8;
const SEEK_EPSILON = 5e-3;
function ScrubVideoBackground({ className = 'landing-video' }) {
  const videoRef = useRef(null);
  const prevXRef = useRef(null);
  const targetTimeRef = useRef(0);
  const isSeekingRef = useRef(false);
  const commitSeek = useCallback((video) => {
    const target = targetTimeRef.current;
    if (Math.abs(video.currentTime - target) <= SEEK_EPSILON) {
      isSeekingRef.current = false;
      return;
    }
    isSeekingRef.current = true;
    try {
      video.currentTime = target;
      if (!video.seeking) {
        isSeekingRef.current = false;
      }
    } catch {
      isSeekingRef.current = false;
    }
  }, []);
  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    targetTimeRef.current = 0;
    isSeekingRef.current = false;
    video.pause();
    video.currentTime = 0;
  }, []);
  const handleSeeked = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      isSeekingRef.current = false;
      return;
    }
    if (Math.abs(video.currentTime - targetTimeRef.current) > SEEK_EPSILON) {
      commitSeek(video);
    } else {
      isSeekingRef.current = false;
    }
  }, [commitSeek]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const handleMouseMove = (event) => {
      const video = videoRef.current;
      const currentX = event.clientX;
      if (prevXRef.current === null) {
        prevXRef.current = currentX;
        return;
      }
      const delta = currentX - prevXRef.current;
      prevXRef.current = currentX;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
        return;
      }
      const viewportWidth = window.innerWidth || 1;
      const timeOffset = delta / viewportWidth * SENSITIVITY * video.duration;
      const nextTime = Math.max(
        0,
        Math.min(video.duration, targetTimeRef.current + timeOffset)
      );
      targetTimeRef.current = nextTime;
      if (!isSeekingRef.current) {
        commitSeek(video);
      }
    };
    const handleMouseLeave = () => {
      prevXRef.current = null;
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [commitSeek]);
  return /* @__PURE__ */ React.createElement(
    "video",
    {
      ref: videoRef,
      src: VIDEO_SRC,
      poster: `${import.meta.env.BASE_URL}assets/ayni-inicio-poster.jpg`,
      muted: true,
      playsInline: true,
      preload: "auto",
      onLoadedMetadata: handleLoadedMetadata,
      onSeeked: handleSeeked,
      "aria-hidden": "true",
      className
    }
  );
}
export {
  ScrubVideoBackground
};
