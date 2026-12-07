
export interface Service {
  id: number
  name: string
  description: string
  price: number
  duration: number
}

export interface Appointment {
  id: number
  serviceName: string
  masterName: string
  date: string
  time: string
  price: number
  status: 'upcoming' | 'completed' | 'cancelled'
}


export interface Master {
  id: number
  name: string
  experience: string
  position: string
  specialization: string
  avatar?: string
}
