import type { Metadata } from "next"
import { NavLink } from "@/components/ui/nav-link"
import { demos } from "@/data/demos"
import { LazyCommandPanel } from "./lazy-command-panel"
import "./globals.css"
import { Geist, Geist_Mono } from "next/font/google";
import { cn } from "@/lib/utils";

const geistMonoHeading = Geist_Mono({subsets:['latin'],variable:'--font-heading'});

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "Wayfinder",
  description: "Demo pages for an in-browser agent to operate.",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("h-full antialiased", "font-sans", geist.variable, geistMonoHeading.variable)}>
      <body className="flex min-h-full flex-col">
        <header className="border-b px-6 py-3">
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
          <main className="flex-1 px-6 py-10">
            <div className="mx-auto w-full max-w-3xl">{children}</div>
          </main>
          <aside
            aria-label="Command panel"
            data-agent-hidden
            className="hidden w-80 shrink-0 border-l p-4 text-sm lg:block"
          >
            <LazyCommandPanel />
          </aside>
        </div>
      </body>
    </html>
  )
}
