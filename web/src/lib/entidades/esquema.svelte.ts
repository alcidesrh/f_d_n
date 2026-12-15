/**
 * La metadata de las entidades que el backend publica por GraphQL: de la
 * introspección sale qué se lista, qué se filtra, qué se ordena y qué se
 * guarda de cada una. Se pide una vez por pestaña (y se guarda en la sesión
 * del navegador, que se borra al cerrarla): así un despliegue nuevo se ve al
 * abrir otra pestaña.
 */
import { gql } from '#lib/api/graphql.ts'
import { parseIntrospection, type IntrospectionSchemaLike } from '#lib/dominio/entidades/introspeccion.ts'
import type { EntitySchema } from '#lib/dominio/entidades/tipos.ts'

const TIPO = 'kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } }'

const INTROSPECCION = `query Esquema {
  __schema {
    queryType { name }
    mutationType { name }
    types {
      kind
      name
      fields(includeDeprecated: false) { name args { name type { ${TIPO} } } type { ${TIPO} } }
      inputFields { name type { ${TIPO} } }
      interfaces { name }
      enumValues(includeDeprecated: false) { name }
    }
  }
}`

const CLAVE = 'fdn:esquema'

class Esquema {
  entidades = $state.raw<Record<string, EntitySchema>>({})
  cargado = $state(false)
  #pendiente: Promise<Record<string, EntitySchema>> | null = null

  asegurar(): Promise<Record<string, EntitySchema>> {
    if (this.cargado) return Promise.resolve(this.entidades)
    this.#pendiente ??= this.#cargar().finally(() => (this.#pendiente = null))
    return this.#pendiente
  }

  async #cargar() {
    let entidades: Record<string, EntitySchema> | null = null
    try {
      const guardado = sessionStorage.getItem(CLAVE)
      if (guardado) entidades = JSON.parse(guardado) as Record<string, EntitySchema>
    } catch {
      entidades = null
    }
    if (!entidades) {
      const d = await gql<{ __schema: IntrospectionSchemaLike }>(INTROSPECCION)
      entidades = parseIntrospection(d.__schema)
      try {
        sessionStorage.setItem(CLAVE, JSON.stringify(entidades))
      } catch {
        // Sin espacio en la sesión: se vuelve a pedir la próxima vez.
      }
    }
    this.entidades = entidades
    this.cargado = true
    return entidades
  }

  /** Vuelve a pedir la metadata (tras un despliegue con la pestaña abierta). */
  async recargar() {
    try {
      sessionStorage.removeItem(CLAVE)
    } catch {
      // nada que borrar
    }
    this.cargado = false
    return this.asegurar()
  }

  buscar = (nombre: string): EntitySchema | null => this.entidades[nombre] ?? null
}

export const esquema = new Esquema()
