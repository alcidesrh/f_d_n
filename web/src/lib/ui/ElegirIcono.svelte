<script lang="ts">
  /**
   * Elegir un ícono de Material Symbols: unos cuantos a mano, los del oficio,
   * y el nombre de cualquier otro escrito (`directions-bus`, `help-outline`).
   */
  import { control } from './estilos.ts'
  import Icono from './Icono.svelte'

  let { valor, oncambio, id, sugeridos = SUGERIDOS }: { valor: string | null; oncambio: (icono: string | null) => void; id?: string; sugeridos?: readonly string[] } = $props()
</script>

<script lang="ts" module>
  export const SUGERIDOS = [
    'folder-outline', 'article-outline', 'school-outline', 'lightbulb-outline', 'help-outline', 'info-outline',
    'directions-bus-outline', 'confirmation-number-outline', 'package-2-outline', 'route-outline', 'map-outline', 'schedule-outline',
    'point-of-sale', 'payments-outline', 'receipt-long-outline', 'store-outline', 'person-outline', 'group-outline',
    'badge-outline', 'shield-person-outline', 'settings-outline', 'build-outline', 'inventory-2-outline', 'local-shipping-outline',
    'chat-outline', 'mail-outline', 'print-outline', 'qr-code-scanner', 'smartphone-outline', 'bar-chart',
  ] as const
</script>

<div class="flex flex-col gap-2">
  <div class="relative">
    <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-2"><Icono nombre={valor || 'help-outline'} tam={20} /></span>
    <input {id} class="{control} pl-10 font-mono text-sm" value={valor ?? ''} placeholder="Nombre del ícono, por ejemplo directions-bus" oninput={(e) => oncambio(e.currentTarget.value.trim() || null)} />
  </div>
  <div class="flex flex-wrap gap-1" role="group" aria-label="Íconos sugeridos">
    {#each sugeridos as s (s)}
      <button
        type="button"
        class="grid size-9 place-items-center rounded-md {valor === s ? 'bg-jade-suave text-jade ring-1 ring-jade' : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
        title={s}
        aria-label={s}
        aria-pressed={valor === s}
        onclick={() => oncambio(valor === s ? null : s)}>
        <Icono nombre={s} tam={20} />
      </button>
    {/each}
  </div>
</div>
