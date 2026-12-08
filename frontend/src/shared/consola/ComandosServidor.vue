<!--
  Comandos que solo se corren en el servidor (make, docker compose): Docker,
  despliegue, pruebas, mapas. La aplicación no maneja Docker; aquí se copian.
-->
<template>
  <section class="superficie flex flex-col gap-3" aria-labelledby="comandos-servidor">
    <div class="flex flex-col gap-1">
      <h2 id="comandos-servidor" class="titulo">En el servidor</h2>
      <p class="m-0 text-sm text-muted-color">Se corren en la VPS desde <code>/root/f_d_n</code>, por SSH: la aplicación no tiene acceso a Docker ni al checkout. Pulse uno para copiarlo.</p>
    </div>
    <div v-for="g in grupos" :key="g.grupo" class="flex flex-col gap-1">
      <h3 class="m-0 text-xs font-semibold uppercase tracking-wide text-muted-color">{{ g.grupo }}</h3>
      <ul class="m-0 flex list-none flex-col p-0">
        <li v-for="c in g.items" :key="c.comando" class="fila">
          <button type="button" class="copiar" :title="`Copiar «${c.comando}»`" @click="copiar(c.comando)">
            <code>{{ c.comando }}</code>
            <icon name="content-copy-outline" class="shrink-0 text-muted-color" />
          </button>
          <span class="text-sm text-muted-color">{{ c.descripcion }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { agrupar, type ComandoServidor } from "@/core/consola/comandos";
import { notify } from "@/core/notify";

const props = defineProps<{ comandos: ComandoServidor[] }>();
const grupos = computed(() => agrupar(props.comandos));

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    notify.success(`Copiado: ${texto}`);
  } catch {
    notify.warning("El navegador no dejó copiar: selecciónelo a mano.");
  }
}
</script>

<style scoped>
.titulo {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}
.fila {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.125rem 1rem;
  padding: 0.375rem 0;
  border-top: 1px solid var(--p-content-border-color);
}
@container (min-width: 48rem) {
  .fila {
    grid-template-columns: minmax(16rem, 2fr) minmax(0, 3fr);
    align-items: baseline;
  }
}
.copiar {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  justify-self: start;
  max-width: 100%;
  padding: 0.125rem 0.375rem;
  border-radius: 0.375rem;
  background: var(--p-content-hover-background);
  text-align: left;
  cursor: pointer;
}
.copiar code {
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}
</style>
