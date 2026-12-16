import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useWatchlist } from '../watchlist/watchlistContext'

export default function WatchlistButton({ tmdbId, mediaType, title }) {
  const { entries, status, loading, error, busy, toggle, retry } = useWatchlist()
  const [actionError, setActionError] = useState('')
  const navigate = useNavigate()
  if (status !== 'authenticated') return null
  if (loading) return <div className="watchlist-control"><span className="watchlist-status">Loading Watchlist...</span></div>
  if (error) return (
    <div className="watchlist-control">
      <p role="alert">{error}</p>
      <button className="watchlist-button" type="button" onClick={retry}>Retry Watchlist</button>
    </div>
  )

  const entry = entries.find((item) => item.tmdb_id === tmdbId && item.media_type === mediaType)
  async function handleClick() {
    setActionError('')
    try {
      await toggle(tmdbId, mediaType, entry)
    } catch (error) {
      if (!entry && error.response?.status === 403) {
        navigate('/watchlist/subscription-required')
        return
      }
      setActionError(error.response?.status === 409
        ? 'Already saved. Refresh your watchlist to update.'
        : 'Unable to update your watchlist. Please try again.')
    }
  }

  return (
    <div className="watchlist-control">
      <button
        className="watchlist-button"
        type="button"
        disabled={busy[`${mediaType}:${tmdbId}`]}
        aria-label={`${entry ? 'Remove' : 'Add'} ${title} ${entry ? 'from' : 'to'} Watchlist`}
        onClick={handleClick}
      >
        {entry ? '✓ In Watchlist · Remove' : '+ Add to Watchlist'}
      </button>
      {actionError && <p role="alert">{actionError} <button type="button" onClick={retry}>Refresh</button></p>}
    </div>
  )
}
