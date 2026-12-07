
<script setup lang="ts">
import { ref, computed } from 'vue'
import type { Master } from '../../types'
import MasterCard from './MasterCard.vue'

const masters: Master[] = [
  {
    id: 1,
    name: 'Анна',
    experience: '',
    position: 'Парикмахер-стилист',
    specialization: 'женские и мужские стрижки, укладки.',
    avatar: '/masters/anna.png',
  },
  {
    id: 2,
    name: 'Елена',
    experience: '',
    position: 'Мастер маникюра',
    specialization: 'аппаратный маникюр, покрытие гель-лаком, дизайн.',
    avatar: '/masters/elena.png',
  },
  {
    id: 3,
    name: 'Дмитрий',
    experience: '',
    position: 'Колорист',
    specialization: 'сложное окрашивание, блонд, тонирование.',
    avatar: '/masters/dmitry.png',
  },
  {
    id: 4,
    name: 'Ольга',
    experience: '',
    position: 'Косметолог',
    specialization: 'массаж лица, уходовые процедуры.',
    avatar: '/masters/olga.png',
  },

  {
    id: 5,
    name: 'Мария',
    experience: '',
    position: 'Мастер-бровист',
    specialization: 'коррекция бровей, окрашивание, ламинирование.',
    avatar: '',
  },
  {
    id: 6,
    name: 'Ирина',
    experience: '',
    position: 'Визажист',
    specialization: 'дневной и вечерний макияж, свадебные образы.',
    avatar: '',
  },
]

// Количество мастеров на одной странице
const pageSize = 5

// Текущая страница
const currentPage = ref(1)

// Общее количество страниц
const totalPages = computed(() =>
  Math.ceil(masters.length / pageSize)
)

// Мастера, которых нужно показать на текущей странице
const visibleMasters = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  const end = start + pageSize

  return masters.slice(start, end)
})

// Номера страниц для отображения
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

const lastVisiblePage = computed(() => {
  return visiblePageNumbers.value[
    visiblePageNumbers.value.length - 1
  ] ?? 0
})

// Переход на выбранную страницу
function goToPage(page: number) {
  if (page < 1 || page > totalPages.value) {
    return
  }

  currentPage.value = page
  selectedMaster.value = null
}

// Переход на следующую страницу
function nextPage() {
  goToPage(currentPage.value + 1)
}

// Открытие информации о мастере
const emit = defineEmits<{
  openMaster: [master: Master]
}>()

function showMasterDetails(masterId: number) {
  const master = masters.find(item => item.id === masterId)

  if (master) {
    emit('openMaster', master)
  }
}
</script>

<template>
  <main class="masters-main">
    <section class="masters-content">
      <h1>Список мастеров</h1>

      <div class="masters-list">
        <MasterCard
          v-for="master in visibleMasters"
          :key="master.id"
          :master="master"
          @details="showMasterDetails"
        />
      </div>

      <p
        v-if="selectedMaster"
        class="master-selection-message"
        role="status"
      >
        Вы выбрали мастера {{ selectedMaster.name }}.
        Подробная информация о мастере будет добавлена позже.
      </p>

      <nav
        v-if="totalPages > 1"
        class="masters-pagination"
        aria-label="Страницы мастеров"
      >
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
  </main>
</template>
