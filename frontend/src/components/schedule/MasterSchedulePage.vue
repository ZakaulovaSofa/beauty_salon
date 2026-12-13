
<script setup lang="ts">
import { onMounted, ref } from 'vue'

import type {
  ApiAppointment,
  MasterAppointment,
  AppointmentStatus,
} from '../../types'

import { apiRequest, ApiError } from '../../api/http'

const appointments = ref<MasterAppointment[]>([])
const isLoading = ref(true)
const errorMessage = ref('')

function formatDate(dateTime: string): string {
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

async function loadAppointments() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const response = await apiRequest<ApiAppointment[]>(
      '/appointments',
    )

    appointments.value = response.map((item) => ({
      id: item.id,
      date: formatDate(item.start_time),
      time: `${item.start_time.slice(11, 16)}–${item.end_time.slice(11, 16)}`,
      serviceName: item.service.name,
      clientName: `${item.client.first_name} ${item.client.last_name}`,
      price: Number(item.price),
      status: mapStatus(item.status),
    }))
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить расписание.'
  } finally {
    isLoading.value = false
  }
}

onMounted(loadAppointments)
</script>

<template>
  <main class="master-schedule-main">
    <section class="master-schedule-content">
      <h1>Моё расписание</h1>

      <p v-if="isLoading">
        Загрузка расписания...
      </p>

      <div v-else-if="errorMessage" class="auth-error">
        <p>{{ errorMessage }}</p>

        <button type="button" @click="loadAppointments">
          Повторить
        </button>
      </div>

      <div
        v-else-if="appointments.length > 0"
        class="master-schedule-list"
      >
        <article
          v-for="appointment in appointments"
          :key="appointment.id"
          class="master-schedule-card"
        >
          <div class="master-schedule-top-row">
            <div class="master-schedule-field">
              <span>Дата:</span>

              <span class="master-schedule-value">
                {{ appointment.date }}
              </span>
            </div>

            <div class="master-schedule-field">
              <span>Время:</span>

              <span class="master-schedule-value">
                {{ appointment.time }}
              </span>
            </div>
          </div>

          <div class="master-schedule-bottom-row">
            <span class="master-schedule-service">
              {{ appointment.serviceName }}
            </span>

            <span class="master-schedule-client">
              {{ appointment.clientName }}
            </span>

            <span class="master-schedule-price">
              {{ appointment.price.toLocaleString('ru-RU') }} ₽
            </span>

            <span
              class="master-schedule-status"
              :class="`master-schedule-status--${appointment.status}`"
            >
              {{
                appointment.status === 'upcoming'
                  ? 'Запланирована'
                  : appointment.status === 'completed'
                    ? 'Завершена'
                    : 'Отменена'
              }}
            </span>
          </div>
        </article>
      </div>

      <div v-else class="master-schedule-list">
        <p>Пока у вас нет записей.</p>
      </div>
    </section>
  </main>
</template>
