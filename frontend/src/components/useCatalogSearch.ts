import { ref, watch } from 'vue'

export function useCatalogSearch() {
  const input = ref('')
  const search = ref('')
  watch(input, (value, _, onCleanup) => {
    const query = value.trim()
    if (!query) {
      search.value = ''
      return
    }
    const timer = window.setTimeout(() => { search.value = query }, 300)
    onCleanup(() => window.clearTimeout(timer))
  })
  return { input, search }
}
