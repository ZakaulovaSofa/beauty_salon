
<script setup lang="ts">
import { ref } from 'vue'

const login = ref('')
const password = ref('')
const errorMessage = ref('')

const emit = defineEmits<{
  navigate: [page: string]
  login: []
}>()

function loginUser() {
  if (!login.value || !password.value) {
    errorMessage.value = 'Заполните все обязательные поля'
    return
  }

  errorMessage.value = ''
  emit('login')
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

                <button class="auth-submit" type="submit">
                    Войти
                </button>
            </form>
        </div>

        <p class="auth-register">
            Ещё нет аккаунта?
            <a href="#register" @click.prevent="emit('navigate', 'register')">
                Зарегистрироваться
            </a>
        </p>
    </main>
</template>
