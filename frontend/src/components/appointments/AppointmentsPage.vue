
<script setup lang="ts">
import type { Appointment } from '../../types'

const emit = defineEmits<{
  navigate: [page: string]
}>()

// Позже здесь будут записи, полученные с сервера
const appointments: Appointment[] = []
</script>

<template>
  <main class="appointments-main">
    <section class="appointments-content">
      <h1>Мои записи</h1>

      <p class="appointments-subtitle">
        Здесь вы можете посмотреть информацию о своих записях в салон.
      </p>

      <div v-if="appointments.length > 0" class="appointments-list">
        <article
          v-for="appointment in appointments"
          :key="appointment.id"
          class="appointment-card"
        >
          <div class="appointment-info">
            <strong>{{ appointment.serviceName }}</strong>
            <span>Мастер: {{ appointment.masterName }}</span>
            <span>{{ appointment.date }} в {{ appointment.time }}</span>
          </div>

          <div class="appointment-details">
            <strong>{{ appointment.price }} ₽</strong>

            <span
              class="appointment-status"
              :class="`status-${appointment.status}`"
            >
              {{
                appointment.status === 'upcoming'
                  ? 'Предстоит'
                  : appointment.status === 'completed'
                    ? 'Завершена'
                    : 'Отменена'
              }}
            </span>
          </div>
        </article>
      </div>

      <div v-else class="appointments-empty">
        <h2>У вас пока нет записей</h2>

        <p>
          Выберите услугу и запишитесь к одному из наших мастеров.
        </p>

        <button
          type="button"
          @click="emit('navigate', 'services')"
        >
          Перейти к услугам
        </button>
      </div>
    </section>
  </main>
</template>
