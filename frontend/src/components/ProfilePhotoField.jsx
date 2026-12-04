import { useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import client, { getErrorMessage } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { checkImage, photoForm } from '../utils/media'
import Alert from './Alert'
import Avatar from './Avatar'

// Adds, changes or removes the logged-in user's profile photo. The photo is optional:
// without one the initials are shown, as before.
function ProfilePhotoField() {
  const { user, updateUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(request) {
    setError('')
    setBusy(true)
    try {
      const response = await request()
      updateUser(response.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function choose(event) {
    const file = event.target.files[0]
    // Cleared so picking the same file again still counts as a change
    event.target.value = ''
    if (!file) return
    const problem = checkImage(file)
    if (problem) {
      setError(problem)
      return
    }
    send(() => client.put('/auth/me/avatar', photoForm(file)))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={user.full_name} src={user.avatar_url} size="xl" />
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <label
              className={`flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark ${
                busy ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <Camera size={16} />
              {busy ? 'Please wait...' : user.avatar_url ? 'Change photo' : 'Add a photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={choose}
                disabled={busy}
                className="sr-only"
              />
            </label>
            {user.avatar_url && (
              <button
                type="button"
                onClick={() => send(() => client.delete('/auth/me/avatar'))}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                <Trash2 size={16} /> Remove
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Optional. JPG, PNG or WebP up to 2 MB. Without a photo, your initials are shown.
          </p>
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  )
}

export default ProfilePhotoField
