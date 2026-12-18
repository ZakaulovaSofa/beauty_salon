<script setup lang="ts">
import type { Service } from '../../types'

defineProps<{
  service: Service
  isAdmin: boolean
  isMaster: boolean
  provided: boolean
}>()

const emit = defineEmits<{
  edit: [service: Service]
  changeStatus: [service: Service]
  book: [service: Service]
}>()
</script>

<template>
  <div class="catalog-card service-row">
    <strong class="service-name">{{ service.name }}</strong>

    <p class="service-description">
      {{ service.description }}
    </p>

    <div class="service-meta">
      <span class="service-price">{{ service.price }} ₽</span>
      <span class="service-duration">{{ service.duration }} мин</span>
    </div>

    <slot v-if="isAdmin" name="admin">
      <span
        class="catalog-status"
        :class="service.status === 'inactive' ? 'catalog-status-inactive' : 'catalog-status-active'"
      >
        {{ service.status === 'inactive' ? 'Неактивна' : 'Активна' }}
      </span>

      <div class="catalog-actions service-admin-actions">
        <button
          class="site-button"
          type="button"
          @click="emit('edit', service)"
        >
          Изменить
        </button>

        <button
          class="site-button catalog-status-toggle"
          type="button"
          @click="emit('changeStatus', service)"
        >
          {{ service.status === 'inactive' ? 'Активировать' : 'Деактивировать' }}
        </button>
      </div>
    </slot>

    <span v-if="isMaster && provided && service.status === 'active'" class="provided-service">
      Вы оказываете эту услугу!
    </span>

    <button
      v-if="!isMaster && !isAdmin && service.status !== 'inactive'"
      class="site-button service-booking"
      type="button"
      @click="emit('book', service)"
    >
      Записаться
    </button>
  </div>
</template>

<style scoped>
.provided-service {
  margin-top: auto;
  color: #286128;
  font-size: 14px;
  font-weight: 700;
}
</style>
