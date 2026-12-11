function isValidDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }

  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatDate(year: number, month: number, day: number): string {
  return `${pad(day)}-${pad(month)}-${year}`
}

/**
 * Normalizes a manually typed date into DD-MM-YYYY. Accepts:
 * - 2027-01-31, 2027/1/31, 2027.01.31
 * - 20270131
 * - 31/01/2027, 31-01-2027, 31.01.2027
 *
 * Returns an empty string for blank input, or null when the date is invalid.
 */
export function normalizeDateInput(raw: string): string | null {
  const value = raw.trim()

  if (!value) {
    return ''
  }

  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value)

  if (yearFirst) {
    const year = Number(yearFirst[1])
    const month = Number(yearFirst[2])
    const day = Number(yearFirst[3])

    return isValidDate(year, month, day) ? formatDate(year, month, day) : null
  }

  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(value)

  if (compact) {
    const year = Number(compact[1])
    const month = Number(compact[2])
    const day = Number(compact[3])

    return isValidDate(year, month, day) ? formatDate(year, month, day) : null
  }

  const dayFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value)

  if (dayFirst) {
    const day = Number(dayFirst[1])
    const month = Number(dayFirst[2])
    const year = Number(dayFirst[3])

    return isValidDate(year, month, day) ? formatDate(year, month, day) : null
  }

  return null
}

/**
 * Converts a canonical DD-MM-YYYY input value into the ISO date (YYYY-MM-DD)
 * expected by the API. Blank or unrecognized values are returned unchanged.
 */
export function dateInputToApiValue(value: string): string {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim())

  if (!match) {
    return value.trim()
  }

  return `${match[3]}-${match[2]}-${match[1]}`
}
