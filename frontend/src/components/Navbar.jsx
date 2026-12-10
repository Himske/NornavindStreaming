import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'
import SearchBar from './SearchBar'

export default function Navbar() {
  const { status, logout, user } = useAuth()

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <Link className="brand" to="/">NORNAVIND</Link>
        <SearchBar />
        <div className="nav-links">
          <Link to="/">Home</Link>
          <a href="/#browse">Browse</a>
          <Link to="/watchlist">Watchlist</Link>
          {status === 'authenticated' ? (
            <>
              <Link to="/subscription">Plans</Link>
              {user?.is_admin && <Link to="/admin/users">Admin</Link>}
              <Link to="/account">Account</Link>
              <button type="button" onClick={logout}>Sign out</button>
            </>
          ) : status === 'anonymous' ? (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/register">Register</Link>
            </>
          ) : null}
        </div>
      </nav>
    </header>
  )
}
