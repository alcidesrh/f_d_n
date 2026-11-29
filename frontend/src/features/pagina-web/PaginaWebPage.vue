<!--
  Dashboard de la página web pública (ADR-023): compras en línea (filtro y
  calculadora), configuración de la venta en línea y mensajes de contacto.
  Permiso `pagina.administrar`.
-->
<template>
  <div class="flex flex-col gap-4">
    <RouterLink v-if="acceso.puede('pago.ver')" :to="{ name: 'transacciones-tarjeta' }" class="flex items-center gap-1 self-end text-sm">
      <icon name="credit-card-outline" />Transacciones con tarjeta
    </RouterLink>
    <Tabs v-model:value="pestana">
      <TabList>
        <Tab value="compras"><icon name="receipt-outline" class="mr-1.5" />Compras</Tab>
        <Tab value="configuracion"><icon name="settings-outline" class="mr-1.5" />Configuración</Tab>
        <Tab value="mensajes">
          <icon name="mail-outline" class="mr-1.5" />Mensajes
          <Badge v-if="sinLeer" :value="sinLeer" severity="danger" class="ml-1.5" />
        </Tab>
      </TabList>
      <TabPanels class="!px-0">
        <TabPanel value="compras"><ComprasPanel /></TabPanel>
        <TabPanel value="configuracion"><ConfiguracionPanel /></TabPanel>
        <TabPanel value="mensajes"><MensajesPanel @sin-leer="sinLeer = $event" /></TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<script setup lang="ts">
import { useAccesoStore } from "@/core/acceso/store";
import { fetchMensajes } from "@/core/pagina-web/api";
import ComprasPanel from "./ComprasPanel.vue";
import ConfiguracionPanel from "./ConfiguracionPanel.vue";
import MensajesPanel from "./MensajesPanel.vue";

const acceso = useAccesoStore();
const route = useRoute();
const router = useRouter();
const pestana = ref(String(route.query.pestana ?? "compras"));
const sinLeer = ref(0);

watch(pestana, (p) => void router.replace({ query: { ...route.query, pestana: p } }));
onMounted(async () => {
  sinLeer.value = (await fetchMensajes().catch(() => null))?.sinLeer ?? 0;
});
</script>
