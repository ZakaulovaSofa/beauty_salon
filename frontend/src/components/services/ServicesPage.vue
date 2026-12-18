<script setup lang="ts">
import type { Service } from '../../types'
import ServicesTable from './ServicesTable.vue'

defineProps<{
  isAdmin: boolean
}>()

const emit = defineEmits<{
  book: [service: Service]
}>()
</script>

<template>
  <main class="services-main">
    <section class="services-content">
      <h1>Услуги салона</h1>

      <ServicesTable
        :is-admin="isAdmin"
        @book="emit('book', $event)"
      />
    </section>
  </main>
</template>
