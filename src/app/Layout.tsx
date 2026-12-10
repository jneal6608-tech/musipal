import { NavLink, Outlet, useLocation } from 'react-router'
import { useEffect } from 'react'
import { useDeviceStatus } from '../shell/latency/latencyStore'
import { useInstallPrompt, UpdateBanner } from './pwa'
import { ROOMS } from './rooms'
import './layout.css'

export function Layout() {
  const { install } = useInstallPrompt()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="app">
      <nav className="side" aria-label="Main">
        <NavLink to="/" end className="brand">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={32} height={32} />
          MusicPal
        </NavLink>
        <NavLink to="/" end>
          🏠 Home
        </NavLink>
        <span className="nav-label">Rooms</span>
        {ROOMS.map((r) => (
          <NavLink key={r.id} to={`/room/${r.id}`}>
            {r.emoji} {r.name}
          </NavLink>
        ))}
        <span className="nav-label">Yours</span>
        <NavLink to="/vault">⭐ Keeper vault</NavLink>
        <NavLink to="/takes">🎞️ Takes</NavLink>
        <NavLink to="/progress">🌳 Progress</NavLink>
        <span className="nav-label">Setup</span>
        <NavLink to="/setup/mic">🎙️ Microphone</NavLink>
        <NavLink to="/setup/calibrate">⏱️ Calibration</NavLink>
        <NavLink to="/settings">⚙️ Settings</NavLink>
        <NavLink to="/glossary">📖 Glossary</NavLink>
        {install && (
          <button type="button" className="primary install" onClick={install}>
            ⬇ Install app
          </button>
        )}
      </nav>
      <main className="main">
        <UpdateBanner />
        <DeviceBanner />
        <Outlet />
      </main>
    </div>
  )
}

function DeviceBanner() {
  const { changed } = useDeviceStatus()
  const { pathname } = useLocation()
  if (!changed || pathname === '/setup/calibrate') return null
  return (
    <div className="banner warn row">
      <span>🎧 Your headphones or speakers changed since you calibrated. Timing will be off until you re-calibrate.</span>
      <NavLink to="/setup/calibrate">Re-calibrate →</NavLink>
    </div>
  )
}
