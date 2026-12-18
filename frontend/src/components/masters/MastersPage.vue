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

const isEditModalOpen = ref(false)
const editingMasterId = ref<number | null>(null)
const editExperience = ref(0)
const editDescription = ref('')
const isSavingEdit = ref(false)
const editError = ref('')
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

function formatExperience(years: number): string {
  const lastDigit = years % 10
  const lastTwoDigits = years % 100

  let word = 'лет'

  if (lastDigit === 1 && lastTwoDigits !== 11) {
    word = 'год'
  } else if (
    [2, 3, 4].includes(lastDigit) &&
    !(lastTwoDigits >= 12 && lastTwoDigits <= 14)
  ) {
    word = 'года'
  }

  return `${years} ${word}`
}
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

    masters.value = loadedMasters.map((master) => ({
      id: master.id,
      name: `${master.first_name} ${master.last_name}`,
      experience: formatExperience(master.experience),
      experienceYears: master.experience,
      position: 'Мастер салона',
      specialization:
        master.description ?? 'Описание пока не добавлено.',
      description: master.description,
      avatar: master.photo_url ?? undefined,
      status: master.status,
    }))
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
  } catch (error) {
    actionError.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось изменить статус мастера.'
  } finally {
    processingMasterId.value = null
  }
}

function openEditMaster(masterId: number) {
  const master = masters.value.find(
    (item) => item.id === masterId,
  )

  if (
    !props.isAdmin ||
    !master ||
    processingMasterId.value !== null ||
    isSavingEdit.value
  ) {
    return
  }

  editingMasterId.value = masterId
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
  editingMasterId.value = null
  document.body.style.overflow = previousBodyOverflow
  previousBodyOverflow = ''
}

async function saveMasterEdit() {
  const masterId = editingMasterId.value

  if (masterId === null || isSavingEdit.value) {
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

    const master = masters.value.find(
      (item) => item.id === masterId,
    )

    if (master) {
      master.experienceYears = response.experience
      master.experience = formatExperience(response.experience)
      master.description = response.description
      master.specialization =
        response.description ?? 'Описание пока не добавлено.'
    }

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

    masters.value.push({
      id: response.id,
      name: `${response.first_name} ${response.last_name}`,
      experience: formatExperience(response.experience),
      experienceYears: response.experience,
      position: 'Мастер салона',
      specialization:
        response.description ?? 'Описание пока не добавлено.',
      description: response.description,
      avatar: response.photo_url ?? undefined,
      status: response.status,
    })

    sortMasters()
    const createdMasterIndex = masters.value.findIndex(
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
const pageSize = 5
const currentPage = ref(1)

const totalPages = computed(() =>
  Math.ceil(masters.value.length / pageSize),
)

const visibleMasters = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return masters.value.slice(start, start + pageSize)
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
  if (isEditModalOpen.value || isCreateModalOpen.value) {
    document.body.style.overflow = previousBodyOverflow
  }
})
</script>

<template>
  <main class="masters-main">
    <section class="masters-content">
      <h1>
  {{
    isAdmin
      ? 'Управление мастерами'
      : props.serviceId != null
        ? 'Выберите мастера'
        : 'Список мастеров'
  }}
</h1>

      <div v-if="isAdmin" class="masters-admin-toolbar">
  <button
  type="button"
  class="service-create"
  @click="openCreateMaster"
>
  Добавить мастера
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

      <p v-if="actionError" class="auth-error" role="alert">
        {{ actionError }}
      </p>

      <div
        v-if="!isLoading && !errorMessage && masters.length > 0"
        class="masters-list"
      >
        <MasterCard
  v-for="master in visibleMasters"
  :key="master.id"
  :master="master"
  :is-admin="isAdmin"
  :is-updating="processingMasterId === master.id"
  :is-editing="editingMasterId === master.id"
  :is-selecting="props.serviceId != null"
  @details="showMasterDetails"
  @change-status="changeMasterStatus"
          @edit="openEditMaster"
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
      v-if="isAdmin && isEditModalOpen"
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