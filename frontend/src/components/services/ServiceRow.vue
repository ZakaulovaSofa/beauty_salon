<script setup lang="ts">
import type { Service } from '../../types'

defineProps<{
  service: Service
  isAdmin: boolean
}>()

const emit = defineEmits<{
  edit: [service: Service]
  changeStatus: [service: Service]
  book: [service: Service]
}>()
</script>

<template>
  <div class="service-row">
    <strong class="service-name">{{ service.name }}</strong>

    <p class="service-description">
      {{ service.description }}
    </p>

    <span class="service-price">{{ service.price }} ₽</span>

    <span class="service-duration">{{ service.duration }} мин</span>

    <span v-if="isAdmin" class="service-status">
      {{ service.status === 'inactive' ? 'Неактивна' : 'Активна' }}
    </span>

    <div v-if="isAdmin" class="service-admin-actions">
      <button
        class="service-edit"
        type="button"
        @click="emit('edit', service)"
      >
        Изменить
      </button>

      <button
        class="service-toggle-status"
        type="button"
        @click="emit('changeStatus', service)"
      >
        {{ service.status === 'inactive' ? 'Активировать' : 'Деактивировать' }}
      </button>
    </div>

    <button
      v-if="!isAdmin && service.status !== 'inactive'"
      class="service-booking"
      type="button"
      @click="emit('book', service)"
    >
      Записаться
    </button>
  </div>
</template>
