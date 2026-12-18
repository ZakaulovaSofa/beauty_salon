
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import type {
  Appointment,
  ApiAppointment,
  AppointmentStatus,
  UserRole,
} from '../../types'

import { apiRequest, ApiError } from '../../api/http'

interface AppointmentView extends Appointment {
  clientName: string
  startTime: string
  endTime: string
}

const props = defineProps<{
  userRole: UserRole
}>()

const emit = defineEmits<{
  navigate: [page: string]
}>()

const isAdmin = props.userRole === 'admin'
const isMaster = props.userRole === 'master'
const pageTitle = {
  master: 'Моё расписание',
  client: 'Мои записи',
  admin: 'Все записи',
}[props.userRole]

const appointments = ref<AppointmentView[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')
const processingAppointmentId = ref<number | null>(null)

function formatDate(dateTime: string) {
  const [year, month, day] = dateTime
    .slice(0, 10)
    .split('-')
    .map(Number)

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

function mapStatus(
  status: ApiAppointment['status'],
): AppointmentStatus {
  return status === 'planned' ? 'upcoming' : status
}

// Сортировка: предстоящие → завершённые → отменённые.
// Внутри каждой группы записи идут по времени начала.
const sortedAppointments = computed(() => {
  const statusPriority: Record<AppointmentStatus, number> = {
    upcoming: 0,
    completed: 1,
    cancelled: 2,
  }

  return [...appointments.value].sort((a, b) => {
    const priorityDifference =
      statusPriority[a.status] - statusPriority[b.status]

    if (priorityDifference !== 0) {
      return priorityDifference
    }

    return Date.parse(a.startTime) - Date.parse(b.startTime)
  })
})

function canCancel(appointment: AppointmentView): boolean {
  if (isMaster || appointment.status !== 'upcoming') {
    return false
  }

  if (isAdmin) {
    return true
  }

  return Date.parse(appointment.startTime) > Date.now()
}

function canComplete(appointment: AppointmentView): boolean {
  return (
    isAdmin &&
    appointment.status === 'upcoming' &&
    Date.parse(appointment.endTime) <= Date.now()
  )
}

interface VisitFilters {
  status: ApiAppointment['status'] | ''
  from: string
  to: string
}

const emptyFilters: VisitFilters = { status: '', from: '', to: '' }
const filters = ref({ ...emptyFilters })
const statusOptions = [
  { value: '', label: 'Все статусы' },
  { value: 'planned', label: 'Предстоит' },
  { value: 'completed', label: 'Завершена' },
  { value: 'cancelled', label: 'Отменена' },
] as const
const statusOpen = ref(false)
const activeStatus = ref(0)
const selectedStatus = computed(() =>
  statusOptions.findIndex(option => option.value === filters.value.status),
)

function toggleStatus(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLButtonElement) event.currentTarget.focus()
  if (!statusOpen.value) {
    activeStatus.value = selectedStatus.value
  }
  statusOpen.value = !statusOpen.value
}

function acceptStatus(event: KeyboardEvent) {
  if (!statusOpen.value) return
  event.preventDefault()
  filters.value.status = statusOptions[activeStatus.value].value
  statusOpen.value = false
}

function moveStatus(step: number) {
  const index = statusOpen.value ? activeStatus.value : selectedStatus.value
  activeStatus.value = Math.max(0, Math.min(statusOptions.length - 1, index + step))
  statusOpen.value = true
}

const applied = ref({ ...emptyFilters })
const hasVisits = ref(false)
const invalidRange = computed(() => Boolean(
  filters.value.from && filters.value.to && filters.value.from > filters.value.to,
))

function applyFilters(reset = false) {
  if (isLoading.value || processingAppointmentId.value !== null) return
  statusOpen.value = false
  if (reset) filters.value = { ...emptyFilters }
  if (invalidRange.value) return
  applied.value = { ...filters.value }
  actionError.value = ''
  return loadAppointments()
}

function visitQuery({ status, from, to }: VisitFilters) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (from) params.set('from', `${from}T00:00:00+08:00`)
  if (to) {
    // API исключает верхнюю границу. Включаем весь последний день в UTC+08:00.
    const next = new Date(`${to}T00:00:00+08:00`)
    next.setUTCDate(next.getUTCDate() + 1)
    params.set('to', next.toISOString())
  }
  return params
}

async function loadAppointments() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const result: ApiAppointment[] = []
    const params = visitQuery(applied.value)
    const filtered = params.size > 0
    const batchSize = 100
    params.set('limit', String(batchSize))
    let offset = 0

    while (true) {
      params.set('offset', String(offset))
      const batch = await apiRequest<ApiAppointment[]>(
        `/appointments?${params}`,
      )

      result.push(...batch)

      if (batch.length < batchSize) {
        break
      }

      offset += batchSize
    }

    if (!filtered) hasVisits.value = result.length > 0
    appointments.value = result.map((item) => ({
      id: item.id,
      serviceName: item.service.name,
      clientName: `${item.client.first_name} ${item.client.last_name}`,
      masterName: `${item.master.first_name} ${item.master.last_name}`,
      date: formatDate(item.start_time),
      time: `${item.start_time.slice(11, 16)}–${item.end_time.slice(11, 16)}`,
      price: Number(item.price),
      status: mapStatus(item.status),
      startTime: item.start_time,
      endTime: item.end_time,
    }))
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить записи.'
  } finally {
    isLoading.value = false
  }
}

async function updateAppointmentStatus(
  appointment: AppointmentView,
  status: 'cancelled' | 'completed',
) {
  if (processingAppointmentId.value !== null) {
    return
  }

  if (status === 'cancelled' && !canCancel(appointment)) {
    return
  }

  if (status === 'completed' && !canComplete(appointment)) {
    return
  }

  if (
    status === 'cancelled' &&
    isAdmin &&
    !window.confirm('Вы действительно хотите отменить эту запись?')
  ) {
    return
  }

  if (
    status === 'completed' &&
    !window.confirm('Подтвердите, что услуга была оказана.')
  ) {
    return
  }

  processingAppointmentId.value = appointment.id
  actionError.value = ''

  try {
    const response = await apiRequest<ApiAppointment>(
      `/appointments/${appointment.id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    )

    if (applied.value.status && response.status !== applied.value.status) {
      appointments.value = appointments.value.filter(item => item.id !== appointment.id)
      return
    }

    const existingAppointment = appointments.value.find(
      (item) => item.id === appointment.id,
    )

    if (existingAppointment) {
      existingAppointment.status = mapStatus(response.status)
    }
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось изменить статус записи. Попробуйте ещё раз.'
  } finally {
    processingAppointmentId.value = null
  }
}

onMounted(loadAppointments)
</script>

<template>
  <main class="appointments-main">
    <section class="appointments-content" :class="{ 'client-visits': !isAdmin }">
      <h1 class="page-title">{{ pageTitle }}</h1>

      <p v-if="isAdmin" class="appointments-subtitle">
        Здесь вы можете просматривать и обрабатывать записи клиентов.
      </p>

      <form
        v-if="!isAdmin && hasVisits"
        class="visit-filters"
        aria-label="Фильтры записей"
        @submit.prevent="applyFilters()"
      >
        <fieldset :disabled="isLoading || processingAppointmentId !== null">
          <div class="status-picker">
            <label for="visit-status">Статус</label>
            <button
              id="visit-status"
              type="button"
              role="combobox"
              aria-controls="visit-options"
              :aria-expanded="statusOpen"
              :aria-activedescendant="statusOpen ? 'visit-option-' + activeStatus : undefined"
              @click="toggleStatus"
              @blur="statusOpen = false"
              @keydown.down.prevent="moveStatus(1)"
              @keydown.up.prevent="moveStatus(-1)"
              @keydown.enter="acceptStatus"
              @keydown.space="acceptStatus"
              @keydown.esc.prevent="statusOpen = false"
            >
              {{ statusOptions[selectedStatus].label }}
            </button>
            <ul v-show="statusOpen" id="visit-options" class="picker-options"
              role="listbox" aria-label="Статус записи">
              <li
                v-for="(option, index) in statusOptions"
                :id="'visit-option-' + index"
                :key="option.value"
                role="option"
                :aria-selected="filters.status === option.value"
                :class="{ active: activeStatus === index }"
                @mousedown.prevent
                @click="filters.status = option.value; statusOpen = false"
              >
                {{ option.label }}
              </li>
            </ul>
          </div>
          <label>
            Дата с
            <input v-model="filters.from" type="date" />
          </label>
          <label>
            Дата по
            <input v-model="filters.to" type="date" />
          </label>
          <button type="submit" class="site-button account-action" :disabled="invalidRange">
            Применить
          </button>
          <button type="button" class="site-button" @click="applyFilters(true)">
            Сбросить
          </button>
        </fieldset>
        <p v-if="invalidRange" role="alert">
          Дата начала не может быть позже даты окончания.
        </p>
      </form>

      <p v-if="actionError" class="appointment-action-error" role="alert">
        {{ actionError }}
      </p>

      <p v-if="isLoading" role="status">
        Загрузка записей...
      </p>

      <div v-else-if="errorMessage" :class="isAdmin ? 'appointments-empty' : 'visit-notice'">
        <h2>Не удалось загрузить записи</h2>
        <p>{{ errorMessage }}</p>

        <button type="button" :class="{ 'site-button': !isAdmin }" @click="loadAppointments">
          Повторить
        </button>
      </div>

      <div
        v-else-if="sortedAppointments.length > 0"
        :class="isAdmin ? 'appointments-list' : 'visit-grid'"
      >
        <article
          v-for="appointment in sortedAppointments"
          :key="appointment.id"
          :class="isAdmin ? 'appointment-card' : 'catalog-card visit-card'"
        >
          <div class="appointment-info">
            <strong>{{ appointment.serviceName }}</strong>

            <span v-if="isMaster">Клиент: {{ appointment.clientName }}</span>
            <span v-else>Мастер: {{ appointment.masterName }}</span>

            <span v-if="isAdmin">
              {{ appointment.date }} в {{ appointment.time }}
            </span>
            <time v-else :datetime="appointment.startTime">
              {{ appointment.date }} · {{ appointment.time }}
            </time>
          </div>

          <div class="appointment-details">
            <strong>
              {{ appointment.price.toLocaleString('ru-RU') }} ₽
            </strong>

            <span
              class="appointment-status"
              :class="`status-${appointment.status}`"
            >
              {{
                appointment.status === 'upcoming'
                  ? 'Предстоит'
                  : appointment.status === 'completed'
                    ? 'Завершена'
                    : 'Отменена'
              }}
            </span>

            <button
              v-if="canCancel(appointment)"
              type="button"
              class="appointment-cancel"
              :disabled="processingAppointmentId !== null"
              @click="updateAppointmentStatus(appointment, 'cancelled')"
            >
              {{
                processingAppointmentId === appointment.id
                  ? 'Обработка...'
                  : 'Отменить запись'
              }}
            </button>

            <button
              v-if="canComplete(appointment)"
              type="button"
              class="appointment-complete"
              :disabled="processingAppointmentId !== null"
              @click="updateAppointmentStatus(appointment, 'completed')"
            >
              {{
                processingAppointmentId === appointment.id
                  ? 'Обработка...'
                  : 'Отметить завершённой'
              }}
            </button>
          </div>
        </article>
      </div>

      <div v-else-if="!isAdmin && hasVisits" class="visit-notice" role="status">
        <h2>Подходящих записей нет</h2>
        <p>Измените статус или период либо сбросьте фильтры.</p>
      </div>

      <div v-else :class="isAdmin ? 'appointments-empty' : 'visit-notice'">
        <svg v-if="!isAdmin" aria-hidden="true" width="44" height="44" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5" />
        </svg>
        <h2>
          {{ isAdmin ? 'Записей пока нет' : 'У вас пока нет записей' }}
        </h2>

        <p v-if="isMaster">Здесь появятся записи клиентов на ваши услуги.</p>
        <p v-else-if="!isAdmin">
          Выберите услугу и запишитесь к одному из наших мастеров.
        </p>

        <button
          v-if="props.userRole === 'client'"
          type="button"
          class="site-button account-action"
          @click="emit('navigate', 'services')"
        >
          Перейти к услугам
        </button>
      </div>
    </section>
  </main>
</template>


<style scoped>
.visit-filters {
  margin-bottom: 24px;
  padding: 18px 20px;
  border-radius: 18px;
  background: var(--pale-green);
}

.visit-filters fieldset {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr auto auto;
  align-items: end;
  gap: 12px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}

.visit-filters label {
  display: grid;
  gap: 6px;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: #204e2e;
}

.status-picker { position: relative; min-width: 0; }
.status-picker label { margin-bottom: 6px; }
.status-picker button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}
.status-picker button::after {
  content: '';
  width: 7px;
  height: 7px;
  border: solid #28643a;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.status-picker button[aria-expanded="true"]::after { transform: rotate(225deg); }
.status-picker .picker-options {
  position: absolute;
  inset: 100% 0 auto;
  z-index: 1;
  box-shadow: 0 6px 16px #204e2e1a;
}

.visit-filters :is(.status-picker button, input) {
  width: 100%;
  min-width: 0;
  height: 46px;
  padding: 0 10px;
  background: white;
  color: var(--text);
  border: 1px solid #a9cdb0;
  border-radius: 9px;
  font: 16px 'Manrope', sans-serif;
  outline-color: #28643a;
}

.visit-filters button:disabled { opacity: 0.6; cursor: not-allowed; }
.visit-filters p { margin: 10px 0 0; color: #95272b; font-size: 14px; }

@media (max-width: 1050px) {
  .visit-filters fieldset { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .visit-filters .status-picker { grid-column: 1 / -1; }
}

@media (max-width: 440px) {
  .visit-filters fieldset { grid-template-columns: minmax(0, 1fr); }
}
</style>
