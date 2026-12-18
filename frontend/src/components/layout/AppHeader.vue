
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

const roleNavigation = {
  client: { title: 'Мои записи', page: 'appointments' },
  master: { title: 'Моё расписание', page: 'schedule' },
  admin: { title: 'Записи', page: 'appointments' },
}

const authorizedNavigation = computed(() => [
  ...navigation,
  roleNavigation[props.userRole],
])
</script>

<template>
  <header class="header">
    <a class="logo" href="#home" @click.prevent="emit('navigate', 'home')">
      Look & Lock
    </a>

    <nav class="navigation" aria-label="Основная навигация">
      <button
        class="site-button"
        v-for="item in props.isAuthenticated ? authorizedNavigation : navigation"
        :key="item.page"
        type="button"
        @click="emit('navigate', item.page)"
      >
        {{ item.title }}
      </button>
    </nav>

    <div class="header-account">
      <template v-if="props.isAuthenticated">
        <button
          v-if="props.userRole === 'master'"
          type="button"
          class="site-button account-name"
          title="Открыть мой профиль"
          :aria-label="`${props.userName} — открыть мой профиль`"
          @click="emit('navigate', 'my-profile')"
        >
          {{ props.userName }}
        </button>
        <span v-else class="account-name">{{ props.userName }}</span>
        <button type="button" class="site-button account-action" @click="emit('logout')">
          Выйти
        </button>
      </template>
      <template v-else>
        <button class="site-button" type="button" @click="emit('navigate', 'login')">Войти</button>
        <button type="button" class="site-button account-action" @click="emit('navigate', 'register')">
          Зарегистрироваться
        </button>
      </template>
    </div>
  </header>
</template>
