// Sets or removes some values in the address bar's query string and keeps the rest.
//
// It reads the address bar as it is now, not the searchParams React Router gave the page:
// a search box updates the URL after a pause, and by then the patient may have picked another
// filter, which an older copy of the params would undo.
export function updateParams(setSearchParams, changes, options) {
  const next = new URLSearchParams(window.location.search)
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value)
    else next.delete(name)
  }
  setSearchParams(next, options)
}
