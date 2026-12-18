<script setup lang="ts">
import type { Master } from '../../types'

withDefaults(
  defineProps<{
    master: Master
    isAdmin: boolean
    isUpdating: boolean
    isEditing: boolean
    isSelecting?: boolean
  }>(),
  {
    isSelecting: false,
  },
)

const emit = defineEmits<{
  details: [masterId: number]
  changeStatus: [masterId: number]
  edit: [masterId: number]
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
          class="master-status"
          :class="`master-status-${master.status}`"
        >
          {{ master.status === 'inactive' ? 'Неактивен' : 'Активен' }}
        </span>
      </div>
      <p>{{ master.specialization }}</p>
      <p class="master-experience">Стаж: {{ master.experience }}</p>
    </div>

    <div class="master-actions">
      <button
        class="site-button"
        type="button"
        @click="emit('details', master.id)"
      >
        {{ isSelecting ? 'Выбрать мастера' : 'Подробнее' }}
      </button>

      <button
        v-if="isAdmin"
        class="master-edit-button"
        type="button"
        :disabled="isUpdating || isEditing"
        @click="emit('edit', master.id)"
      >
        Изменить профиль
      </button>

      <button
        v-if="isAdmin"
        class="master-status-toggle"
        type="button"
        :disabled="isUpdating || isEditing"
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
