import { startTransition, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import SearchBar from './SearchBar'

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !menuRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div className="user-menu" ref={menuRef}>
      <button type="button" className="user-menu-toggle" aria-haspopup="true" aria-expanded={open}
        onClick={() => setOpen((value) => !value)}>
        {user?.username || 'Account'} <span aria-hidden="true">&#9662;</span>
      </button>
      {open && (
        <ul className="user-menu-list">
          <li><Link to="/account" onClick={() => setOpen(false)}>Account</Link></li>
          {user?.is_admin && <li><Link to="/admin/users" onClick={() => setOpen(false)}>Admin</Link></li>}
          <li>
            <button type="button" onClick={() => { setOpen(false); onLogout() }}>Log out</button>
          </li>
        </ul>
      )}
    </div>
  )
}

export default function Navbar() {
  const { status, logout, user } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    startTransition(() => {
      logout()
      navigate('/', { replace: true })
    })
  }

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <Link className="brand" to="/">NORNAVIND</Link>
        <div className="nav-links">
          <Link to="/">Home</Link>
          <Link to="/subscription">Subscriptions</Link>
        </div>
        <SearchBar />
        <div className="nav-links">
          {status === 'authenticated' ? (
            <>
              <Link to="/watchlist">Watchlist</Link>
              <UserMenu user={user} onLogout={handleLogout} />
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
