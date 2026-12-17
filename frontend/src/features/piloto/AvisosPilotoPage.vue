<!--
  Avisos del piloto (ADR-085), ruta `/piloto`: lo que la empresa le manda, sin
  respuesta. Son los mensajes de su canal del sistema del chat: los automáticos
  (lo asignaron a una salida, la anularon, la borraron) y los que le escriben
  logística o administración. Llegan también como notificación del teléfono.
-->
<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-3">
    <p class="m-0 text-sm text-muted-color">Lo que le avisa la empresa. Estos avisos no se responden: para hablar con logística use el chat.</p>

    <Skeleton v-if="!chat.listo" height="6rem" />
    <p v-else-if="!avisos.length" class="m-0 py-10 text-center text-sm text-muted-color">Todavía no tiene avisos.</p>
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
      <li v-for="m in avisos" :key="m.id" class="rounded-lg border border-surface-200 bg-surface-0 p-3" :class="{ 'border-primary': m.id > leidoAlEntrar }">
        <p class="m-0 whitespace-pre-line text-sm">
          <template v-for="(s, i) in segmentos(m.texto)" :key="i">
            <a v-if="'url' in s" :href="s.url" @click.prevent="abrirEnlace(s.url)">{{ s.url }}</a>
            <template v-else>{{ s.texto }}</template>
          </template>
        </p>
        <span class="text-xs text-muted-color">{{ cuando(m.fecha) }}</span>
      </li>
    </ul>
    <Button v-if="canal && !chat.completos[canal]" severity="secondary" text label="Ver anteriores" @click="chat.cargarAnteriores(canal)" />
  </div>
</template>

<script setup lang="ts">
import { segmentos } from '@/core/chat/modelo'
import { useChatStore } from '@/core/chat/store'
import { enlaceInterno } from '@/core/piloto/avisos'

const chat = useChatStore()
const router = useRouter()

const canal = computed(() => chat.canalAvisos)
/** Lo que no había leído al abrir la pantalla queda resaltado. */
const leidoAlEntrar = ref(Number.POSITIVE_INFINITY)
const avisos = computed(() => [...(canal.value ? (chat.mensajes[canal.value] ?? []) : [])].filter((m) => !m.eliminado).reverse())

watch(
  canal,
  (id, anterior) => {
    if (anterior) chat.cerrar(anterior)
    if (!id) return
    leidoAlEntrar.value = chat.canal(id)?.leidoHasta ?? 0
    void chat.abrir(id)
  },
  { immediate: true },
)
onBeforeUnmount(() => canal.value && chat.cerrar(canal.value))

const formato = new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const cuando = (iso: string) => formato.format(new Date(iso))

/** Un enlace a la propia app se abre dentro; uno de afuera, en el navegador del teléfono. */
function abrirEnlace(url: string) {
  const interno = enlaceInterno(url, window.location.origin)
  if (interno) void router.push(interno)
  else window.open(url, '_blank', 'noopener')
}
</script>
