import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { balancedLayout } from '../components/balancedLayout'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import Pagination from '../components/Pagination'
import WatchlistButton from '../components/WatchlistButton'
import { getPerson, getPersonCredits, imageUrl } from '../services/api'

const CREDITS_PER_PAGE = 20

function errorMessage(error) {
  if (error.response?.status === 404) return 'Person not found.'
  return typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Unable to load this person. Please try again.'
}

function Filmography({ credits }) {
  const [page, setPage] = useState(1)
  const totalPages = Math.ceil(credits.length / CREDITS_PER_PAGE)
  const visibleCredits = credits.slice((page - 1) * CREDITS_PER_PAGE, page * CREDITS_PER_PAGE)

  return (
    <>
      <ul className="cast-list filmography-list search-results-balanced" style={balancedLayout(visibleCredits.length)}>
        {visibleCredits.map((credit) => {
          const poster = imageUrl(credit.poster_path, 'w185')
          return (
            <li className="cast-member" key={`${credit.mediaType}-${credit.id}`}>
              <Link className="movie-card-link" to={`/${credit.mediaType}/${credit.id}`}>
                <div className="cast-photo">
                  {poster ? <img src={poster} alt="" loading="lazy" /> : <span aria-hidden="true">?</span>}
                </div>
                <strong>{credit.title}</strong>
                {credit.character && <span>as {credit.character}</span>}
                {credit.date && <span>{credit.date.slice(0, 4)}</span>}
              </Link>
              <WatchlistButton tmdbId={credit.id} mediaType={credit.mediaType} title={credit.title} />
            </li>
          )
        })}
      </ul>
      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} label="Filmography pages" />
    </>
  )
}

export default function PersonDetails() {
  const { personId } = useParams()
  const id = /^\d+$/.test(personId) ? Number(personId) : null
  const [state, setState] = useState({ person: null, credits: [], creditsError: false, loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (id === null) return undefined
    const controller = new AbortController()

    Promise.allSettled([getPerson(id, controller.signal), getPersonCredits(id, controller.signal)])
      .then(([person, credits]) => {
        if (controller.signal.aborted) return
        if (person.status === 'rejected') {
          setState({ person: null, credits: [], creditsError: false, loading: false, error: errorMessage(person.reason) })
          return
        }
        setState({
          person: person.value,
          credits: credits.status === 'fulfilled' ? credits.value : [],
          creditsError: credits.status === 'rejected',
          loading: false,
          error: '',
        })
      })

    return () => controller.abort()
  }, [id, attempt])

  function retry() {
    setState({ person: null, credits: [], creditsError: false, loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  if (id === null) {
    return <section className="auth-page"><h1>Person not found</h1><Link to="/">Back to home</Link></section>
  }

  const { person, credits, creditsError, loading, error } = state

  if (loading) return <section className="person-page"><LoadingSpinner label="Loading person..." /></section>
  if (error) {
    return (
      <section className="person-page">
        <ErrorMessage message={error} onRetry={error === 'Person not found.' ? undefined : retry} />
        <Link className="details-back" to="/">Back to home</Link>
      </section>
    )
  }

  const photo = imageUrl(person.profile_path, 'w500')
  const facts = [
    person.known_for_department && ['Known for', person.known_for_department],
    person.birthday && ['Born', person.birthday + (person.place_of_birth ? `, ${person.place_of_birth}` : '')],
    person.deathday && ['Died', person.deathday],
  ].filter(Boolean)

  return (
    <article className="person-page" aria-labelledby="person-heading">
      <div className="details-main person-main">
        <div className="details-poster">
          {photo ? <img src={photo} alt={`${person.name}`} /> : <span>Photo unavailable</span>}
        </div>
        <div className="details-info">
          <Link className="details-back" to="/">&larr; Back to home</Link>
          <h1 id="person-heading">{person.name}</h1>
          {facts.length > 0 && (
            <dl className="person-facts">
              {facts.map(([term, value]) => (
                <div key={term}><dt>{term}</dt><dd>{value}</dd></div>
              ))}
            </dl>
          )}
          <h2>Biography</h2>
          <p className="details-overview person-biography">{person.biography || 'No biography available.'}</p>
        </div>
      </div>
      <section className="details-cast" aria-labelledby="filmography-heading">
        <h2 id="filmography-heading">Filmography</h2>
        {creditsError ? (
          <p className="row-state">Unable to load the filmography.</p>
        ) : credits.length === 0 ? (
          <p className="row-state">No filmography available.</p>
        ) : (
          <Filmography key={id} credits={credits} />
        )}
      </section>
    </article>
  )
}
