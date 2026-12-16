import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { useAuth } from './auth/authContext'
import ErrorMessage from './components/ErrorMessage'
import Footer from './components/Footer'
import HeroBanner from './components/HeroBanner'
import MovieRow from './components/MovieRow'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import SubscriptionRequired from './components/SubscriptionRequired'
import AdminRoute from './components/AdminRoute'
import Account from './pages/Account'
import AdminPlans from './pages/AdminPlans'
import AdminUsers from './pages/AdminUsers'
import Checkout from './pages/Checkout'
import Login from './pages/Login'
import PaymentSuccess from './pages/PaymentSuccess'
import Player from './pages/Player'
import PersonDetails from './pages/PersonDetails'
import SearchResults from './pages/SearchResults'
import Subscription from './pages/Subscription'
import TitleDetails from './pages/TitleDetails'
import Register from './pages/Register'
import Watchlist from './pages/Watchlist'
import { getMovies, getTvShows } from './services/api'
import WatchlistProvider from './watchlist/WatchlistProvider'
import './App.css'

function useMovieList(endpoint, fetchList = getMovies, label = 'movies') {
  const [state, setState] = useState({ movies: [], loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    fetchList(endpoint, controller.signal)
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
              : `Unable to load ${label}. Please try again.`,
          })
        }
      })

    return () => controller.abort()
  }, [endpoint, attempt, fetchList, label])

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
  const topRated = useMovieList('/movies/top-rated')
  const popularTv = useMovieList('/tv/popular', getTvShows, 'TV shows')
  const featured = trending.movies.find((movie) => movie.backdrop_path) || trending.movies[0]

  return (
    <>
      <HeroBanner movie={featured} />
      <div className="movie-collection" id="browse">
        {auth.status === 'error' && <ErrorMessage message={auth.error} onRetry={auth.retry} />}
        <div className="collection-intro">
          <p className="eyebrow">YOUR NEXT WATCH AWAITS</p>
          <h2>Discover something great</h2>
          <p>Explore movies and TV shows making waves and audience favorites.</p>
        </div>
        <MovieRow id="trending" title="Trending now" detailsPath="/movie" {...trending} />
        <MovieRow id="popular" title="Popular movies" detailsPath="/movie" {...popular} />
        <MovieRow id="popular-tv" title="Popular TV shows" detailsPath="/tv" emptyMessage="No TV shows available right now." {...popularTv} />
        <MovieRow id="top-rated" title="Top rated movies" detailsPath="/movie" {...topRated} />
      </div>
    </>
  )
}

export default function App() {
  return (
    <WatchlistProvider><div className="app-shell" id="top">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar />
      <main id="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/movie/:movieId" element={<TitleDetails />} />
          <Route path="/tv/:tvId" element={<TitleDetails kind="tv" />} />
          <Route path="/person/:personId" element={<PersonDetails />} />
          <Route path="/search" element={<SearchResults />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/subscription" element={<Subscription />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/account" element={<Account />} />
            <Route path="/watchlist" element={<Watchlist />} />
            <Route path="/watchlist/subscription-required" element={<SubscriptionRequired feature="add titles to your watchlist" />} />
            <Route path="/checkout/:planId" element={<Checkout />} />
            <Route path="/payment-success" element={<PaymentSuccess />} />
            <Route path="/player/:mediaType/:id" element={<Player />} />
            <Route element={<AdminRoute />}>
              <Route path="/admin/plans" element={<AdminPlans />} />
              <Route path="/admin/users" element={<AdminUsers />} />
            </Route>
          </Route>
          <Route path="*" element={<section className="auth-page"><h1>Page not found</h1></section>} />
        </Routes>
      </main>
      <Footer />
    </div></WatchlistProvider>
  )
}
