// Photos are served by the API server under /media, next to /api
export function mediaUrl(path) {
  return path ? new URL(path, import.meta.env.VITE_API_URL).href : null
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const IMAGE_MAX_MB = 2

// Checked before uploading, so a wrong file is caught without a round trip
export function checkImage(file) {
  if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_MB * 1024 * 1024) {
    return `Please choose a JPG, PNG or WebP image up to ${IMAGE_MAX_MB} MB.`
  }
  return ''
}

export function photoForm(file) {
  const form = new FormData()
  form.append('photo', file)
  return form
}
