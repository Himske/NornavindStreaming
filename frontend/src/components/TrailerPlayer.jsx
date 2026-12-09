import { useEffect, useRef } from 'react'

export default function TrailerPlayer({ videoId, resumeAt, onProgress, onUnavailable }) {
  const containerRef = useRef(null)
  const progressRef = useRef(onProgress)
  const unavailableRef = useRef(onUnavailable)

  useEffect(() => { progressRef.current = onProgress }, [onProgress])
  useEffect(() => { unavailableRef.current = onUnavailable }, [onUnavailable])

  useEffect(() => {
    let player
    let started = false
    let ready = false
    let resumePending = resumeAt > 0
    let disposed = false
    let progressTimer
    let setupTimer
    const container = containerRef.current
    const target = document.createElement('div')
    container.appendChild(target)

    function report() {
      if (!started || !ready) return
      const position = player.getCurrentTime()
      const duration = player.getDuration()
      if (Number.isFinite(position) && Number.isFinite(duration) && duration > 0) {
        progressRef.current(position, duration)
      }
    }

    function unavailable() {
      if (!disposed) unavailableRef.current()
    }

    function initialize() {
      if (disposed || player || !window.YT?.Player) return
      clearInterval(setupTimer)
      player = new window.YT.Player(target, {
        videoId,
        playerVars: { origin: window.location.origin, playsinline: 1 },
        events: {
          onReady: (event) => {
            if (disposed) return
            ready = true
            clearTimeout(timeout)
            const duration = event.target.getDuration()
            if (resumePending && duration > 0) {
              if (resumeAt < duration - 1) event.target.seekTo(resumeAt, true)
              resumePending = false
            }
          },
          onStateChange: (event) => {
            if (event.data === 1) {
              started = true
              const duration = event.target.getDuration()
              if (resumePending && duration > 0) {
                if (resumeAt < duration - 1) event.target.seekTo(resumeAt, true)
                resumePending = false
              }
              report()
            }
            if (event.data === 2 || event.data === 0) report()
          },
          onError: unavailable,
        },
      })
      progressTimer = setInterval(report, 10000)
    }

    if (!document.querySelector('script[data-youtube-player-api]')) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.dataset.youtubePlayerApi = 'true'
      script.addEventListener('error', unavailable, { once: true })
      document.head.appendChild(script)
    }
    const timeout = setTimeout(unavailable, 15000)
    setupTimer = setInterval(initialize, 100)
    initialize()
    return () => {
      report()
      disposed = true
      clearTimeout(timeout)
      clearInterval(setupTimer)
      clearInterval(progressTimer)
      if (player) player.destroy()
      container.replaceChildren()
    }
  }, [videoId, resumeAt])

  return <div className="player-video trailer-player" ref={containerRef} aria-label="Trailer player" />
}
