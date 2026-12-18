
<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type {
  Appointment,
  Master,
  Service,
  ApiAvailability,
  ApiAppointment,
} from '../../types'

import { apiRequest, ApiError } from '../../api/http'

const props = defineProps<{
  service: Service
  master: Master
}>()

const emit = defineEmits<{
  confirmed: [appointment: Appointment]
  navigate: [page: string]
}>()

// Часовой пояс салона: UTC+08:00
function getSalonToday() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
}

const today = getSalonToday()

const selectedDate = ref(today)
const selectedTime = ref('')

const availableSlots = ref<ApiAvailability['slots']>([])
const isLoadingSlots = ref(false)
const availabilityError = ref('')

const errorMessage = ref('')
const conflict = ref<ApiError['conflictingAppointment']>()
const showConfirmation = ref(false)
const isConfirmed = ref(false)
const isSubmitting = ref(false)

let availabilityRequestId = 0

// Форматирование даты
function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

const formattedDate = computed(() =>
  formatDate(selectedDate.value),
)

// Извлечение времени из ISO-строки
function formatTime(dateTime: string) {
  return dateTime.slice(11, 16)
}

const selectedSlot = computed(() =>
  availableSlots.value.find(
    (slot) => slot.start_time === selectedTime.value,
  ) ?? null,
)

const formattedSelectedTime = computed(() => {
  if (!selectedSlot.value) {
    return ''
  }

  return `${formatTime(selectedSlot.value.start_time)}–${formatTime(selectedSlot.value.end_time)}`
})

// Получение свободных интервалов с backend
async function loadAvailability() {
  const requestId = ++availabilityRequestId

  selectedTime.value = ''
  availableSlots.value = []
  availabilityError.value = ''

  if (!props.service.masterServiceId) {
    availabilityError.value =
      'Не удалось определить услугу выбранного мастера.'
    isLoadingSlots.value = false
    return
  }

  isLoadingSlots.value = true

  try {
    const response = await apiRequest<ApiAvailability>(
      `/appointments/availability?master_service_id=${props.service.masterServiceId}&date=${encodeURIComponent(selectedDate.value)}`,
    )

    if (requestId !== availabilityRequestId) {
      return
    }

    availableSlots.value = response.slots
  } catch (error) {
    if (requestId !== availabilityRequestId) {
      return
    }

    availabilityError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить свободное время.'
  } finally {
    if (requestId === availabilityRequestId) {
      isLoadingSlots.value = false
    }
  }
}

// Обновляем свободное время при выборе даты
watch(
  () => [selectedDate.value, props.service.masterServiceId] as const,
  () => {
    void loadAvailability()
  },
  { immediate: true },
)

function handleDateChange() {
  selectedTime.value = ''
  conflict.value = undefined
  errorMessage.value = ''
  showConfirmation.value = false
  isConfirmed.value = false
}

function saveBooking() {
  if (isLoadingSlots.value) {
    return
  }

  if (!selectedDate.value || !selectedTime.value) {
    errorMessage.value = 'Выберите дату и время записи.'
    return
  }

  if (!selectedSlot.value) {
    errorMessage.value =
      'Выбранное время больше недоступно. Обновите список интервалов.'
    return
  }

  conflict.value = undefined
  errorMessage.value = ''
  isConfirmed.value = false
  showConfirmation.value = true
}

function cancelConfirmation() {
  showConfirmation.value = false
  isConfirmed.value = false
}

// Создание настоящей записи в базе данных
async function confirmBooking() {
  if (isSubmitting.value) {
    return
  }

  if (!props.service.masterServiceId || !selectedSlot.value) {
    errorMessage.value = 'Выбранный интервал больше недоступен.'
    return
  }

  isSubmitting.value = true
  conflict.value = undefined
  errorMessage.value = ''

  try {
    const response = await apiRequest<ApiAppointment>(
      '/appointments',
      {
        method: 'POST',
        body: JSON.stringify({
          master_service_id: props.service.masterServiceId,
          start_time: selectedSlot.value.start_time,
        }),
      },
    )

    const appointment: Appointment = {
      id: response.id,
      serviceName: response.service.name,
      masterName: `${response.master.first_name} ${response.master.last_name}`,
      date: formatDate(response.start_time.slice(0, 10)),
      time: `${formatTime(response.start_time)}–${formatTime(response.end_time)}`,
      price: Number(response.price),
      status:
        response.status === 'planned'
          ? 'upcoming'
          : response.status,
    }

    emit('confirmed', appointment)

    isConfirmed.value = true
    showConfirmation.value = false
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        errorMessage.value =
          'Для записи необходимо войти в аккаунт.'
      } else if (error.status === 403) {
        errorMessage.value =
          'Создавать записи могут только клиенты.'
      } else {
        conflict.value = error.conflictingAppointment
        errorMessage.value = error.message
      }

      // Если время заняли, обновляем свободные интервалы.
      if (error.status === 409) {
        showConfirmation.value = false
        await loadAvailability()
      }
    } else {
      errorMessage.value =
        'Не удалось создать запись. Попробуйте ещё раз.'
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <main class="booking-main">
    <section class="booking-content">
      <h1>Запись на услугу</h1>

      <div class="booking-form-card">
        <div class="booking-topline">
          <span>{{ props.service.name }} от мастера</span>

          <span class="booking-master-badge">
            {{ props.master.name }}
          </span>
        </div>

        <div class="booking-description">
          <label>Описание услуги:</label>

          <div class="booking-description-value">
            {{ props.service.description }}
          </div>
        </div>

        <div class="booking-price-time">
          <div class="booking-info-item">
            <span>Цена:</span>

            <span class="booking-info-value">
              {{ props.service.price.toLocaleString('ru-RU') }} ₽
            </span>
          </div>

          <div class="booking-info-item">
            <span>Время:</span>

            <span class="booking-info-value">
              {{ props.service.duration }} мин
            </span>
          </div>
        </div>

        <div class="booking-date-section">
          <label for="booking-date">Выбрать дату:</label>

          <div class="booking-calendar">
            <div class="booking-calendar-header">
              Календарь
            </div>

            <div class="booking-calendar-body">
              <input
                id="booking-date"
                v-model="selectedDate"
                type="date"
                :min="today"
                @change="handleDateChange"
              />
            </div>
          </div>
        </div>

        <div class="booking-time-section">
          <label>Выбор времени:</label>

          <p v-if="isLoadingSlots">
            Загрузка свободного времени...
          </p>

          <p v-else-if="availabilityError" class="booking-error">
            {{ availabilityError }}
          </p>

          <div
            v-else-if="availableSlots.length > 0"
            class="booking-time-options"
          >
            <button
              v-for="slot in availableSlots"
              :key="slot.start_time"
              type="button"
              class="booking-time-slot"
              :class="{
                'booking-time-selected':
                  selectedTime === slot.start_time
              }"
              :aria-pressed="selectedTime === slot.start_time"
              @click="selectedTime = slot.start_time; conflict = undefined; errorMessage = ''"
            >
              {{ formatTime(slot.start_time) }}–{{ formatTime(slot.end_time) }}
            </button>
          </div>

          <div
            v-else-if="!isLoadingSlots"
            class="booking-no-time"
          >
            <p>На выбранную дату свободного времени нет.</p>
            <p>Выберите другую дату.</p>
          </div>
        </div>

        <section v-if="conflict" class="booking-conflict" role="alert">
          <h2>{{ errorMessage }}</h2>
          <div class="appointment-card">
            <div class="appointment-info">
              <strong>{{ conflict.service }}</strong>
              <span>Мастер: {{ conflict.master }}</span>
              <span>{{ formatDate(conflict.start_time.slice(0, 10)) }}</span>
            </div>
            <div class="appointment-details">
              <strong>{{ formatTime(conflict.start_time) }}–{{ formatTime(conflict.end_time) }}</strong>
            </div>
          </div>
        </section>

        <p v-else-if="errorMessage" class="booking-error" role="alert">
          {{ errorMessage }}
        </p>
      </div>

      <button
        class="booking-save"
        type="button"
        :disabled="!!conflict || isLoadingSlots || availableSlots.length === 0"
        @click="saveBooking"
      >
        Сохранить
      </button>

      <!-- Предварительное подтверждение -->
      <section
        v-if="showConfirmation && !isConfirmed"
        class="booking-confirmation"
      >
        <h2>Подтверждение:</h2>

        <div class="booking-confirmation-card">
          <p>Услуга: {{ props.service.name }}</p>
          <p>Мастер: {{ props.master.name }}</p>
          <p>
            Дата и время: {{ formattedDate }},
            {{ formattedSelectedTime }}
          </p>
          <p>
            Стоимость:
            {{ props.service.price.toLocaleString('ru-RU') }} ₽
          </p>
        </div>

        <div class="booking-confirmation-actions">
          <button
            type="button"
            :disabled="isSubmitting"
            @click="confirmBooking"
          >
            {{ isSubmitting ? 'Отправка...' : 'Подтвердить' }}
          </button>

          <button
            type="button"
            class="booking-cancel"
            :disabled="isSubmitting"
            @click="cancelConfirmation"
          >
            Отмена
          </button>
        </div>
      </section>

      <!-- Успешная запись -->
      <section
        v-if="isConfirmed"
        class="booking-success-panel"
      >
        <h2>Подтверждение:</h2>

        <div class="booking-success-details">
          <p>Услуга: {{ props.service.name }}</p>
          <p>Мастер: {{ props.master.name }}</p>
          <p>
            Дата и время: {{ formattedDate }},
            {{ formattedSelectedTime }}
          </p>
          <p>
            Стоимость:
            {{ props.service.price.toLocaleString('ru-RU') }} ₽
          </p>
        </div>

        <p class="booking-success-line">
          Вы записаны! Ждём вас. Запись можно посмотреть в разделе
          <a
            href="#appointments"
            @click.prevent="emit('navigate', 'appointments')"
          >
            Мои записи
          </a>
        </p>
      </section>
    </section>
  </main>
</template>
