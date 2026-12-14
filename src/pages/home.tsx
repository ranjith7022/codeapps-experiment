import { useEffect, useState } from "react"
import powerAppsLogo from "/power-apps.svg"
import reactLogo from "@/assets/react.svg"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ModeToggle } from "@/components/mode-toggle"
import { toast } from "sonner"
import { getContext } from "@microsoft/power-apps/app"
import { getPrivilegeTypeName } from "@microsoft/power-apps/data/metadata/dataverse"
import { RetrieveAadUserSetOfPrivilegesByNamesService } from "@/generated/services/RetrieveAadUserSetOfPrivilegesByNamesService"
import { AccountsService } from "@/generated/services/AccountsService"
import { LocalTimeFromUtcTimeService } from "@/generated/services/LocalTimeFromUtcTimeService"
import { RetrieveMissingComponentsService } from "@/generated/services/RetrieveMissingComponentsService"
import { RetrieveAadUserSetOfPrivilegesByIdsService } from "@/generated/services/RetrieveAadUserSetOfPrivilegesByIdsService"
import { QueryScheduleService } from "@/generated/services/QueryScheduleService"
import { RetrieveCurrentOrganizationService } from "@/generated/services/RetrieveCurrentOrganizationService"
import { RetrieveEntityService } from "@/generated/services/RetrieveEntityService"
import { fetchDataverse, type DataverseFetchResult, type WhoAmIResponse } from "@/lib/dataverse-web-api"

const PRIVILEGE = "prvCreateAccount"

type PermState = { loading: boolean; canCreate: boolean | null; raw: unknown; error: string | null }
type TablePrivState = {
  loading: boolean
  createDefined: boolean | null
  createDepth: { basic: boolean; deep: boolean; global: boolean; local: boolean } | null
  types: string[]
  raw: unknown
  error: string | null
}
type DateTimeTestState = { loading: boolean; raw: unknown; error: string | null }
type BinaryTestState = { loading: boolean; raw: unknown; error: string | null }
type GuidCollectionTestState = { loading: boolean; raw: unknown; error: string | null }
type EnumCollectionTestState = { loading: boolean; raw: unknown; error: string | null }
type SingleEnumTestState = { loading: boolean; raw: unknown; error: string | null }
type DirectWebApiState = {
  loading: boolean
  result: DataverseFetchResult<WhoAmIResponse> | null
  error: string | null
}

function extractPrivileges(data: unknown): unknown[] {
  if (!data || typeof data !== "object") return []
  const obj = data as Record<string, unknown>
  for (const key of ["Privileges", "privileges", "value", "Value"]) {
    const v = obj[key]
    if (Array.isArray(v)) return v
  }
  for (const value of Object.values(obj)) {
    if (Array.isArray(value)) return value
  }
  return []
}

function privilegeName(p: unknown): string | undefined {
  if (!p || typeof p !== "object") return undefined
  const obj = p as Record<string, unknown>
  return (obj.PrivilegeName ?? obj.privilegeName ?? obj.Name ?? obj.name) as string | undefined
}

function privilegeTypeName(v: unknown): string {
  try {
    const name = getPrivilegeTypeName(v as never)
    return name ?? String(v)
  } catch {
    return String(v)
  }
}

// The host runtime resolves failed Dataverse calls as `{ success: false, error }`
// instead of rejecting the promise, so a try/catch alone misses inner HTTP errors
// (e.g. a 400 inside a $batch envelope). Unwrap explicitly and throw on failure.
function unwrapResult(result: unknown): unknown {
  const r = result as { success?: boolean; data?: unknown; error?: { message?: string; status?: number } } | null | undefined
  if (r && r.success === false) {
    const status = r.error?.status ?? "unknown"
    const message = r.error?.message ?? "unknown error"
    throw new Error(`Dataverse call failed (status ${status}): ${message}`)
  }
  return r?.data
}

async function fetchZipAsBase64(): Promise<string> {
  const response = await fetch("/test_1_0_0_1.zip")
  if (!response.ok) {
    throw new Error(`Failed to fetch solution zip: ${response.status} ${response.statusText}`)
  }
  const buffer = await response.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ""
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export default function HomePage() {
  const [count, setCount] = useState(0)
  const [perm, setPerm] = useState<PermState>({ loading: true, canCreate: null, raw: null, error: null })
  const [tablePriv, setTablePriv] = useState<TablePrivState>({
    loading: true,
    createDefined: null,
    createDepth: null,
    types: [],
    raw: null,
    error: null,
  })
  const [dateTimeTest, setDateTimeTest] = useState<DateTimeTestState>({ loading: false, raw: null, error: null })
  const [binaryTest, setBinaryTest] = useState<BinaryTestState>({ loading: false, raw: null, error: null })
  const [guidCollectionTest, setGuidCollectionTest] = useState<GuidCollectionTestState>({ loading: false, raw: null, error: null })
  const [enumCollectionTest, setEnumCollectionTest] = useState<EnumCollectionTestState>({ loading: false, raw: null, error: null })
  const [endpointAccessEnumTest, setEndpointAccessEnumTest] = useState<SingleEnumTestState>({ loading: false, raw: null, error: null })
  const [entityFiltersEnumTest, setEntityFiltersEnumTest] = useState<SingleEnumTestState>({ loading: false, raw: null, error: null })
  const [directWebApi, setDirectWebApi] = useState<DirectWebApiState>({ loading: false, result: null, error: null })

  async function runCheck(): Promise<void> {
    try {
      const { user } = await getContext()
      if (!user.objectId) throw new Error("No user objectId in context")
      const result = await RetrieveAadUserSetOfPrivilegesByNamesService.RetrieveAadUserSetOfPrivilegesByNames(
        user.objectId,
        [PRIVILEGE],
      )
      console.log("RetrieveAadUserSetOfPrivilegesByNames raw result:", result)
      const data = unwrapResult(result)
      const list = extractPrivileges(data)
      const canCreate = Array.isArray(list) && list.some((p) => privilegeName(p) === PRIVILEGE)
      setPerm({ loading: false, canCreate, raw: data, error: null })
      toast.success(canCreate ? `User CAN create (has ${PRIVILEGE})` : `User CANNOT create (missing ${PRIVILEGE})`)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("user privilege check failed:", e)
      setPerm({ loading: false, canCreate: null, raw: null, error: message })
      toast.error("User privilege check failed: " + message)
    }
  }

  async function runTableCheck(): Promise<void> {
    try {
      const result = await AccountsService.getMetadata({ metadata: ["Privileges"] })
      console.log("AccountsService.getMetadata(['Privileges']) raw result:", result)
      const data = unwrapResult(result)
      const list = extractPrivileges(data) as Array<Record<string, unknown>>
      const types = list.map((p) => privilegeTypeName(p.PrivilegeType))
      const create = list.find((p) => privilegeTypeName(p.PrivilegeType) === "Create")
      setTablePriv({
        loading: false,
        createDefined: Boolean(create),
        createDepth: create
          ? {
              basic: Boolean(create.CanBeBasic),
              deep: Boolean(create.CanBeDeep),
              global: Boolean(create.CanBeGlobal),
              local: Boolean(create.CanBeLocal),
            }
          : null,
        types,
        raw: data,
        error: null,
      })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("table metadata check failed:", e)
      setTablePriv({ loading: false, createDefined: null, createDepth: null, types: [], raw: null, error: message })
      toast.error("Table metadata check failed: " + message)
    }
  }

  async function runDateTimeTest(): Promise<void> {
    try {
      setDateTimeTest({ loading: true, raw: null, error: null })
      const nowIso = new Date().toISOString()
      const result = await LocalTimeFromUtcTimeService.LocalTimeFromUtcTime(85, nowIso)
      console.log("LocalTimeFromUtcTime raw result:", result)
      const data = unwrapResult(result)
      setDateTimeTest({ loading: false, raw: data, error: null })
      toast.success("LocalTimeFromUtcTime succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("LocalTimeFromUtcTime failed:", e)
      setDateTimeTest({ loading: false, raw: null, error: message })
      toast.error("LocalTimeFromUtcTime failed: " + message)
    }
  }

  async function runBinaryTest(): Promise<void> {
    try {
      setBinaryTest({ loading: true, raw: null, error: null })
      // Use a real managed solution zip instead of fake base64 "Hello World".
      // With the 1.2.7 runtime the schema carries format="binary", so we pass the
      // raw base64 payload; the runtime emits the binary'...' literal and URL-encodes
      // it via an OData parameter alias.
      const zipB64 = await fetchZipAsBase64()
      const result = await RetrieveMissingComponentsService.RetrieveMissingComponents(zipB64)
      console.log("RetrieveMissingComponents raw result:", result)
      const data = unwrapResult(result)
      setBinaryTest({ loading: false, raw: data, error: null })
      toast.success("RetrieveMissingComponents succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("RetrieveMissingComponents failed:", e)
      setBinaryTest({ loading: false, raw: null, error: message })
      toast.error("RetrieveMissingComponents failed: " + message)
    }
  }

  async function runGuidCollectionTest(): Promise<void> {
    try {
      setGuidCollectionTest({ loading: true, raw: null, error: null })
      const { user } = await getContext()
      if (!user.objectId) throw new Error("No user objectId in context")
      // Known privilege ID from earlier prvCreateAccount test.
      // With the 1.2.7 runtime the schema carries type="array", so we pass the raw
      // array; the runtime emits a JSON-array literal and URL-encodes it via an
      // OData parameter alias.
      const result = await RetrieveAadUserSetOfPrivilegesByIdsService.RetrieveAadUserSetOfPrivilegesByIds(
        user.objectId,
        ["d26fe964-230b-42dd-ad93-5cc879de411e"],
      )
      console.log("RetrieveAadUserSetOfPrivilegesByIds raw result:", result)
      const data = unwrapResult(result)
      setGuidCollectionTest({ loading: false, raw: data, error: null })
      toast.success("RetrieveAadUserSetOfPrivilegesByIds succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("RetrieveAadUserSetOfPrivilegesByIds failed:", e)
      setGuidCollectionTest({ loading: false, raw: null, error: message })
      toast.error("RetrieveAadUserSetOfPrivilegesByIds failed: " + message)
    }
  }

  async function runEnumCollectionTest(): Promise<void> {
    try {
      setEnumCollectionTest({ loading: true, raw: null, error: null })
      const { user } = await getContext()
      if (!user.objectId) throw new Error("No user objectId in context")
      // Use the user's objectId as a fake resource id for serialization testing.
      const resourceId = user.objectId
      const now = new Date()
      const start = now.toISOString()
      const end = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()
      // NOTE: Collection(mscrm.*) enum parameters are still not serialized correctly
      // by the 1.2.7 runtime — it emits a JSON array instead of an OData enum
      // collection literal. Passing the raw array here documents the expected pattern,
      // but this call will likely fail until Microsoft adds enum-aware serialization.
      const timeCodes = ["Available"]
      const result = await QueryScheduleService.QuerySchedule(resourceId, start, end, timeCodes)
      console.log("QuerySchedule raw result:", result)
      const data = unwrapResult(result)
      setEnumCollectionTest({ loading: false, raw: data, error: null })
      toast.success("QuerySchedule succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("QuerySchedule failed:", e)
      setEnumCollectionTest({ loading: false, raw: null, error: message })
      toast.error("QuerySchedule failed: " + message)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await Promise.all([runCheck(), runTableCheck()])
      if (cancelled) return
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function runEndpointAccessEnumTest(): Promise<void> {
    try {
      setEndpointAccessEnumTest({ loading: true, raw: null, error: null })
      // Issue microsoft/PowerAppsCodeApps#319 case: a single mscrm.* enum parameter.
      // Codegen types it as "object" (x-ms-csdl-type: mscrm.EndpointAccessType), so the
      // runtime falls through to String(value) and emits it bare via an OData parameter
      // alias. A bare member name ("Default") 404s; the fully-qualified OData enum
      // literal binds correctly. No scheduling/Field Service tables involved.
      const result = await RetrieveCurrentOrganizationService.RetrieveCurrentOrganization(
        "Microsoft.Dynamics.CRM.EndpointAccessType'Default'" as unknown as Record<string, unknown>,
      )
      console.log("RetrieveCurrentOrganization raw result:", result)
      const data = unwrapResult(result)
      setEndpointAccessEnumTest({ loading: false, raw: data, error: null })
      toast.success("RetrieveCurrentOrganization succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("RetrieveCurrentOrganization failed:", e)
      setEndpointAccessEnumTest({ loading: false, raw: null, error: message })
      toast.error("RetrieveCurrentOrganization failed: " + message)
    }
  }

  async function runEntityFiltersEnumTest(): Promise<void> {
    try {
      setEntityFiltersEnumTest({ loading: true, raw: null, error: null })
      // Second single-enum case: EntityFilters flags enum on RetrieveEntity, combined
      // with a plain string (LogicalName), a GUID (MetadataId) and a boolean. Read-only
      // metadata call against the account table — no special tables required. Same
      // fully-qualified enum literal pattern as EndpointAccessType.
      const result = await RetrieveEntityService.RetrieveEntity(
        "Microsoft.Dynamics.CRM.EntityFilters'Attributes'" as unknown as Record<string, unknown>,
        "00000000-0000-0000-0000-000000000000",
        false,
        "account",
      )
      console.log("RetrieveEntity raw result:", result)
      const data = unwrapResult(result)
      setEntityFiltersEnumTest({ loading: false, raw: data, error: null })
      toast.success("RetrieveEntity succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("RetrieveEntity failed:", e)
      setEntityFiltersEnumTest({ loading: false, raw: null, error: message })
      toast.error("RetrieveEntity failed: " + message)
    }
  }

  async function runDirectWebApiCheck(): Promise<void> {
    try {
      setDirectWebApi({ loading: true, result: null, error: null })
      const result = await fetchDataverse<WhoAmIResponse>("WhoAmI")
      console.log("Direct Dataverse Web API WhoAmI result:", result)
      setDirectWebApi({ loading: false, result, error: null })
      toast.success("Direct Dataverse Web API succeeded")
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error("Direct Dataverse Web API failed:", e)
      setDirectWebApi({ loading: false, result: null, error: message })
      toast.error("Direct Dataverse Web API failed: " + message)
    }
  }

  return (
    <div className="h-full grid place-items-center">
      <div className="w-full max-w-7xl px-8 text-center flex flex-col items-center space-y-6">

        <div className="flex items-center justify-center space-x-8">
          <a href="https://github.com/microsoft/PowerAppsCodeApps" target="_blank" rel="noreferrer noopener">
            <img
              src={powerAppsLogo}
              className="h-24 w-24 transition-transform hover:scale-105"
              alt="Power Apps logo"
            />
          </a>
          <a href="https://react.dev" target="_blank" rel="noreferrer noopener">
            <img
              src={reactLogo}
              className="h-24 w-24 transition-transform hover:scale-105 motion-safe:animate-[spin_20s_linear_infinite]"
              alt="React logo"
            />
          </a>
        </div>

        <h1 className="text-5xl leading-tight tracking-tight">Power + Code</h1>

        <Card className="w-full max-w-2xl">
          <CardContent className="flex flex-col items-center space-y-3 text-left">
            <h2 className="text-lg font-semibold">Direct Dataverse Web API</h2>
            <p className="text-sm text-muted-foreground">
              Calls <code>GET /api/data/v9.2/WhoAmI</code> against the organization URL supplied by the Power Apps
              host using the browser&apos;s native <code>fetch</code>. If configured, <code>VITE_DATAVERSE_ACCESS_TOKEN</code>
              is sent as a bearer token.
            </p>
            <Button
              variant="outline"
              onClick={() => void runDirectWebApiCheck()}
              disabled={directWebApi.loading}
            >
              {directWebApi.loading ? "Calling Web API..." : "Call Dataverse Web API"}
            </Button>
            {directWebApi.error && (
              <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {directWebApi.error}</p>
            )}
            {directWebApi.result && (
              <div className="w-full text-sm space-y-1">
                <p>
                  Status: <strong className="text-green-600">{directWebApi.result.status}</strong>
                </p>
                <p className="text-xs text-muted-foreground break-all">{directWebApi.result.url}</p>
                <p>User ID: <code>{directWebApi.result.data.UserId}</code></p>
              </div>
            )}
            <details className="w-full text-xs text-muted-foreground">
              <summary className="cursor-pointer">Raw response</summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                {JSON.stringify(directWebApi.result?.data ?? null, null, 2)}
              </pre>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col items-center space-y-4">
            <Button variant="outline" onClick={() => setCount((c) => c + 1)}>
              count is {count}
            </Button>
            <p className="text-sm text-muted-foreground">
              Edit <code className="text-foreground">src/App.tsx</code> and save to test HMR
            </p>
          </CardContent>
        </Card>

        <div className="w-full max-w-2xl grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">User can create? (account)</h2>
              <p className="text-sm text-muted-foreground">
                <code>RetrieveAadUserSetOfPrivilegesByNames(objectId, ["{PRIVILEGE}"])</code> — targeted
                single-privilege check (canvas <code>DataSourceInfo(CreatePermission)</code> equivalent).
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setPerm((p) => ({ ...p, loading: true, error: null }))
                  void runCheck()
                }}
                disabled={perm.loading}
              >
                {perm.loading ? "Checking…" : "Re-check user"}
              </Button>
              {perm.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {perm.error}</p>
              )}
              {perm.canCreate !== null && (
                <p className="text-sm">
                  Result: <strong>{perm.canCreate ? "CAN create account" : "CANNOT create account"}</strong>
                </p>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(perm.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">Table defines create? (account)</h2>
              <p className="text-sm text-muted-foreground">
                <code>AccountsService.getMetadata(["{`{ metadata: ['Privileges'] }`}"])</code> — the table&apos;s
                privilege definitions (not the user&apos;s grant).
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setTablePriv((p) => ({ ...p, loading: true, error: null }))
                  void runTableCheck()
                }}
                disabled={tablePriv.loading}
              >
                {tablePriv.loading ? "Checking…" : "Re-check table"}
              </Button>
              {tablePriv.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {tablePriv.error}</p>
              )}
              {tablePriv.createDefined !== null && (
                <div className="text-sm space-y-1">
                  <p>
                    Create privilege defined: <strong>{tablePriv.createDefined ? "yes" : "no"}</strong>
                  </p>
                  {tablePriv.createDepth && (
                    <p className="text-xs text-muted-foreground">
                      depth: basic={String(tablePriv.createDepth.basic)}, deep={String(tablePriv.createDepth.deep)},
                      global={String(tablePriv.createDepth.global)}, local={String(tablePriv.createDepth.local)}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">all types: {tablePriv.types.join(", ") || "none"}</p>
                </div>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(tablePriv.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">DateTimeOffset serialization test</h2>
              <p className="text-sm text-muted-foreground">
                <code>LocalTimeFromUtcTime(TimeZoneCode=85, UtcTime=new Date().toISOString())</code>. The
                regenerated 1.2.7 schema carries <code>format="datetimeoffset"</code> for <code>UtcTime</code>,
                so the runtime emits an unquoted ISO-8601 literal via an OData parameter alias.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setDateTimeTest((p) => ({ ...p, loading: true, error: null }))
                  void runDateTimeTest()
                }}
                disabled={dateTimeTest.loading}
              >
                {dateTimeTest.loading ? "Testing…" : "Test DateTimeOffset"}
              </Button>
              {dateTimeTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {dateTimeTest.error}</p>
              )}
              {dateTimeTest.raw !== null && (
                <p className="text-sm">
                  Result: <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(dateTimeTest.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">Edm.Binary serialization test</h2>
              <p className="text-sm text-muted-foreground">
                <code>RetrieveMissingComponents(CustomizationFile=binary&apos;...&apos;)</code> using a real
                solution zip (<code>test_1_0_0_1.zip</code>). The regenerated 1.2.7 schema carries{" "}
                <code>format="binary"</code>, so the runtime emits the <code>binary&apos;...&apos;</code> literal
                and URL-encodes it via an OData parameter alias (no more 260-char segment limit).
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setBinaryTest((p) => ({ ...p, loading: true, error: null }))
                  void runBinaryTest()
                }}
                disabled={binaryTest.loading}
              >
                {binaryTest.loading ? "Testing…" : "Test Edm.Binary"}
              </Button>
              {binaryTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {binaryTest.error}</p>
              )}
              {binaryTest.raw !== null && (
                <p className="text-sm">
                  Result: <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(binaryTest.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">Collection(Edm.Guid) serialization test</h2>
              <p className="text-sm text-muted-foreground">
                <code>RetrieveAadUserSetOfPrivilegesByIds(objectId, [privilegeId])</code>. Tests whether a
                collection of GUIDs is serialized correctly in the OData function URL.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setGuidCollectionTest((p) => ({ ...p, loading: true, error: null }))
                  void runGuidCollectionTest()
                }}
                disabled={guidCollectionTest.loading}
              >
                {guidCollectionTest.loading ? "Testing…" : "Test Collection(Edm.Guid)"}
              </Button>
              {guidCollectionTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {guidCollectionTest.error}</p>
              )}
              {guidCollectionTest.raw !== null && (
                <p className="text-sm">
                  Result: <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(guidCollectionTest.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">Collection(mscrm.*) enum serialization test</h2>
              <p className="text-sm text-muted-foreground">
                <code>QuerySchedule(ResourceId, Start, End, TimeCodes)</code> with{" "}
                <code>TimeCodes: Collection(mscrm.TimeCode)</code>. Tests whether an enum collection is
                serialized correctly in the OData function URL.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setEnumCollectionTest((p) => ({ ...p, loading: true, error: null }))
                  void runEnumCollectionTest()
                }}
                disabled={enumCollectionTest.loading}
              >
                {enumCollectionTest.loading ? "Testing…" : "Test Collection(enum)"}
              </Button>
              {enumCollectionTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">Error: {enumCollectionTest.error}</p>
              )}
              {enumCollectionTest.raw !== null && (
                <p className="text-sm">
                  Result: <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              <details className="w-full text-xs text-muted-foreground">
                <summary className="cursor-pointer">Raw response</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                  {JSON.stringify(enumCollectionTest.raw, null, 2)}
                </pre>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col items-center space-y-3 text-left">
              <h2 className="text-lg font-semibold">mscrm.* single-enum serialization test</h2>
              <p className="text-sm text-muted-foreground">
                Two read-only functions with a single enum parameter (issue{" "}
                <code>#319</code>), no scheduling/Field Service tables required. Codegen types enum params
                as <code>object</code>, so the runtime emits the value bare via an OData parameter alias.
                Passing a bare member name (<code>&quot;Default&quot;</code>) fails with 404; the working
                pattern is the fully-qualified literal{" "}
                <code>&quot;Microsoft.Dynamics.CRM.&lt;Enum&gt;&apos;&lt;Member&gt;&apos;&quot;</code>.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEndpointAccessEnumTest((p) => ({ ...p, loading: true, error: null }))
                    void runEndpointAccessEnumTest()
                  }}
                  disabled={endpointAccessEnumTest.loading}
                >
                  {endpointAccessEnumTest.loading ? "Testing…" : "EndpointAccessType"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEntityFiltersEnumTest((p) => ({ ...p, loading: true, error: null }))
                    void runEntityFiltersEnumTest()
                  }}
                  disabled={entityFiltersEnumTest.loading}
                >
                  {entityFiltersEnumTest.loading ? "Testing…" : "EntityFilters"}
                </Button>
              </div>
              {endpointAccessEnumTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">
                  EndpointAccessType — Error: {endpointAccessEnumTest.error}
                </p>
              )}
              {endpointAccessEnumTest.raw !== null && (
                <p className="text-sm">
                  EndpointAccessType (RetrieveCurrentOrganization(&quot;Default&quot;)):{" "}
                  <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              {entityFiltersEnumTest.error && (
                <p className="text-sm bg-destructive/10 rounded px-2 py-1">
                  EntityFilters — Error: {entityFiltersEnumTest.error}
                </p>
              )}
              {entityFiltersEnumTest.raw !== null && (
                <p className="text-sm">
                  EntityFilters (RetrieveEntity(&quot;Attributes&quot;, account)):{" "}
                  <strong className="text-green-600">succeeded</strong>
                </p>
              )}
              {(endpointAccessEnumTest.raw !== null || entityFiltersEnumTest.raw !== null) && (
                <details className="w-full text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Raw response</summary>
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all text-left">
                    {JSON.stringify(endpointAccessEnumTest.raw ?? entityFiltersEnumTest.raw, null, 2)}
                  </pre>
                </details>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center justify-center gap-4">
          <Button variant="outline" onClick={() => toast.info("Hello from Power Apps!")}>
            !
          </Button>
          <ModeToggle />
        </div>

        <p className="text-muted-foreground text-sm">
          Click on the Power Apps and React logos to learn more
        </p>
      </div>
    </div>
  )
}
