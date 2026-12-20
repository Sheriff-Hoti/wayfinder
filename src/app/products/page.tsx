import type { Metadata } from "next"
import { ProductList } from "./product-list"

export const metadata: Metadata = { title: "Products · Wayfinder" }

export default function ProductsPage() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Products</h1>
      <p className="mt-2 text-muted-foreground">Search, filter and sort the catalog.</p>
      <ProductList />
    </div>
  )
}
