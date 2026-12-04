import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from './authContext'
import { getCurrentUser, loginRequest } from '../services/auth'

const SESSION_KEY = 'nornavind.session'

export default function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: 'loading', user: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function restore() {
      try {
        const saved = sessionStorage.getItem(SESSION_KEY)
        if (!saved) {
          setSession({ status: 'anonymous', user: null })
          return
        }
        let stored
        try {
          stored = JSON.parse(saved)
        } catch {
          sessionStorage.removeItem(SESSION_KEY)
          setSession({ status: 'anonymous', user: null })
          return
        }
        if (!stored || typeof stored.token !== 'string' || !stored.token
          || !Number.isFinite(stored.expiresAt) || stored.expiresAt <= Date.now()) {
          sessionStorage.removeItem(SESSION_KEY)
          setSession({ status: 'anonymous', user: null })
          return
        }
        const user = await getCurrentUser(stored.token, controller.signal)
        if (!controller.signal.aborted) {
          if (stored.expiresAt <= Date.now()) {
            sessionStorage.removeItem(SESSION_KEY)
            setSession({ status: 'anonymous', user: null })
            return
          }
          setSession({ status: 'authenticated', user, token: stored.token, expiresAt: stored.expiresAt })
        }
      } catch (error) {
        if (controller.signal.aborted) return
        if (error.response?.status === 401) {
          try {
            sessionStorage.removeItem(SESSION_KEY)
            setSession({ status: 'anonymous', user: null })
          } catch {
            setSession({ status: 'error', user: null, error: 'Unable to clear the saved session.' })
          }
        } else {
          setSession({ status: 'error', user: null, error: 'Unable to restore your session. Please try again.' })
        }
      }
    }

    restore()
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (session.status !== 'authenticated') return
    const timer = setTimeout(() => {
      try {
        sessionStorage.removeItem(SESSION_KEY)
        setSession({ status: 'anonymous', user: null })
      } catch {
        setSession({ status: 'error', user: null, error: 'Unable to clear the expired session.' })
      }
    }, Math.max(0, session.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session])

  const login = useCallback(async (credentials) => {
    const startedAt = Date.now()
    const result = await loginRequest(credentials)
    if (typeof result.access_token !== 'string' || !result.access_token
      || result.token_type !== 'bearer' || !Number.isFinite(result.expires_in) || result.expires_in <= 0) {
      throw new Error('Invalid login response.')
    }
    const token = result.access_token
    const expiresAt = startedAt + result.expires_in * 1000
    const user = await getCurrentUser(token)
    if (expiresAt <= Date.now()) throw new Error('Your session expired. Please sign in again.')
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expiresAt }))
    setSession({ status: 'authenticated', user, token, expiresAt })
  }, [])

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_KEY)
      setSession({ status: 'anonymous', user: null })
    } catch {
      setSession({ status: 'error', user: null, error: 'Unable to clear the saved session.' })
    }
  }, [])

  const retry = useCallback(() => {
    setSession({ status: 'loading', user: null })
    setAttempt((value) => value + 1)
  }, [])

  return (
    <AuthContext.Provider value={{ ...session, login, logout, retry }}>
      {children}
    </AuthContext.Provider>
  )
}
