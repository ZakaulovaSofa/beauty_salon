<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type {
  Master,
  Service,
  ApiMasterService,
  ApiService,
} from '../../types'

import { apiRequest, ApiError } from '../../api/http'

const props = defineProps<{
  master: Master
  isAdmin: boolean
}>()

const emit = defineEmits<{
  book: [service: Service, master: Master]
  photoUpdated: [photoUrl: string | null]
}>()

const services = ref<Service[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')
const processingServiceId = ref<number | null>(null)
interface WorkingHour {
  id?: number
  day_of_week: number
  start_time: string
  end_time: string
}

const weekdays = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
]

const workingHours = ref<WorkingHour[]>([])
const isLoadingHours = ref(false)
const isSavingHours = ref(false)
const hoursError = ref('')
const hoursMessage = ref('')
const photoUrl = ref<string | null>(props.master.avatar ?? null)
const selectedPhoto = ref<File | null>(null)
const photoInput = ref<HTMLInputElement | null>(null)

const isUploadingPhoto = ref(false)
const isRemovingPhoto = ref(false)

const photoError = ref('')
const photoMessage = ref('')
const currentPage = ref(1)
const pageSize = 5

function mapService(
  service: ApiService,
  link?: ApiMasterService,
): Service {
  return {
    id: service.id,
    masterServiceId: link?.id,
    masterServiceStatus: link?.status,
    name: service.name,
    description: service.description ?? '',
    price: Number(service.price),
    duration: service.duration_minutes,
    status: service.status,
  }
}

async function loadMasterServices() {
  isLoading.value = true
  errorMessage.value = ''
  actionError.value = ''
  currentPage.value = 1

  try {
    const links = await apiRequest<ApiMasterService[]>(
      `/masters/${props.master.id}/services`,
    )

    if (props.isAdmin) {
      const allServices = await apiRequest<ApiService[]>(
        '/services?status=all',
      )

      const linksByServiceId = new Map(
        links.map((link) => [link.service_id, link]),
      )

      services.value = allServices.map((service) =>
        mapService(service, linksByServiceId.get(service.id)),
      )
    } else {
      services.value = links.map((link) =>
        mapService(link.service, link),
      )
    }
  } catch (error) {
    services.value = []

    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить услуги мастера.'
  } finally {
    isLoading.value = false
  }
}
async function loadWorkingHours() {
  if (!props.isAdmin) return

  isLoadingHours.value = true
  hoursError.value = ''
  hoursMessage.value = ''

  try {
    const response = await apiRequest<WorkingHour[]>(
      `/masters/${props.master.id}/working-hours`,
    )

    workingHours.value = response.map((interval) => ({
      ...interval,
      start_time: interval.start_time.slice(0, 5),
      end_time: interval.end_time.slice(0, 5),
    }))
  } catch (error) {
    workingHours.value = []
    hoursError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить расписание.'
  } finally {
    isLoadingHours.value = false
  }
}
function addWorkingInterval(day: number) {
  workingHours.value.push({
    day_of_week: day,
    start_time: '09:00',
    end_time: '18:00',
  })
}

function removeWorkingInterval(index: number) {
  workingHours.value.splice(index, 1)
}

function validateWorkingHours(): boolean {
  for (let day = 1; day <= 7; day++) {
    const intervals = workingHours.value
      .filter((item) => item.day_of_week === day)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))

    for (let i = 0; i < intervals.length; i++) {
      const current = intervals[i]

      if (current.start_time >= current.end_time) {
        hoursError.value =
          `${weekdays[day - 1]}: время окончания должно быть позже начала.`
        return false
      }

      if (
        i > 0 &&
        intervals[i - 1].end_time > current.start_time
      ) {
        hoursError.value =
          `${weekdays[day - 1]}: рабочие интервалы пересекаются.`
        return false
      }
    }
  }

  return true
}
async function saveWorkingHours() {
  if (isSavingHours.value || !validateWorkingHours()) {
    return
  }

  isSavingHours.value = true
  hoursError.value = ''
  hoursMessage.value = ''

  const intervals = workingHours.value
    .map((item) => ({
      day_of_week: item.day_of_week,
      start_time: `${item.start_time}:00`,
      end_time: `${item.end_time}:00`,
    }))
    .sort((a, b) =>
      a.day_of_week - b.day_of_week ||
      a.start_time.localeCompare(b.start_time),
    )

  try {
    const response = await apiRequest<WorkingHour[]>(
      `/masters/${props.master.id}/working-hours`,
      {
        method: 'PUT',
        body: JSON.stringify({ intervals }),
      },
    )

    workingHours.value = response.map((interval) => ({
      ...interval,
      start_time: interval.start_time.slice(0, 5),
      end_time: interval.end_time.slice(0, 5),
    }))

    hoursMessage.value = 'Рабочее расписание сохранено.'
  } catch (error) {
    hoursError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось сохранить расписание.'
  } finally {
    isSavingHours.value = false
  }
}
async function changeServiceStatus(service: Service) {
  if (
    !props.isAdmin ||
    processingServiceId.value !== null
  ) {
    return
  }

  const nextStatus =
    service.masterServiceStatus === 'active'
      ? 'inactive'
      : 'active'

  if (
    nextStatus === 'inactive' &&
    !window.confirm(
      `Отключить услугу «${service.name}» у этого мастера?`,
    )
  ) {
    return
  }

  processingServiceId.value = service.id
  actionError.value = ''

  try {
    const response = await apiRequest<{
      id: number
      master_id: number
      service_id: number
      status: 'active' | 'inactive'
    }>(
      `/masters/${props.master.id}/services/${service.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          status: nextStatus,
        }),
      },
    )

    service.masterServiceId = response.id
    service.masterServiceStatus = response.status
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось изменить назначение услуги.'
  } finally {
    processingServiceId.value = null
  }
}

const totalPages = computed(() =>
  Math.ceil(services.value.length / pageSize),
)

const visibleServices = computed(() => {
  const start = (currentPage.value - 1) * pageSize

  return services.value.slice(start, start + pageSize)
})

function goToPage(page: number) {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page
  }
}

function bookService(service: Service) {
  emit('book', service, props.master)
}

function handlePhotoSelection(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null

  selectedPhoto.value = null
  photoError.value = ''
  photoMessage.value = ''

  if (!file) return

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ]

  if (!allowedTypes.includes(file.type)) {
    photoError.value = 'Выберите изображение JPEG, PNG или WebP.'
    input.value = ''
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    photoError.value = 'Размер изображения не должен превышать 5 МиБ.'
    input.value = ''
    return
  }

  selectedPhoto.value = file
}

async function uploadMasterPhoto() {
  if (
    !selectedPhoto.value ||
    isUploadingPhoto.value ||
    isRemovingPhoto.value
  ) {
    return
  }

  isUploadingPhoto.value = true
  photoError.value = ''
  photoMessage.value = ''

  const formData = new FormData()
  formData.append('photo', selectedPhoto.value)

  try {
    const response = await apiRequest<{
      master_id: number
      photo_url: string
    }>(
      `/masters/${props.master.id}/photo`,
      {
        method: 'POST',
        body: formData,
      },
    )

    photoUrl.value = response.photo_url
    emit('photoUpdated', response.photo_url)

    selectedPhoto.value = null

    if (photoInput.value) {
      photoInput.value.value = ''
    }

    photoMessage.value = 'Фотография успешно обновлена.'
  } catch (error) {
    photoError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить фотографию.'
  } finally {
    isUploadingPhoto.value = false
  }
}

async function removeMasterPhoto() {
  if (
    !photoUrl.value ||
    isUploadingPhoto.value ||
    isRemovingPhoto.value
  ) {
    return
  }

  if (!window.confirm('Удалить фотографию этого мастера?')) {
    return
  }

  isRemovingPhoto.value = true
  photoError.value = ''
  photoMessage.value = ''

  try {
    await apiRequest<void>(
      `/masters/${props.master.id}/photo`,
      {
        method: 'DELETE',
      },
    )

    photoUrl.value = null
    selectedPhoto.value = null
    emit('photoUpdated', null)

    if (photoInput.value) {
      photoInput.value.value = ''
    }

    photoMessage.value = 'Фотография удалена.'
  } catch (error) {
    photoError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось удалить фотографию.'
  } finally {
    isRemovingPhoto.value = false
  }
}

watch(
  () => [props.master.id, props.isAdmin],
  () => {
    void loadMasterServices()
    void loadWorkingHours()
  },
  { immediate: true },
)
</script>

<template>
  <main class="master-details-main">
    <section class="master-details-content">

      <h1>
        {{ props.master.name }} – {{ props.master.position }}
      </h1>

      <img
  v-if="photoUrl"
  :src="photoUrl"
  :alt="`Фотография мастера ${props.master.name}`"
  class="master-profile-photo"
/>

      <div
        v-else
        class="master-profile-photo master-profile-placeholder"
      ></div>
<section v-if="props.isAdmin" class="master-photo-admin">
  <h2>Управление фотографией</h2>

  <p class="master-photo-hint">
    Форматы JPEG, PNG, WebP. Максимальный размер — 5 МиБ.
  </p>

  <input
    ref="photoInput"
    type="file"
    accept="image/jpeg,image/png,image/webp"
    :disabled="isUploadingPhoto || isRemovingPhoto"
    @change="handlePhotoSelection"
  />

  <p v-if="selectedPhoto" class="master-photo-filename">
    Выбран файл: {{ selectedPhoto.name }}
  </p>

  <div class="master-photo-actions">
    <button
      type="button"
      :disabled="
        !selectedPhoto ||
        isUploadingPhoto ||
        isRemovingPhoto
      "
      @click="uploadMasterPhoto"
    >
      {{ isUploadingPhoto ? 'Загрузка...' : 'Загрузить фотографию' }}
    </button>

    <button
      v-if="photoUrl"
      type="button"
      :disabled="isUploadingPhoto || isRemovingPhoto"
      @click="removeMasterPhoto"
    >
      {{ isRemovingPhoto ? 'Удаление...' : 'Удалить фотографию' }}
    </button>
  </div>

  <p v-if="photoError" class="auth-error" role="alert">
    {{ photoError }}
  </p>

  <p v-if="photoMessage" class="master-photo-message" role="status">
    {{ photoMessage }}
  </p>
</section>
      <section class="master-description">
        <h2>Описание:</h2>

        <p>
          {{ props.master.specialization || 'Описание пока не добавлено.' }}
        </p>
      </section>
      <section v-if="props.isAdmin" class="master-working-hours">
        <h2>Рабочее расписание мастера</h2>

        <p v-if="isLoadingHours" role="status">
          Загрузка расписания...
        </p>

        <p v-if="hoursError" class="auth-error" role="alert">
          {{ hoursError }}
        </p>

        <p v-if="hoursMessage" role="status">
          {{ hoursMessage }}
        </p>

        <div v-if="!isLoadingHours" class="working-hours-list">
          <div
            v-for="(weekday, index) in weekdays"
            :key="index"
            class="working-hours-day"
          >
            <h3>{{ weekday }}</h3>

            <div
              v-for="interval in workingHours
                .map((item, originalIndex) => ({
                  ...item,
                  originalIndex,
                }))
                .filter((item) => item.day_of_week === index + 1)"
              :key="interval.originalIndex"
              class="working-hours-interval"
            >
              <input
                v-model="workingHours[interval.originalIndex].start_time"
                type="time"
                aria-label="Начало рабочего интервала"
              />

              <span>—</span>

              <input
                v-model="workingHours[interval.originalIndex].end_time"
                type="time"
                aria-label="Конец рабочего интервала"
              />

              <button
                type="button"
                @click="removeWorkingInterval(interval.originalIndex)"
              >
                Удалить
              </button>
            </div>

            <p
              v-if="!workingHours.some((item) => item.day_of_week === index + 1)"
              class="working-hours-day-off"
            >
              Выходной
            </p>

            <button
              type="button"
              class="working-hours-add"
              @click="addWorkingInterval(index + 1)"
            >
              + Добавить интервал
            </button>
          </div>
        </div>

        <button
          type="button"
          class="working-hours-save"
          :disabled="isSavingHours || isLoadingHours"
          @click="saveWorkingHours"
        >
          {{ isSavingHours ? 'Сохранение...' : 'Сохранить расписание' }}
        </button>
      </section>
      <section class="master-services">
        <h2>
          {{ props.isAdmin ? 'Управление услугами мастера' : 'Услуги мастера' }}
        </h2>

        <p v-if="isLoading" role="status">
          Загрузка услуг мастера...
        </p>

        <p v-else-if="errorMessage" class="auth-error" role="alert">
          {{ errorMessage }}
        </p>

        <p v-if="actionError" class="auth-error" role="alert">
          {{ actionError }}
        </p>

        <div
          v-if="!isLoading && !errorMessage && visibleServices.length > 0"
          class="master-services-list"
        >
          <div
            v-for="service in visibleServices"
            :key="service.id"
            class="master-service-row"
          >
            <strong>{{ service.name }}</strong>

            <span class="master-service-description">
              {{ service.description }}
            </span>

            <span class="master-service-price">
              {{ service.price.toLocaleString('ru-RU') }} ₽
            </span>

            <span class="master-service-duration">
              {{ service.duration }} мин
            </span>

            <template v-if="props.isAdmin">
              <span
                class="master-service-assignment-status"
                :class="{
                  'assignment-active': service.masterServiceStatus === 'active',
                  'assignment-inactive': service.masterServiceStatus === 'inactive',
                  'assignment-none': !service.masterServiceStatus,
                }"
              >
                {{
                  service.status === 'inactive'
                    ? 'Услуга неактивна в каталоге'
                    : service.masterServiceStatus === 'active'
                      ? 'Назначена мастеру'
                      : service.masterServiceStatus === 'inactive'
                        ? 'Отключена у мастера'
                        : 'Не назначена'
                }}
              </span>

              <button
                type="button"
                class="master-service-admin"
                :disabled="processingServiceId !== null"
                @click="changeServiceStatus(service)"
              >
                {{
                  processingServiceId === service.id
                    ? 'Обработка...'
                    : service.masterServiceStatus === 'active'
                      ? 'Отключить'
                      : service.masterServiceStatus === 'inactive'
                        ? 'Включить'
                        : 'Назначить'
                }}
              </button>
            </template>

            <button
              v-else
              type="button"
              class="master-service-booking"
              @click="bookService(service)"
            >
              Записаться
            </button>
          </div>
        </div>

        <p
          v-else-if="!isLoading && !errorMessage && !props.isAdmin"
          class="master-no-services"
        >
          Услуги этого мастера пока не добавлены.
        </p>

        <p
          v-else-if="!isLoading && !errorMessage && props.isAdmin"
          class="master-no-services"
        >
          В каталоге пока нет услуг.
        </p>

        <nav
          v-if="!isLoading && !errorMessage && totalPages > 1"
          class="master-services-pagination"
        >
          <button
            v-for="page in totalPages"
            :key="page"
            type="button"
            :class="{ 'pagination-current': currentPage === page }"
            @click="goToPage(page)"
          >
            {{ page }}
          </button>

          <button
            v-if="currentPage < totalPages"
            type="button"
            @click="goToPage(currentPage + 1)"
          >
            Следующая
          </button>
        </nav>
      </section>

    </section>
  </main>
</template>