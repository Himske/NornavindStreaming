import { useEffect, useState } from 'react'
import { useAuth } from '../auth/authContext'
import { api } from '../services/api'
import { WatchlistContext } from './watchlistContext'

function SessionWatchlist({ children, token, status }) {
  const [state, setState] = useState({ entries: [], loading: status === 'authenticated', error: '' })
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState({})

  useEffect(() => {
    if (status !== 'authenticated') return undefined
    const controller = new AbortController()
    api.get('/watchlist', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(({ data }) => {
        if (!Array.isArray(data) || data.some((entry) => (
          !Number.isInteger(entry.id) || !Number.isInteger(entry.tmdb_id) || !['movie', 'tv'].includes(entry.media_type)
        ))) throw new Error('Invalid watchlist response')
        if (!controller.signal.aborted) setState({ entries: data, loading: false, error: '' })
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ entries: [], loading: false, error: 'Unable to load your watchlist. Please try again.' })
        }
      })
    return () => controller.abort()
  }, [status, token, attempt])

  function retry() {
    setState((current) => ({ ...current, loading: true, error: '' }))
    setAttempt((value) => value + 1)
  }

  async function toggle(tmdbId, mediaType, entry) {
    const key = `${mediaType}:${tmdbId}`
    setBusy((current) => ({ ...current, [key]: true }))
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } }
      if (entry) {
        await api.delete(`/watchlist/${entry.id}`, config)
        setState((current) => ({ ...current, entries: current.entries.filter((item) => item.id !== entry.id) }))
      } else {
        const { data } = await api.post('/watchlist', { tmdb_id: tmdbId, media_type: mediaType }, config)
        if (!Number.isInteger(data?.id) || data.tmdb_id !== tmdbId || data.media_type !== mediaType) {
          throw new Error('Invalid watchlist response')
        }
        setState((current) => ({ ...current, entries: [...current.entries, data] }))
      }
    } finally {
      setBusy((current) => ({ ...current, [key]: false }))
    }
  }

  return (
    <WatchlistContext.Provider value={{ ...state, status, busy, toggle, retry }}>
      {children}
    </WatchlistContext.Provider>
  )
}

export default function WatchlistProvider({ children }) {
  const { status, token } = useAuth()
  return <SessionWatchlist key={`${status}:${token || ''}`} status={status} token={token}>{children}</SessionWatchlist>
}
