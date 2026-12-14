import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import SamplePlayer from '../components/SamplePlayer'
import TrailerPlayer from '../components/TrailerPlayer'
import { getHistory, getPlayback, saveProgress } from '../services/playback'

export default function Player() {
  const { mediaType, id } = useParams()
  const { token } = useAuth()
  const location = useLocation()
  return <PlayerContent key={`${token}:${mediaType}:${id}:${location.key}`} token={token} mediaType={mediaType}
    rawId={id} restart={location.state?.restart === true} requestedSource={location.state?.sourceKey} />
}

function PlayerContent({ token, mediaType, rawId, restart, requestedSource }) {
  const id = Number(rawId)
  const valid = ['movie', 'tv'].includes(mediaType) && /^\d+$/.test(rawId)
    && Number.isSafeInteger(id) && id > 0
  const [state, setState] = useState({ loading: true, stream: null, history: [], error: '', forbidden: false })
  const [attempt, setAttempt] = useState(0)
  const [fallback, setFallback] = useState(false)
  const [progressError, setProgressError] = useState('')
  const [mediaError, setMediaError] = useState('')
  const queue = useRef({ pending: null, sending: false, blocked: false })
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!valid) return undefined
    const controller = new AbortController()
    Promise.all([getPlayback(mediaType, id, token, controller.signal), getHistory(token, controller.signal)])
      .then(([stream, history]) => {
        if (!controller.signal.aborted) setState({ loading: false, stream, history, error: '', forbidden: false })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({
            loading: false, stream: null, history: [], forbidden: error.response?.status === 403,
            error: error.response?.status === 404 ? 'Title not found.' : 'Unable to load playback. Please try again.',
          })
        }
      })
    return () => controller.abort()
  }, [valid, id, mediaType, token, attempt])

  const flushProgress = useCallback(async () => {
    const current = queue.current
    if (current.sending || current.blocked || !current.pending) return
    current.sending = true
    while (current.pending && !current.blocked) {
      const progress = current.pending
      current.pending = null
      try {
        await saveProgress(token, progress)
        if (mounted.current) setProgressError('')
      } catch (error) {
        if (error.response?.status === 403 || error.response?.status === 401) {
          current.blocked = true
          if (mounted.current) {
            if (error.response.status === 403) {
              setState((previous) => ({ ...previous, forbidden: true }))
            } else {
              setProgressError('Your session expired. Please sign in again to continue.')
              setState((previous) => ({ ...previous, stream: null }))
            }
          }
        } else {
          if (!current.pending) current.pending = progress
          if (mounted.current) setProgressError('Unable to save viewing progress. Please retry.')
          break
        }
      }
    }
    current.sending = false
  }, [token])

  const recordProgress = useCallback((sourceKey, position, duration) => {
    if (position === null) {
      if (mounted.current) setMediaError('The sample video could not be played. Please try again later.')
      return
    }
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return
    queue.current.pending = {
      tmdb_id: id, media_type: mediaType, source_key: sourceKey,
      position_seconds: Math.max(0, Math.min(position, duration)),
      duration_seconds: duration,
    }
    void flushProgress()
  }, [id, mediaType, flushProgress])

  if (!valid) return <section className="player-page"><h1>Invalid title</h1><Link to="/">Back to home</Link></section>
  if (state.loading) return <section className="player-page"><LoadingSpinner label="Loading player..." /></section>
  if (state.forbidden) {
    return (
      <section className="player-page">
        <h1>Subscription required</h1>
        <p>An active subscription is required to use the player.</p>
        <Link className="primary-action" to="/subscription">View plans</Link>
      </section>
    )
  }
  if (!state.stream) {
    return (
      <section className="player-page">
        <ErrorMessage message={progressError || state.error} onRetry={() => {
          queue.current.blocked = false
          setProgressError('')
          setState((previous) => ({ ...previous, loading: true, error: '' }))
          setAttempt((value) => value + 1)
        }} />
      </section>
    )
  }

  const stream = state.stream
  const sample = stream.kind === 'sample' || fallback || requestedSource === 'sample:flower'
  const sourceKey = sample ? 'sample:flower' : stream.source_key
  const sourceChanged = requestedSource && requestedSource !== sourceKey
  const resumeAt = restart || sourceChanged ? 0 : state.history.find((entry) => (
    entry.tmdb_id === id && entry.media_type === mediaType && entry.source_key === sourceKey
  ))?.position_seconds ?? 0

  return (
    <section className="player-page">
      <Link to={`/${mediaType === 'tv' ? 'tv' : 'movie'}/${id}`}>&larr; Back to details</Link>
      <h1>Demo player</h1>
      <p className="player-notice">Playback is simulated. This is {sample ? 'a sample video' : 'a YouTube trailer'}, not the actual movie or show.</p>
      {sourceChanged && <p role="status">The previously watched video is unavailable. Starting the current video from the beginning.</p>}
      {fallback && <p role="status">The trailer is unavailable. Playing the sample video instead.</p>}
      {sample ? (
        <SamplePlayer url={stream.sample_url} resumeAt={resumeAt} onProgress={(position, duration) => recordProgress(sourceKey, position, duration)} />
      ) : (
        <TrailerPlayer videoId={stream.video_id} resumeAt={resumeAt}
          onProgress={(position, duration) => recordProgress(sourceKey, position, duration)}
          onUnavailable={() => setFallback(true)} />
      )}
      {mediaError && <p role="alert">{mediaError}</p>}
      {progressError && <ErrorMessage message={progressError} onRetry={flushProgress} />}
    </section>
  )
}
