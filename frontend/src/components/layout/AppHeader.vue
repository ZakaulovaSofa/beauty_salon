
<script setup lang="ts">
import { computed } from 'vue'
import type { UserRole } from '../../types'

const props = defineProps<{
  isAuthenticated: boolean
  userName: string
  userRole: UserRole
}>()

const emit = defineEmits<{
  navigate: [page: string]
  logout: []
}>()

const navigation = [
  { title: 'Главная', page: 'home' },
  { title: 'Мастера', page: 'masters' },
  { title: 'Услуги', page: 'services' },
]

const authorizedNavigation = computed(() => {
  // Администратор видит обычную навигацию
  if (props.userRole === 'admin') {
  return [
    { title: 'Главная', page: 'home' },
    { title: 'Мастера', page: 'masters' },
    { title: 'Все записи', page: 'appointments' },
    { title: 'Услуги', page: 'services' },
  ]
}

  // Навигация мастера
  if (props.userRole === 'master') {
    return [
      { title: 'Главная', page: 'home' },
      { title: 'Мастера', page: 'masters' },
      { title: 'Мой профиль', page: 'my-profile' },
      { title: 'Моё расписание', page: 'schedule' },
      { title: 'Услуги', page: 'services' },
    ]
  }

  // Навигация клиента
  return [
    { title: 'Главная', page: 'home' },
    { title: 'Мастера', page: 'masters' },
    { title: 'Мои записи', page: 'appointments' },
    { title: 'Услуги', page: 'services' },
  ]
})
</script>

<template>
  <!-- Обычная шапка для посетителей -->
  <header v-if="!props.isAuthenticated" class="header">
    <div class="header-main">
      <a
        class="logo"
        href="#home"
        @click.prevent="emit('navigate', 'home')"
      >
        Look & Lock
      </a>

      <nav class="navigation">
        <a
          v-for="item in navigation"
          :key="item.page"
          href="#"
          @click.prevent="emit('navigate', item.page)"
        >
          {{ item.title }}
        </a>
      </nav>
    </div>

    <div class="header-auth">
      <a href="#login" @click.prevent="emit('navigate', 'login')">
        Войти
      </a>

      <a
        href="#register"
        @click.prevent="emit('navigate', 'register')"
      >
        Зарегистрироваться
      </a>
    </div>
  </header>

  <!-- Шапка авторизованного пользователя -->
  <header v-else class="header header-authorized">
    <div class="authorized-header-main">
      <a
        class="logo"
        href="#home"
        @click.prevent="emit('navigate', 'home')"
      >
        Look & Lock
      </a>

      <nav class="authorized-navigation">
        <a
          v-for="item in authorizedNavigation"
          :key="item.page"
          href="#"
          @click.prevent="emit('navigate', item.page)"
        >
          {{ item.title }}
        </a>
      </nav>
    </div>

    <div class="authorized-user">
      <button
        class="authorized-logout"
        type="button"
        @click="emit('logout')"
      >
        Выйти
      </button>

      <span class="authorized-user-name">
        {{ props.userName }}
      </span>
    </div>
  </header>
</template>
