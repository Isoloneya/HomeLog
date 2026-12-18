import {
  addMonths,
  today,
  schemas,
  complete,
  type Snapshot,
  type Change,
  type Item,
} from "@homelog/shared";
export const demoUser = "demo";
const key = "homelog:demo:1";
function seed() {
  const date = today();
  const soon = new Date(Date.parse(date) + 14 * 86400000)
    .toISOString()
    .slice(0, 10);
  const items = [
    ["Кавомашина", "DeLonghi", "Magnifica S", "Кухня", "Техніка", 15999, -6],
    ["Навушники", "Sony", "WH-1000XM5", "Кабінет", "Електроніка", 12490, -23],
    ["Пральна машина", "Bosch", "Serie 6", "Ванна", "Техніка", 23400, -9],
    ["Настільна лампа", "IKEA", "FORSÅ", "Кабінет", "Освітлення", 1899, -32],
    ["Телевізор", "Samsung", "The Frame", "Вітальня", "Електроніка", 32900, -4],
    ["Тостер", "Smeg", "TSF01", "Кухня", "Техніка", 5800, -3],
    ["Колонка", "Marshall", "Acton III", "Вітальня", "Електроніка", 11700, -2],
    ["Холодильник", "LG", "DoorCooling", "Кухня", "Техніка", 27900, -8],
  ].map(([name, brand, model, room, category, price, offset], index) => ({
    name,
    brand,
    model,
    room,
    category,
    price,
    id: "sample" + index,
    home_id: "demo",
    created_by: demoUser,
    barcode: "",
    warranty_months: 24,
    purchased_on: addMonths(
      index === 1 ? soon : date,
      index === 1 ? -24 : Number(offset),
    ),
    documents: [],
    service_records:
      index === 0
        ? [
            {
              id: "s",
              performed_on: date,
              description: "Декальцинація",
              cost: 450,
            },
          ]
        : [],
    reminders: [0, 2].includes(index)
      ? [
          {
            id: "r" + index,
            item_id: "sample" + index,
            title: index ? "Очищення фільтра" : "Замінити фільтр",
            due_on: index ? soon : date,
            repeat: "month",
            done: false,
          },
        ]
      : [],
  })) as Item[];
  return {
    homes: [{ id: "demo", name: "Моя квартира", created_by: demoUser }],
    members: [{ user_id: demoUser, role: "owner" }],
    items,
    invites: [],
  } as Snapshot;
}
function read(): Snapshot {
  return JSON.parse(localStorage.getItem(key) || "null") || seed();
}
export const demo = {
  async load(home: string) {
    const data = read();
    return { ...data, items: data.items.filter((i) => i.home_id === home) };
  },
  async signed(path: string) {
    return path;
  },
  async mutate(c: Change) {
    const data = read();
    const { table, id, home, item, file } = c;
    if (table === "invites" || table === "home_members") throw Error();
    const list: Record<string, unknown>[] =
      table === "homes" || table === "items"
        ? data[table]
        : data.items.find((i) => i.id === item)![table];
    if (c.remove) {
      const index = list.findIndex((r) => r.id === id);
      if (index < 0) throw Error();
      list.splice(index, 1);
      if (table === "homes")
        data.items = data.items.filter((i) => i.home_id !== id);
    } else {
      const values = c.finish
        ? complete(c.finish)
        : schemas[table].parse(c.values);
      if (id)
        Object.assign(
          list.find((r) => r.id === id)!,
          values,
        );
      else {
        const row = {
          ...values,
          id: crypto.randomUUID(),
          created_by: demoUser,
          item_id: item,
          home_id: home,
          documents: [],
          reminders: [],
          service_records: [],
          file_path: "",
        };
        if (file)
          row.file_path = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = reject;
            r.readAsDataURL(file.body as Blob);
          });
        list.push(row);
      }
    }
    localStorage.setItem(key, JSON.stringify(data));
  },
};
