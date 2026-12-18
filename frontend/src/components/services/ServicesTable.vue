<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'

import type { ApiMasterService, ApiService, Service } from '../../types'
import { apiRequest, ApiError } from '../../api/http'

import ServiceRow from './ServiceRow.vue'

const props = defineProps<{
  isAdmin: boolean
  isMaster: boolean
  masterId: number | null
}>()

const emit = defineEmits<{
  book: [service: Service]
}>()

const services = ref<Service[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')

const isFormVisible = ref(false)
let previousBodyOverflow = ''

watch(isFormVisible, (isVisible) => {
  if (isVisible) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousBodyOverflow
  }
})

onBeforeUnmount(() => {
  document.body.style.overflow = previousBodyOverflow
})

const isSaving = ref(false)
const editingServiceId = ref<number | null>(null)

const formName = ref('')
const formDescription = ref('')
const formPrice = ref(0)
const formDuration = ref(60)

function mapApiService(service: ApiService): Service {
  return {
    id: service.id,
    name: service.name,
    description: service.description ?? '',
    price: Number(service.price),
    duration: service.duration_minutes,
    status: service.status,
  }
}

async function loadServices() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const endpoint = props.isAdmin
      ? '/services?status=all'
      : '/services'

    const response = await apiRequest<ApiService[]>(endpoint)
    services.value = response.map(mapApiService)
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить список услуг.'
  } finally {
    isLoading.value = false
  }
}

function resetForm() {
  editingServiceId.value = null
  formName.value = ''
  formDescription.value = ''
  formPrice.value = 0
  formDuration.value = 60
  actionError.value = ''
  isFormVisible.value = false
}

function startCreate() {
  resetForm()
  isFormVisible.value = true
}

function startEdit(service: Service) {
  editingServiceId.value = service.id
  formName.value = service.name
  formDescription.value = service.description
  formPrice.value = service.price
  formDuration.value = service.duration
  actionError.value = ''
  isFormVisible.value = true
}

function updateServiceInList(updatedService: Service) {
  const index = services.value.findIndex(
    (service) => service.id === updatedService.id,
  )

  if (index !== -1) {
    services.value[index] = updatedService
  } else {
    services.value.push(updatedService)
  }
}

async function saveService() {
  actionError.value = ''

  const name = formName.value.trim()
  const price = Number(formPrice.value)
  const duration = Number(formDuration.value)

  if (!name) {
    actionError.value = 'Введите название услуги.'
    return
  }

  if (!Number.isFinite(price) || price < 0 || !Number.isInteger(price)) {
    actionError.value = 'Цена должна быть неотрицательным целым числом.'
    return
  }

  if (!Number.isInteger(duration) || duration <= 0) {
    actionError.value = 'Длительность должна быть положительным целым числом.'
    return
  }

  const payload = {
    name,
    description: formDescription.value.trim() || null,
    price,
    duration_minutes: duration,
  }

  isSaving.value = true

  try {
    const isEditing = editingServiceId.value !== null
    const path = isEditing
      ? `/services/${editingServiceId.value}`
      : '/services'

    const response = await apiRequest<ApiService>(path, {
      method: isEditing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    })

    updateServiceInList(mapApiService(response))
    resetForm()
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось сохранить услугу.'
  } finally {
    isSaving.value = false
  }
}

async function changeServiceStatus(service: Service) {
  const nextStatus =
    service.status === 'inactive' ? 'active' : 'inactive'

  if (
    nextStatus === 'inactive' &&
    !window.confirm(
      'Деактивация уберёт услугу из публичного каталога и закроет запись у мастеров. Продолжить?',
    )
  ) {
    return
  }

  actionError.value = ''

  try {
    const response = await apiRequest<ApiService>(
      `/services/${service.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      },
    )

    updateServiceInList(mapApiService(response))
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось изменить статус услуги.'
  }
}

const providedIds = ref(new Set<number>())
const assignmentError = ref(false)

watch(() => props.isMaster ? props.masterId : null, async (id, _, onCleanup) => {
  providedIds.value = new Set()
  assignmentError.value = false
  if (id === null) return

  let stale = false
  onCleanup(() => { stale = true })
  try {
    const links = await apiRequest<ApiMasterService[]>(`/masters/${id}/services`)
    if (stale) return
    providedIds.value = new Set(links
      .filter(link => link.status === 'active' && link.service.status === 'active')
      .map(link => link.service_id))
  } catch (error) {
    if (!stale && !(error instanceof ApiError && error.status === 404)) {
      assignmentError.value = true
    }
  }
}, { immediate: true })

onMounted(loadServices)
</script>

<template>
  <div v-if="isAdmin" class="services-admin-toolbar">
    <button
      type="button"
      class="service-create"
      @click="startCreate"
    >
      Добавить услугу
    </button>
  </div>

  <div
    v-if="isAdmin && isFormVisible"
    class="service-modal-overlay"
    @click.self="resetForm"
  >
    <form class="service-form" @submit.prevent="saveService">
      <h2>
        {{ editingServiceId === null ? 'Новая услуга' : 'Редактирование услуги' }}
      </h2>

      <label>
        Название
        <input
          v-model="formName"
          type="text"
          maxlength="255"
          required
        />
      </label>

      <label>
        Описание
        <textarea v-model="formDescription" />
      </label>

      <label>
        Цена (₽)
        <input
          v-model.number="formPrice"
          type="number"
          min="0"
          step="1"
          required
        />
      </label>

      <label>
        Длительность (минуты)
        <input
          v-model.number="formDuration"
          type="number"
          min="1"
          step="1"
          required
        />
      </label>

      <p v-if="actionError" role="alert">
        {{ actionError }}
      </p>

      <div class="service-form-actions">
        <button type="submit" :disabled="isSaving">
          {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
        </button>

        <button
          type="button"
          :disabled="isSaving"
          @click="resetForm"
        >
          Отмена
        </button>
      </div>
    </form>
  </div>

  <p v-if="actionError && !isFormVisible" role="alert">
    {{ actionError }}
  </p>

  <p v-if="assignmentError" role="status">
    Не удалось определить, какие услуги вы оказываете.
  </p>

  <p v-if="isLoading" role="status">
    Загрузка услуг...
  </p>

  <p v-else-if="errorMessage" role="alert">
    {{ errorMessage }}
  </p>

  <p v-else-if="services.length === 0">
    Пока нет доступных услуг.
  </p>

  <div v-else class="services-table">
    <ServiceRow
      v-for="service in services"
      :key="service.id"
      :service="service"
      :is-admin="isAdmin"
      :is-master="isMaster"
      :provided="providedIds.has(service.id)"
      @edit="startEdit"
      @change-status="changeServiceStatus"
      @book="emit('book', $event)"
    />
  </div>
</template>
