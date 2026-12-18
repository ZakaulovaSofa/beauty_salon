<script setup lang="ts">
import type { Service } from '../../types'
import ServicesTable from './ServicesTable.vue'

defineProps<{
  isAdmin: boolean
  isMaster: boolean
  masterId: number | null
}>()

const emit = defineEmits<{
  book: [service: Service]
}>()
</script>

<template>
  <main class="services-main">
    <section class="services-content">
      <h1 class="page-title">Услуги салона</h1>

      <ServicesTable
        :is-admin="isAdmin"
        :is-master="isMaster"
        :master-id="masterId"
        @book="emit('book', $event)"
      />
    </section>
  </main>
</template>
