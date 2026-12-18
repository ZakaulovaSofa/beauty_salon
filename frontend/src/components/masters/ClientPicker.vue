<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { ApiUser } from '../../types'

const props = defineProps<{ clients: ApiUser[]; disabled: boolean }>()
const selected = defineModel<number | null>({ required: true })
const search = ref('')
const open = ref(false)
const active = ref(-1)
const list = ref<HTMLElement>()

const matches = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query || selected.value !== null) return props.clients
  return props.clients.filter(user =>
    [user.login, user.first_name, user.last_name].some(
      field => field.toLowerCase().includes(query),
    ),
  )
})

function filterClients() {
  selected.value = null
  active.value = -1
  open.value = true
  if (list.value) list.value.scrollTop = 0
}

function choose(user: ApiUser) {
  selected.value = user.id
  search.value = `${user.first_name} ${user.last_name} — ${user.login}`
  open.value = false
  active.value = -1
}

async function move(step: number) {
  open.value = true
  if (!matches.value.length) return
  active.value = Math.max(0, Math.min(matches.value.length - 1, active.value + step))
  await nextTick()
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' })
}

function accept(event: KeyboardEvent) {
  if (!open.value || event.isComposing) return
  event.preventDefault()
  const user = matches.value[active.value]
  if (user) choose(user)
}
</script>

<template>
  <div class="picker">
    <label for="client-search">Клиент</label>
    <input
      id="client-search"
      v-model="search"
      type="search"
      role="combobox"
      aria-autocomplete="list"
      aria-controls="client-options"
      :aria-expanded="open"
      :aria-activedescendant="open && active >= 0 ? 'client-' + active : undefined"
      autocomplete="off"
      placeholder="Логин, имя или фамилия"
      :disabled="disabled || !clients.length"
      required
      @focus="open = true"
      @click="open = true"
      @input="filterClients"
      @blur="open = false; active = -1"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter="accept"
      @keydown.esc.prevent="open = false; active = -1"
    />
    <ul v-show="open" id="client-options" ref="list" role="listbox" aria-label="Клиенты">
      <li
        v-for="(user, index) in matches"
        :id="'client-' + index"
        :key="user.id"
        role="option"
        :aria-selected="selected === user.id"
        :class="{ active: index === active }"
        @mousedown.prevent
        @click="choose(user)"
      >
        {{ user.first_name }} {{ user.last_name }} — {{ user.login }}
      </li>
    </ul>
    <p v-if="clients.length && !matches.length" role="status">Клиенты не найдены</p>
  </div>
</template>

<style scoped>
.picker label { margin-bottom: 7px; }
.picker input:focus {
  border-color: #397a39;
  box-shadow: 0 0 0 3px #397a391a;
}
ul {
  list-style: none;
  padding: 0;
  margin: 4px 0 0;
  max-height: 180px;
  overflow-y: auto;
  border: 1px solid #d5e5d5;
  border-radius: 6px;
  background: white;
}
ul:empty { display: none; }
li, p { padding: 10px 12px; font-size: 14px; overflow-wrap: anywhere; }
li { cursor: pointer; }
li.active, li:hover { background: var(--pale-green); }
li[aria-selected="true"] { font-weight: 700; color: #286128; }
</style>
