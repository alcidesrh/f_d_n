<!--
  Registrar depósito en la app de agencias (ADR-086), ruta `/agencia/deposito`:
  el mismo formulario de la web, con la agencia del usuario ya puesta. El
  saldo cambia cuando el depósito se acredita en la oficina.
-->
<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <Message severity="info" :closable="false" class="!text-sm">El saldo cambia cuando la oficina acredita el depósito.</Message>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <RegistrarDepositoForm v-else-if="opciones" :opciones="opciones" @registrado="registrado" />
    <Skeleton v-else height="14rem" />
  </div>
</template>

<script setup lang="ts">
import { fetchOpcionesDepositos } from '@/core/agencia/api'
import type { DepositoFila, OpcionesDepositos } from '@/core/agencia/types'
import { HttpError } from '@/core/http'
import { notify } from '@/core/notify'
import RegistrarDepositoForm from '../RegistrarDepositoForm.vue'

const opciones = shallowRef<OpcionesDepositos | null>(null)
const error = ref('')

function registrado(d: DepositoFila) {
  notify.success(`Depósito ${d.numeroBoleta} registrado`)
}

onMounted(async () => {
  try {
    opciones.value = await fetchOpcionesDepositos()
  } catch (e) {
    error.value = e instanceof HttpError && e.status === 403 ? 'Su usuario no puede registrar depósitos.' : 'No se pudo abrir el formulario.'
  }
})
</script>
