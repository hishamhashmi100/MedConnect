import { useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router-dom'
import { Camera, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'
import ConfirmDialog from './ConfirmDialog'
import Logo from './Logo'
import ProfilePhotoDialog from './ProfilePhotoDialog'
import NAV_ITEMS from './navItems'

const ROLE_LABELS = {
  patient: 'Patient account',
  doctor: 'Doctor account',
  pharmacy: 'Pharmacy account',
  admin: 'Admin account',
}

// On large screens the sidebar can be folded down to its icons to give the page more room.
// "collapsed" only applies there (the lg: classes); on phones it is a full slide-in menu.
function Sidebar({ open, onClose, collapsed }) {
  const { user, logout } = useAuth()
  const [editingPhoto, setEditingPhoto] = useState(false)
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  // Classes that only apply while folded on a large screen
  const folded = (classes) => (collapsed ? classes : '')

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-white px-5 py-8 transition-[transform,width] lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      } ${folded('lg:w-24 lg:px-4')}`}
    >
      <div className={`px-3 ${folded('lg:flex lg:justify-center lg:px-0')}`}>
        <span className={folded('lg:hidden')}>
          <Logo />
        </span>
        <span className={`hidden ${folded('lg:block')}`}>
          <Logo iconOnly />
        </span>
      </div>

      <nav className={`mt-12 flex-1 space-y-1 ${folded('lg:mt-8')}`}>
        {NAV_ITEMS[user.role].map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClose}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `relative flex items-center gap-4 rounded-2xl px-4 py-3.5 text-lg transition ${folded(
                'lg:justify-center lg:px-0',
              )} ${
                isActive
                  ? `bg-mint font-semibold text-primary-dark before:absolute before:top-2 before:bottom-2 before:-left-5 before:w-1 before:rounded-r before:bg-primary ${folded(
                      'lg:before:-left-4',
                    )}`
                  : 'text-slate-600 hover:bg-mint/60 hover:text-primary-dark'
              }`
            }
          >
            <item.icon size={22} className="shrink-0" />
            <span className={folded('lg:sr-only')}>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div
        className={`flex items-center gap-3 rounded-2xl bg-page p-4 ${folded(
          'lg:flex-col lg:gap-2 lg:border-t lg:border-slate-200 lg:rounded-none lg:bg-transparent lg:px-0 lg:pt-5 lg:pb-0',
        )}`}
      >
        <button
          type="button"
          onClick={() => setEditingPhoto(true)}
          aria-label="Change profile photo"
          title="Change profile photo"
          className="group relative shrink-0 rounded-2xl focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <Avatar name={user.full_name} src={user.avatar_url} />
          <span
            className={`absolute -right-1 -bottom-1 rounded-full border-2 border-page bg-white p-0.5 text-primary group-hover:text-primary-dark ${folded('lg:hidden')}`}
          >
            <Camera size={12} />
          </span>
        </button>
        <div className={`min-w-0 flex-1 ${folded('lg:hidden')}`}>
          <p className="truncate font-semibold text-primary-dark">{user.full_name}</p>
          <p className="text-sm text-slate-500">{ROLE_LABELS[user.role]}</p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmingLogout(true)}
          aria-label="Log out"
          title="Log out"
          className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-primary-dark"
        >
          <LogOut size={20} />
        </button>
      </div>
      {editingPhoto && <ProfilePhotoDialog onClose={() => setEditingPhoto(false)} />}
      {/* Drawn on the page body, since the sidebar slides with a CSS transform on phones */}
      {confirmingLogout &&
        createPortal(
          <ConfirmDialog
            title="Log out?"
            message="You will need your email and password to log in again."
            confirmLabel="Log out"
            onConfirm={logout}
            onCancel={() => setConfirmingLogout(false)}
          />,
          document.body,
        )}
    </aside>
  )
}

export default Sidebar
