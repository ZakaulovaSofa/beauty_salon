
<script setup lang="ts">
import type { Service } from '../../types'
import ServiceRow from './ServiceRow.vue'

const services: Service[] = [
  {
    id: 1,
    name: 'Женская стрижка',
    description: 'Стрижка любой сложности, укладка феном.',
    price: 2500,
    duration: 60,
  },
  {
    id: 2,
    name: 'Маникюр с покрытием',
    description: 'Аппаратный маникюр, покрытие гель-лаком.',
    price: 2000,
    duration: 90,
  },
  {
    id: 3,
    name: 'Педикюр',
    description: 'Обработка стоп, покрытие гель-лаком.',
    price: 2800,
    duration: 90,
  },
  {
    id: 4,
    name: 'Окрашивание волос',
    description: 'Однотонное окрашивание профессиональными красителями.',
    price: 5500,
    duration: 120,
  },
  {
    id: 5,
    name: 'Укладка волос',
    description: 'Вечерняя или повседневная укладка.',
    price: 1500,
    duration: 45,
  },
  {
    id: 6,
    name: 'Массаж лица',
    description: 'Расслабляющий массаж лица и шеи.',
    price: 3000,
    duration: 60,
  },
]
</script>

<template>
  <div class="services-table">
    <ServiceRow
      v-for="service in services"
      :key="service.id"
      :service="service"
    />
  </div>
</template>
