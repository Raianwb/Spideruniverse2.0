// DOM helpers for optional controls in single-player builds.
export function setHiddenIfPresent(element, hidden) {
  if (!element) return false
  element.hidden = Boolean(hidden)
  return true
}

export function focusIfPresent(element, fallback) {
  const target = element?.isConnected
    ? element
    : fallback?.isConnected
      ? fallback
      : null

  if (typeof target?.focus !== 'function') return false

  try {
    target.focus({ preventScroll: true })
  } catch {
    target.focus()
  }
  return true
}
