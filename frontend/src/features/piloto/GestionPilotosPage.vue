<!--
  Gestión de la app de pilotos (ADR-085), ruta `/pilotos/app`: por empresa,
  los pilotos y su cuenta para la app (crearla con `piloto.editar`) y los
  avisos a mano, a todos o a los elegidos (con `piloto.logistica` o
  `piloto.administracion`). Los avisos llegan al canal del sistema del piloto
  y a su teléfono; no se responden.
-->
<template>
  <div class="flex flex-col gap-4">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-else-if="!empresas" height="8rem" />
    <p v-else-if="!empresas.length" class="m-0 text-sm text-muted-color">No ve ni atiende pilotos de ninguna empresa.</p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-3">
        <label for="empresa-pilotos" class="text-sm font-medium">Empresa</label>
        <Select v-model="empresaId" input-id="empresa-pilotos" :options="empresas" option-label="nombre" option-value="id" class="w-64" />
      </div>

      <Tabs v-if="empresa" v-model:value="pestana">
        <TabList>
          <Tab value="cuentas">Cuentas</Tab>
          <Tab v-if="empresa.avisar" value="aviso">Enviar aviso</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="cuentas">
            <p class="m-0 mb-3 text-sm text-muted-color">Cada piloto o copiloto entra a la app con su cuenta. Solo la app de pilotos la acepta.</p>
            <DataTable :value="empresa.pilotos" data-key="id" size="small" striped-rows>
              <template #empty>Esta empresa no tiene pilotos.</template>
              <Column field="codigo" header="Código" />
              <Column field="nombre" header="Nombre" />
              <Column header="Cuenta">
                <template #body="{ data }">
                  <span v-if="data.cuenta">{{ data.cuenta.username }}<Tag v-if="!data.cuenta.activo" class="ml-2" severity="warn" value="Inactiva" /></span>
                  <Button v-else-if="empresa.editar" size="small" text label="Crear cuenta" @click="abrirCuenta(data)" />
                  <span v-else class="text-muted-color">Sin cuenta</span>
                </template>
              </Column>
            </DataTable>
          </TabPanel>
          <TabPanel v-if="empresa.avisar" value="aviso">
            <form class="flex max-w-2xl flex-col gap-3" @submit.prevent="enviar">
              <div class="flex flex-col gap-2">
                <span class="text-sm font-medium">Para</span>
                <div class="flex gap-4">
                  <label class="flex items-center gap-2 text-sm"><RadioButton v-model="aTodos" :value="true" /> Todos los pilotos con cuenta</label>
                  <label class="flex items-center gap-2 text-sm"><RadioButton v-model="aTodos" :value="false" /> Algunos</label>
                </div>
                <MultiSelect v-if="!aTodos" v-model="elegidos" :options="conCuenta" option-label="nombre" option-value="cuenta.id" filter display="chip" placeholder="Elija los pilotos" class="w-full" />
              </div>
              <div class="flex flex-col gap-2">
                <label for="aviso-pilotos" class="text-sm font-medium">Aviso</label>
                <Textarea id="aviso-pilotos" v-model="texto" rows="5" :maxlength="2000" auto-resize />
              </div>
              <p class="m-0 text-xs text-muted-color">Les llega al chat y al teléfono, con su nombre. No pueden responder el aviso.</p>
              <div><Button type="submit" label="Enviar aviso" icon="pi pi-send" :loading="enviando" :disabled="!puedeEnviar" /></div>
            </form>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </template>

    <Dialog v-model:visible="cuentaVisible" modal :header="`Cuenta de ${cuentaDe?.nombre ?? ''}`" class="w-full max-w-md">
      <form class="flex flex-col gap-3" @submit.prevent="crearCuenta">
        <div class="flex flex-col gap-2">
          <label for="cuenta-usuario" class="text-sm font-medium">Usuario</label>
          <InputText id="cuenta-usuario" v-model="usuario" autocomplete="off" />
        </div>
        <div class="flex flex-col gap-2">
          <label for="cuenta-clave" class="text-sm font-medium">Contraseña</label>
          <Password v-model="clave" input-id="cuenta-clave" :feedback="false" toggle-mask autocomplete="new-password" fluid />
          <small class="text-muted-color">Al menos 8 caracteres. Désela al piloto en persona.</small>
        </div>
        <Message v-if="errorCuenta" severity="error" :closable="false">{{ errorCuenta }}</Message>
        <div class="flex justify-end gap-2">
          <Button severity="secondary" text label="Cancelar" @click="cuentaVisible = false" />
          <Button type="submit" label="Crear cuenta" :loading="creando" :disabled="!usuario.trim() || clave.length < 8" />
        </div>
      </form>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { avisarPilotos, crearCuentaPiloto, fetchGestionPilotos } from '@/core/piloto/api'
import type { EmpresaPilotos, PilotoGestion } from '@/core/piloto/tipos'
import { notify } from '@/core/notify'

const empresas = ref<EmpresaPilotos[] | null>(null)
const error = ref<string | null>(null)
const empresaId = ref<number | null>(null)
const pestana = ref('cuentas')
const empresa = computed(() => empresas.value?.find((e) => e.id === empresaId.value) ?? null)
const conCuenta = computed(() => (empresa.value?.pilotos ?? []).filter((p) => p.cuenta?.activo))

async function cargar() {
  try {
    empresas.value = (await fetchGestionPilotos()).empresas
    if (!empresa.value) empresaId.value = empresas.value[0]?.id ?? null
    error.value = null
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}
void cargar()

watch(empresaId, () => {
  if (!empresa.value?.avisar) pestana.value = 'cuentas'
  elegidos.value = []
})

// Aviso a mano.
const aTodos = ref(true)
const elegidos = ref<number[]>([])
const texto = ref('')
const enviando = ref(false)
const puedeEnviar = computed(() => texto.value.trim() !== '' && (aTodos.value || elegidos.value.length > 0))

async function enviar() {
  if (!empresa.value || !puedeEnviar.value) return
  enviando.value = true
  try {
    const { enviados } = await avisarPilotos(empresa.value.id, aTodos.value ? null : elegidos.value, texto.value)
    notify.success(enviados === 1 ? 'Aviso enviado a 1 piloto' : `Aviso enviado a ${enviados} pilotos`)
    texto.value = ''
    elegidos.value = []
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e))
  } finally {
    enviando.value = false
  }
}

// Cuenta de un piloto.
const cuentaVisible = ref(false)
const cuentaDe = ref<PilotoGestion | null>(null)
const usuario = ref('')
const clave = ref('')
const creando = ref(false)
const errorCuenta = ref<string | null>(null)

function abrirCuenta(p: PilotoGestion) {
  cuentaDe.value = p
  usuario.value = p.codigo
  clave.value = ''
  errorCuenta.value = null
  cuentaVisible.value = true
}

async function crearCuenta() {
  if (!cuentaDe.value) return
  creando.value = true
  errorCuenta.value = null
  try {
    await crearCuentaPiloto(cuentaDe.value.id, usuario.value.trim(), clave.value)
    notify.success(`Cuenta creada para ${cuentaDe.value.nombre}`)
    cuentaVisible.value = false
    clave.value = ''
    await cargar()
  } catch (e) {
    errorCuenta.value = e instanceof Error ? e.message : String(e)
  } finally {
    creando.value = false
  }
}
</script>
