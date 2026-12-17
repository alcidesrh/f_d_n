<script lang="ts">
  /**
   * Chequeo por escaneo (ADR-063): la cámara del teléfono, o un lector USB que
   * escribe en el campo y termina en Enter, lee el QR del boleto o el código
   * de barras de uno impreso y lo chequea como presente. Cada lectura responde
   * sola, en verde o en rojo, y la cámara sigue leyendo. La cámara usa
   * `BarcodeDetector` (Chrome y el WebView de Android); donde no existe queda
   * el campo.
   */
  import { onDestroy, onMount, tick } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { debeEnviar, FORMATOS, limpiar, resumen, type Lectura } from '#lib/dominio/abordaje/escaneo.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { escanearBoleto } from './api.ts'

  interface Detector {
    detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>
  }
  type DetectorCtor = new (opciones: { formats: readonly string[] }) => Detector

  let { salidaId, onchequeado, oncerrar }: { salidaId: number; onchequeado: () => void; oncerrar: () => void } = $props()

  let video = $state<HTMLVideoElement | null>(null)
  let campo = $state<HTMLInputElement | null>(null)
  let camara = $state<'pidiendo' | 'activa' | 'error' | 'sin-soporte'>('pidiendo')
  let escrito = $state('')
  let enviando = $state(false)
  let resultado = $state<{ ok: boolean; texto: string } | null>(null)
  let chequeados = $state(0)

  let flujo: MediaStream | null = null
  let temporizador: ReturnType<typeof setInterval> | null = null
  let ultima: Lectura | null = null

  async function enviar(texto: string) {
    const codigo = limpiar(texto)
    const ahora = Date.now()
    if (enviando || !debeEnviar(codigo, ultima, ahora)) return
    ultima = { codigo, momento: ahora }
    enviando = true
    try {
      const r = await escanearBoleto(salidaId, codigo)
      chequeados += r.chequeados
      resultado = { ok: true, texto: resumen(r.boletos) }
      navigator.vibrate?.(80)
      onchequeado()
    } catch (e) {
      const sinPermiso = e instanceof HttpError && e.status === 403 && !(e.body as { error?: string } | null)?.error
      resultado = { ok: false, texto: sinPermiso ? 'No tienes permiso para chequear boletos.' : textoDeError(e) }
      navigator.vibrate?.([120, 80, 120])
    } finally {
      enviando = false
    }
  }

  async function enviarEscrito(e: SubmitEvent) {
    e.preventDefault()
    const texto = escrito
    escrito = ''
    // Lo escrito a mano se envía aunque repita la lectura anterior.
    ultima = null
    await enviar(texto)
    campo?.focus()
  }

  async function abrirCamara() {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
      camara = 'sin-soporte'
      return
    }
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      await tick()
      const v = video
      if (!v) return
      v.srcObject = flujo
      await v.play()
      camara = 'activa'
      const detector = new Ctor({ formats: FORMATOS })
      temporizador = setInterval(async () => {
        if (enviando || v.readyState < 2) return
        try {
          const [codigo] = await detector.detect(v)
          if (codigo?.rawValue) void enviar(codigo.rawValue)
        } catch {
          // Un cuadro que no se pudo leer: se intenta con el siguiente.
        }
      }, 300)
    } catch {
      camara = 'error'
    }
  }

  onMount(() => {
    void abrirCamara()
    void tick().then(() => campo?.focus())
  })
  onDestroy(() => {
    if (temporizador) clearInterval(temporizador)
    flujo?.getTracks().forEach((t) => t.stop())
  })
</script>

<Dialogo titulo="Escanear boletos" descripcion="Apunta al QR del boleto o al código de barras del impreso." ancho="sm" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-3">
    {#if camara !== 'sin-soporte'}
      <div class="relative aspect-square overflow-hidden rounded-lg bg-asfalto">
        <video bind:this={video} class="size-full object-cover" playsinline muted></video>
        {#if camara !== 'activa'}
          <p class="absolute inset-0 grid place-items-center p-4 text-center text-sm text-sobre-asfalto">{camara === 'pidiendo' ? 'Abriendo la cámara…' : 'No se pudo usar la cámara. Revisa el permiso o escribe el código.'}</p>
        {:else}
          <span class="pointer-events-none absolute inset-[18%] rounded-lg border-2 border-sobre-asfalto/70" aria-hidden="true"></span>
        {/if}
      </div>
    {:else}
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Este navegador no lee códigos con la cámara. Usa un lector o escribe el código.</p>
    {/if}

    <form class="flex items-end gap-2" onsubmit={enviarEscrito}>
      <label class="flex min-w-0 flex-1 flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Código del boleto</span>
        <input bind:this={campo} bind:value={escrito} class={control} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Lector o teclado" />
      </label>
      <Boton type="submit" disabled={!escrito.trim()} ocupado={enviando}>Chequear</Boton>
    </form>

    {#if resultado}
      <div class="rounded-lg p-3 {resultado.ok ? 'bg-jade-suave text-jade' : 'bg-rojo-suave text-rojo'}" role="status" aria-live="assertive">
        <p class="flex items-center gap-2 font-semibold"><Icono nombre={resultado.ok ? 'check-circle-outline' : 'error-outline'} />{resultado.ok ? 'Presente' : 'No se chequeó'}</p>
        <p class="mt-1 text-sm whitespace-pre-line text-tinta">{resultado.texto}</p>
      </div>
    {/if}

    <p class="text-center text-sm text-tinta-2"><span class="font-semibold text-tinta tabular-nums">{chequeados}</span> {chequeados === 1 ? 'chequeado' : 'chequeados'} con el escáner</p>
  </div>
  {#snippet pie()}<Boton variante="principal" onclick={oncerrar}>Listo</Boton>{/snippet}
</Dialogo>
