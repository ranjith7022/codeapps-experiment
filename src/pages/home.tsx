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

  async function runCheck(): Promise<void> {
    try {
      const { user } = await getContext()
      if (!user.objectId) throw new Error("No user objectId in context")
      const result = await RetrieveAadUserSetOfPrivilegesByNamesService.RetrieveAadUserSetOfPrivilegesByNames(
        user.objectId,
        encodeURIComponent(JSON.stringify([PRIVILEGE])),
      )
      console.log("RetrieveAadUserSetOfPrivilegesByNames raw result:", result)
      const data = (result as { data?: unknown }).data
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
      const data = (result as { data?: unknown }).data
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
