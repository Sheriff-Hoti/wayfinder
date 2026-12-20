import type { Metadata } from "next"
import { NavLink } from "@/components/ui/nav-link"
import { demos } from "@/data/demos"
import "./globals.css"

export const metadata: Metadata = {
  title: "Wayfinder",
  description: "Demo pages for an in-browser agent to operate.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="border-b border-(--ui-border) px-6 py-3">
          <nav aria-label="Main" className="flex flex-wrap items-center gap-2">
            <NavLink href="/">Home</NavLink>
            {demos.map((demo) => (
              <NavLink key={demo.href} href={demo.href}>
                {demo.title}
              </NavLink>
            ))}
          </nav>
        </header>
        <div className="flex flex-1">
          <main className="flex-1 px-6 py-8">{children}</main>
          <aside
            aria-label="Command panel"
            className="hidden w-80 shrink-0 border-l border-(--ui-border) p-4 text-sm text-(--ui-muted-foreground) lg:block"
          >
            The AI command panel will live here.
          </aside>
        </div>
      </body>
    </html>
  )
}
