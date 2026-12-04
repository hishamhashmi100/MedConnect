import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Banknote, Store } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import Field from '../../components/Field'
import FieldMessage from '../../components/FieldMessage'
import PageHeading from '../../components/PageHeading'
import PrimaryButton from '../../components/PrimaryButton'
import { formatFee } from '../../utils/format'
import { checkPrescription, deliveryErrors, useFieldErrors } from '../../utils/validation'

// Delivery is only in the pilot city for now
const CITY = 'Karachi'

function Checkout() {
  const navigate = useNavigate()
  const [cart, setCart] = useState(null)
  const [address, setAddress] = useState({ street: '', area: '' })
  const [prescription, setPrescription] = useState(null)
  const [loading, setLoading] = useState(true)
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState('')

  const needsPrescription = cart?.needs_prescription.length > 0
  const { show, touch, checkAll } = useFieldErrors({
    ...deliveryErrors(address),
    prescription: needsPrescription ? checkPrescription(prescription) : '',
  })

  useEffect(() => {
    Promise.all([client.get('/cart'), client.get('/orders/mine')])
      .then(([cartResponse, ordersResponse]) => {
        setCart(cartResponse.data)
        // The last delivery address is filled in, since it is usually the same
        const last = ordersResponse.data[0]
        if (last) setAddress({ street: last.delivery_street, area: last.delivery_area })
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  function update(field, value) {
    setAddress((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!checkAll()) {
      setError('Please correct the fields marked in red.')
      return
    }

    const form = new FormData()
    form.append('delivery_street', address.street.trim())
    form.append('delivery_area', address.area.trim())
    if (needsPrescription) form.append('prescription', prescription)

    setPlacing(true)
    try {
      const response = await client.post('/orders', form)
      const order = response.data
      navigate('/orders', {
        replace: true,
        state: {
          notice: `Your order #${order.id} from ${order.pharmacy.pharmacy_name} is confirmed. Please keep ${formatFee(order.total)} ready in cash for the delivery.`,
        },
      })
    } catch (err) {
      setError(getErrorMessage(err))
      setPlacing(false)
    }
  }

  if (loading) return <p className="text-slate-500">Loading...</p>
  if (!cart) return <Alert>{error}</Alert>
  if (cart.items.length === 0) return <Navigate to="/cart" replace />

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeading
        eyebrow="Checkout"
        title="Place your order"
        subtitle="Pay in cash when your medicines arrive."
      />

      {!cart.can_checkout && (
        <Alert>
          Some items in your cart can't be ordered as they are.{' '}
          <Link to="/cart" className="underline">
            Go back to your cart
          </Link>{' '}
          to fix them.
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-xl font-bold text-primary-dark">Delivery address</h2>
            <Field
              label="House number and street"
              placeholder="House 12, Street 4, Block 7"
              value={address.street}
              onChange={(event) => update('street', event.target.value)}
              onBlur={() => touch('street')}
              error={show('street')}
              autoComplete="street-address"
              maxLength={255}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Area"
                placeholder="Gulshan-e-Iqbal"
                value={address.area}
                onChange={(event) => update('area', event.target.value)}
                onBlur={() => touch('area')}
                error={show('area')}
                maxLength={100}
              />
              <Field label="City" value={CITY} readOnly hint="Delivery is in Karachi only for now." />
            </div>
          </section>

          {needsPrescription && (
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
              <div>
                <h2 className="text-xl font-bold text-primary-dark">Prescription</h2>
                <p className="mt-1 text-slate-500">
                  Needed for {cart.needs_prescription.join(', ')}. The pharmacy checks it before
                  preparing your order. Only you and the pharmacy can see it.
                </p>
              </div>
              <label
                className={`block cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition hover:border-primary ${
                  show('prescription') ? 'border-red-400' : 'border-slate-300'
                }`}
              >
                <span className="font-semibold text-primary">
                  {prescription ? prescription.name : 'Choose a photo or PDF of your prescription'}
                </span>
                <span className="mt-1 block text-sm text-slate-500">JPG, PNG or PDF, up to 5 MB</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={(event) => {
                    setPrescription(event.target.files[0] ?? null)
                    touch('prescription')
                  }}
                  className="sr-only"
                />
              </label>
              <FieldMessage error={show('prescription')} />
            </section>
          )}
        </div>

        <aside className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="flex items-center gap-2 font-semibold text-primary-dark">
            <Store size={18} /> {cart.pharmacy.pharmacy_name}
          </p>
          <ul className="space-y-2">
            {cart.items.map((item) => (
              <li key={item.medicine.id} className="flex justify-between gap-4 text-slate-700">
                <span>
                  {item.medicine.name}{' '}
                  <span className="text-slate-500">× {item.quantity}</span>
                </span>
                <span className="shrink-0">{formatFee(item.medicine.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-slate-200 pt-4 text-xl font-bold text-primary-dark">
            <span>Total</span>
            <span>{formatFee(cart.subtotal)}</span>
          </div>
          <p className="flex items-center gap-3 rounded-2xl bg-mint px-4 py-3 font-medium text-primary-dark">
            <Banknote size={20} className="shrink-0" /> Cash on delivery
          </p>
          {error && <Alert>{error}</Alert>}
          <PrimaryButton disabled={placing || !cart.can_checkout}>
            {placing ? 'Placing order...' : 'Place order'}
          </PrimaryButton>
          <Link to="/cart" className="block text-center font-semibold text-primary hover:text-primary-dark">
            Back to cart
          </Link>
        </aside>
      </form>
    </div>
  )
}

export default Checkout
