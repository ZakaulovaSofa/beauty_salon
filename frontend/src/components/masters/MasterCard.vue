<script setup lang="ts">
import type { Master } from '../../types'

defineProps<{
    master: Master
}>()

const emit = defineEmits<{
    details: [masterId: number]
}>()
</script>

<template>
    <article class="master-card">
        <img v-if="master.avatar" :src="master.avatar" :alt="`Аватар мастера ${master.name}`" class="master-avatar" />

        <div v-else class="master-avatar master-avatar-empty" aria-hidden="true"></div>

        <div class="master-experience">
            <span>Стаж</span>
            <span class="master-experience-placeholder">
                {{ master.experience }}
            </span>
        </div>

        <p class="master-position">
            {{ master.position }}
        </p>

        <p class="master-specialization">
            Специализация: {{ master.specialization }}
        </p>

        <button class="master-details" type="button" @click="emit('details', master.id)">
            Подробнее →
        </button>
    </article>
</template>
