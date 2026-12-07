<script setup lang="ts">
import { ref } from 'vue'

import AppFooter from './components/layout/AppFooter.vue'
import AppHeader from './components/layout/AppHeader.vue'
import HomePage from './components/home/HomePage.vue'
import ServicesPage from './components/services/ServicesPage.vue'
import LoginPage from './components/auth/LoginPage.vue'
import RegisterPage from './components/auth/RegisterPage.vue'
import AppointmentsPage from './components/appointments/AppointmentsPage.vue'
import MastersPage from './components/masters/MastersPage.vue'
import MasterDetailsPage from './components/masters/MasterDetailsPage.vue'
import type { Master } from './types'

const currentPage = ref('home')
const isAuthenticated = ref(false)
const userName = ref('Анна Сергеевна')
const selectedMaster = ref<Master | null>(null)

function openMasterDetails(master: Master) {
  selectedMaster.value = master
  currentPage.value = 'master-details'
}

function openPage(page: string) {
  currentPage.value = page
}

function loginUser() {
  isAuthenticated.value = true
  currentPage.value = 'home'
}

function logoutUser() {
  isAuthenticated.value = false
  currentPage.value = 'home'
}
</script>


<template>
  <div class="page">
    <AppHeader :is-authenticated="isAuthenticated" :user-name="userName" @navigate="openPage" @logout="logoutUser" />

    <HomePage v-if="currentPage === 'home'" />

    <ServicesPage v-else-if="currentPage === 'services'" />

    <LoginPage v-else-if="currentPage === 'login'" @navigate="openPage" @login="loginUser" />

    <RegisterPage v-else-if="currentPage === 'register'" @navigate="openPage" />

    <AppointmentsPage v-else-if="currentPage === 'appointments'" @navigate="openPage" />

    <MastersPage v-else-if="currentPage === 'masters'" @open-master="openMasterDetails" />

    <MasterDetailsPage v-else-if="currentPage === 'master-details' && selectedMaster" :master="selectedMaster" />

    <AppFooter />
  </div>
</template>
