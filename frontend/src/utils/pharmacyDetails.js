// The pharmacy's details form, shared by sign up and the pharmacy profile page

export const EMPTY_PHARMACY_DETAILS = {
  pharmacy_name: '',
  license_number: '',
  area: '',
  address: '',
}

// What the API expects: trimmed text and a tidy licence number
export function pharmacyDetailsPayload(form) {
  return {
    pharmacy_name: form.pharmacy_name.trim(),
    license_number: form.license_number.trim().toUpperCase(),
    area: form.area.trim(),
    address: form.address.trim(),
  }
}
