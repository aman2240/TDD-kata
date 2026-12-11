import { describe, expect, it } from 'vitest'
import { formatEventDate, formatPrice } from './format'

describe('formatEventDate', () => {
  it('formats dates as DD-MM-YYYY', () => {
    const date = new Date(2026, 11, 21, 18, 30)
    expect(formatEventDate(date.toISOString())).toBe('21-12-2026')
  })

  it('pads single-digit days and months', () => {
    const date = new Date(2027, 0, 5, 9, 0)
    expect(formatEventDate(date.toISOString())).toBe('05-01-2027')
  })

  it('returns the original value when the date is invalid', () => {
    expect(formatEventDate('not-a-date')).toBe('not-a-date')
  })
})

describe('formatPrice', () => {
  it('formats prices as US dollars', () => {
    expect(formatPrice(50)).toBe('$50.00')
  })
})
