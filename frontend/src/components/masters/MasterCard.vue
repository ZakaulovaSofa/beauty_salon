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
  <article class="master-card">
    <img
      v-if="master.avatar"
      :src="master.avatar"
      :alt="`Аватар мастера ${master.name}`"
      class="master-avatar"
    />

    <div
      v-else
      class="master-avatar master-avatar-empty"
      aria-hidden="true"
    ></div>

    <p class="master-name">
      {{ master.name }}
    </p>

    <span
      v-if="isAdmin"
      class="master-status"
      :class="`master-status-${master.status}`"
    >
      {{ master.status === 'inactive' ? 'Неактивен' : 'Активен' }}
    </span>

    <div class="master-experience">
      <span>Стаж</span>
      <span class="master-experience-placeholder">
        {{ master.experience }}
      </span>
    </div>

    <p class="master-position">
      {{ master.position }}
    </p>

    <p class="master-specialization">
      Специализация: {{ master.specialization }}
    </p>

    <button
      class="master-details"
      type="button"
      @click="emit('details', master.id)"
    >
      {{ isSelecting ? 'Выбрать мастера →' : 'Подробнее →' }}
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
  </article>
</template>
