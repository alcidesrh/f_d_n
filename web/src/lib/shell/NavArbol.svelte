<script lang="ts">
  /**
   * Un menú del backend como árbol. Los grupos se abren como acordeón: entran
   * cerrados (salvo el de la pantalla actual) y abrir uno cierra su hermano.
   * Las hojas navegan; la activa lleva la marca jade. En «solo íconos»
   * (`compacto`) se ven los íconos: el texto lo muestra la barra al pasar
   * (`mostrarTexto`) y un grupo abre sus hijos en un panel al lado. Los
   * íconos están en el mismo sitio en los dos modos y los textos se
   * desvanecen (`etiquetas`), así el paso entre modos no da saltos. Un grupo
   * abierto lleva un fondo más tenue que la opción elegida.
   */
  import { page } from "$app/state";
  import { Popover } from "bits-ui";
  import { untrack } from "svelte";
  import { slide } from "svelte/transition";
  import { alternar } from "#lib/dominio/paneles/modos.ts";
  import { destinoDeItem, type NavItem } from "#lib/estado/menus.svelte.ts";
  import Icono from "#lib/ui/Icono.svelte";
  import { contieneDestino, destinoActivo, esDestino } from "./arbol.ts";
  import { duracionPanel } from "./movimiento.ts";
  import NavArbol from "./NavArbol.svelte";

  let {
    items,
    nivel = 0,
    compacto = false,
    etiquetas = true,
    lado = "izquierda",
    alNavegar,
    mostrarTexto,
    ocultarTexto,
    activo,
  }: {
    items: NavItem[];
    /** El destino marcado, calculado arriba con todos los menús; sin él, con estos ítems. */
    activo?: string | null;
    nivel?: number;
    compacto?: boolean;
    /** Si se ven los textos; al pasar a «solo íconos» se apagan antes de que cambie la estructura. */
    etiquetas?: boolean;
    lado?: "izquierda" | "derecha";
    alNavegar?: () => void;
    mostrarTexto?: (el: HTMLElement, texto: string) => void;
    ocultarTexto?: () => void;
  } = $props();

  const ruta = $derived(page.url.pathname);
  const destino = $derived(
    activo !== undefined ? activo : destinoActivo(items, ruta),
  );
  let abierto = $state<number | null>(
    untrack(
      () =>
        items.find(
          (i) => i.children.length && contieneDestino(i.children, destino),
        )?.id ?? null,
    ),
  );
  let flotante = $state<number | null>(null);

  const sangria = (n: number) => `${0.625 + n * 0.75}rem`;
  const fila =
    "relative flex h-10 w-full items-center gap-2.5 rounded-md px-2.5";
  const suave = "transition-opacity mov-200";
  /** El texto de una fila: se desvanece en «solo íconos» y aparece con un fundido al volver. */
  const rotulo = $derived(
    `truncate ${suave} starting:opacity-0 ${etiquetas ? "" : "opacity-0"}`,
  );
  const pista = (texto: string) =>
    compacto && mostrarTexto
      ? {
          onpointerenter: (e: PointerEvent) =>
            mostrarTexto(e.currentTarget as HTMLElement, texto),
          onpointerleave: () => ocultarTexto?.(),
          onfocus: (e: FocusEvent) =>
            mostrarTexto(e.currentTarget as HTMLElement, texto),
          onblur: () => ocultarTexto?.(),
        }
      : {};
</script>

<ul
  class="flex flex-col gap-4 pl-2 pt-3 pb-3"
  role={nivel === 0 ? "list" : "group"}
>
  {#each items as item (item.id)}
    {@const href = destinoDeItem(item)}
    {@const grupo = item.children.length > 0 && !href}
    {@const icono = item.icon ?? (grupo ? "folder-outline" : "circle-outline")}
    <li>
      {#if grupo && compacto}
        {@const dentro = contieneDestino(item.children, destino)}
        <Popover.Root
          open={flotante === item.id}
          onOpenChange={(v) => (flotante = v ? item.id : null)}
        >
          <Popover.Trigger
            class="{fila} {dentro || flotante === item.id
              ? 'bg-jade-suave text-tinta'
              : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
            aria-label={item.label}
            {...pista(item.label)}
          >
            <Icono
              nombre={item.icon ?? "folder-outline"}
              tam={19}
              class={dentro ? "text-jade" : ""}
            />
            <span
              class="absolute bottom-1 left-[2.125rem] size-1 rounded-full bg-tinta-3 {suave} starting:opacity-0"
              aria-hidden="true"
            ></span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side={lado === "izquierda" ? "right" : "left"}
              align="start"
              sideOffset={10}
              collisionPadding={12}
              class="z-50 w-60 rounded-lg border border-linea-2 bg-papel p-2 shadow-xl"
            >
              <p class="px-2.5 pt-1 pb-2 text-xs font-medium text-tinta-3">
                {item.label}
              </p>
              <NavArbol
                items={item.children}
                activo={destino}
                alNavegar={() => {
                  flotante = null;
                  alNavegar?.();
                }}
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      {:else if grupo}
        {@const esta = abierto === item.id}
        <button
          type="button"
          class="{fila} text-left {esta
            ? 'bg-jade-suave/45 text-tinta'
            : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
          style:padding-left={sangria(nivel)}
          aria-expanded={esta}
          onclick={() => (abierto = alternar(abierto, item.id))}
        >
          <Icono
            nombre={icono}
            tam={19}
            class="flex-none {item.icon
              ? ''
              : `${suave} ${etiquetas ? 'opacity-0' : ''}`}"
          />
          <span class="flex-1 {rotulo}">{item.label}</span>
          <Icono
            nombre="chevron-right"
            tam={18}
            class="text-tinta-3 transition-[rotate,opacity] mov-200 starting:opacity-0 {esta
              ? 'rotate-90'
              : ''} {etiquetas ? '' : 'opacity-0'}"
          />
        </button>
        {#if esta && etiquetas}
          <div transition:slide={{ duration: duracionPanel(200) }}>
            <NavArbol
              items={item.children}
              nivel={nivel + 1}
              activo={destino}
              {etiquetas}
              {alNavegar}
            />
          </div>
        {/if}
      {:else if href}
        {@const actual = esDestino(href, destino)}
        <a
          {href}
          onclick={alNavegar}
          aria-current={actual ? "page" : undefined}
          aria-label={compacto ? item.label : undefined}
          class="{fila} {actual
            ? 'bg-jade-suave font-medium text-tinta'
            : 'text-tinta-2 hover:bg-realce hover:text-tinta'}"
          style:padding-left={sangria(nivel)}
          {...pista(item.label)}
        >
          {#if actual}<span
              class="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-jade"
            ></span>{/if}
          {#if item.icon}
            <Icono
              nombre={item.icon}
              tam={19}
              class="flex-none {actual ? 'text-jade' : ''}"
            />
          {:else}
            <!-- Sin ícono propio: con textos, un hueco; en «solo íconos», uno genérico. -->
            <Icono
              nombre={icono}
              tam={19}
              class="flex-none {suave} {actual ? 'text-jade' : ''} {etiquetas
                ? 'opacity-0'
                : ''}"
            />
          {/if}
          <span class={rotulo}>{item.label}</span>
        </a>
      {:else}
        <span
          class="{fila} text-tinta-3"
          style:padding-left={sangria(nivel)}
          title="Esta opción del menú necesita datos que el menú no guarda."
        >
          <Icono
            nombre={icono}
            tam={19}
            class="flex-none {item.icon
              ? ''
              : `${suave} ${etiquetas ? 'opacity-0' : ''}`}"
          />
          <span class={rotulo}>{item.label}</span>
        </span>
      {/if}
    </li>
  {/each}
</ul>
