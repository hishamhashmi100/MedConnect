import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, ShoppingCart, Store } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import ClearFiltersButton from '../../components/ClearFiltersButton'
import ConfirmDialog from '../../components/ConfirmDialog'
import QuantityStepper from '../../components/QuantityStepper'
import SearchField from '../../components/SearchField'
import SelectField from '../../components/SelectField'
import { formatFee, itemCount } from '../../utils/format'
import { mediaUrl } from '../../utils/media'
import { useAfterPause } from '../../utils/useAfterPause'

const SORT_OPTIONS = [
  { value: 'name', label: 'Name' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
]

// Stock at or below this is shown on the card, so patients know to order soon
const FEW_LEFT = 5

function withoutEmpty(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value))
}

function MedicineCard({ medicine, inCart, onAdd }) {
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  // What is already in the cart counts against the stock too
  const canAdd = medicine.stock - inCart

  async function handleAdd() {
    setBusy(true)
    const added = await onAdd(medicine, quantity)
    setBusy(false)
    if (added) setQuantity(1)
  }

  return (
    <div className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6">
      {/* Only medicines the pharmacy added a photo for show one */}
      {medicine.image_url && (
        <img
          src={mediaUrl(medicine.image_url)}
          alt={medicine.name}
          className="mb-5 h-44 w-full rounded-2xl bg-page object-contain"
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-lg font-bold text-primary-dark">{medicine.name}</h3>
        {medicine.requires_prescription && (
          <span className="flex items-center gap-1.5 rounded-full bg-pending px-3 py-1 text-sm font-semibold text-pending-text">
            <FileText size={14} /> Prescription needed
          </span>
        )}
      </div>
      <p className="mt-2 flex items-center gap-2 text-slate-500">
        <Store size={16} className="shrink-0" /> {medicine.pharmacy.pharmacy_name},{' '}
        {medicine.pharmacy.area}
      </p>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-5">
        <div>
          <p className="text-2xl font-bold text-primary-dark">{formatFee(medicine.price)}</p>
          {medicine.stock <= FEW_LEFT && (
            <p className="text-sm font-semibold text-pending-text">
              Only {medicine.stock} left in stock
            </p>
          )}
          {inCart > 0 && (
            <p className="text-sm font-semibold text-primary">{inCart} in your cart</p>
          )}
        </div>
        {canAdd > 0 ? (
          <div className="flex items-center gap-3">
            <QuantityStepper
              value={quantity}
              max={canAdd}
              onChange={setQuantity}
              disabled={busy}
              label={medicine.name}
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={busy}
              className="rounded-2xl bg-primary px-5 py-3 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark disabled:opacity-60"
            >
              {busy ? 'Adding...' : 'Add to cart'}
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-500">All the stock is in your cart</p>
        )}
      </div>
    </div>
  )
}

function Pharmacy() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [text, setText] = useState(searchParams.get('q') || '')
  const [medicines, setMedicines] = useState([])
  const [pharmacies, setPharmacies] = useState([])
  const [cart, setCart] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // A medicine waiting on "empty the cart?" because the cart is from another pharmacy
  const [switching, setSwitching] = useState(null)
  const [switchError, setSwitchError] = useState('')
  const [switchBusy, setSwitchBusy] = useState(false)

  const q = searchParams.get('q') || ''
  const pharmacyId = searchParams.get('pharmacy_id') || ''
  const sort = searchParams.get('sort') || 'name'
  // Results follow the search box as the patient types, after a short pause
  const [afterPause, cancelPause] = useAfterPause()

  useEffect(() => {
    Promise.all([client.get('/pharmacies'), client.get('/cart')])
      .then(([pharmaciesResponse, cartResponse]) => {
        setPharmacies(pharmaciesResponse.data)
        setCart(cartResponse.data)
      })
      .catch((err) => setError(getErrorMessage(err)))
  }, [])

  useEffect(() => {
    let ignore = false
    client
      .get('/medicines', { params: withoutEmpty({ q, pharmacy_id: pharmacyId, sort }) })
      .then((response) => {
        if (!ignore) setMedicines(response.data)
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
  }, [q, pharmacyId, sort])

  function setParam(field, value) {
    setSearchParams(withoutEmpty({ q, pharmacy_id: pharmacyId, sort, [field]: value }))
  }

  function searchFor(value) {
    setError('')
    // Read from the current URL, so a filter picked while typing is kept. Replaced rather
    // than added, so Back doesn't step through every letter typed.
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

  function clearFilters() {
    cancelPause()
    setError('')
    setText('')
    setSearchParams({})
  }

  const anyFilter = text.trim() !== '' || q !== '' || pharmacyId !== '' || sort !== 'name'

  function handleSearch(event) {
    // Enter searches straight away instead of waiting for the pause
    event.preventDefault()
    cancelPause()
    searchFor(text.trim())
  }

  // Returns true when the medicine went into the cart
  async function addToCart(medicine, quantity) {
    setError('')
    setNotice('')
    try {
      const response = await client.post('/cart/items', {
        medicine_id: medicine.id,
        quantity,
      })
      setCart(response.data)
      setNotice(`${medicine.name} was added to your cart.`)
      return true
    } catch (err) {
      if (err.response?.data?.detail?.other_pharmacy) {
        setSwitchError('')
        setSwitching({ medicine, quantity })
      } else {
        setError(getErrorMessage(err))
      }
      return false
    }
  }

  async function confirmSwitch() {
    setSwitchBusy(true)
    setSwitchError('')
    try {
      const response = await client.post('/cart/items', {
        medicine_id: switching.medicine.id,
        quantity: switching.quantity,
        replace_cart: true,
      })
      setCart(response.data)
      const { name, pharmacy } = switching.medicine
      setNotice(`Your cart now has ${name} from ${pharmacy.pharmacy_name}.`)
      setSwitching(null)
    } catch (err) {
      setSwitchError(getErrorMessage(err))
    } finally {
      setSwitchBusy(false)
    }
  }

  function quantityInCart(medicine) {
    return cart?.items.find((item) => item.medicine.id === medicine.id)?.quantity ?? 0
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSearch}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4"
      >
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr_1fr]">
          <SearchField
            label="Medicine"
            value={text}
            onChange={handleTyping}
            placeholder="Search by medicine or pharmacy name"
          />
          <SelectField
            label="Pharmacy"
            value={pharmacyId}
            onChange={(event) => setParam('pharmacy_id', event.target.value)}
          >
            <option value="">All pharmacies</option>
            {pharmacies.map((pharmacy) => (
              <option key={pharmacy.id} value={pharmacy.id}>
                {pharmacy.pharmacy_name}, {pharmacy.area}
              </option>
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
        {anyFilter && (
          <div className="flex justify-end">
            <ClearFiltersButton onClick={clearFilters} />
          </div>
        )}
      </form>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-[0.15em] text-primary uppercase">
            Cash on delivery
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-primary-dark sm:text-4xl">
            Order medicines
          </h1>
          <p className="mt-3 text-lg text-slate-500">
            From admin-approved pharmacies in Karachi, delivered to your door.
          </p>
        </div>
        {cart && cart.items.length > 0 && (
          <Link
            to="/cart"
            className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-white px-5 py-3 font-semibold text-primary-dark hover:bg-mint"
          >
            <ShoppingCart size={20} />
            Cart: {itemCount(cart.items)} · {formatFee(cart.subtotal)}
          </Link>
        )}
      </div>

      {notice && (
        <Alert type="success">
          {notice}{' '}
          <Link to="/cart" className="underline">
            View cart
          </Link>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}

      {loading ? (
        <p className="text-slate-500">Loading medicines...</p>
      ) : (
        <>
          {medicines.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {q
                ? `No medicines match "${q}". Try another name or pharmacy.`
                : 'No medicines are available right now.'}
            </div>
          )}
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {medicines.map((medicine) => (
              <MedicineCard
                key={medicine.id}
                medicine={medicine}
                inCart={quantityInCart(medicine)}
                onAdd={addToCart}
              />
            ))}
          </div>
        </>
      )}

      {switching && (
        <ConfirmDialog
          title="Start a new cart?"
          message={`Your cart has medicines from ${cart?.pharmacy?.pharmacy_name ?? 'another pharmacy'}. One order comes from one pharmacy, so adding ${switching.medicine.name} will empty your cart first.`}
          confirmLabel="Empty cart and add"
          busy={switchBusy}
          error={switchError}
          onConfirm={confirmSwitch}
          onCancel={() => setSwitching(null)}
        />
      )}
    </div>
  )
}

export default Pharmacy
