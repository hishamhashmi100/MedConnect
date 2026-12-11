import { useState } from 'react'
import { FileCheck2, FileWarning } from 'lucide-react'
import client, { getErrorMessage } from '../api/client'
import { daysUntil, formatFullDate, toDateKey } from '../utils/format'
import { openPrivateFile } from '../utils/privateFile'
import { checkLicenceExpiry, checkLicenceScan, useFieldErrors } from '../utils/validation'
import Alert from './Alert'
import Field from './Field'
import FieldMessage from './FieldMessage'
import PrimaryButton from './PrimaryButton'

// Within this many days of expiry the pharmacy is reminded to renew
const RENEW_SOON_DAYS = 30

function UploadForm({ approved, onSaved, onCancel }) {
  const [scan, setScan] = useState(null)
  const [expiresOn, setExpiresOn] = useState('')
  // The earliest date the picker offers, worked out once
  const [today] = useState(() => toDateKey(new Date()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { show, touch, checkAll } = useFieldErrors({
    scan: checkLicenceScan(scan),
    expires_on: checkLicenceExpiry(expiresOn),
  })

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!checkAll()) return

    const form = new FormData()
    form.append('scan', scan)
    form.append('expires_on', expiresOn)
    setSaving(true)
    try {
      const response = await client.put('/pharmacy/licence', form)
      onSaved(response.data)
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
      <label
        className={`block cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition hover:border-primary ${
          show('scan') ? 'border-red-400' : 'border-slate-300'
        }`}
      >
        <span className="font-semibold text-primary">
          {scan ? scan.name : 'Choose a photo or scan of the certificate'}
        </span>
        <span className="mt-1 block text-sm text-slate-500">
          JPG, PNG or PDF, up to 5 MB. Make sure the name, address and expiry date can be read.
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          onChange={(event) => {
            setScan(event.target.files[0] ?? null)
            touch('scan')
          }}
          className="sr-only"
        />
      </label>
      <FieldMessage error={show('scan')} />

      <div className="sm:w-72">
        <Field
          label="Valid until"
          type="date"
          value={expiresOn}
          min={today}
          onChange={(event) => setExpiresOn(event.target.value)}
          onBlur={() => touch('expires_on')}
          error={show('expires_on')}
          hint="The expiry date printed on the certificate."
        />
      </div>

      {approved && (
        <p className="rounded-2xl bg-pending px-4 py-3 text-sm font-medium text-pending-text">
          A new certificate is checked again: your pharmacy goes back into review, and patients
          can't order from you until the admin team approves it.
        </p>
      )}
      {error && <Alert>{error}</Alert>}

      <div className="flex flex-wrap items-center gap-4">
        <PrimaryButton wide={false} disabled={saving}>
          {saving ? 'Uploading...' : 'Upload certificate'}
        </PrimaryButton>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="font-semibold text-primary hover:text-primary-dark"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

// The pharmacy's drug sale licence certificate, which the admin team checks before approval
function LicenceCard({ profile, onSaved }) {
  const [replacing, setReplacing] = useState(false)
  const [error, setError] = useState('')
  const approved = profile.approval_status === 'approved'

  function saved(updated) {
    setReplacing(false)
    onSaved(updated)
  }

  if (!profile.has_license_scan) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="text-xl font-bold text-primary-dark">Drug sale licence certificate</h2>
        <p className="mt-1 text-slate-500">
          Upload a clear photo or scan of your licence. The admin team checks that the pharmacy
          name, address and expiry date on it match your details before approving you.
        </p>
        <UploadForm approved={approved} onSaved={saved} />
      </section>
    )
  }

  const daysLeft = daysUntil(profile.license_expires_on)
  const expired = profile.license_expired
  const renewSoon = !expired && daysLeft <= RENEW_SOON_DAYS
  const warn = expired || renewSoon

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-start gap-4">
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
            warn ? 'bg-red-50 text-red-700' : 'bg-mint text-primary'
          }`}
        >
          {warn ? <FileWarning size={22} /> : <FileCheck2 size={22} />}
        </span>
        <div className="min-w-48 flex-1">
          <h2 className="text-xl font-bold text-primary-dark">Drug sale licence certificate</h2>
          <p className={warn ? 'font-medium text-red-700' : 'text-slate-500'}>
            {expired
              ? `Expired on ${formatFullDate(profile.license_expires_on)}. Please upload your renewed licence.`
              : renewSoon
                ? `Expires on ${formatFullDate(profile.license_expires_on)}, in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}. Upload the renewed licence once you have it.`
                : `Uploaded. Valid until ${formatFullDate(profile.license_expires_on)}.`}
          </p>
        </div>
        {!replacing && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => setError(await openPrivateFile('/pharmacy/licence'))}
              className="rounded-xl border border-primary/30 px-4 py-2.5 text-sm font-semibold text-primary-dark hover:bg-mint"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => setReplacing(true)}
              className="rounded-xl border border-primary/30 px-4 py-2.5 text-sm font-semibold text-primary-dark hover:bg-mint"
            >
              Upload a new one
            </button>
          </div>
        )}
      </div>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      {replacing && (
        <UploadForm approved={approved} onSaved={saved} onCancel={() => setReplacing(false)} />
      )}
    </section>
  )
}

export default LicenceCard
