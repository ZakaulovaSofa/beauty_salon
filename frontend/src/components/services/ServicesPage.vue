<script setup lang="ts">
import ServicesTable from './ServicesTable.vue'

defineProps<{
  isAdmin: boolean
}>()
</script>

<template>
  <main class="services-main">
    <section class="services-content">
      <h1>Услуги салона</h1>

      <ServicesTable :is-admin="isAdmin" />
    </section>
  </main>
</template>