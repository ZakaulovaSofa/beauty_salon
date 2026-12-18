<script setup lang="ts">
import type { Master } from '../../types'

withDefaults(
  defineProps<{
    master: Master
    isAdmin: boolean
    isUpdating: boolean
    isSelecting?: boolean
  }>(),
  {
    isSelecting: false,
  },
)

const emit = defineEmits<{
  details: [masterId: number]
  changeStatus: [masterId: number]
}>()
</script>

<template>
  <article class="catalog-card master-card">
    <img
      :src="master.avatar || '/masters/placeholder.webp'"
      :alt="master.avatar ? `Аватар мастера ${master.name}` : ''"
      class="master-avatar"
    />

    <div class="master-summary">
      <div class="master-heading">
        <h2>{{ master.name }}</h2>
        <span
          v-if="isAdmin"
          class="catalog-status"
          :class="`catalog-status-${master.status}`"
        >
          {{ master.status === 'inactive' ? 'Неактивен' : 'Активен' }}
        </span>
      </div>
      <p>{{ master.specialization }}</p>
      <p class="master-experience">Стаж: {{ master.experience }}</p>
    </div>

    <div class="catalog-actions master-actions">
      <button
        class="site-button"
        type="button"
        @click="emit('details', master.id)"
      >
        {{ isSelecting ? 'Выбрать мастера' : 'Подробнее' }}
      </button>

      <button
        v-if="isAdmin"
        class="site-button catalog-status-toggle"
        type="button"
        :disabled="isUpdating"
        @click="emit('changeStatus', master.id)"
      >
        {{
          isUpdating
            ? 'Обработка...'
            : master.status === 'inactive'
              ? 'Активировать'
              : 'Деактивировать'
        }}
      </button>
    </div>
  </article>
</template>
