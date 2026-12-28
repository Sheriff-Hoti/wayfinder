import Link from "next/link"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { demos } from "@/data/demos"
import { ExampleCommands } from "./example-commands"

export default function Home() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Wayfinder</h1>
      <p className="mt-2 text-muted-foreground">
        A set of demo pages built from accessible UI SDK components. Use them by hand, or connect
        OpenRouter in the command panel and ask an AI agent to.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {demos.map((demo) => (
          <li key={demo.href}>
            <Link
              href={demo.href}
              className="block h-full rounded-[min(var(--radius-4xl),24px)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Card className="h-full transition-colors hover:bg-muted">
                <CardHeader>
                  <CardTitle>{demo.title}</CardTitle>
                  <CardDescription>{demo.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <ExampleCommands />
    </div>
  )
}
