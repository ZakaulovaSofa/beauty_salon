<script setup lang="ts">
const emit = defineEmits<{
  navigate: [page: string]
}>()
</script>

<template>
  <main id="home" class="main">
    <section class="welcome">
      <h1>
        Добро пожаловать в салон красоты
        <span class="script-name">Look & Lock</span>
      </h1>

      <p class="subtitle">
        Красота, уют и профессиональный уход.
        Запишитесь онлайн за пару минут.
      </p>

      <div class="advantages">
        <p>Опытные мастера – специалисты с многолетним стажем.</p>
        <p>Удобная онлайн-запись – выберите услугу, мастера и свободное время.</p>
        <p>Прозрачные цены – стоимость и длительность указаны в карточке услуги.</p>
        <p>Без пересечений – система автоматически подберёт только свободные интервалы.</p>
      </div>

      <div class="booking">
        <button
          type="button"
          class="booking-button"
          @click="emit('navigate', 'services')"
        >
          Записаться онлайн
        </button>
      </div>
    </section>
  </main>
</template>