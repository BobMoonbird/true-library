/** Weather outside the listening nook's window (#53). Picked from the clock only: no location, no API. */
export const WEATHERS = ['rain', 'snow', 'fog', 'city'] as const
export type Weather = (typeof WEATHERS)[number]

/** Dev/test override: localStorage['tl.weather'] = 'rain' | 'snow' | 'fog' | 'city'. */
export const WEATHER_OVERRIDE_KEY = 'tl.weather'

/**
 * Night (20:00 to 06:00 local) shows the city at night. By day the weather changes once a day:
 * rain or fog all year, snow only from November to March.
 */
export function pickWeather(now: Date): Weather {
  const h = now.getHours()
  if (h >= 20 || h < 6) return 'city'
  const m = now.getMonth() // 0 = January
  const day = Math.floor(
    (Date.UTC(now.getFullYear(), m, now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 86_400_000,
  )
  const options: Weather[] = m >= 10 || m <= 2 ? ['snow', 'rain', 'fog'] : ['rain', 'fog']
  return options[day % options.length] as Weather
}

export function weatherOverride(storage: Pick<Storage, 'getItem'> | undefined): Weather | null {
  try {
    const v = storage?.getItem(WEATHER_OVERRIDE_KEY)
    return v && (WEATHERS as readonly string[]).includes(v) ? (v as Weather) : null
  } catch {
    return null
  }
}
