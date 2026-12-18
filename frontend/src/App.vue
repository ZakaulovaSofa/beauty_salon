<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import AppointmentsPage from './components/appointments/AppointmentsPage.vue'

import type {
  ApiMeResponse,
  ApiMasterService,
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
import MyProfilePage from './components/masters/MyProfilePage.vue'
import MasterDetailsPage from './components/masters/MasterDetailsPage.vue'

import BookingPage from './components/booking/BookingPage.vue'

import MasterSchedulePage from './components/schedule/MasterSchedulePage.vue'
import NotFoundPage from './components/errors/NotFoundPage.vue'
import ForbiddenPage from './components/errors/ForbiddenPage.vue'

const currentPage = ref('home')
const isAuthenticated = ref(false)
const currentMasterId = ref<number | null>(null)
const userName = ref('')
const userRole = ref<UserRole>('client')

const selectedMaster = ref<Master | null>(null)
const selectedBookingService = ref<Service | null>(null)
const selectedBookingMaster = ref<Master | null>(null)
const isSelectingMaster = ref(false)
const appointments = ref<Appointment[]>([])

watch(
  () => [
    currentPage.value,
    isSelectingMaster.value,
    userRole.value,
    selectedMaster.value?.name,
  ],
  () => {
    const titles: Record<string, string> = {
      home: 'Look & Lock',
      services: 'Услуги салона — Look & Lock',
      appointments: 'Мои записи — Look & Lock',
      login: 'Вход — Look & Lock',
      register: 'Регистрация — Look & Lock',
      booking: 'Онлайн-запись — Look & Lock',
      'my-profile': 'Мой профиль — Look & Lock',
      schedule: 'Расписание мастера — Look & Lock',
      'master-details': selectedMaster.value
        ? `${selectedMaster.value.name} — Look & Lock`
        : 'Профиль мастера — Look & Lock',
      forbidden: 'Доступ запрещён — Look & Lock',
      'not-found': 'Страница не найдена — Look & Lock',
    }

    if (currentPage.value === 'masters') {
      document.title = isSelectingMaster.value
        ? 'Выбор мастера — Look & Lock'
        : userRole.value === 'admin'
          ? 'Управление мастерами — Look & Lock'
          : 'Наши мастера — Look & Lock'

      return
    }

    document.title = titles[currentPage.value] ?? 'Look & Lock'
  },
  { immediate: true },
)

function setAuthenticatedUser(user: ApiMeResponse) {
  isAuthenticated.value = true
  userName.value = `${user.first_name} ${user.last_name}`
  userRole.value = user.role
  currentMasterId.value = user.master_id
}

function openPage(page: string) {
  if (
    (page === 'schedule' || page === 'my-profile') &&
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

  if (page !== 'masters') {
    isSelectingMaster.value = false
  }

  const knownPages = [
    'home',
    'services',
    'login',
    'register',
    'appointments',
    'masters',
    'schedule',
    'my-profile',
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
  currentMasterId.value = null
  selectedBookingService.value = null
  selectedBookingMaster.value = null
  isSelectingMaster.value = false
  currentPage.value = 'home'
}

function openMasterDetails(master: Master) {
  isSelectingMaster.value = false
  selectedBookingService.value = null
  selectedBookingMaster.value = null
  selectedMaster.value = master
  currentPage.value = 'master-details'
}

function updateMasterPhoto(photoUrl: string | null) {
  if (!selectedMaster.value) {
    return
  }

  selectedMaster.value.avatar = photoUrl ?? undefined
}

function startBookingFromService(service: Service) {
  selectedBookingService.value = service
  selectedBookingMaster.value = null
  isSelectingMaster.value = true
  currentPage.value = 'masters'
}

async function selectMasterForBooking(master: Master) {
  const service = selectedBookingService.value

  if (!service || !isSelectingMaster.value) {
    return
  }

  try {
    const links = await apiRequest<ApiMasterService[]>(
      `/masters/${master.id}/services`,
    )

    const masterService = links.find(
      (link) =>
        link.service_id === service.id &&
        link.status === 'active' &&
        link.service.status === 'active',
    )

    if (!masterService) {
      window.alert('Эта услуга больше недоступна у выбранного мастера.')
      return
    }

    selectedBookingService.value = {
      ...service,
      masterServiceId: masterService.id,
      masterServiceStatus: masterService.status,
      name: masterService.service.name,
      description: masterService.service.description ?? '',
      price: Number(masterService.service.price),
      duration: masterService.service.duration_minutes,
      status: masterService.service.status,
    }

    selectedBookingMaster.value = master
    isSelectingMaster.value = false
    currentPage.value = 'booking'
  } catch (error) {
    window.alert(
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить услуги выбранного мастера.',
    )
  }
}

function openBooking(service: Service, master: Master) {
  selectedBookingService.value = service
  selectedBookingMaster.value = master
  isSelectingMaster.value = false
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

    <HomePage
      :is-master="userRole === 'master'"
      v-if="currentPage === 'home'"
      @navigate="openPage"
    />

    <ServicesPage
      v-else-if="currentPage === 'services'"
      :is-admin="userRole === 'admin'"
      :is-master="userRole === 'master'"
      :master-id="currentMasterId"
      @book="startBookingFromService"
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

    <MyProfilePage
      v-else-if="currentPage === 'my-profile' && userRole === 'master'"
      :master-id="currentMasterId"
    />

    <MasterSchedulePage
      v-else-if="currentPage === 'schedule' && userRole === 'master'"
    />

    <MastersPage
      v-else-if="currentPage === 'masters'"
      :is-admin="userRole === 'admin'"
      :service-id="isSelectingMaster ? selectedBookingService?.id ?? null : null"
      @open-master="openMasterDetails"
      @select-master="selectMasterForBooking"
    />

    <MasterDetailsPage
      v-else-if="currentPage === 'master-details' && selectedMaster"
      :master="selectedMaster"
      :is-master="userRole === 'master'"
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
