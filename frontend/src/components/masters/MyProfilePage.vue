<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiRequest, ApiError } from '../../api/http'
import type { ApiMaster, Master } from '../../types'
import MasterDetailsPage from './MasterDetailsPage.vue'
import { mapMaster } from './mapMaster'

const props = defineProps<{ masterId: number | null }>()
const master = ref<Master | null>(null)
const error = ref('')

async function loadProfile() {
  error.value = ''
  if (props.masterId === null) {
    error.value = 'Профиль мастера не найден.'
    return
  }

  try {
    const profile = await apiRequest<ApiMaster>(`/masters/${props.masterId}`)
    master.value = mapMaster(profile)
  } catch (reason) {
    error.value = reason instanceof ApiError && reason.status === 404
      ? 'Профиль мастера недоступен. Обратитесь к администратору.'
      : 'Не удалось загрузить профиль.'
  }
}

onMounted(loadProfile)
</script>

<template>
  <MasterDetailsPage v-if="master" :master="master" :is-admin="false" :is-master="true" />
  <main v-else class="master-details-main">
    <section class="master-details-content">
      <h1>Мой профиль</h1>
      <template v-if="error">
        <p role="alert">{{ error }}</p>
        <button type="button" class="booking-button" @click="loadProfile">Повторить</button>
      </template>
      <p v-else role="status">Загрузка профиля…</p>
    </section>
  </main>
</template>
