import { useEffect, useState } from "react"
import { Outlet, NavLink } from "react-router-dom"
import { getContext } from "@microsoft/power-apps/app"

type LayoutProps = { showHeader?: boolean }

export default function Layout({ showHeader = true }: LayoutProps) {
  const [appUrl, setAppUrl] = useState<string>()
  const [dataverseOrgUrl, setDataverseOrgUrl] = useState<string>()

  useEffect(() => {
    let cancelled = false

    void getContext().then(({ app }) => {
      if (!cancelled) {
        setAppUrl(app.appUrl)
        setDataverseOrgUrl(app.dataverseOrgUrl)
      }
    })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="min-h-dvh flex flex-col">
      {showHeader && (
        <header className="h-14 border-b flex items-center">
          <div className="mx-auto w-full max-w-7xl px-6 flex items-center justify-between">
            <nav className="flex items-center gap-4">
              <div className="flex items-center">
                <NavLink to="/" end
                  className={({ isActive }) =>
                    `text-sm text-muted-foreground hover:text-foreground ${isActive ? "text-foreground font-medium" : ""}`
                  }
                >
                  Home
                </NavLink>
                <div className="ml-4 text-sm text-muted-foreground">
                  App URL: {appUrl ? (
                    <a href={appUrl} className="text-foreground hover:text-underline">
                      {appUrl}
                    </a>
                  ) : (
                    <span className="text-foreground">Unavailable</span>
                  )}
                </div>
                <div className="ml-4 text-sm text-muted-foreground">
                  Dataverse URL: {dataverseOrgUrl ? (
                    <a href={dataverseOrgUrl} className="text-foreground hover:text-underline">
                      {dataverseOrgUrl}
                    </a>
                  ) : (
                    <span className="text-foreground">Unavailable</span>
                  )}
                </div>
              </div>
            </nav>
          </div>
        </header>
      )}

      <main className="flex-1 flex">
        <div className="flex-1 mx-auto w-full max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}