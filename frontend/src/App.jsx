import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { useAuth } from './auth/authContext'
import ErrorMessage from './components/ErrorMessage'
import Footer from './components/Footer'
import HeroBanner from './components/HeroBanner'
import MovieRow from './components/MovieRow'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import Account from './pages/Account'
import Login from './pages/Login'
import Register from './pages/Register'
import { getMovies } from './services/api'
import './App.css'

function useMovieList(endpoint) {
  const [state, setState] = useState({ movies: [], loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    getMovies(endpoint, controller.signal)
      .then((movies) => {
        if (!controller.signal.aborted) {
          setState({ movies, loading: false, error: '' })
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({
            movies: [],
            loading: false,
            error: typeof error.response?.data?.detail === 'string'
              ? error.response.data.detail
              : 'Unable to load movies. Please try again.',
          })
        }
      })

    return () => controller.abort()
  }, [endpoint, attempt])

  function retry() {
    setState({ movies: [], loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  return { ...state, retry }
}

function Home() {
  const auth = useAuth()
  const trending = useMovieList('/movies/trending')
  const popular = useMovieList('/movies/popular')
  const featured = trending.movies.find((movie) => movie.backdrop_path) || trending.movies[0]

  return (
    <>
      <HeroBanner movie={featured} />
      <div className="movie-collection" id="browse">
        {auth.status === 'error' && <ErrorMessage message={auth.error} onRetry={auth.retry} />}
        <div className="collection-intro">
          <p className="eyebrow">YOUR NEXT WATCH AWAITS</p>
          <h2>Discover something great</h2>
          <p>Explore movies making waves and audience favorites.</p>
        </div>
        <MovieRow id="trending" title="Trending now" {...trending} />
        <MovieRow id="popular" title="Popular movies" {...popular} />
      </div>
    </>
  )
}

export default function App() {
  return (
    <div className="app-shell" id="top">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar />
      <main id="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/account" element={<Account />} />
          </Route>
          <Route path="*" element={<section className="auth-page"><h1>Page not found</h1></section>} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}
