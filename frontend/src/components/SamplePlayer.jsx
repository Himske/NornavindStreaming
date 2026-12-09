import { useEffect, useRef } from 'react'

export default function SamplePlayer({ url, resumeAt, onProgress }) {
  const videoRef = useRef(null)
  const latest = useRef(onProgress)
  const lastSent = useRef(0)
  const started = useRef(false)

  useEffect(() => { latest.current = onProgress }, [onProgress])
  useEffect(() => {
    const video = videoRef.current
    return () => {
      if (started.current && video && Number.isFinite(video.duration)) {
        latest.current(video.currentTime, video.duration)
      }
    }
  }, [])

  function report(video) {
    if (started.current && Number.isFinite(video.duration) && video.duration > 0) {
      lastSent.current = Date.now()
      latest.current(video.currentTime, video.duration)
    }
  }

  return (
    <video
      ref={videoRef}
      className="player-video"
      controls
      playsInline
      preload="metadata"
      src={url}
      onLoadedMetadata={(event) => {
        const video = event.currentTarget
        if (resumeAt > 0 && resumeAt < video.duration - 1) video.currentTime = resumeAt
      }}
      onPlay={(event) => {
        started.current = true
        report(event.currentTarget)
      }}
      onTimeUpdate={(event) => {
        if (Date.now() - lastSent.current >= 10000) report(event.currentTarget)
      }}
      onPause={(event) => report(event.currentTarget)}
      onSeeked={(event) => report(event.currentTarget)}
      onEnded={(event) => report(event.currentTarget)}
      onError={() => latest.current(null, null)}
    >
      Your browser does not support HTML5 video.
    </video>
  )
}
