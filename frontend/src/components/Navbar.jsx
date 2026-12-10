import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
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

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <Link className="brand" to="/">NORNAVIND</Link>
        <SearchBar />
        <div className="nav-links">
          {status === 'authenticated' ? (
            <>
              <Link to="/watchlist">Watchlist</Link>
              <Link to="/subscription">Plans</Link>
              <UserMenu user={user} onLogout={logout} />
            </>
          ) : status === 'anonymous' ? (
            <Link to="/login">Sign in</Link>
          ) : null}
        </div>
      </nav>
    </header>
  )
}
