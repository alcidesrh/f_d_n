<!--
  Inicio = compra (ADR-023): buscador y, debajo, la fecha de ida (y la de
  regreso); al elegir cada fecha (con origen y destino) sus salidas se abren
  en un modal y, al continuar, la fecha muestra los asientos elegidos. Cada
  salida se abre como acordeón con su croquis. "Pagar asientos" aparta
  todo junto y lleva al pago; si otro tomó algún asiento, se avisa aquí.
  La búsqueda queda en la URL (`?o=&d=&f=&r=`) para compartirla o volver.
-->
<template>
  <div :class="{ 'pb-32': viaje.completa }">
    <!-- Con origen, destino y fecha elegidos, el resto de la página se atenúa como detrás de un modal. -->
    <Transition name="velo">
      <div
        v-if="viaje.completa"
        class="fixed inset-0 z-[25] bg-slate-900/60"
        aria-hidden="true"
      />
    </Transition>

    <!-- En móvil, con la compra en curso, la compra ocupa toda la pantalla: sin portada ni contenido informativo. -->
    <section
      class="hidden md:block bg-gradient-to-br from-marca-950 via-marca-900 to-marca-800 text-white"
      :class="{ 'max-md:hidden': viaje.enCompra }"
    >
      <div class="contenedor pb-20 pt-3 md:pb-28 md:pt-6">
        <h1
          class="m-0 max-w-3xl text-xl font-bold leading-tight tracking-tight md:text-2xl lg:text-2xl"
        >
          {{ t("inicio.titulo") }}
        </h1>
        <p class="m-0 mt-2 max-w-2xl text-sm text-blue-100 md:mt-3 md:text-lg">
          {{ t("inicio.subtitulo") }}
        </p>
      </div>
    </section>

    <section
      class="contenedor relative mt-0 md:-mt-16 max-md:px-0 md:-mt-20"
      :class="{ 'z-[30]': viaje.completa, 'max-md:mt-0': viaje.enCompra }"
    >
      <div class="panel shadow-lg max-md:rounded-none max-md:border-x-0">
        <div
          v-if="viaje.enCompra"
          class="-mt-1 mb-3 flex items-center justify-between gap-2 border-b border-surface-200 pb-2 md:hidden"
        >
          <h2
            class="m-0 flex items-center gap-2 text-base font-bold text-marca-900"
          >
            <icon name="bus" size="1.25rem" />{{ t("nav.comprar") }}
          </h2>
          <Button
            type="button"
            severity="danger"
            text
            size="small"
            :disabled="carrito.ocupado"
            @click="cancelar"
          >
            <icon name="x" size="1rem" /><span>{{ t("barra.cancelar") }}</span>
          </Button>
        </div>
        <MapaRutas />

        <!-- La fecha de cada sentido (sus salidas, en un modal), en la cuadrícula del buscador. -->
        <BuscadorViaje>
          <div
            v-if="aviso || error"
            id="salidas"
            class="col-span-full flex flex-col gap-3"
          >
            <Message v-if="aviso" severity="warn" @close="aviso = ''">{{
              aviso
            }}</Message>
            <Message v-if="error" severity="error" @close="error = null">
              <div class="font-semibold">{{ error.titulo }}</div>
              <div v-if="error.detalle" class="mt-1 text-sm">
                {{ error.detalle }}
              </div>
            </Message>
          </div>
          <ListaSalidas v-for="s in viaje.sentidos" :key="s" :sentido="s" />
        </BuscadorViaje>
      </div>
      <Message
        v-if="viaje.catalogos && !viaje.catalogos.ventaEnLinea"
        severity="warn"
        :closable="false"
        class="mt-3"
      >
        {{ t("barra.ventaSuspendida") }}
      </Message>
    </section>
    <section
      class="sm:block md:hidden bg-gradient-to-br from-marca-950 via-marca-900 to-marca-800 text-white"
      :class="{ 'max-md:hidden': viaje.enCompra }"
    >
      <div class="contenedor pb-20 pt-6 md:pb-28 md:pt-12">
        <h1
          class="m-0 max-w-3xl text-2xl font-bold leading-tight tracking-tight md:text-4xl lg:text-5xl"
        >
          {{ t("inicio.titulo") }}
        </h1>
        <p class="m-0 mt-2 max-w-2xl text-sm text-blue-100 md:mt-3 md:text-lg">
          {{ t("inicio.subtitulo") }}
        </p>
      </div>
    </section>

    <ProximosViajes
      v-if="!viaje.completa"
      class="relative"
      :class="{ 'max-md:hidden': viaje.enCompra }"
    />

    <p
      v-if="!viaje.completa"
      class="contenedor mt-6 text-center text-sm text-muted-color"
    >
      {{ t("buscador.ayuda") }}
    </p>

    <!-- Contenido para quien llega a la página (y para los buscadores); se oculta al empezar la compra. -->
    <section
      v-if="!viaje.completa"
      class="contenedor mt-12 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4"
      :class="{ 'max-md:hidden': viaje.enCompra }"
    >
      <div v-for="b in beneficios" :key="b.titulo" class="panel flex gap-3">
        <span
          class="grid size-11 shrink-0 place-items-center rounded-xl text-marca-800"
          ><icon :name="b.icono" size="1.4rem"
        /></span>
        <div>
          <h2 class="m-0 text-base font-semibold">{{ t(b.titulo) }}</h2>
          <p class="m-0 mt-1 text-sm text-muted-color">{{ t(b.texto) }}</p>
        </div>
      </div>
    </section>

    <section
      v-if="!viaje.completa"
      class="contenedor mt-12"
      :class="{ 'max-md:hidden': viaje.enCompra }"
    >
      <div class="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 class="m-0 text-xl font-bold md:text-2xl">
            {{ t("inicio.serviciosTitulo") }}
          </h2>
          <p class="m-0 mt-1 max-w-2xl text-sm text-muted-color">
            {{ t("inicio.experiencia") }}
          </p>
        </div>
        <RouterLink
          :to="{ name: 'servicios', params: { idioma: locale } }"
          class="inline-flex items-center gap-1 text-sm font-medium no-underline"
        >
          {{ t("inicio.verServicios") }} <icon name="arrow-right" size="1rem" />
        </RouterLink>
      </div>
      <ul
        class="m-0 mt-4 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 lg:grid-cols-3"
      >
        <li v-for="s in servicios" :key="s.id">
          <RouterLink
            :to="{
              name: 'servicios',
              params: { idioma: locale },
              hash: `#${s.id}`,
            }"
            class="panel flex h-full flex-col gap-1 text-color no-underline transition-shadow hover:shadow-md"
          >
            <span class="font-semibold text-marca-900">{{ s.nombre }}</span>
            <span class="text-sm text-muted-color">{{ s.resumen }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <BarraCompra
      v-if="viaje.completa"
      :ocupado="carrito.ocupado"
      @pagar="pagar"
      @cancelar="cancelar"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { ErrorPublico } from "@/api";
import { useCarrito } from "@/carrito";
import BarraCompra from "@/componentes/compra/BarraCompra.vue";
import BuscadorViaje from "@/componentes/compra/BuscadorViaje.vue";
import MapaRutas from "@/componentes/compra/MapaRutas.vue";
import ProximosViajes from "@/componentes/compra/ProximosViajes.vue";
import ListaSalidas from "@/componentes/compra/ListaSalidas.vue";
import { mensajeDeError, type MensajeError } from "@/errores";
import type { Idioma } from "@/i18n";
import { contenido } from "@/i18n/contenido";
import type { Conflicto } from "@/tipos";
import { useViaje } from "@/viaje";

const { t, te, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const viaje = useViaje();
const carrito = useCarrito();
const aviso = ref("");
const error = ref<MensajeError | null>(null);

const servicios = computed(
  () => contenido(locale.value as Idioma).servicios.lista,
);
const beneficios = [
  {
    icono: "armchair",
    titulo: "inicio.beneficios.asientoTitulo",
    texto: "inicio.beneficios.asientoTexto",
  },
  {
    icono: "shield-check",
    titulo: "inicio.beneficios.pagoTitulo",
    texto: "inicio.beneficios.pagoTexto",
  },
  {
    icono: "ticket",
    titulo: "inicio.beneficios.boletoTitulo",
    texto: "inicio.beneficios.boletoTexto",
  },
];

// URL → búsqueda (al entrar con un enlace compartido o al volver).
function desdeUrl() {
  const q = route.query;
  const n = (v: unknown) => (Number(v) > 0 ? Number(v) : null);
  const dia = (v: unknown) =>
    typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  if (!q.o && !q.d) return;
  Object.assign(viaje.busqueda, {
    origen: n(q.o),
    destino: n(q.d),
    fecha: dia(q.f) ?? viaje.busqueda.fecha,
    idaVuelta: q.r !== undefined,
    regreso: dia(q.r),
  });
}

desdeUrl();

onMounted(async () => {
  await viaje.cargarCatalogos();
  // Volvió del pago con los asientos aún apartados: se sueltan mientras edita.
  if (!carrito.vacio) await carrito.vaciar();
});

let espera: ReturnType<typeof setTimeout> | null = null;
watch(
  () => ({ ...viaje.busqueda }),
  (b) => {
    if (typeof window === "undefined") return;
    // Búsqueda → URL (sin crear una entrada de historial por cada cambio).
    const query =
      b.origen && b.destino
        ? {
            o: String(b.origen),
            d: String(b.destino),
            f: b.fecha ?? undefined,
            ...(b.idaVuelta ? { r: b.regreso ?? "" } : {}),
          }
        : {};
    void router.replace({ query, hash: route.hash });
    if (espera) clearTimeout(espera);
    espera = setTimeout(() => void viaje.buscar(), 150);
  },
  { deep: true, immediate: true },
);

/** Empieza de nuevo: limpia la búsqueda y la elección (y suelta lo apartado, si lo hay). */
async function cancelar() {
  aviso.value = "";
  error.value = null;
  viaje.cancelar();
  await carrito.vaciar();
}

async function pagar() {
  aviso.value = "";
  error.value = null;
  try {
    await carrito.reservar(viaje.pedido());
    await router.push({ name: "pago", params: { idioma: locale.value } });
  } catch (e) {
    if (
      e instanceof ErrorPublico &&
      e.codigo === "asientos_no_disponibles" &&
      Array.isArray(e.detalle.viajes)
    ) {
      const conflictos = e.detalle.viajes as Conflicto[];
      viaje.quitarConflictos(conflictos);
      const lista = conflictos
        .map(
          (c) =>
            `${t(`salidas.${viaje.sentidos[c.viaje] ?? "ida"}`)}: ${c.numeros.join(", ")}`,
        )
        .join("; ");
      aviso.value = t("barra.conflicto", { lista });
      await nextTick();
      document
        .getElementById("salidas")
        ?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    error.value = mensajeDeError(e, t, te, { max: viaje.maxAsientos });
    if (e instanceof ErrorPublico) void viaje.buscar();
  }
}
</script>

<style scoped>
.velo-enter-active,
.velo-leave-active {
  transition: opacity 0.25s ease;
}
.velo-enter-from,
.velo-leave-to {
  opacity: 0;
}
</style>
