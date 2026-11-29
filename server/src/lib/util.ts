import { createHash, randomBytes } from 'node:crypto'

export const newId = (prefix = '') => prefix + randomBytes(9).toString('base64url')
export const randomToken = () => randomBytes(32).toString('base64url')
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
export const sha256url = (s: string) => createHash('sha256').update(s).digest('base64url')

const BJ = 8 * 3600 * 1000
/** 北京时间日期 YYYY-MM-DD */
export const bjDate = (ts: number) => new Date(ts + BJ).toISOString().slice(0, 10)
/** 北京时间 MM-DD HH:mm */
export const bjShort = (ts: number) => {
  const s = new Date(ts + BJ).toISOString()
  return `${s.slice(5, 10)} ${s.slice(11, 16)}`
}
export const bjMonth = (ts: number) => new Date(ts + BJ).toISOString().slice(0, 7)
/** 北京时间某日 0 点的时间戳 */
export const bjDayStart = (date: string) => Date.parse(`${date}T00:00:00+08:00`)

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10
}

export function maskPhone(phone: string | null | undefined) {
  if (!phone) return ''
  return /^\d{11}$/.test(phone) ? `${phone.slice(0, 3)} **** ${phone.slice(7)}` : phone
}

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 502,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
export const bad = (message: string, code = 'bad_request') => new HttpError(400, code, message)
export const forbidden = (message = '没有权限') => new HttpError(403, 'forbidden', message)
export const notFound = (message = '没有找到') => new HttpError(404, 'not_found', message)
export const conflict = (code: string, message: string) => new HttpError(409, code, message)
