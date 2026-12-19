import { apiRequest } from './http'
import type { ApiService } from '../types'

export async function fetchAllServices(filters: Record<string, string>, signal?: AbortSignal): Promise<ApiService[]> {
  const services: ApiService[] = []
  const limit = 100
  const params = new URLSearchParams(filters)
  params.set('limit', String(limit))

  while (true) {
    params.set('offset', String(services.length))
    const page = await apiRequest<ApiService[]>(`/services?${params}`, { signal })
    services.push(...page)
    if (page.length < limit) return services
  }
}
