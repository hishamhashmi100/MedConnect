import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { homePathFor } from '../utils/format'
import Avatar from './Avatar'
import { currentNavItem } from './navItems'

function Topbar({ onOpenMenu, collapsed, onToggleCollapsed }) {
  const { user } = useAuth()
  const location = useLocation()
  const current = currentNavItem(user.role, location.pathname)
  const home = homePathFor(user.role)

  return (
    <header className="sticky top-0 z-20 flex h-20 items-center gap-3 border-b border-slate-200 bg-white/90 px-6 backdrop-blur lg:px-10">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="rounded-xl p-2 text-primary-dark hover:bg-mint lg:hidden"
      >
        <Menu size={24} />
      </button>
      {/* On large screens the sidebar stays open, but can be folded to its icons */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="hidden rounded-xl p-2 text-slate-500 hover:bg-mint hover:text-primary-dark lg:block"
      >
        {collapsed ? <PanelLeftOpen size={24} /> : <PanelLeftClose size={24} />}
      </button>
      {/* Every page other than home has a way straight back to it */}
      {location.pathname !== home && (
        <Link
          to={home}
          aria-label="Back to home"
          title="Back to home"
          className="rounded-xl p-2 text-primary-dark hover:bg-mint"
        >
          <ArrowLeft size={24} />
        </Link>
      )}
      <h2 className="text-2xl font-bold text-primary-dark">{current?.label}</h2>
      <div className="ml-auto">
        <Avatar name={user.full_name} src={user.avatar_url} />
      </div>
    </header>
  )
}

export default Topbar
