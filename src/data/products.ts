export type Product = { id: string; name: string; category: string; price: number; inStock: boolean }

export const products: readonly Product[] = [
  { id: "p1", name: "Trail Backpack", category: "Bags", price: 89, inStock: true },
  { id: "p2", name: "City Tote", category: "Bags", price: 45, inStock: false },
  { id: "p3", name: "Rain Shell Jacket", category: "Clothing", price: 129, inStock: true },
  { id: "p4", name: "Merino Base Layer", category: "Clothing", price: 64, inStock: true },
  { id: "p5", name: "Wool Beanie", category: "Clothing", price: 22, inStock: false },
  { id: "p6", name: "Steel Water Bottle", category: "Gear", price: 28, inStock: true },
  { id: "p7", name: "Headlamp", category: "Gear", price: 35, inStock: true },
  { id: "p8", name: "Camp Stove", category: "Gear", price: 74, inStock: false },
]

export const categories = ["All", "Bags", "Clothing", "Gear"] as const
export const sortOptions = ["Name", "Price: low to high", "Price: high to low"] as const
export type Sort = (typeof sortOptions)[number]

const compare: Record<Sort, (a: Product, b: Product) => number> = {
  Name: (a, b) => a.name.localeCompare(b.name),
  "Price: low to high": (a, b) => a.price - b.price,
  "Price: high to low": (a, b) => b.price - a.price,
}

export function filterProducts(
  list: readonly Product[],
  { query, category, sort, inStockOnly }: { query: string; category: string; sort: Sort; inStockOnly: boolean },
) {
  const words = query.trim().toLowerCase()
  return list
    .filter(
      (p) =>
        (category === "All" || p.category === category) &&
        (!inStockOnly || p.inStock) &&
        p.name.toLowerCase().includes(words),
    )
    .sort(compare[sort])
}
