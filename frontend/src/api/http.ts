
const API_BASE_URL = '/api'

const TOKEN_KEY = 'looklock_access_token'

export function getAccessToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setAccessToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(TOKEN_KEY)
}

export interface ConflictingAppointment {
  service: string
  master: string
  start_time: string
  end_time: string
}

export class ApiError extends Error {
  status: number

  conflictingAppointment?: ConflictingAppointment

  constructor(message: string, status: number, conflict?: ConflictingAppointment) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.conflictingAppointment = conflict
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers)

  const token = getAccessToken()

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(
      'Не удалось связаться с сервером. Проверьте, запущен ли backend.',
      0,
    )
  }

  if (!response.ok) {
    let conflict: ConflictingAppointment | undefined
    let message = 'Произошла ошибка при выполнении запроса.'

    try {
      const data = await response.json()

      if (response.status === 409) conflict = data.conflictingAppointment

      if (Array.isArray(data.message)) {
        message = data.message.join('. ')
      } else if (typeof data.message === 'string') {
        message = data.message
      }
    } catch {
      // Сервер мог вернуть ответ без JSON.
    }

    throw new ApiError(message, response.status, conflict)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}
