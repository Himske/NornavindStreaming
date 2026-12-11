import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import HeroBanner from './HeroBanner'
import MovieRow from './MovieRow'

const movie = {
  id: 1,
  title: 'A Movie',
  poster_path: '/poster.jpg',
  backdrop_path: '/backdrop.jpg',
  release_date: '2025-03-01',
  overview: 'A movie description.',
}

describe('movie components', () => {
  it('renders movie artwork and metadata in a scrollable row', () => {
    const html = renderToStaticMarkup(
      <MovieRow id="popular" title="Popular" movies={[movie]} loading={false} error="" />,
    )

    expect(html).toContain('aria-label="Popular carousel"')
    expect(html).toContain('https://image.tmdb.org/t/p/w342/poster.jpg')
    expect(html).toContain('A Movie')
    expect(html).toContain('2025')
  })

  it('shows loading, error, and empty states instead of a carousel', () => {
    const props = { id: 'trending', title: 'Trending', movies: [] }
    const loading = renderToStaticMarkup(<MovieRow {...props} loading error="" />)
    const error = renderToStaticMarkup(<MovieRow {...props} loading={false} error="Unavailable" retry={vi.fn()} />)
    const empty = renderToStaticMarkup(<MovieRow {...props} loading={false} error="" />)

    expect(loading).toContain('role="status"')
    expect(error).toContain('role="alert"')
    expect(error).toContain('Unavailable')
    expect(error).toContain('Try again')
    expect(empty).toContain('No movies available')
    expect(empty).not.toContain('movie-carousel')
  })

  it('handles missing artwork and renders a featured movie', () => {
    const card = renderToStaticMarkup(
      <MovieRow id="popular" title="Popular" movies={[{ id: 2, title: 'No poster' }]} loading={false} error="" />,
    )
    const hero = renderToStaticMarkup(
      <AuthContext.Provider value={{ status: 'authenticated' }}><MemoryRouter><HeroBanner movie={movie} /></MemoryRouter></AuthContext.Provider>,
    )
    const fallback = renderToStaticMarkup(
      <AuthContext.Provider value={{ status: 'anonymous' }}><MemoryRouter><HeroBanner /></MemoryRouter></AuthContext.Provider>,
    )

    expect(card).toContain('Poster unavailable')
    expect(hero).toContain('https://image.tmdb.org/t/p/original/backdrop.jpg')
    expect(hero).toContain('A movie description.')
    expect(hero).toContain('href="/player/movie/1"')
    expect(hero).toContain('href="/movie/1"')
    expect(fallback).toContain('Stories worth staying in for.')
    expect(fallback).not.toContain('>Play</button>')
  })

  it('uses the supplied empty message for TV shows', () => {
    const html = renderToStaticMarkup(
      <MovieRow id="tv" title="Popular TV shows" movies={[]} loading={false} error="" emptyMessage="No TV shows available." />,
    )
    expect(html).toContain('No TV shows available.')
  })
})
