"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"

// A Button rendered as a Link, so the agent bridge can see and press navigation.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const current = usePathname() === href
  return (
    <Button
      render={<Link href={href} />}
      variant={current ? "secondary" : "ghost"}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </Button>
  )
}
