
<script setup lang="ts">
import { ref } from 'vue'

const firstName = ref('')
const lastName = ref('')
const login = ref('')
const password = ref('')
const message = ref('')

const emit = defineEmits<{
  navigate: [page: string]
}>()

function registerUser() {
  message.value = 'Регистрация пока не подключена к серверу'
}
</script>

<template>
  <main class="auth-main">
    <div class="auth-card register-card">
      <h1>Регистрация</h1>

      <form @submit.prevent="registerUser">
        <div class="register-field">
          <label for="firstName">
            Имя<span>*</span>
          </label>

          <input
            id="firstName"
            v-model="firstName"
            type="text"
            required
          />
        </div>

        <div class="register-field">
          <label for="lastName">
            Фамилия<span>*</span>
          </label>

          <input
            id="lastName"
            v-model="lastName"
            type="text"
            required
          />
        </div>

        <div class="register-field">
          <label for="registerLogin">
            Логин<span>*</span>
          </label>

          <input
            id="registerLogin"
            v-model="login"
            type="text"
            required
          />
        </div>

        <div class="register-field">
          <label for="registerPassword">
            Пароль<span>*</span>
          </label>

          <input
            id="registerPassword"
            v-model="password"
            type="password"
            required
          />
        </div>

        <p v-if="message" class="auth-error">
          {{ message }}
        </p>

        <button class="register-submit" type="submit">
          Зарегистрироваться
        </button>
      </form>
    </div>

    <p class="auth-register">
      Уже есть аккаунт?
      <a href="#login" @click.prevent="emit('navigate', 'login')">
        Войти
      </a>
    </p>
  </main>
</template>
