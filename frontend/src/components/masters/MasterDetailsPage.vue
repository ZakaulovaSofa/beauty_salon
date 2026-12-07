<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Master } from '../../types'

const props = defineProps<{
    master: Master
}>()

interface MasterService {
    id: number
    name: string
    description: string
    price: number
    duration: number
}

const servicesByMaster: Record<number, MasterService[]> = {
    1: [
        {
            id: 1,
            name: 'Женская стрижка',
            description: 'Стрижка любой сложности, укладка феном.',
            price: 2500,
            duration: 60,
        },
    ],
}

const services = computed(() =>
    servicesByMaster[props.master.id] ?? []
)

const currentPage = ref(1)
const pageSize = 5

const totalPages = computed(() =>
    Math.ceil(services.value.length / pageSize)
)

const visibleServices = computed(() => {
    const start = (currentPage.value - 1) * pageSize

    return services.value.slice(start, start + pageSize)
})

const bookingMessage = ref('')

function bookService(service: MasterService) {
    bookingMessage.value =
        `Вы выбрали услугу «${service.name}». Онлайн-запись будет подключена позднее.`
}

function goToPage(page: number) {
    if (page >= 1 && page <= totalPages.value) {
        currentPage.value = page
    }
}
</script>

<template>
    <main class="master-details-main">
        <section class="master-details-content">
            <h1>{{ master.name }} – {{ master.position }}</h1>

            <img v-if="master.avatar" :src="master.avatar" :alt="`Фотография мастера ${master.name}`"
                class="master-profile-photo" />

            <div v-else class="master-profile-photo" role="img"
                :aria-label="`Фотография мастера ${master.name} пока не добавлена`"></div>

            <section class="master-description">
                <h2>Описание:</h2>

                <template v-if="master.id === 1">
                    <p>
                        Анна работает в салоне более 8 лет.
                        Специализируется на женских и мужских стрижках,
                        вечерних укладках.
                    </p>

                    <p>
                        Владеет современными техниками стрижки и укладки.
                        Всегда внимательна к пожеланиям клиентов.
                    </p>
                </template>

                <p v-else>
                    {{ master.name }} — {{ master.position }}.
                    Специализация: {{ master.specialization }}
                </p>
            </section>

            <section class="master-services">
                <h2>Услуги мастера</h2>

                <div v-if="visibleServices.length > 0" class="master-services-list">
                    <div v-for="service in visibleServices" :key="service.id" class="master-service-row">
                        <strong>{{ service.name }}</strong>

                        <span class="master-service-description">
                            {{ service.description }}
                        </span>

                        <span class="master-service-price">
                            {{ service.price.toLocaleString('ru-RU') }} ₽
                        </span>

                        <span class="master-service-duration">
                            {{ service.duration }} мин
                        </span>

                        <button type="button" class="master-service-booking" @click="bookService(service)">
                            Записаться
                        </button>
                    </div>
                </div>

                <p v-else class="master-no-services">
                    Услуги этого мастера пока не добавлены.
                </p>

                <p v-if="bookingMessage" class="master-booking-message" role="status">
                    {{ bookingMessage }}
                </p>

                <nav v-if="totalPages > 1" class="master-services-pagination" aria-label="Страницы услуг мастера">
                    <button v-for="page in totalPages" :key="page" type="button"
                        :class="{ 'pagination-current': currentPage === page }" @click="goToPage(page)">
                        {{ page }}
                    </button>

                    <button v-if="currentPage < totalPages" type="button" @click="goToPage(currentPage + 1)">
                        Следующая
                    </button>
                </nav>
            </section>
        </section>
    </main>
</template>
