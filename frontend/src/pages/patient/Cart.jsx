import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Store, Trash2 } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import ConfirmDialog from '../../components/ConfirmDialog'
import PageHeading from '../../components/PageHeading'
import QuantityStepper from '../../components/QuantityStepper'
import { formatFee } from '../../utils/format'
import { mediaUrl } from '../../utils/media'

function CartLine({ item, busy, onQuantity, onRemove }) {
  const { medicine } = item
  return (
    <div className="flex flex-wrap items-center gap-4 py-5">
      {medicine.image_url && (
        <img
          src={mediaUrl(medicine.image_url)}
          alt=""
          className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-page object-contain"
        />
      )}
      <div className="min-w-48 flex-1">
        <p className="text-lg font-semibold text-slate-800">{medicine.name}</p>
        <p className="text-slate-500">{formatFee(medicine.price)} each</p>
        {medicine.requires_prescription && (
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-pending-text">
            <FileText size={14} /> Prescription needed
          </p>
        )}
        {item.problem && <p className="mt-1 text-sm font-medium text-red-600">{item.problem}</p>}
      </div>
      <QuantityStepper
        value={item.quantity}
        // A line that is over the stock can still be lowered
        max={Math.max(medicine.stock, item.quantity)}
        onChange={(quantity) => onQuantity(item, quantity)}
        disabled={busy}
        label={medicine.name}
      />
      <p className="w-28 text-right text-lg font-semibold text-slate-800">
        {formatFee(medicine.price * item.quantity)}
      </p>
      <button
        type="button"
        onClick={() => onRemove(item)}
        disabled={busy}
        aria-label={`Remove ${medicine.name}`}
        title="Remove"
        className="rounded-xl p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
      >
        <Trash2 size={20} />
      </button>
    </div>
  )
}

function Cart() {
  const [cart, setCart] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [emptying, setEmptying] = useState(false)

  useEffect(() => {
    client
      .get('/cart')
      .then((response) => setCart(response.data))
      .catch((err) => setError(getErrorMessage(err)))
  }, [])

  async function change(request) {
    setError('')
    setBusy(true)
    try {
      const response = await request()
      setCart(response.data)
      return true
    } catch (err) {
      setError(getErrorMessage(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  function setQuantity(item, quantity) {
    change(() => client.patch(`/cart/items/${item.medicine.id}`, { quantity }))
  }

  function remove(item) {
    change(() => client.delete(`/cart/items/${item.medicine.id}`))
  }

  async function emptyCart() {
    if (await change(() => client.delete('/cart'))) setEmptying(false)
  }

  if (!cart) return error ? <Alert>{error}</Alert> : <p className="text-slate-500">Loading...</p>

  if (cart.items.length === 0) {
    return (
      <div className="max-w-4xl space-y-6">
        <PageHeading eyebrow="Your cart" title="Cart" />
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-slate-500">Your cart is empty.</p>
          <Link
            to="/medicines"
            className="mt-5 inline-block rounded-2xl bg-primary px-5 py-3 font-semibold text-white hover:bg-primary-dark"
          >
            Browse medicines
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeading
        eyebrow="Your cart"
        title="Cart"
        action={
          <button
            type="button"
            onClick={() => setEmptying(true)}
            className="rounded-2xl border border-slate-200 bg-white px-5 py-3 font-semibold text-slate-600 hover:bg-slate-50"
          >
            Empty cart
          </button>
        }
      />

      {error && <Alert>{error}</Alert>}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <p className="flex items-center gap-2 text-lg font-semibold text-primary-dark">
          <Store size={20} /> {cart.pharmacy.pharmacy_name}, {cart.pharmacy.area}
        </p>
        <div className="mt-2 divide-y divide-slate-100">
          {cart.items.map((item) => (
            <CartLine
              key={item.medicine.id}
              item={item}
              busy={busy}
              onQuantity={setQuantity}
              onRemove={remove}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-5 text-xl font-bold text-primary-dark">
          <span>Subtotal</span>
          <span>{formatFee(cart.subtotal)}</span>
        </div>
      </section>

      {cart.needs_prescription.length > 0 && (
        <p className="rounded-2xl bg-pending px-4 py-3 font-medium text-pending-text">
          {cart.needs_prescription.join(', ')}{' '}
          {cart.needs_prescription.length === 1 ? 'needs' : 'need'} a prescription. You upload it
          at checkout and the pharmacy checks it before preparing your order.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/medicines" className="font-semibold text-primary hover:text-primary-dark">
          Add more from {cart.pharmacy.pharmacy_name}
        </Link>
        {cart.can_checkout ? (
          <Link
            to="/cart/checkout"
            className="rounded-2xl bg-primary px-8 py-4 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark"
          >
            Go to checkout
          </Link>
        ) : (
          <p className="font-medium text-red-600">
            Fix the items marked in red before checking out.
          </p>
        )}
      </div>

      {emptying && (
        <ConfirmDialog
          title="Empty your cart?"
          message="Every medicine in your cart will be removed."
          confirmLabel="Empty cart"
          busy={busy}
          error={error}
          onConfirm={emptyCart}
          onCancel={() => setEmptying(false)}
        />
      )}
    </div>
  )
}

export default Cart
