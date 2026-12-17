/** GraphQL de API Platform: las colecciones llegan como `{ collection, paginationInfo { totalCount } }`. */
import { config } from './config'
import { HttpError, cabeceras } from './http'

export async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(config.graphqlUrl, {
    method: 'POST',
    headers: cabeceras({ 'Content-Type': 'application/json', Accept: 'application/json' }),
    body: JSON.stringify({ query, variables }),
  })
  const cuerpo = (await res.json().catch(() => null)) as { data?: T; errors?: Array<{ message: string }> } | null
  if (!res.ok || cuerpo?.errors?.length) {
    throw new HttpError(res.status, cuerpo, cuerpo?.errors?.[0]?.message ?? `El servidor respondió ${res.status}.`)
  }
  return cuerpo!.data as T
}
