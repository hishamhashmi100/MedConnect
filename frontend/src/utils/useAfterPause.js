import { useCallback, useEffect, useRef } from 'react'

// For search-as-you-type: afterPause(fn) runs fn once typing has paused for a moment, so one
// request is sent per pause instead of one per key press. A newer call replaces a waiting one.
export function useAfterPause(delay = 300) {
  const timer = useRef(null)

  // Nothing waiting should run after the page has closed
  useEffect(() => () => clearTimeout(timer.current), [])

  const afterPause = useCallback(
    (fn) => {
      clearTimeout(timer.current)
      timer.current = setTimeout(fn, delay)
    },
    [delay],
  )
  const cancel = useCallback(() => clearTimeout(timer.current), [])

  return [afterPause, cancel]
}
