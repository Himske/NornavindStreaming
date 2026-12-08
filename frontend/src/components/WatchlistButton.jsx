import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWatchlist } from '../watchlist/watchlistContext'

export default function WatchlistButton({ tmdbId, mediaType, title }) {
  const { entries, status, loading, error, busy, toggle, retry } = useWatchlist()
  const [actionError, setActionError] = useState('')
  const location = useLocation()
  if (status === 'anonymous') {
    return (
      <div className="watchlist-control">
        <Link className="watchlist-button" to="/login" state={{ from: location.pathname + location.search }}>Sign in to add to Watchlist</Link>
      </div>
    )
  }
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
