<script setup lang="ts">
import { formatExperience } from './mapMaster'
import { onBeforeUnmount, computed, ref, watch } from 'vue'
import ServiceRow from '../services/ServiceRow.vue'

import type {
  Master,
  Service,
  ApiMaster,
  ApiMasterService,
  ApiService,
} from '../../types'

import { apiRequest, ApiError } from '../../api/http'

const props = defineProps<{
  master: Master
  isAdmin: boolean
  isMaster: boolean
}>()

const emit = defineEmits<{
  book: [service: Service, master: Master]
  profileUpdated: [changes: Pick<Master, 'experienceYears' | 'experience' | 'description' | 'specialization'>]
  photoUpdated: [photoUrl: string | null]
}>()

const isEditModalOpen = ref(false)
const editExperience = ref(0)
const editDescription = ref('')
const isSavingEdit = ref(false)
const editError = ref('')

let previousBodyOverflow = ''

function openEditMaster() {
  if (!props.isAdmin || isEditModalOpen.value) return
  const master = props.master
  editExperience.value = master.experienceYears ?? 0
  editDescription.value = master.description ?? ''
  editError.value = ''

  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'

  isEditModalOpen.value = true
}

function closeEditMaster(force = false) {
  if (isSavingEdit.value && !force) {
    return
  }

  isEditModalOpen.value = false
  document.body.style.overflow = previousBodyOverflow
  previousBodyOverflow = ''
}

async function saveMasterEdit() {
  const masterId = props.master.id
  if (!props.isAdmin || isSavingEdit.value) {
    return
  }

  if (
    !Number.isInteger(editExperience.value) ||
    editExperience.value < 0
  ) {
    editError.value = 'Стаж должен быть целым неотрицательным числом.'
    return
  }

  isSavingEdit.value = true
  editError.value = ''

  try {
    const response = await apiRequest<ApiMaster>(
      `/masters/${masterId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          experience: editExperience.value,
          description: editDescription.value.trim() || null,
        }),
      },
    )

    emit('profileUpdated', {
      experienceYears: response.experience,
      experience: formatExperience(response.experience),
      description: response.description,
      specialization: response.description ?? 'Описание пока не добавлено.',
    })

    closeEditMaster(true)
  } catch (error) {
    editError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось сохранить изменения.'
  } finally {
    isSavingEdit.value = false
  }
}

onBeforeUnmount(() => {
  if (isEditModalOpen.value) closeEditMaster(true)
})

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

const photoBusy = computed(() => isUploadingPhoto.value || isRemovingPhoto.value)
const previewUrl = ref('')

watch(selectedPhoto, (file, _, onCleanup) => {
  const url = file ? URL.createObjectURL(file) : ''
  previewUrl.value = url
  if (url) onCleanup(() => URL.revokeObjectURL(url))
})

const photoError = ref('')
const photoMessage = ref('')
const currentPage = ref(1)
const pageSize = 8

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

const sortedServices = computed(() =>
  [...services.value].sort((a, b) =>
    Number(b.masterServiceStatus === 'active') - Number(a.masterServiceStatus === 'active') ||
    Number(b.status === 'active') - Number(a.status === 'active') ||
    a.id - b.id,
  ),
)

const visibleServices = computed(() => {
  const start = (currentPage.value - 1) * pageSize

  return sortedServices.value.slice(start, start + pageSize)
})

function goToPage(page: number) {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page
  }
}

function bookService(service: Service) {
  emit('book', service, props.master)
}

function discardPhoto() {
  selectedPhoto.value = null
  photoError.value = ''
  photoMessage.value = ''
}

function handlePhotoSelection(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null

  if (!file) return
  input.value = ''
  discardPhoto()

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ]

  if (!allowedTypes.includes(file.type)) {
    photoError.value = 'Выберите изображение JPEG, PNG или WebP.'
    return
  }

  if (file.size > 5 * 1024 * 1024) {
    photoError.value = 'Размер изображения не должен превышать 5 МиБ.'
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
    selectedPhoto.value ||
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

      <header class="catalog-card master-profile">
        <img
          :src="previewUrl || photoUrl || '/masters/placeholder.webp'"
          :alt="previewUrl || photoUrl ? `Фотография мастера ${props.master.name}` : ''"
          class="master-profile-photo"
        />
        <div class="master-profile-info">
          <div class="master-profile-heading">
            <h1>Мастер – {{ props.master.name }}</h1>
            <button
              v-if="props.isAdmin"
              class="master-bio-edit"
              type="button"
              aria-label="Изменить описание и стаж"
              title="Изменить описание и стаж"
              @click="openEditMaster"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4" />
              </svg>
            </button>
          </div>
          <p>{{ props.master.specialization || 'Описание пока не добавлено.' }}</p>
          <p class="master-experience">Стаж: {{ props.master.experience }}</p>

          <div v-if="props.isAdmin" class="master-photo-admin">
            <input
              ref="photoInput"
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              :disabled="photoBusy"
              @change="handlePhotoSelection"
            />
            <div class="master-photo-actions">
              <button
                type="button" class="site-button" :disabled="photoBusy"
                @click="photoInput?.click()"
              >
                {{ selectedPhoto ? 'Выбрать другое фото' : 'Загрузить фото' }}
              </button>
              <template v-if="selectedPhoto">
                <button
                  type="button" class="site-button account-action" :disabled="photoBusy"
                  @click="uploadMasterPhoto"
                >
                  {{ isUploadingPhoto ? 'Сохранение…' : 'Сохранить фото' }}
                </button>
                <button type="button" class="site-button" :disabled="photoBusy" @click="discardPhoto">
                  Отмена
                </button>
              </template>
              <button
                v-else-if="photoUrl"
                type="button" class="site-button remove-photo" :disabled="photoBusy"
                @click="removeMasterPhoto"
              >
                {{ isRemovingPhoto ? 'Удаление…' : 'Удалить фото' }}
              </button>
            </div>
            <p v-if="selectedPhoto" role="status">Предпросмотр: {{ selectedPhoto.name }}</p>
            <p v-else-if="photoMessage" class="master-photo-message" role="status">{{ photoMessage }}</p>
            <p v-else>JPEG, PNG или WebP до 5 МиБ</p>
            <p v-if="photoError" role="alert">{{ photoError }}</p>
          </div>
        </div>
      </header>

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
          class="services-table"
        >
          <ServiceRow
            v-for="service in visibleServices"
            :key="service.id"
            :service="service"
            :is-admin="props.isAdmin"
            :is-master="props.isMaster"
            :provided="false"
            @book="bookService"
          >
            <template #admin>
              <div class="master-service-statuses">
                <span
                  title="Назначение мастеру"
                  :class="service.masterServiceStatus === 'active' ? 'assignment-active' : 'assignment-none'"
                >
                  {{ service.masterServiceStatus === 'active' ? 'Назначена' : 'Не назначена' }}
                </span>
                <span
                  title="Статус в каталоге"
                  :class="service.status === 'active' ? 'assignment-active' : 'assignment-inactive'"
                >
                  {{ service.status === 'active' ? 'Активна' : 'Неактивна' }}
                </span>
              </div>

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
          </ServiceRow>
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
    <div
      v-if="props.isAdmin && isEditModalOpen"
      class="master-edit-overlay"
      @click.self="closeEditMaster()"
    >
      <form
        class="service-form master-edit-form"
        @submit.prevent="saveMasterEdit"
      >
        <h2>Редактирование профиля</h2>

        <label>
          Стаж (полных лет)
          <input
            v-model.number="editExperience"
            type="number"
            min="0"
            step="1"
            required
          />
        </label>

        <label>
          Описание / специализация
          <textarea
            v-model="editDescription"
          />
        </label>

        <p v-if="editError" class="auth-error" role="alert">
          {{ editError }}
        </p>

        <div class="service-form-actions">
          <button type="submit" :disabled="isSavingEdit">
            {{ isSavingEdit ? 'Сохранение...' : 'Сохранить' }}
          </button>

          <button
            type="button"
            :disabled="isSavingEdit"
            @click="closeEditMaster()"
          >
            Отмена
          </button>
        </div>
      </form>
    </div>
  </main>
</template>