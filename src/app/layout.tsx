import type { Metadata } from "next"
import { LazyCommandPanel } from "./lazy-command-panel"
import { SiteNav } from "./site-nav"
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
      <body className="flex min-h-full flex-col max-lg:pb-14">
        <header className="border-b px-6 py-3 lg:h-14">
          <SiteNav />
        </header>
        <div className="flex flex-1">
          <main className="flex-1 px-6 py-10">
            <div className="mx-auto w-full max-w-3xl">{children}</div>
          </main>
          <aside
            aria-label="Command panel"
            data-agent-hidden
            className="fixed inset-x-0 bottom-0 z-10 min-h-14 border-t bg-background p-2 text-sm lg:static lg:w-80 lg:shrink-0 lg:border-t-0 lg:border-l lg:p-0"
          >
            <LazyCommandPanel />
          </aside>
        </div>
      </body>
    </html>
  )
}
