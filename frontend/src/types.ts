
export type UserRole = 'client' | 'master' | 'admin'

export type AppointmentStatus = 'upcoming' | 'completed' | 'cancelled'

// Типы для существующих компонентов интерфейса

export interface Service {
  id: number
  masterServiceId?: number
  masterServiceStatus?: 'active' | 'inactive'
  name: string
  description: string
  price: number
  duration: number
  status?: 'active' | 'inactive'
}

export interface Appointment {
  id: number
  serviceName: string
  masterName: string
  date: string
  time: string
  price: number
  status: AppointmentStatus
}

export interface Master {
  id: number
  name: string
  experience: string
  position: string
  specialization: string
  avatar?: string
  status?: 'active' | 'inactive'
  experienceYears?: number
  description?: string | null
}

export interface MasterAppointment {
  id: number
  date: string
  time: string
  serviceName: string
  clientName: string
  price: number
  status: AppointmentStatus
}

// Типы ответов backend

export interface ApiLoginResponse {
  access_token: string
}

export interface ApiService {
  id: number
  name: string
  description: string | null
  price: number
  duration_minutes: number
  status: 'active' | 'inactive'
}

export interface ApiMaster {
  id: number
  first_name: string
  last_name: string
  experience: number
  description: string | null
  photo_url: string | null
  status: 'active' | 'inactive'
}

export interface ApiMasterService {
  id: number
  master_id: number
  service_id: number
  status: 'active' | 'inactive'
  service: ApiService
}

export interface ApiAppointment {
  id: number
  client_id: number
  master_service_id: number
  start_time: string
  end_time: string
  price: number
  status: 'planned' | 'completed' | 'cancelled'
  client: {
    id: number
    first_name: string
    last_name: string
  }
  master: {
    id: number
    first_name: string
    last_name: string
  }
  service: {
    id: number
    name: string
  }
}

export interface ApiAvailability {
  master_service_id: number
  date: string
  slots: {
    start_time: string
    end_time: string
  }[]
}

export interface ApiMeResponse {
  id: number
  login: string
  first_name: string
  last_name: string
  role: UserRole
  master_id: number | null
}

export interface ApiUser {
  id: number
  login: string
  first_name: string
  last_name: string
  role: UserRole
}

export interface ApiWorkingHour {
  id: number
  master_id: number
  day_of_week: number
  start_time: string
  end_time: string
}