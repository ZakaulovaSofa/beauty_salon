<script setup lang="ts">
import { fetchAllServices } from '../../api/services'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import type { ApiService, Service } from '../../types'
import { apiRequest, ApiError } from '../../api/http'

import { useCatalogSearch } from '../useCatalogSearch'
import CatalogPagination from '../CatalogPagination.vue'
import ServiceRow from './ServiceRow.vue'

const { input, search } = useCatalogSearch()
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

async function loadServices(query: string, signal: AbortSignal) {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const filters: Record<string, string> = {}
    if (props.isAdmin) filters.status = 'all'
    if (query) filters.search = query
    const response = await fetchAllServices(filters, signal)
    if (signal.aborted) return
    services.value = response.map(mapApiService)
  } catch (error) {
    if (signal.aborted) return
    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить список услуг.'
  } finally {
    if (!signal.aborted) isLoading.value = false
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
    if (isEditing && search.value) {
      refreshServices.value++
    }
    if (!isEditing) {
      input.value = ''
      if (statusFilter.value !== response.status) statusFilter.value = 'all'
      const index = filteredServices.value.findIndex(service => service.id === response.id)
      if (index >= 0) currentPage.value = Math.floor(index / pageSize) + 1
    }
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

const mineOnly = ref(false)
const myServices = ref<Service[]>([])
const loadingMine = ref(false)
const assignmentError = ref(false)
const providedIds = computed(() => new Set(myServices.value.map(service => service.id)))
const statusOptions = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активна' },
  { value: 'inactive', label: 'Неактивна' },
] as const

type StatusFilter = (typeof statusOptions)[number]['value']
const statusFilter = ref<StatusFilter>('all')

const filteredServices = computed(() => {
  if (!props.isAdmin) return mineOnly.value ? myServices.value : services.value

  if (statusFilter.value !== 'all') {
    return services.value.filter(service => service.status === statusFilter.value)
  }

  return [...services.value].sort(
    (a, b) => Number(a.status === 'inactive') - Number(b.status === 'inactive'),
  )
})

const pageSize = 8
const currentPage = ref(1)
const totalPages = computed(() => Math.ceil(filteredServices.value.length / pageSize))
const visibleServices = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredServices.value.slice(start, start + pageSize)
})

watch([statusFilter, mineOnly], () => {
  currentPage.value = 1
}, { flush: 'sync' })

watch(totalPages, total => {
  currentPage.value = Math.max(1, Math.min(currentPage.value, total))
})

const retryMine = ref(0)

watch(
  [() => props.isMaster ? props.masterId : null, retryMine, search],
  async ([id, , query], previous, onCleanup) => {
    if (id !== previous[0]) mineOnly.value = false
    myServices.value = []
    assignmentError.value = false
    loadingMine.value = id !== null
    if (id === null) return

    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
      const filters: Record<string, string> = { master_id: String(id) }
      if (query) filters.search = query
      const result = await fetchAllServices(filters, controller.signal)
      if (!controller.signal.aborted) myServices.value = result.map(mapApiService)
    } catch {
      if (!controller.signal.aborted) assignmentError.value = true
    } finally {
      if (!controller.signal.aborted) loadingMine.value = false
    }
  },
  { immediate: true },
)

const refreshServices = ref(0)
watch([search, refreshServices], ([query], [previous], onCleanup) => {
  if (query !== previous) currentPage.value = 1
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  void loadServices(query, controller.signal)
}, { immediate: true })
</script>

<template>
  <div :class="{ 'catalog-heading': isAdmin }">
    <h1 class="page-title">Услуги салона</h1>
    <button v-if="isAdmin" type="button" class="site-button" @click="startCreate">
      Добавить услугу
    </button>
  </div>

  <div class="catalog-filter-panel" role="search" aria-label="Фильтры услуг">
    <label class="catalog-search">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="10.5" cy="10.5" r="7" />
        <path d="M16 16l5 5" />
      </svg>
      <input v-model="input" type="search" maxlength="255"
        aria-label="Название услуги" placeholder="Название услуги" />
    </label>

    <div v-if="isAdmin" class="catalog-filters" role="group" aria-label="Статус услуги">
      <button
        v-for="option in statusOptions"
        :key="option.value"
        type="button"
        class="site-button"
        :class="{ 'account-action': statusFilter === option.value }"
        :aria-pressed="statusFilter === option.value"
        @click="statusFilter = option.value"
      >
        {{ option.label }}
      </button>
    </div>

    <button
      v-if="isMaster && masterId !== null"
      type="button"
      class="mine-switch"
      role="switch"
      :aria-checked="mineOnly"
      @click="mineOnly = !mineOnly"
    >
      <span aria-hidden="true"></span>
      Мои услуги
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
    Не удалось загрузить ваши услуги.
    <button class="site-button" type="button" @click="retryMine++">Повторить</button>
  </p>

  <p v-if="mineOnly ? loadingMine : isLoading" role="status">
    Загрузка услуг...
  </p>

  <p v-else-if="!mineOnly && errorMessage" role="alert">
    {{ errorMessage }}
  </p>

  <div v-else-if="visibleServices.length" class="services-table">
    <ServiceRow
      v-for="service in visibleServices"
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
  <p v-else-if="search && (!mineOnly || !assignmentError)" class="services-empty" role="status">
    Услуги не найдены. Попробуйте изменить запрос.
  </p>

  <p v-else-if="isAdmin && statusFilter !== 'all'" class="services-empty" role="status">
    Услуг с таким статусом нет.
  </p>

  <p v-else-if="!mineOnly || !assignmentError" class="services-empty" role="status">
    {{ mineOnly ? 'Вам пока не назначены активные услуги.' : 'Пока нет доступных услуг.' }}
  </p>

  <CatalogPagination
    v-if="mineOnly ? !loadingMine : !isLoading && !errorMessage"
    v-model="currentPage"
    :total-pages="totalPages"
    label="Страницы услуг"
  />
</template>

<style scoped>
.mine-switch {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-height: 46px;
  padding: 9px 16px;
  border: 1px solid #cce3cf;
  border-radius: 12px;
  background: #f6fff6;
  color: #204e2e;
  font: 600 16px 'Manrope', sans-serif;
  cursor: pointer;
}
.mine-switch:hover { background: var(--pale-green); }
.mine-switch:focus-visible { outline: 3px solid #28643a; outline-offset: 3px; }
.mine-switch span {
  width: 44px;
  padding: 3px;
  border-radius: 16px;
  background: #78867c;
}
.mine-switch span::before {
  content: '';
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: white;
}
.mine-switch[aria-checked="true"] span { background: #28643a; }
.mine-switch[aria-checked="true"] span::before { transform: translateX(20px); }
@media (prefers-reduced-motion: no-preference) {
  .mine-switch span::before { transition: transform .18s ease; }
}
.services-empty {
  margin: 24px 0 0;
  padding: 24px;
  background: var(--pale-green);
  border-radius: 16px;
  text-align: center;
}
</style>
