import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

const COLLAPSED_KEY = 'medconnect.sidebarCollapsed'

// Sidebar is always visible on large screens and slides in from a menu button on small ones.
// On large screens it can be folded to its icons; that choice is remembered on this device.
function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === 'true')

  function toggleCollapsed() {
    setCollapsed((current) => {
      localStorage.setItem(COLLAPSED_KEY, String(!current))
      return !current
    })
  }

  return (
    <div className="min-h-screen lg:flex">
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} collapsed={collapsed} />

      <div className="min-w-0 flex-1">
        <Topbar
          onOpenMenu={() => setMenuOpen(true)}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
        />
        <main className="px-6 py-8 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AppLayout
