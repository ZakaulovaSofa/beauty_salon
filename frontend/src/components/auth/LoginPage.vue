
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

const login = ref('')
const password = ref('')
const errorMessage = ref('')
const isSubmitting = ref(false)

const emit = defineEmits<{
  navigate: [page: string]
  login: [user: ApiMeResponse]
}>()

async function loginUser() {
  if (isSubmitting.value) return

  if (!login.value.trim() || !password.value) {
    errorMessage.value = 'Заполните все обязательные поля'
    return
  }

  errorMessage.value = ''
  isSubmitting.value = true

  let tokenReceived = false

  try {
    const response = await apiRequest<ApiLoginResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({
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

    errorMessage.value =
      error instanceof ApiError
        ? error.message
        : 'Не удалось выполнить вход. Попробуйте ещё раз.'
  } finally {
    isSubmitting.value = false
  }
}
</script>


<template>
    <main class="auth-main">
        <div class="auth-card">
            <h1>Вход</h1>

            <form @submit.prevent="loginUser">
                <div class="auth-field">
                    <label for="login">
                        Логин<span>*</span>
                    </label>

                    <input id="login" v-model="login" type="text" />
                </div>

                <div class="auth-field">
                    <label for="password">
                        Пароль<span>*</span>
                    </label>

                    <input id="password" v-model="password" type="password" />
                </div>

                <p v-if="errorMessage" class="auth-error">
                    {{ errorMessage }}
                </p>

                <button class="site-button account-action auth-submit" type="submit">
                    Войти
                </button>
            </form>
        </div>

        <p class="auth-register">
            Ещё нет аккаунта?
            <a class="site-button" href="#register" @click.prevent="emit('navigate', 'register')">
                Зарегистрироваться
            </a>
        </p>
    </main>
</template>
