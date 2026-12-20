import assert from "node:assert/strict"
import { test } from "node:test"
import { filterProducts, products } from "./products.ts"

const names = (options: Parameters<typeof filterProducts>[1]) => filterProducts(products, options).map((p) => p.name)

test("filters by category, stock and search words, then sorts", () => {
  assert.deepEqual(names({ query: "", category: "Gear", sort: "Price: high to low", inStockOnly: true }), [
    "Headlamp",
    "Steel Water Bottle",
  ])
  assert.deepEqual(names({ query: "  LAYER ", category: "All", sort: "Name", inStockOnly: false }), [
    "Merino Base Layer",
  ])
})

test("leaves the shared list in its original order", () => {
  names({ query: "", category: "All", sort: "Price: low to high", inStockOnly: false })
  assert.equal(products[0]?.name, "Trail Backpack")
})
