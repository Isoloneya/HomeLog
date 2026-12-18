export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Kyiv" }).format(
    new Date(),
  );
}
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const end = new Date(Date.UTC(y, m + n, 0));
  end.setUTCDate(Math.min(d, end.getUTCDate()));
  return end.toISOString().slice(0, 10);
}
export function warranty(
  item: { purchased_on: string; warranty_months: number },
  now = today(),
) {
  const end = addMonths(item.purchased_on, item.warranty_months);
  const days = (Date.parse(end) - Date.parse(now)) / 86400000;
  return {
    end,
    days,
    status: !item.warranty_months
      ? "Без гарантії"
      : days < 0
        ? "Закінчилась"
        : days <= 30
          ? "Закінчується"
          : "Діє",
  };
}
export function complete(r: { due_on: string; repeat: string }, now = today()) {
  if (r.repeat === "none") return { done: true };
  let n = r.repeat === "month" ? 1 : 12;
  let count = n;
  while (addMonths(r.due_on, count) <= now) count += n;
  return { due_on: addMonths(r.due_on, count) };
}
export const dateLabel = (s: string) => s.split("-").reverse().join(".");
export const money = (n: number) =>
  new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 }).format(n) + " ₴";
