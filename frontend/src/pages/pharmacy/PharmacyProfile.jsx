import { useEffect, useState } from 'react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import PageHeading from '../../components/PageHeading'
import ProfilePhotoField from '../../components/ProfilePhotoField'
import PharmacyDetailsFields from '../../components/PharmacyDetailsFields'
import PrimaryButton from '../../components/PrimaryButton'
import { EMPTY_PHARMACY_DETAILS, pharmacyDetailsPayload } from '../../utils/pharmacyDetails'
import { pharmacyDetailsErrors, useFieldErrors } from '../../utils/validation'

function toForm(profile) {
  const form = {}
  for (const field of Object.keys(EMPTY_PHARMACY_DETAILS)) {
    form[field] = profile[field] ?? ''
  }
  return form
}

function PharmacyProfile() {
  const [form, setForm] = useState(EMPTY_PHARMACY_DETAILS)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const { show, touch, checkAll } = useFieldErrors(pharmacyDetailsErrors(form))

  useEffect(() => {
    client
      .get('/pharmacy/profile')
      .then((response) => {
        setProfile(response.data)
        setForm(toForm(response.data))
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  function update(field, value) {
    setNotice('')
    setForm((current) => ({ ...current, [field]: value }))
  }

  // The admin checked the name and licence, so changing them means a new review
  const changesReviewedDetails =
    profile?.approval_status === 'approved' &&
    (form.license_number.trim().toUpperCase() !== (profile.license_number ?? '') ||
      form.pharmacy_name.trim() !== profile.pharmacy_name)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!checkAll()) {
      setError('Please correct the fields marked in red.')
      return
    }

    setSaving(true)
    try {
      const response = await client.put('/pharmacy/profile', pharmacyDetailsPayload(form))
      const sentForReview =
        response.data.approval_status === 'pending' && profile.approval_status !== 'pending'
      setNotice(
        sentForReview
          ? 'Profile saved and sent to the admin team for review. Patients can order from you again once it is approved.'
          : 'Profile saved.',
      )
      setProfile(response.data)
      setForm(toForm(response.data))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-slate-500">Loading...</p>
  if (!profile) return <Alert>{error}</Alert>

  return (
    <div className="max-w-4xl">
      <PageHeading
        eyebrow="Pharmacy profile"
        title="Your pharmacy"
        subtitle="Patients see your pharmacy name and area next to your medicines."
      />

      {profile.approval_status === 'rejected' && (
        <div className="mt-6">
          <Alert>
            Your pharmacy was not approved. Reason: {profile.rejection_reason}. Update your details
            and save to send it for review again.
          </Alert>
        </div>
      )}

      <section className="mt-8 space-y-4 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div>
          <h2 className="text-xl font-bold text-primary-dark">Profile photo</h2>
          <p className="mt-1 text-slate-500">
            A photo of your shop or your logo, shown on your account.
          </p>
        </div>
        <ProfilePhotoField />
      </section>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-8 space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <PharmacyDetailsFields form={form} update={update} show={show} touch={touch} />

        {changesReviewedDetails && (
          <p className="rounded-2xl bg-pending px-4 py-3 text-sm font-medium text-pending-text">
            Changing your pharmacy name or licence number sends your pharmacy back to the admin team
            for review. Patients can't order from you until it is approved again. Orders already
            placed stay with you.
          </p>
        )}
        {error && <Alert>{error}</Alert>}
        {notice && <Alert type="success">{notice}</Alert>}

        <div className="flex justify-end pt-2">
          <PrimaryButton wide={false} disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  )
}

export default PharmacyProfile
