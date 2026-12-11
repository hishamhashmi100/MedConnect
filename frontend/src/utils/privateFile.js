import client, { getErrorMessage } from '../api/client'

// Prescriptions and licence certificates are private, so they are fetched with the login
// token and opened from memory rather than from a public link. The tab is opened first, while
// the click still counts, so the browser doesn't block it as a pop-up. Returns an error message, or '' on success.
export async function openPrivateFile(url) {
  const tab = window.open('', '_blank')
  try {
    const response = await client.get(url, { responseType: 'blob' })
    const fileUrl = URL.createObjectURL(response.data)
    if (tab) tab.location.href = fileUrl
    else window.location.assign(fileUrl)
    return ''
  } catch (err) {
    tab?.close()
    // The error body is a blob too, so read it before showing the message
    if (err.response?.data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await err.response.data.text())
      } catch {
        // Not JSON, so the general message is used
      }
    }
    return getErrorMessage(err)
  }
}
