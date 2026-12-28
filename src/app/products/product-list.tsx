"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Readout } from "@/components/ui/readout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { categories, filterProducts, products, sortOptions, type Sort } from "@/data/products"

const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

function Picker<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string
  items: readonly T[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select items={[...items]} value={value} onValueChange={(next) => next && onChange(next as T)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item} value={item}>
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

export function ProductList() {
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<string>("All")
  const [sort, setSort] = useState<Sort>("Name")
  const [inStockOnly, setInStockOnly] = useState(false)
  const shown = filterProducts(products, { query, category, sort, inStockOnly })

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Search products</FieldLabel>
          <Input type="search" value={query} onValueChange={setQuery} placeholder="Backpack, jacket…" />
        </Field>
        <Picker label="Category" items={categories} value={category} onChange={setCategory} />
        <Picker label="Sort by" items={sortOptions} value={sort} onChange={setSort} />
      </div>
      <Field orientation="horizontal">
        <Checkbox checked={inStockOnly} onCheckedChange={(next) => setInStockOnly(next === true)} />
        <FieldLabel className="font-normal">In stock only</FieldLabel>
      </Field>

      <Readout
        role="status"
        aria-label="Status"
        value={shown.length === 1 ? "1 product" : `${shown.length} products`}
        render={<p />}
        className="text-sm text-muted-foreground"
      />
      {shown.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map((product) => (
            <li key={product.id}>
              <Readout
                role="group"
                aria-label={product.name}
                value={[product.category, price.format(product.price), product.inStock ? "In stock" : "Sold out"].join(", ")}
                render={<Card size="sm" className="h-full" />}
              >
                <CardHeader>
                  <CardDescription className="text-xs font-medium tracking-wide uppercase">
                    {product.category}
                  </CardDescription>
                  <CardTitle>{product.name}</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between">
                  {price.format(product.price)}
                  <span className={product.inStock ? undefined : "text-muted-foreground"}>
                    {product.inStock ? "In stock" : "Sold out"}
                  </span>
                </CardContent>
              </Readout>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
