"use client"

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { MenuIcon } from "lucide-react"
import { useState } from "react"
import { buttonVariants } from "@/components/ui/button"
import { NavLink } from "@/components/ui/nav-link"
import { demos } from "@/data/demos"
import { cn } from "@/lib/utils"

const links = [{ href: "/", title: "Home" }, ...demos].map(({ href, title }) => (
  <NavLink key={href} href={href}>
    {title}
  </NavLink>
))

export function SiteNav() {
  const [open, setOpen] = useState(false)

  return (
    <nav aria-label="Main">
      <div className="hidden flex-wrap items-center gap-2 lg:flex">{links}</div>
      {/* Not a Menu: the agent opens pages by link name, and can't find one inside a closed Menu. */}
      <Collapsible open={open} onOpenChange={setOpen} className="lg:hidden">
        <CollapsibleTrigger className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "-ml-4")}>
          <MenuIcon aria-hidden="true" />
          Menu
        </CollapsibleTrigger>
        <CollapsiblePanel className="-ml-3 mt-2 flex flex-col items-start gap-1" onClick={() => setOpen(false)}>
          {links}
        </CollapsiblePanel>
      </Collapsible>
    </nav>
  )
}
