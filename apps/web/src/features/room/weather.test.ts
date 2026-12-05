import { describe, expect, it } from 'vitest'
import { pickWeather, weatherOverride } from './weather'

describe('pickWeather', () => {
  it('shows the city at night', () => {
    expect(pickWeather(new Date(2026, 6, 1, 22, 0))).toBe('city')
    expect(pickWeather(new Date(2026, 0, 1, 5, 59))).toBe('city')
  })
  it('never snows in summer', () => {
    for (let d = 1; d <= 31; d++) expect(pickWeather(new Date(2026, 6, d, 12))).not.toBe('snow')
  })
  it('snows on some winter days and stays put through the day', () => {
    const days = Array.from({ length: 31 }, (_, i) => pickWeather(new Date(2026, 11, i + 1, 12)))
    expect(days).toContain('snow')
    expect(pickWeather(new Date(2026, 11, 5, 7))).toBe(pickWeather(new Date(2026, 11, 5, 19)))
  })
})

describe('weatherOverride', () => {
  it('accepts only known weathers', () => {
    expect(weatherOverride({ getItem: () => 'fog' })).toBe('fog')
    expect(weatherOverride({ getItem: () => 'hail' })).toBeNull()
    expect(weatherOverride(undefined)).toBeNull()
  })
})
