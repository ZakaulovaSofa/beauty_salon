
<script setup lang="ts">
import { ref } from 'vue'

import {
  apiRequest,
  setAccessToken,
  clearAccessToken,
  ApiError,
} from '../../api/http'

import type {
  ApiLoginResponse,
  ApiMeResponse,
} from '../../types'

const firstName = ref('')
const lastName = ref('')
const login = ref('')
const password = ref('')
const message = ref('')
const isSubmitting = ref(false)

const emit = defineEmits<{
  navigate: [page: string]
  login: [user: ApiMeResponse]
}>()

async function registerUser() {
  if (isSubmitting.value) return

  if (Array.from(password.value).length < 8) {
    message.value = 'Пароль должен содержать не менее 8 символов'
    return
  }

  message.value = ''
  isSubmitting.value = true

  let tokenReceived = false

  try {
    const response = await apiRequest<ApiLoginResponse>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({
          first_name: firstName.value.trim(),
          last_name: lastName.value.trim(),
          login: login.value.trim(),
          password: password.value,
        }),
      },
    )

    setAccessToken(response.access_token)
    tokenReceived = true

    const user = await apiRequest<ApiMeResponse>('/auth/me')

    emit('login', user)
  } catch (error) {
    if (tokenReceived) {
      clearAccessToken()
    }

    message.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось выполнить регистрацию. Попробуйте ещё раз.'
  } finally {
    isSubmitting.value = false
  }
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
            aria-required="true"
          />
        </div>

        <p v-if="message" class="auth-error">
          {{ message }}
        </p>

        <button class="site-button account-action auth-submit" type="submit">
          Зарегистрироваться
        </button>
      </form>
    </div>

    <p class="auth-register">
      Уже есть аккаунт?
      <a class="site-button" href="#login" @click.prevent="emit('navigate', 'login')">
        Войти
      </a>
    </p>
  </main>
</template>
