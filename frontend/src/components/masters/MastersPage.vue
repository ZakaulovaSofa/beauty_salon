<script setup lang="ts">
import {
  ref,
  computed,
  onMounted,
  onBeforeUnmount,
} from 'vue'

import type { Master, ApiMaster, ApiUser } from '../../types'
import { apiRequest, ApiError } from '../../api/http'

import ClientPicker from './ClientPicker.vue'
import { mapMaster } from './mapMaster'
import MasterCard from './MasterCard.vue'
const props = defineProps<{
  isAdmin: boolean
  serviceId?: number | null
}>()

const emit = defineEmits<{
  openMaster: [master: Master]
  selectMaster: [master: Master]
}>()

const masters = ref<Master[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')

const processingMasterId = ref<number | null>(null)

let loadVersion = 0
const roleChanged = ref(false)
const clients = ref<ApiUser[]>([])
const isCreateModalOpen = ref(false)
const isLoadingClients = ref(false)
const isCreatingMaster = ref(false)

const newMasterUserId = ref<number | null>(null)
const newMasterExperience = ref(0)
const newMasterDescription = ref('')
const createError = ref('')
let previousBodyOverflow = ''

function sortMasters() {
  masters.value.sort((a, b) => {
    if (props.isAdmin) {
      const statusDifference =
        Number(b.status === 'active') -
        Number(a.status === 'active')

      if (statusDifference !== 0) {
        return statusDifference
      }
    }

    return a.id - b.id
  })
}
async function loadMasters() {
  isLoading.value = true
  errorMessage.value = ''

  try {
    const loadedMasters: ApiMaster[] = []
    const batchSize = 100
    let offset = 0

    while (true) {
      const endpoint =
        props.serviceId != null
          ? `/masters?service_id=${props.serviceId}&limit=${batchSize}&offset=${offset}`
          : props.isAdmin
            ? `/masters?status=all&limit=${batchSize}&offset=${offset}`
            : `/masters?limit=${batchSize}&offset=${offset}`
      const batch = await apiRequest<ApiMaster[]>(endpoint)

      loadedMasters.push(...batch)

      if (batch.length < batchSize) {
        break
      }

      offset += batchSize
    }

    masters.value = loadedMasters.map(mapMaster)
    sortMasters()
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить список мастеров.'
  } finally {
    isLoading.value = false
  }
}

async function changeMasterStatus(masterId: number) {
  const master = masters.value.find(
    (item) => item.id === masterId,
  )

  if (!master || processingMasterId.value !== null) {
    return
  }

  const nextStatus =
    master.status === 'inactive' ? 'active' : 'inactive'

  if (
    nextStatus === 'inactive' &&
    !window.confirm(
      'Деактивация уберёт мастера из публичного каталога и закроет возможность новых записей. Продолжить?',
    )
  ) {
    return
  }

  processingMasterId.value = masterId
  actionError.value = ''

  try {
    const response = await apiRequest<ApiMaster>(
      `/masters/${masterId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
        }),
      },
    )

    master.status = response.status
    sortMasters()
    currentPage.value = Math.max(1, Math.min(currentPage.value, totalPages.value))
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось изменить статус мастера.'
  } finally {
    processingMasterId.value = null
  }
}

async function openCreateMaster() {
  if (!props.isAdmin || isCreateModalOpen.value) {
    return
  }

  createError.value = ''
  const version = ++loadVersion
  roleChanged.value = false
  clients.value = []
  newMasterUserId.value = null
  newMasterExperience.value = 0
  newMasterDescription.value = ''

  previousBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  isCreateModalOpen.value = true
  isLoadingClients.value = true

  try {
    const users: ApiUser[] = []
    const batchSize = 100
    let offset = 0

    while (true) {
      const batch = await apiRequest<ApiUser[]>(
        `/users?role=client&limit=${batchSize}&offset=${offset}`,
      )

      if (version !== loadVersion) return
      users.push(...batch)

      if (batch.length < batchSize) {
        break
      }

      offset += batchSize
    }

    clients.value = users

    if (!users.length) createError.value = 'Нет клиентов для создания профиля мастера.'
  } catch (error) {
    if (version !== loadVersion) return
    createError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось загрузить список пользователей.'
  } finally {
    if (version === loadVersion) isLoadingClients.value = false
  }
}

function closeCreateMaster(force = false) {
  if (isCreatingMaster.value && !force) {
    return
  }

  ++loadVersion
  isCreateModalOpen.value = false
  document.body.style.overflow = previousBodyOverflow
  previousBodyOverflow = ''
}

async function saveNewMaster() {
  if (
    !props.isAdmin ||
    newMasterUserId.value === null ||
    !clients.value.some(user => user.id === newMasterUserId.value) ||
    isCreatingMaster.value
  ) {
    return
  }

  if (
    !Number.isInteger(newMasterExperience.value) ||
    newMasterExperience.value < 0 ||
    newMasterExperience.value > 2147483647
  ) {
    createError.value =
      'Стаж должен быть целым неотрицательным числом.'
    return
  }

  isCreatingMaster.value = true
  createError.value = ''

  try {
    if (!roleChanged.value) {
      await apiRequest<ApiUser>(`/users/${newMasterUserId.value}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'master' }),
      })
      roleChanged.value = true
    }

    const response = await apiRequest<ApiMaster>('/masters', {
      method: 'POST',
      body: JSON.stringify({
        user_id: newMasterUserId.value,
        experience: newMasterExperience.value,
        description: newMasterDescription.value.trim() || null,
      }),
    })

    masters.value.push(mapMaster(response))

    sortMasters()
    if (statusFilter.value !== response.status) statusFilter.value = 'all'
    const createdMasterIndex = filteredMasters.value.findIndex(
      (master) => master.id === response.id,
    )
    currentPage.value = Math.floor(createdMasterIndex / pageSize) + 1
    closeCreateMaster(true)
  } catch (error) {
    const reason = error instanceof ApiError ? error.message : 'Ошибка запроса.'
    createError.value = roleChanged.value
      ? `Роль уже изменена. Создание профиля не подтверждено. ${reason} Повторите отправку без повторной смены роли.`
      : `Не удалось подтвердить смену роли. ${reason}`
  } finally {
    isCreatingMaster.value = false
  }
}
const pageSize = 6
const statusOptions = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активен' },
  { value: 'inactive', label: 'Неактивен' },
] as const

type StatusFilter = (typeof statusOptions)[number]['value']
const statusFilter = ref<StatusFilter>('all')
const filteredMasters = computed(() =>
  !props.isAdmin || statusFilter.value === 'all'
    ? masters.value
    : masters.value.filter((master) => master.status === statusFilter.value),
)

function filterByStatus(status: StatusFilter) {
  statusFilter.value = status
  currentPage.value = 1
}

const currentPage = ref(1)

const totalPages = computed(() =>
  Math.ceil(filteredMasters.value.length / pageSize),
)

const visibleMasters = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredMasters.value.slice(start, start + pageSize)
})

const visiblePageNumbers = computed(() => {
  const total = totalPages.value
  const current = currentPage.value

  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  if (current <= 3) {
    return [1, 2, 3]
  }

  if (current >= total - 2) {
    return [total - 2, total - 1, total]
  }

  return [current - 1, current, current + 1]
})

const lastVisiblePage = computed(() =>
  visiblePageNumbers.value[
    visiblePageNumbers.value.length - 1
  ] ?? 0,
)

function goToPage(page: number) {
  if (page < 1 || page > totalPages.value) {
    return
  }

  currentPage.value = page
}

function nextPage() {
  goToPage(currentPage.value + 1)
}

function showMasterDetails(masterId: number) {
  const master = masters.value.find(
    (item) => item.id === masterId,
  )

  if (!master) {
    return
  }

  if (props.serviceId != null) {
    emit('selectMaster', master)
  } else {
    emit('openMaster', master)
  }
}

onMounted(loadMasters)

onBeforeUnmount(() => {
  ++loadVersion
  if (isCreateModalOpen.value) {
    document.body.style.overflow = previousBodyOverflow
  }
})
</script>

<template>
  <main class="masters-main">
    <section class="masters-content">
      <div class="catalog-heading">
        <h1 class="page-title">
          {{
            isAdmin
              ? 'Управление мастерами'
              : props.serviceId != null
                ? 'Выберите мастера'
                : 'Список мастеров'
          }}
        </h1>
        <button
          v-if="isAdmin"
          type="button"
          class="site-button"
          @click="openCreateMaster"
        >
          Добавить мастера
        </button>
      </div>

      <div v-if="isAdmin" class="catalog-filters" role="group" aria-label="Статус мастера">
        <button
          v-for="option in statusOptions"
          :key="option.value"
          type="button"
          class="site-button"
          :class="{ 'account-action': statusFilter === option.value }"
          :aria-pressed="statusFilter === option.value"
          @click="filterByStatus(option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <p v-if="isLoading" role="status">
        Загрузка мастеров...
      </p>

      <p v-else-if="errorMessage" class="auth-error" role="alert">
        {{ errorMessage }}
      </p>

      <p v-else-if="masters.length === 0">
        {{
          props.serviceId != null
            ? 'Для этой услуги пока нет доступных мастеров.'
            : 'Пока нет доступных мастеров.'
        }}
      </p>

      <p v-else-if="filteredMasters.length === 0" role="status">
        Мастеров с таким статусом нет.
      </p>

      <p v-if="actionError" class="auth-error" role="alert">
        {{ actionError }}
      </p>

      <div
        v-if="!isLoading && !errorMessage && filteredMasters.length > 0"
        class="masters-list"
      >
        <MasterCard
  v-for="master in visibleMasters"
  :key="master.id"
  :master="master"
  :is-admin="isAdmin"
  :is-updating="processingMasterId === master.id"
  :is-selecting="props.serviceId != null"
  @details="showMasterDetails"
  @change-status="changeMasterStatus"
        />
      </div>

      <nav
        v-if="!isLoading && totalPages > 1"
        class="masters-pagination"
        aria-label="Страницы мастеров"
      >
        <button
          v-if="currentPage > 1"
          type="button"
          @click="goToPage(currentPage - 1)"
        >
          Предыдущая
        </button>

        <button
          v-if="visiblePageNumbers[0] > 1"
          type="button"
          @click="goToPage(1)"
        >
          1
        </button>

        <span v-if="visiblePageNumbers[0] > 2">...</span>

        <button
          v-for="page in visiblePageNumbers"
          :key="page"
          type="button"
          :class="{ 'pagination-current': currentPage === page }"
          :aria-current="currentPage === page ? 'page' : undefined"
          @click="goToPage(page)"
        >
          {{ page }}
        </button>

        <span v-if="lastVisiblePage < totalPages - 1">...</span>

        <button
          v-if="lastVisiblePage < totalPages"
          type="button"
          @click="goToPage(totalPages)"
        >
          {{ totalPages }}
        </button>

        <button
          v-if="currentPage < totalPages"
          class="pagination-next"
          type="button"
          @click="nextPage"
        >
          Следующая
        </button>
      </nav>
    </section>

    <div
  v-if="isAdmin && isCreateModalOpen"
  class="master-edit-overlay"
  @click.self="closeCreateMaster()"
>
  <form
    class="service-form master-edit-form"
    @submit.prevent="saveNewMaster"
  >
    <h2>Создание профиля мастера</h2>

    <p v-if="isLoadingClients" role="status">
      Загрузка учётных записей...
    </p>

    <template v-else>
      <ClientPicker
        v-model="newMasterUserId"
        :clients="clients"
        :disabled="isCreatingMaster || roleChanged"
      />

      <label>
        Стаж (полных лет)

        <input
          v-model.number="newMasterExperience"
          :disabled="isCreatingMaster"
          max="2147483647"
          type="number"
          min="0"
          step="1"
          required
        />
      </label>

      <label>
        Описание / специализация

        <textarea :disabled="isCreatingMaster" v-model="newMasterDescription" />
      </label>
    </template>

    <p v-if="createError" class="auth-error" role="alert">
      {{ createError }}
    </p>

    <div class="service-form-actions">
      <button
        type="submit"
        :disabled="
          isLoadingClients ||
          isCreatingMaster ||
          newMasterUserId === null
        "
      >
        {{ isCreatingMaster ? 'Создание...' : roleChanged ? 'Повторить создание' : 'Создать профиль' }}
      </button>

      <button
        type="button"
        :disabled="isCreatingMaster"
        @click="closeCreateMaster()"
      >
        Отмена
      </button>
    </div>
  </form>
</div>
  </main>
</template>