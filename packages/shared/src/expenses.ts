import type { Item } from "./schemas";

type Purchase = Pick<
  Item,
  "price" | "category" | "purchased_on" | "service_records"
>;

export function expenses(items: Purchase[]) {
  const groups = new Map<
    string,
    { year: string; category: string; price: number; cost: number }
  >();
  let purchases = 0,
    service = 0;
  function group(date: string, category: string) {
    const year = date.slice(0, 4);
    const key = year + ":" + category;
    let row = groups.get(key);
    if (!row) {
      row = { year, category, price: 0, cost: 0 };
      groups.set(key, row);
    }
    return row;
  }
  for (const item of items) {
    const amount = Math.round(item.price * 100);
    purchases += amount;
    group(item.purchased_on, item.category).price += amount;
    for (const entry of item.service_records) {
      const cost = Math.round(entry.cost * 100);
      service += cost;
      group(entry.performed_on, item.category).cost += cost;
    }
  }
  const rows = Array.from(groups.values(), (r) => ({
    ...r,
    price: r.price / 100,
    cost: r.cost / 100,
  })).sort(
    (a, b) =>
      b.year.localeCompare(a.year) ||
      a.category.localeCompare(b.category, "uk"),
  );
  return {
    rows,
    purchases: purchases / 100,
    service: service / 100,
    total: (purchases + service) / 100,
  };
}
