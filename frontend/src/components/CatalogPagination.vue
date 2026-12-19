<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ totalPages: number; label: string }>()
const currentPage = defineModel<number>({ required: true })

const visiblePageNumbers = computed(() => {
  const total = props.totalPages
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
  if (page < 1 || page > props.totalPages) {
    return
  }

  currentPage.value = page
}

</script>

<template>
  <nav
    v-if="totalPages > 1"
    class="catalog-pagination"
    :aria-label="label"
  >
    <button
      :disabled="currentPage <= 1"
      aria-label="Предыдущая страница"
      type="button"
      @click="goToPage(currentPage - 1)"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <button
      v-if="visiblePageNumbers[0] > 1"
      type="button"
      class="pagination-edge"
      @click="goToPage(1)"
    >
      1
    </button>

    <span v-if="visiblePageNumbers[0] > 2" aria-hidden="true">…</span>

    <button
      v-for="page in visiblePageNumbers"
      :key="page"
      type="button"
      :aria-current="currentPage === page ? 'page' : undefined"
      @click="goToPage(page)"
    >
      {{ page }}
    </button>

    <span v-if="lastVisiblePage < totalPages - 1" aria-hidden="true">…</span>

    <button
      v-if="lastVisiblePage < totalPages"
      type="button"
      class="pagination-edge"
      @click="goToPage(totalPages)"
    >
      {{ totalPages }}
    </button>

    <button
      :disabled="currentPage >= totalPages"
      aria-label="Следующая страница"
      type="button"
      @click="goToPage(currentPage + 1)"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  </nav>
</template>
