"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@ui-sdk/react/button"

// A Button rendered as a Link, so the agent bridge can see and press navigation.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const current = usePathname() === href
  return (
    <Button
      render={<Link href={href} />}
      className="no-underline"
      aria-current={current ? "page" : undefined}
      data-variant={current ? "solid" : undefined}
    >
      {children}
    </Button>
  )
}
