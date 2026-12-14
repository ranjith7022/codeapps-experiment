import { getContext } from "@microsoft/power-apps/app"

const API_VERSION = "v9.2"

type DataverseErrorBody = {
  error?: {
    message?: string
  }
}

export type DataverseFetchResult<T> = {
  data: T
  status: number
  url: string
}

export type WhoAmIResponse = {
  BusinessUnitId: string
  UserId: string
  OrganizationId: string
}

export class DataverseWebApiError extends Error {
  readonly status: number
  readonly url: string

  constructor(message: string, status: number, url: string) {
    super(message)
    this.name = "DataverseWebApiError"
    this.status = status
    this.url = url
  }
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

async function getDataverseOrgUrl(): Promise<string> {
  const { app } = await getContext()
  const orgUrl = normalizeBaseUrl(app.dataverseOrgUrl ?? "")
  if (!orgUrl) {
    throw new Error("The Power Apps host did not provide a Dataverse organization URL.")
  }
  return orgUrl
}

function buildApiUrl(orgUrl: string, path: string): string {
  const normalizedPath = path.replace(/^\/+/, "")
  const apiPath = normalizedPath.startsWith("api/data/")
    ? normalizedPath
    : `api/data/${API_VERSION}/${normalizedPath}`
  return `${orgUrl}/${apiPath}`
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined

  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

export async function fetchDataverse<T>(path: string, init: RequestInit = {}): Promise<DataverseFetchResult<T>> {
  const url = buildApiUrl(await getDataverseOrgUrl(), path)
  const headers = new Headers(init.headers)
  headers.set("Accept", "application/json")
  headers.set("OData-Version", "4.0")
  headers.set("OData-MaxVersion", "4.0")
  const accessToken = import.meta.env.VITE_DATAVERSE_ACCESS_TOKEN?.trim()
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`)

  const response = await fetch(url, {
    ...init,
    // Dataverse returns a wildcard CORS origin for this endpoint. Credentialed
    // cross-origin requests cannot be used with that response.
    headers,
  })
  const body = await readResponseBody(response)

  if (!response.ok) {
    const serverMessage = body && typeof body === "object"
      ? (body as DataverseErrorBody).error?.message
      : undefined
    throw new DataverseWebApiError(serverMessage ?? `${response.status} ${response.statusText}`, response.status, url)
  }

  return { data: body as T, status: response.status, url }
}
