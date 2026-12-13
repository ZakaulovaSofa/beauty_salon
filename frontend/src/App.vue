
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import AppointmentsPage from './components/appointments/AppointmentsPage.vue'

import type {
  ApiMeResponse,
  Appointment,
  Master,
  Service,
  UserRole,
} from './types'

import {
  ApiError,
  apiRequest,
  clearAccessToken,
  getAccessToken,
} from './api/http'

import AppHeader from './components/layout/AppHeader.vue'
import AppFooter from './components/layout/AppFooter.vue'

import HomePage from './components/home/HomePage.vue'
import ServicesPage from './components/services/ServicesPage.vue'

import LoginPage from './components/auth/LoginPage.vue'
import RegisterPage from './components/auth/RegisterPage.vue'

import MastersPage from './components/masters/MastersPage.vue'
import MasterDetailsPage from './components/masters/MasterDetailsPage.vue'

import BookingPage from './components/booking/BookingPage.vue'

import MasterSchedulePage from './components/schedule/MasterSchedulePage.vue'
import NotFoundPage from './components/errors/NotFoundPage.vue'
import ForbiddenPage from './components/errors/ForbiddenPage.vue'

const currentPage = ref('home')
const isAuthenticated = ref(false)
const userName = ref('')
const userRole = ref<UserRole>('client')

const selectedMaster = ref<Master | null>(null)

const selectedBookingService = ref<Service | null>(null)
const selectedBookingMaster = ref<Master | null>(null)
const appointments = ref<Appointment[]>([])

function setAuthenticatedUser(user: ApiMeResponse) {
  isAuthenticated.value = true
  userName.value = `${user.first_name} ${user.last_name}`
  userRole.value = user.role
}

function openPage(page: string) {
  if (
    page === 'schedule' &&
    (!isAuthenticated.value || userRole.value !== 'master')
  ) {
    currentPage.value = 'forbidden'
    return
  }

  if (
  page === 'appointments' &&
  (
    !isAuthenticated.value ||
    (userRole.value !== 'client' && userRole.value !== 'admin')
  )
) {
  currentPage.value = 'forbidden'
  return
}

  const knownPages = [
    'home',
    'services',
    'login',
    'register',
    'appointments',
    'masters',
    'schedule',
  ]

  currentPage.value = knownPages.includes(page)
    ? page
    : 'not-found'
}

function loginUser(user: ApiMeResponse) {
  setAuthenticatedUser(user)
  currentPage.value = 'home'
}

function logoutUser() {
  clearAccessToken()

  isAuthenticated.value = false
  userRole.value = 'client'
  userName.value = ''
  currentPage.value = 'home'
}

function openMasterDetails(master: Master) {
  selectedMaster.value = master
  currentPage.value = 'master-details'
}
function updateMasterPhoto(photoUrl: string | null) {
  if (!selectedMaster.value) {
    return
  }

  selectedMaster.value.avatar = photoUrl ?? undefined
}
function openBooking(service: Service, master: Master) {
  selectedBookingService.value = service
  selectedBookingMaster.value = master
  currentPage.value = 'booking'
}

function addAppointment(appointment: Appointment) {
  appointments.value.unshift(appointment)
}

onMounted(async () => {
  if (!getAccessToken()) {
    return
  }

  try {
    const user = await apiRequest<ApiMeResponse>('/auth/me')
    setAuthenticatedUser(user)
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      clearAccessToken()
    }
  }
})
</script>

<template>
  <div class="page">

   <AppHeader
  v-if="currentPage !== 'forbidden' && currentPage !== 'not-found'"
  :is-authenticated="isAuthenticated"
  :user-name="userName"
  :user-role="userRole"
  @navigate="openPage"
  @logout="logoutUser"
/>

    <HomePage v-if="currentPage === 'home'" />

    <ServicesPage
  v-else-if="currentPage === 'services'"
  :is-admin="userRole === 'admin'"
/>
    <AppointmentsPage
  v-else-if="currentPage === 'appointments'"
  :user-role="userRole"
  @navigate="openPage"
/>

    <LoginPage
      v-else-if="currentPage === 'login'"
      @navigate="openPage"
      @login="loginUser"
    />

    <RegisterPage
  v-else-if="currentPage === 'register'"
  @navigate="openPage"
  @login="loginUser"
/>

    <MasterSchedulePage
  v-else-if="currentPage === 'schedule' && userRole === 'master'"
/>

    <MastersPage
  v-else-if="currentPage === 'masters'"
  :is-admin="userRole === 'admin'"
  @open-master="openMasterDetails"
/>

   <MasterDetailsPage
  v-else-if="currentPage === 'master-details' && selectedMaster"
  :master="selectedMaster"
  :is-admin="userRole === 'admin'"
  @book="openBooking"
  @photo-updated="updateMasterPhoto"
/>

    <BookingPage
  v-else-if="
    currentPage === 'booking' &&
    selectedBookingService &&
    selectedBookingMaster
  "
  :service="selectedBookingService"
  :master="selectedBookingMaster"
  @confirmed="addAppointment"
  @navigate="openPage"
/>
<ForbiddenPage v-else-if="currentPage === 'forbidden'" />

<NotFoundPage v-else />

<AppFooter
  v-if="currentPage !== 'forbidden' && currentPage !== 'not-found'"
/>

  </div>
</template>
