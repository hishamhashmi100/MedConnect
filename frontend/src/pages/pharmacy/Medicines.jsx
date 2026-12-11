import { useEffect, useState } from 'react'
import { ImagePlus, Search } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import Field from '../../components/Field'
import FieldMessage from '../../components/FieldMessage'
import PageHeading from '../../components/PageHeading'
import PrimaryButton from '../../components/PrimaryButton'
import { formatFee } from '../../utils/format'
import { checkImage, mediaUrl, photoForm } from '../../utils/media'
import { hasErrors, medicineErrors, useFieldErrors } from '../../utils/validation'

const EMPTY_MEDICINE = { name: '', price: '', stock: '', requires_prescription: false }

function AddMedicineForm({ onAdded }) {
  const [form, setForm] = useState(EMPTY_MEDICINE)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // A fresh key after each save clears the "touched" state along with the values
  const [formKey, setFormKey] = useState(0)

  return (
    <AddMedicineFields
      key={formKey}
      form={form}
      setForm={setForm}
      error={error}
      saving={saving}
      onSubmit={async () => {
        setError('')
        setSaving(true)
        try {
          const response = await client.post('/pharmacy/medicines', {
            name: form.name.trim(),
            price: Number(form.price),
            stock: Number(form.stock),
            requires_prescription: form.requires_prescription,
          })
          setForm(EMPTY_MEDICINE)
          setFormKey((key) => key + 1)
          onAdded(response.data)
        } catch (err) {
          setError(getErrorMessage(err))
        } finally {
          setSaving(false)
        }
      }}
    />
  )
}

function AddMedicineFields({ form, setForm, error, saving, onSubmit }) {
  const { show, touch, checkAll } = useFieldErrors(medicineErrors(form))

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (checkAll()) onSubmit()
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
    >
      <h2 className="text-xl font-bold text-primary-dark">Add a medicine</h2>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <Field
          label="Medicine name and pack"
          placeholder="Panadol 500mg (10 tablets)"
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          onBlur={() => touch('name')}
          error={show('name')}
          maxLength={150}
        />
        <Field
          label="Price (Rs.)"
          type="number"
          inputMode="numeric"
          min="1"
          value={form.price}
          onChange={(event) => update('price', event.target.value)}
          onBlur={() => touch('price')}
          error={show('price')}
        />
        <Field
          label="Stock"
          type="number"
          inputMode="numeric"
          min="0"
          value={form.stock}
          onChange={(event) => update('stock', event.target.value)}
          onBlur={() => touch('stock')}
          error={show('stock')}
        />
      </div>
      <label className="flex items-center gap-3 text-slate-700">
        <input
          type="checkbox"
          checked={form.requires_prescription}
          onChange={(event) => update('requires_prescription', event.target.checked)}
          className="h-5 w-5 accent-primary"
        />
        Requires a prescription
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="flex justify-end">
        <PrimaryButton wide={false} disabled={saving}>
          {saving ? 'Adding...' : 'Add medicine'}
        </PrimaryButton>
      </div>
    </form>
  )
}

// An optional photo of the pack. Patients only see a photo when one was added.
function MedicinePhoto({ medicine, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const path = `/pharmacy/medicines/${medicine.id}/image`

  async function send(request) {
    setError('')
    setBusy(true)
    try {
      const response = await request()
      onChange(response.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function choose(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    const problem = checkImage(file)
    if (problem) {
      setError(problem)
      return
    }
    send(() => client.put(path, photoForm(file)))
  }

  const picker = (
    <input
      type="file"
      accept="image/jpeg,image/png,image/webp"
      aria-label={`Photo of ${medicine.name}`}
      onChange={choose}
      disabled={busy}
      className="sr-only"
    />
  )

  return (
    <div className="w-20 shrink-0">
      {medicine.image_url ? (
        <>
          <img
            src={mediaUrl(medicine.image_url)}
            alt={medicine.name}
            className={`h-16 w-16 rounded-xl border border-slate-200 bg-page object-contain ${
              busy ? 'opacity-50' : ''
            }`}
          />
          <div className="mt-1 flex gap-2 text-xs font-semibold">
            <label className="cursor-pointer text-primary hover:text-primary-dark">
              Change
              {picker}
            </label>
            <button
              type="button"
              onClick={() => send(() => client.delete(path))}
              disabled={busy}
              className="text-slate-500 hover:text-red-700"
            >
              Remove
            </button>
          </div>
        </>
      ) : (
        <label
          title="Add a photo (optional)"
          className={`flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-primary hover:text-primary ${
            busy ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          <ImagePlus size={20} />
          <span className="text-[11px] font-semibold">{busy ? 'Adding' : 'Photo'}</span>
          {picker}
        </label>
      )}
      {error && <p className="mt-1 w-40 text-xs text-red-700">{error}</p>}
    </div>
  )
}

// One row of the catalogue. Price and stock are typed in and saved together; the two
// switches save straight away.
function MedicineRow({ medicine, onChange }) {
  const [draft, setDraft] = useState({ price: medicine.price, stock: medicine.stock })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const errors = medicineErrors({ name: medicine.name, ...draft })
  const changed =
    Number(draft.price) !== medicine.price || Number(draft.stock) !== medicine.stock

  async function save(changes) {
    setError('')
    setSaving(true)
    try {
      const response = await client.patch(`/pharmacy/medicines/${medicine.id}`, changes)
      onChange(response.data)
      setDraft({ price: response.data.price, stock: response.data.stock })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const inputClass = (field) =>
    `w-28 rounded-xl border px-3 py-2 text-slate-800 outline-none focus:ring-4 ${
      errors[field]
        ? 'border-red-400 focus:ring-red-100'
        : 'border-slate-200 focus:border-primary focus:ring-primary/10'
    }`

  return (
    <tr className={`align-top ${medicine.is_active ? '' : 'bg-page/70'}`}>
      <td className="py-4 pr-4">
        <div className="flex gap-4">
          <MedicinePhoto medicine={medicine} onChange={onChange} />
          <div className="min-w-0">
            <p
              className={`font-semibold ${medicine.is_active ? 'text-slate-800' : 'text-slate-400'}`}
            >
              {medicine.name}
            </p>
            <p className="text-sm text-slate-500">
              {medicine.stock === 0
                ? 'Out of stock, hidden from patients'
                : formatFee(medicine.price)}
            </p>
            <FieldMessage error={error || (changed && (errors.price || errors.stock))} />
          </div>
        </div>
      </td>
      <td className="py-4 pr-4">
        <input
          type="number"
          min="1"
          aria-label={`Price of ${medicine.name}`}
          value={draft.price}
          onChange={(event) => setDraft({ ...draft, price: event.target.value })}
          className={inputClass('price')}
        />
      </td>
      <td className="py-4 pr-4">
        <input
          type="number"
          min="0"
          aria-label={`Stock of ${medicine.name}`}
          value={draft.stock}
          onChange={(event) => setDraft({ ...draft, stock: event.target.value })}
          className={inputClass('stock')}
        />
      </td>
      <td className="py-4 pr-4">
        <input
          type="checkbox"
          aria-label={`${medicine.name} requires a prescription`}
          checked={medicine.requires_prescription}
          disabled={saving}
          onChange={(event) => save({ requires_prescription: event.target.checked })}
          className="mt-2 h-5 w-5 accent-primary"
        />
      </td>
      <td className="py-4 pr-4">
        <input
          type="checkbox"
          aria-label={`Show ${medicine.name} to patients`}
          checked={medicine.is_active}
          disabled={saving}
          onChange={(event) => save({ is_active: event.target.checked })}
          className="mt-2 h-5 w-5 accent-primary"
        />
      </td>
      <td className="py-4">
        <button
          type="button"
          onClick={() => save({ price: Number(draft.price), stock: Number(draft.stock) })}
          disabled={!changed || hasErrors(errors) || saving}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </td>
    </tr>
  )
}

// Partner pharmacies can have thousands of medicines, so the table grows in steps
const ROWS_PER_STEP = 50

function Medicines() {
  const [rowLimit, setRowLimit] = useState(ROWS_PER_STEP)
  const [medicines, setMedicines] = useState([])
  const [profile, setProfile] = useState(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    Promise.all([client.get('/pharmacy/profile'), client.get('/pharmacy/medicines')])
      .then(([profileResponse, medicinesResponse]) => {
        setProfile(profileResponse.data)
        setMedicines(medicinesResponse.data)
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  function replace(updated) {
    setNotice('')
    setMedicines((current) =>
      current.map((medicine) => (medicine.id === updated.id ? updated : medicine)),
    )
  }

  function added(medicine) {
    setNotice(`${medicine.name} was added to your catalogue.`)
    setMedicines((current) =>
      [...current, medicine].sort((a, b) => a.name.localeCompare(b.name)),
    )
  }

  if (loading) return <p className="text-slate-500">Loading...</p>
  if (!profile) return <Alert>{error}</Alert>

  const approved = profile.approval_status === 'approved'
  const text = query.trim().toLowerCase()
  const shown = medicines.filter((medicine) => medicine.name.toLowerCase().includes(text))

  return (
    <div className="max-w-6xl space-y-6">
      <PageHeading
        eyebrow="Your catalogue"
        title="Medicines"
        subtitle="Patients see active medicines that are in stock. Keep prices and stock up to date so orders can be filled."
      />

      {approved ? (
        <AddMedicineForm onAdded={added} />
      ) : (
        <Alert>
          You can add medicines once the admin team approves your pharmacy.
          {profile.approval_status === 'rejected' && ' Update your pharmacy profile to apply again.'}
        </Alert>
      )}
      {notice && <Alert type="success">{notice}</Alert>}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-primary-dark">
            {medicines.length} {medicines.length === 1 ? 'medicine' : 'medicines'}
          </h2>
          <label className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 py-2.5 focus-within:border-primary sm:w-72">
            <Search size={18} className="text-slate-400" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setRowLimit(ROWS_PER_STEP)
              }}
              placeholder="Find in your catalogue"
              aria-label="Find in your catalogue"
              className="w-full bg-transparent outline-none placeholder:text-slate-400"
            />
          </label>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[54rem] text-left">
            <thead>
              <tr className="border-b border-slate-200 text-sm tracking-wider text-slate-500 uppercase">
                <th className="py-3 pr-4 font-medium">Medicine</th>
                <th className="py-3 pr-4 font-medium">Price (Rs.)</th>
                <th className="py-3 pr-4 font-medium">Stock</th>
                <th className="py-3 pr-4 font-medium">Prescription</th>
                <th className="py-3 pr-4 font-medium">Shown</th>
                <th className="py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    {medicines.length === 0
                      ? 'No medicines yet.'
                      : `No medicines match "${query.trim()}".`}
                  </td>
                </tr>
              )}
              {shown.slice(0, rowLimit).map((medicine) => (
                <MedicineRow key={medicine.id} medicine={medicine} onChange={replace} />
              ))}
            </tbody>
          </table>
        </div>
        {shown.length > rowLimit && (
          <div className="mt-6 flex flex-col items-center gap-2">
            <p className="text-sm text-slate-500">
              Showing {rowLimit} of {shown.length}
            </p>
            <button
              type="button"
              onClick={() => setRowLimit((limit) => limit + ROWS_PER_STEP)}
              className="rounded-2xl border border-slate-200 px-5 py-2.5 font-semibold text-primary-dark hover:border-primary"
            >
              Show more medicines
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

export default Medicines
