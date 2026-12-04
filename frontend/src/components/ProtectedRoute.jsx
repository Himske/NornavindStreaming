import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from './ErrorMessage'
import LoadingSpinner from './LoadingSpinner'

export default function ProtectedRoute() {
  const { status, error, retry } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <div className="auth-page"><LoadingSpinner label="Checking your session..." /></div>
  if (status === 'error') return <div className="auth-page"><ErrorMessage message={error} onRetry={retry} /></div>
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
