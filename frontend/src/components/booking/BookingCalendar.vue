<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ today: string }>()
const date = defineModel<string>({ required: true })
const month = computed(() => new Date(date.value.slice(0, 7) + '-01T00:00:00Z'))
const title = computed(() => month.value.toLocaleDateString('ru-RU', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
}))
const offset = computed(() => (month.value.getUTCDay() + 6) % 7)
const days = computed(() => {
  const end = new Date(month.value)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  return Array.from({ length: end.getUTCDate() }, (_, i) =>
    date.value.slice(0, 8) + String(i + 1).padStart(2, '0'),
  )
})

function shiftMonth(step: number) {
  const next = new Date(month.value)
  next.setUTCMonth(next.getUTCMonth() + step)
  const first = next.toISOString().slice(0, 10)
  date.value = first < props.today ? props.today : first
}
</script>

<template>
  <div class="calendar">
    <div class="month">
      <button type="button" aria-label="Предыдущий месяц"
        :disabled="date.slice(0, 7) === today.slice(0, 7)" @click="shiftMonth(-1)">‹</button>
      <strong aria-live="polite">{{ title }}</strong>
      <button type="button" aria-label="Следующий месяц" @click="shiftMonth(1)">›</button>
    </div>
    <div class="days">
      <span v-for="name in ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']" :key="name">{{ name }}</span>
      <button
        v-for="(day, i) in days" :key="day" type="button"
        :style="i === 0 ? { gridColumnStart: offset + 1 } : undefined"
        :aria-label="day" :aria-pressed="day === date"
        :aria-current="day === today ? 'date' : undefined"
        :disabled="day < today" @click="date = day"
      >{{ i + 1 }}</button>
    </div>
  </div>
</template>

<style scoped>
.calendar { padding: clamp(8px, 1.4vw, 16px); border: 1px solid #d5e5d5; border-radius: 16px; }
.month { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.month strong::first-letter { text-transform: uppercase; }
.days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px 2px; }
.days span { font-size: 13px; color: var(--muted); text-align: center; padding-bottom: 6px; }
button {
  background: transparent;
  color: var(--text);
  border: none;
  border-radius: 9px;
  min-height: 38px;
  padding: 0;
  font: 600 15px 'Manrope', sans-serif;
  cursor: pointer;
}
.month button { width: 38px; background: var(--pale-green); color: #204e2e; font-size: 24px; }
button:disabled { opacity: .35; cursor: default; }
button:enabled:hover { background: var(--mint); }
button[aria-current] { box-shadow: inset 0 0 0 1px #397a43; }
.days button[aria-pressed="true"] { color: white; background: #28643a; }
</style>
