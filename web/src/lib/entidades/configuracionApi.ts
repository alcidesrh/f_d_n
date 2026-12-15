/**
 * Transporte del editor de configuración de entidades (ADR-010, ADR-043):
 * los campos del formulario por GraphQL (`EntityConfiguration.formFields`) y
 * las configuraciones del listado por REST (`/configuracion-listados/{entidad}`).
 */
import { gql } from '#lib/api/graphql.ts'
import { http } from '#lib/api/http.ts'
import type { CampoFormularioDto, ConfigsListadoDto, ConfiguracionDetalleDto, ColumnaDto, OpcionesListado } from '#lib/dominio/entidades/editorConfiguracion.ts'

const CAMPOS = 'id field label position visible kind attrs groupName'

/** Nombres de entidad con configuración guardada, en orden alfabético. */
export async function fetchEntidadesConfigurables(): Promise<string[]> {
  const d = await gql<{ entityConfigurations: Array<{ entityClass: string }> }>('query EntityConfigurationClasses { entityConfigurations { id entityClass } }')
  return (d.entityConfigurations ?? [])
    .map((c) => c.entityClass)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
}

/** `null` si la entidad no tiene configuración guardada (falta `make entity-setup`). */
export async function fetchConfiguracionEntidad(entityClass: string): Promise<ConfiguracionDetalleDto | null> {
  const d = await gql<{ entityConfigurations: ConfiguracionDetalleDto[] }>(
    `query EntityConfigurationByClass($entityClass: String!) { entityConfigurations(entityClass: $entityClass) { id entityClass formFields { ${CAMPOS} } } }`,
    { entityClass },
  )
  return d.entityConfigurations?.[0] ?? null
}

/** Guarda los campos del formulario; el servidor resuelve cada `id` como IRI. */
export async function guardarCamposFormulario(entityClass: string, formFields: CampoFormularioDto[]): Promise<ConfiguracionDetalleDto> {
  const d = await gql<{ updateWithRelationsEntityConfiguration: { entityConfiguration: ConfiguracionDetalleDto } | null }>(
    `mutation UpdateEntityConfigurationFields($input: updateWithRelationsEntityConfigurationInput!) { updateWithRelationsEntityConfiguration(input: $input) { entityConfiguration { id entityClass formFields { ${CAMPOS} } } } }`,
    { input: { entityClass, formFields } },
  )
  const guardada = d.updateWithRelationsEntityConfiguration?.entityConfiguration
  if (!guardada) throw new Error(`El servidor no devolvió la configuración de ${entityClass}.`)
  return guardada
}

const listados = (e: string) => `/configuracion-listados/${encodeURIComponent(e)}`

export const fetchListados = (e: string) => http.get<ConfigsListadoDto>(listados(e))

/** Una nueva, copia de `desde` en columnas y opciones. */
export const crearListado = (e: string, datos: { nombre: string; roles: number[]; desde?: number }) => http.post<ConfigsListadoDto & { creada: number }>(listados(e), datos)

/** Lo que no se manda no cambia. */
export const guardarListado = (e: string, id: number, datos: { nombre?: string; roles?: number[]; listOptions?: OpcionesListado | null; columnas?: ColumnaDto[] }) =>
  http.put<ConfigsListadoDto>(`${listados(e)}/${id}`, datos)

export const eliminarListado = (e: string, id: number) => http.delete<ConfigsListadoDto>(`${listados(e)}/${id}`)
