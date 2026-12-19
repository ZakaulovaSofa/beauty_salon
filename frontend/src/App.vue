<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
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

// Сохраняем открытые каталоги вместе с пагинацией и позицией прокрутки.
const previousViews = ref<Array<{ page: string; scroll: number; selecting: boolean }>>([])
let selectionRequest = 0
let returnToBooking = false
const bookingAuthDialog = ref<HTMLDialogElement | null>(null)

watch(bookingAuthDialog, dialog => dialog?.showModal(), { flush: 'post' })

function keepView(page: string) {
  return currentPage.value === page || previousViews.value.some(view => view.page === page)
}

const selectionServiceId = computed(() =>
  isSelectingMaster.value || previousViews.value.some(view => view.selecting)
    ? selectedBookingService.value?.id ?? null
    : null,
)

function enterView(page: string) {
  previousViews.value.push({
    page: currentPage.value,
    scroll: window.scrollY,
    selecting: isSelectingMaster.value,
  })
  currentPage.value = page
  void nextTick(() => window.scrollTo({ top: 0, behavior: 'instant' }))
}

function goBack() {
  const view = previousViews.value.pop()
  if (!view) return
  selectionRequest++
  returnToBooking = false
  currentPage.value = view.page
  isSelectingMaster.value = view.selecting
  selectedBookingMaster.value = null
  if (!view.selecting) selectedBookingService.value = null
  if (view.page !== 'master-details') selectedMaster.value = null
  void nextTick(() => window.scrollTo({ top: view.scroll, behavior: 'instant' }))
}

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
  // При переключении между входом и регистрацией сохраняем выбор и историю каталога.
  if ((currentPage.value === 'booking' && !isAuthenticated.value || returnToBooking)
      && (page === 'login' || page === 'register')) {
    returnToBooking = true
    currentPage.value = page
    void nextTick(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    return
  }

  returnToBooking = false
  selectionRequest++
  previousViews.value = []
  isSelectingMaster.value = false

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
  if (returnToBooking && user.role === 'client' && selectedBookingMaster.value && selectedBookingService.value) {
    returnToBooking = false
    currentPage.value = 'booking'
    void nextTick(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    return
  }
  openPage('home')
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
  openPage('home')
}

function openMasterDetails(master: Master) {
  isSelectingMaster.value = false
  selectedBookingService.value = null
  selectedBookingMaster.value = null
  selectedMaster.value = master
  enterView('master-details')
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
  enterView('masters')
  isSelectingMaster.value = true
}

async function selectMasterForBooking(master: Master) {
  const service = selectedBookingService.value

  if (!service || !isSelectingMaster.value) {
    return
  }

  const request = ++selectionRequest
  try {
    const links = await apiRequest<ApiMasterService[]>(
      `/masters/${master.id}/services`,
    )

    if (request !== selectionRequest) return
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
    enterView('booking')
    isSelectingMaster.value = false
  } catch (error) {
    if (request !== selectionRequest) return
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
  enterView('booking')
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

    <div v-if="previousViews.length" class="page-back" :class="{ 'booking-back': currentPage === 'booking' }">
      <button class="site-button" type="button" @click="goBack">
        <span aria-hidden="true">←</span> Назад
      </button>
    </div>

    <ServicesPage
      v-show="currentPage === 'services'"
      v-if="keepView('services')"
      :is-admin="userRole === 'admin'"
      :is-master="userRole === 'master'"
      :master-id="currentMasterId"
      @book="startBookingFromService"
    />

    <MastersPage
      v-show="currentPage === 'masters'"
      v-if="keepView('masters')"
      :is-admin="userRole === 'admin'"
      :key="selectionServiceId ?? 'catalog'"
      :service-id="selectionServiceId"
      @open-master="openMasterDetails"
      @select-master="selectMasterForBooking"
    />

    <MasterDetailsPage
      v-show="currentPage === 'master-details'"
      v-if="keepView('master-details') && selectedMaster"
      :master="selectedMaster"
      :is-master="userRole === 'master'"
      :is-admin="userRole === 'admin'"
      @book="openBooking"
      @profile-updated="selectedMaster && Object.assign(selectedMaster, $event)"
      @photo-updated="updateMasterPhoto"
    />

    <HomePage
      :is-master="userRole === 'master'"
      v-if="currentPage === 'home'"
      @navigate="openPage"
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
    <NotFoundPage v-else-if="currentPage === 'not-found'" />

    <dialog
      v-if="currentPage === 'booking' && !isAuthenticated"
      ref="bookingAuthDialog"
      class="booking-confirmation booking-auth"
      aria-labelledby="booking-auth-title"
      @cancel.prevent="goBack"
    >
      <button class="booking-auth-close" type="button" aria-label="Закрыть" @click="goBack">×</button>
      <h2 id="booking-auth-title">Войдите в систему, чтобы записаться на услугу</h2>
      <div class="booking-confirmation-actions">
        <button type="button" class="site-button account-action" autofocus @click="openPage('login')">
          Войти
        </button>
        <button type="button" class="site-button" @click="openPage('register')">
          Зарегистрироваться
        </button>
      </div>
    </dialog>

    <AppFooter
      v-if="currentPage !== 'forbidden' && currentPage !== 'not-found'"
    />
  </div>
</template>


<style scoped>
.booking-auth h2 { padding-right: 28px; }
.booking-auth .booking-confirmation-actions { margin-top: 24px; }
.booking-auth .booking-confirmation-actions button { flex-basis: auto; }
.booking-auth-close {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #204e2e;
  font-size: 24px;
  cursor: pointer;
}
.booking-auth-close:hover { background: var(--pale-green); }
@media (max-width: 480px) {
  .booking-auth .booking-confirmation-actions button { flex-basis: 100%; }
}

.page-back {
  width: min(86%, 1200px);
  margin: 24px auto 0;
}
.page-back button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  font-size: 16px;
}
.page-back span { font-size: 20px; line-height: 1; }
.page-back ~ main { padding-top: 20px; }
@media (max-width: 760px) {
  .page-back { width: 90%; margin-top: 16px; }
}
.booking-back { max-width: 1000px; }
@media (max-width: 800px) {
  .booking-back { width: 92%; max-width: 580px; }
}
</style>
