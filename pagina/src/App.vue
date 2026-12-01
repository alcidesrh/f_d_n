<template>
  <div class="flex min-h-dvh flex-col">
    <a
      href="#principal"
      class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2"
      >{{ t("nav.comprar") }}</a
    >
    <Encabezado :class="{ 'max-md:hidden': compraEnPantalla }" />
    <main id="principal " class="flex-1 bg-slate-100">
      <RouterView />
    </main>
    <PiePagina :class="{ 'max-md:hidden': compraEnPantalla }" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useCarrito } from "./carrito";
import Encabezado from "./componentes/Encabezado.vue";
import PiePagina from "./componentes/PiePagina.vue";
import type { Idioma } from "./i18n";
import { aplicarHead, head } from "./seo";
import { useViaje } from "./viaje";

const { t, locale } = useI18n();
const route = useRoute();
const carrito = useCarrito();
const viaje = useViaje();

/** En móvil, la compra en curso ocupa toda la pantalla (sin encabezado ni pie) hasta pagar o cancelarla. */
const compraEnPantalla = computed(
  () =>
    (route.name === "inicio" && viaje.enCompra) ||
    (route.name === "pago" && !carrito.vacio),
);

onMounted(() => {
  void carrito.refrescar();
  void viaje.cargarCatalogos();
});

// Título, descripción y versiones en otros idiomas al navegar.
watch(
  () => [route.fullPath, locale.value] as const,
  () => {
    if (typeof document === "undefined" || !route.meta.seo) return;
    const ruta = route.path.replace(/^\/[a-z]{2}\/?/, "").replace(/\/$/, "");
    aplicarHead(
      head(t, {
        idioma: locale.value as Idioma,
        pagina: route.meta.seo,
        ruta,
        origen: window.location.origin,
        indexable: !!route.meta.indexable,
      }),
    );
  },
  { immediate: true },
);
</script>
