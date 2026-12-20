import {
  addMonths,
  today,
  localRepository,
  CatalogConflict,
  localUser,
  type Snapshot,
  type Item,
} from "@homelog/shared";
const demoUser = localUser;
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

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("homelog-local", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("data");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export const demo = localRepository({
  async read() {
    const db = await database();
    try {
      const data = await new Promise<Snapshot | undefined>(
        (resolve, reject) => {
          const r = db.transaction("data").objectStore("data").get(key);
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        },
      );
      return data ?? JSON.parse(localStorage.getItem(key) || "null") ?? seed();
    } finally {
      db.close();
    }
  },
  async write(data) {
    const db = await database();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("data", "readwrite");
        tx.oncomplete = () => resolve();
        let conflict = false;
        tx.onabort = () =>
          reject(conflict ? new CatalogConflict("outdated") : tx.error);
        const store = tx.objectStore("data");
        const revision =
          (data as Snapshot & { revision?: number }).revision ?? 0;
        const check = store.get("revision");
        check.onsuccess = () => {
          if ((check.result ?? 0) !== revision) {
            conflict = true;
            tx.abort();
            return;
          }
          store.put({ ...data, revision: revision + 1 }, key);
          store.put(revision + 1, "revision");
        };
      });
    } finally {
      db.close();
    }
  },
  id: () => crypto.randomUUID(),
  saveFile: (_, file) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file.body as Blob);
    }),
});
