import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import ProfilePhotoField from './ProfilePhotoField'

function ProfilePhotoDialog({ onClose }) {
  // Escape closes it, like the other dialogs people are used to
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Drawn on the page body, since the sidebar it opens from slides with a CSS transform
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-photo-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg space-y-5 rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
      >
        <h2 id="profile-photo-title" className="text-2xl font-bold text-primary-dark">
          Profile photo
        </h2>
        <ProfilePhotoField />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-5 py-2.5 font-semibold text-slate-600 hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default ProfilePhotoDialog
