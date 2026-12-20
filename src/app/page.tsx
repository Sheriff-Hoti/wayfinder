import Link from "next/link"
import { demos } from "@/data/demos"

export default function Home() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">Wayfinder</h1>
      <p className="mt-2 text-(--ui-muted-foreground)">
        A set of demo pages built from accessible UI SDK components. Later, an in-browser model will operate them
        through the agent bridge.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {demos.map((demo) => (
          <li key={demo.href}>
            <Link
              href={demo.href}
              className="block rounded-(--ui-radius) border border-(--ui-border) p-4 hover:bg-(--ui-muted) focus-visible:outline-2 focus-visible:outline-(--ui-ring)"
            >
              <span className="font-medium">{demo.title}</span>
              <span className="mt-1 block text-sm text-(--ui-muted-foreground)">{demo.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
