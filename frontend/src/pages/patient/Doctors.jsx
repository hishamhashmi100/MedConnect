import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SlidersHorizontal } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import ClearFiltersButton from '../../components/ClearFiltersButton'
import DoctorCard from '../../components/DoctorCard'
import SearchField from '../../components/SearchField'
import SelectField from '../../components/SelectField'
import { useAfterPause } from '../../utils/useAfterPause'

const DEFAULT_SORT = 'earliest'
const NO_FILTERS = { specialty: '', symptom: '', consultation_type: '' }

const SORT_OPTIONS = [
  { value: 'earliest', label: 'Earliest available' },
  { value: 'fee_low', label: 'Fee: low to high' },
  { value: 'fee_high', label: 'Fee: high to low' },
  { value: 'experience', label: 'Most experienced' },
]

// The URL holds the applied filters, so a search can be shared or refreshed
function filtersFromUrl(searchParams) {
  return {
    specialty: searchParams.get('specialty') || '',
    symptom: searchParams.get('symptom') || '',
    consultation_type: searchParams.get('consultation_type') || '',
  }
}

function withoutEmpty(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value))
}

function Doctors() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState(() => filtersFromUrl(searchParams))
  const [lastApplied, setLastApplied] = useState(() => JSON.stringify(filtersFromUrl(searchParams)))
  const [options, setOptions] = useState({ specialties: [], symptoms: [] })
  const [doctors, setDoctors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [text, setText] = useState(searchParams.get('q') || '')
  const [afterPause, cancelPause] = useAfterPause()

  const q = searchParams.get('q') || ''
  const sort = searchParams.get('sort') || DEFAULT_SORT
  const applied = filtersFromUrl(searchParams)

  // If the applied filters change from outside the form (Back, or a shared link), the form
  // follows. Typing in the search only changes q, so choices not yet applied are kept.
  if (JSON.stringify(applied) !== lastApplied) {
    setLastApplied(JSON.stringify(applied))
    setFilters(applied)
  }

  useEffect(() => {
    Promise.all([client.get('/meta/specialties'), client.get('/meta/symptoms')])
      .then(([specialties, symptoms]) =>
        setOptions({ specialties: specialties.data, symptoms: symptoms.data }),
      )
      .catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => {
    let ignore = false
    client
      .get('/doctors', { params: withoutEmpty({ ...filtersFromUrl(searchParams), q, sort }) })
      .then((response) => {
        if (!ignore) setDoctors(response.data)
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
  }, [searchParams, q, sort])

  function update(field, value) {
    setFilters((current) => ({ ...current, [field]: value }))
  }

  // The search box updates the list as the patient types. The dropdowns wait for
  // "Apply filters", so several can be picked before the list changes.
  function searchFor(value) {
    setError('')
    // Read from the current URL so filters applied meanwhile are kept. Replaced rather than
    // added, so Back doesn't step through every letter typed.
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set('q', value)
        else next.delete('q')
        return next
      },
      { replace: true },
    )
  }

  function handleTyping(value) {
    setText(value)
    afterPause(() => searchFor(value.trim()))
  }

  function applyFilters(event) {
    event.preventDefault()
    cancelPause()
    setError('')
    setSearchParams(withoutEmpty({ ...filters, q: text.trim(), sort }))
  }

  function changeSort(value) {
    setSearchParams(withoutEmpty({ ...applied, q, sort: value }))
  }

  function clearFilters() {
    cancelPause()
    setError('')
    setText('')
    setFilters(NO_FILTERS)
    // The sort order is a preference rather than a filter, so it stays
    setSearchParams(sort === DEFAULT_SORT ? {} : { sort })
  }

  // The button only does something once a filter differs from what is shown
  const filtersChanged = Object.keys(filters).some((field) => filters[field] !== applied[field])
  const anyFilter =
    text.trim() !== '' || Object.values({ ...filters, ...applied }).some((value) => value)

  const symptomMatch = options.symptoms.find((item) => item.symptom === applied.symptom)

  return (
    <div className="space-y-8">
      <form
        onSubmit={applyFilters}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <SearchField
            label="Doctor or specialty"
            value={text}
            onChange={handleTyping}
            placeholder="Name, specialty or clinic"
          />
          <SelectField
            label="Specialty"
            value={filters.specialty}
            onChange={(event) => update('specialty', event.target.value)}
          >
            <option value="">All specialties</option>
            {options.specialties.map((specialty) => (
              <option key={specialty}>{specialty}</option>
            ))}
          </SelectField>
          <SelectField
            label="Symptom"
            value={filters.symptom}
            onChange={(event) => update('symptom', event.target.value)}
          >
            <option value="">Select symptoms</option>
            {options.symptoms.map((item) => (
              <option key={item.symptom}>{item.symptom}</option>
            ))}
          </SelectField>
          <SelectField
            label="Consultation type"
            value={filters.consultation_type}
            onChange={(event) => update('consultation_type', event.target.value)}
          >
            <option value="">Any type</option>
            <option value="clinic">In-clinic visit</option>
            <option value="home">Home visit</option>
          </SelectField>
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          {anyFilter && <ClearFiltersButton onClick={clearFilters} />}
          <button
            type="submit"
            disabled={!filtersChanged}
            title={filtersChanged ? undefined : 'Choose a filter to apply'}
            className="flex items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            <SlidersHorizontal size={18} /> Apply filters
          </button>
        </div>
      </form>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[0.15em] text-primary uppercase">
            Approved directory
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-primary-dark sm:text-4xl">
            Find the right doctor
          </h1>
          {!loading && (
            <p className="mt-3 text-lg text-slate-500">
              {doctors.length} admin-approved {doctors.length === 1 ? 'doctor' : 'doctors'}{' '}
              available in Karachi
            </p>
          )}
        </div>
        <div className="w-full sm:w-64">
          <SelectField
            label="Sort by"
            value={sort}
            onChange={(event) => changeSort(event.target.value)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      {symptomMatch && (
        <p className="w-fit rounded-full bg-mint px-4 py-2 font-medium text-primary-dark">
          {symptomMatch.symptom} is usually seen by a {symptomMatch.specialty}
        </p>
      )}

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <p className="text-slate-500">Loading doctors...</p>
      ) : (
        <div className="space-y-5">
          {doctors.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              No doctors match these filters. Try a different name, specialty, symptom or
              consultation type.
            </div>
          )}
          {doctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={doctor}
              action={
                <Link
                  to={`/doctors/${doctor.id}/book`}
                  className="inline-block rounded-2xl bg-primary px-6 py-3.5 text-lg font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark"
                >
                  Book Appointment
                </Link>
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default Doctors
