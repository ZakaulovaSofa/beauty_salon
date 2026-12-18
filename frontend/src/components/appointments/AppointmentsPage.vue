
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
  if (appointment.status !== 'upcoming') {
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

async function loadAppointments() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const result: ApiAppointment[] = []
    const batchSize = 100
    let offset = 0

    while (true) {
      const batch = await apiRequest<ApiAppointment[]>(
        `/appointments?limit=${batchSize}&offset=${offset}`,
      )

      result.push(...batch)

      if (batch.length < batchSize) {
        break
      }

      offset += batchSize
    }

    appointments.value = result.map((item) => ({
      id: item.id,
      serviceName: item.service.name,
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
    <section class="appointments-content">
      <h1>{{ isAdmin ? 'Все записи' : 'Мои записи' }}</h1>

      <p class="appointments-subtitle">
        {{
          isAdmin
            ? 'Здесь вы можете просматривать и обрабатывать записи клиентов.'
            : 'Здесь вы можете посмотреть информацию о своих записях в салон.'
        }}
      </p>

      <p v-if="actionError" class="appointment-action-error" role="alert">
        {{ actionError }}
      </p>

      <p v-if="isLoading" role="status">
        Загрузка записей...
      </p>

      <div v-else-if="errorMessage" class="appointments-empty">
        <h2>Не удалось загрузить записи</h2>
        <p>{{ errorMessage }}</p>

        <button type="button" @click="loadAppointments">
          Повторить
        </button>
      </div>

      <div
        v-else-if="sortedAppointments.length > 0"
        class="appointments-list"
      >
        <article
          v-for="appointment in sortedAppointments"
          :key="appointment.id"
          class="appointment-card"
        >
          <div class="appointment-info">
            <strong>{{ appointment.serviceName }}</strong>

            <span>Мастер: {{ appointment.masterName }}</span>

            <span>
              {{ appointment.date }} в {{ appointment.time }}
            </span>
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

      <div v-else class="appointments-empty">
        <h2>
          {{ isAdmin ? 'Записей пока нет' : 'У вас пока нет записей' }}
        </h2>

        <p v-if="!isAdmin">
          Выберите услугу и запишитесь к одному из наших мастеров.
        </p>

        <button
          v-if="!isAdmin"
          type="button"
          @click="emit('navigate', 'services')"
        >
          Перейти к услугам
        </button>
      </div>
    </section>
  </main>
</template>
