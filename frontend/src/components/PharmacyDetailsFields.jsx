import Field from './Field'

// The details a pharmacy gives on sign up and can edit later on its profile page.
// show(field) gives the error to display and touch(field) marks a field as visited.
function PharmacyDetailsFields({ form, update, show, touch }) {
  function field(name, props) {
    return (
      <Field
        value={form[name]}
        onChange={(event) => update(name, event.target.value)}
        onBlur={() => touch(name)}
        error={show(name)}
        {...props}
      />
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field('pharmacy_name', { label: 'Pharmacy name', maxLength: 150 })}
      {field('license_number', {
        label: 'Drug sale licence number',
        placeholder: 'DSL-KHI-2021-0457',
        hint: 'As printed on your licence. The admin team checks it.',
        maxLength: 50,
      })}
      {field('area', { label: 'Area', placeholder: 'Clifton', maxLength: 100 })}
      {field('address', {
        label: 'Shop address',
        placeholder: 'Shop 4, Block 5, Clifton, Karachi',
        maxLength: 255,
      })}
    </div>
  )
}

export default PharmacyDetailsFields
