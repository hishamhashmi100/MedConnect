import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExternalLink, Globe, MapPin, Pill, ShieldCheck } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import Avatar from '../../components/Avatar'
import ClearFiltersButton from '../../components/ClearFiltersButton'
import SearchField from '../../components/SearchField'
import SelectField from '../../components/SelectField'
import { formatFee, formatTimeAgo } from '../../utils/format'
import { updateParams } from '../../utils/urlParams'
import { useAfterPause } from '../../utils/useAfterPause'

const DEFAULT_SORT = 'name'

const SORT_OPTIONS = [
  { value: 'name', label: 'Name' },
  { value: 'most_medicines', label: 'Most medicines' },
  { value: 'lowest_price', label: 'Lowest prices' },
]

function withoutEmpty(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value))
}

function websiteName(url) {
  return new URL(url).hostname.replace(/^www\./, '')
}

function PharmacyCard({ pharmacy }) {
  const { medicine_count: count } = pharmacy
  return (
    <div className="flex flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-6 md:flex-row md:items-center">
      <div className="flex flex-1 gap-5">
        <Avatar name={pharmacy.pharmacy_name} src={pharmacy.avatar_url} size="xl" />
        <div className="min-w-0">
          <h3 className="text-2xl font-bold text-primary-dark">{pharmacy.pharmacy_name}</h3>
          <p className="mt-1 flex items-start gap-2 text-lg text-slate-500">
            <MapPin size={18} className="mt-1 shrink-0" /> {pharmacy.address}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 font-semibold text-primary-dark">
              <ShieldCheck size={16} /> Admin Approved
            </span>
            <span className="rounded-full bg-page px-3 py-1 text-sm font-medium text-slate-600">
              {pharmacy.area}
            </span>
            {pharmacy.website && (
              <a
                href={pharmacy.website}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-full bg-page px-3 py-1 text-sm font-medium text-slate-600 hover:text-primary-dark"
              >
                <Globe size={14} /> {websiteName(pharmacy.website)}
                <ExternalLink size={12} />
              </a>
            )}
          </div>
          {pharmacy.website && (
            <p className="mt-3 text-sm text-slate-500">
              {pharmacy.last_synced_at
                ? `Live stock from their online store, updated ${formatTimeAgo(pharmacy.last_synced_at)}`
                : 'Live stock from their online store, first update on its way'}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1 border-t border-slate-100 pt-5 md:items-end md:border-t-0 md:border-l md:pt-0 md:pl-8 md:text-right">
        <p className="text-slate-500">
          {count.toLocaleString('en-PK')} {count === 1 ? 'medicine' : 'medicines'} in stock
        </p>
        {pharmacy.lowest_price !== null && (
          <p className="text-3xl font-bold text-primary-dark">
            <span className="text-base font-medium text-slate-500">from </span>
            {formatFee(pharmacy.lowest_price)}
          </p>
        )}
        {count > 0 && (
          <p className="text-sm text-slate-500">
            {pharmacy.prescription_free_count.toLocaleString('en-PK')} without a prescription
          </p>
        )}
        {count > 0 ? (
          <Link
            to={`/medicines?pharmacy_id=${pharmacy.id}`}
            className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3.5 text-lg font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark"
          >
            <Pill size={20} /> View medicines
          </Link>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No medicines listed yet</p>
        )}
      </div>
    </div>
  )
}

function Pharmacies() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [text, setText] = useState(searchParams.get('q') || '')
  const [pharmacies, setPharmacies] = useState([])
  const [areas, setAreas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [afterPause, cancelPause] = useAfterPause()

  const q = searchParams.get('q') || ''
  const area = searchParams.get('area') || ''
  const onlineOnly = searchParams.get('online_only') === 'true'
  const sort = searchParams.get('sort') || DEFAULT_SORT

  useEffect(() => {
    client
      .get('/pharmacies/areas')
      .then((response) => setAreas(response.data))
      .catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => {
    let ignore = false
    client
      .get('/pharmacies', {
        params: withoutEmpty({ q, area, online_only: onlineOnly ? 'true' : '', sort }),
      })
      .then((response) => {
        if (!ignore) setPharmacies(response.data)
      })
      .catch((err) => {
        if (!ignore) setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    // A slower, older request must not overwrite newer results
    return () => {
      ignore = true
    }
  }, [q, area, onlineOnly, sort])

  // Changes one value in the URL and keeps the others
  function setParam(field, value, options) {
    setError('')
    updateParams(setSearchParams, { [field]: value }, options)
  }

  function handleTyping(value) {
    setText(value)
    // Replaced rather than added, so Back doesn't step through every letter typed
    afterPause(() => setParam('q', value.trim(), { replace: true }))
  }

  function handleSearch(event) {
    event.preventDefault()
    cancelPause()
    setParam('q', text.trim(), { replace: true })
  }

  function clearFilters() {
    cancelPause()
    setError('')
    setText('')
    setSearchParams(sort === DEFAULT_SORT ? {} : { sort })
  }

  const anyFilter = text.trim() !== '' || q !== '' || area !== '' || onlineOnly

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSearch}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr_1fr]">
          <SearchField
            label="Pharmacy"
            value={text}
            onChange={handleTyping}
            placeholder="Pharmacy name or area"
          />
          <SelectField
            label="Area"
            value={area}
            onChange={(event) => setParam('area', event.target.value)}
          >
            <option value="">All areas</option>
            {areas.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </SelectField>
          <SelectField
            label="Sort by"
            value={sort}
            onChange={(event) => setParam('sort', event.target.value)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-3 px-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlineOnly}
              onChange={(event) => setParam('online_only', event.target.checked ? 'true' : '')}
              className="h-5 w-5 accent-primary"
            />
            Only pharmacies with live online stock
          </label>
          {anyFilter && <ClearFiltersButton onClick={clearFilters} />}
        </div>
      </form>

      <div>
        <p className="text-sm font-semibold tracking-[0.15em] text-primary uppercase">
          Partner pharmacies
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-primary-dark sm:text-4xl">
          Choose a pharmacy
        </h1>
        {!loading && (
          <p className="mt-3 text-lg text-slate-500">
            {pharmacies.length} admin-approved {pharmacies.length === 1 ? 'pharmacy' : 'pharmacies'}{' '}
            in Karachi, cash on delivery
          </p>
        )}
      </div>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <p className="text-slate-500">Loading pharmacies...</p>
      ) : (
        <div className="space-y-5">
          {pharmacies.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              No pharmacies match these filters. Try another name or area.
            </div>
          )}
          {pharmacies.map((pharmacy) => (
            <PharmacyCard key={pharmacy.id} pharmacy={pharmacy} />
          ))}
        </div>
      )}
    </div>
  )
}

export default Pharmacies
