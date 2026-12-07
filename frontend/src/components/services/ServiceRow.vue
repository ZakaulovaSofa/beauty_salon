
<script setup lang="ts">
import type { Service } from '../../types'

defineProps<{
  service: Service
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

    <button class="service-booking" type="button">
      Записаться
    </button>
  </div>
</template>
