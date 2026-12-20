import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CatalogConflict,
  defaults,
  empty,
  expenses,
  localRepository,
  localUser,
  validate,
  type Snapshot,
} from "@homelog/shared";

function fixture() {
  const home = "home";
  let data: Snapshot = {
    ...empty,
    homes: [{ id: home, name: "Дім", created_by: localUser }],
  };
  let fail = false,
    conflict = false,
    n = 0;
  const files = new Set<string>();
  const open = () =>
    localRepository({
      read: async () => structuredClone(data),
      write: async (next) => {
        if (fail) throw Error("disk");
        if (conflict) {
          conflict = false;
          data.homes.push({ id: "other", name: "Дача", created_by: localUser });
          throw new CatalogConflict();
        }
        data = next;
      },
      id: () => String(++n),
      saveFile: async (id, file) => {
        const name = id + "." + file.type.split("/")[1];
        files.add(name);
        return name;
      },
      removeFile: (name) => files.delete(name),
    });
  const item = {
    home,
    table: "items" as const,
    values: {
      ...defaults("items"),
      name: "Кавоварка",
      category: "Техніка",
      room: "Кухня",
    },
  };
  return {
    home,
    open,
    item,
    files,
    setFail: (v: boolean) => {
      fail = v;
    },
    collide: () => {
      conflict = true;
    },
  };
}
const image = { type: "image/png", size: 4, body: new ArrayBuffer(4) };
test("global reminders can be changed, completed and removed within their home", async () => {
  const f = fixture(),
    db = f.open(),
    home = f.home;
  const item = (await db.mutate(f.item)).id!;
  const table = "reminders";
  const initial = { ...defaults(table), title: "Фільтр" };
  const id = (await db.mutate({ table, home, item, values: initial })).id!;
  const load = async () => (await db.load(home)).items[0].reminders;
  await db.mutate({ table, home, id, values: { ...initial, title: "Заміна" } });
  const [r] = await load();
  assert.equal(r.title, "Заміна");
  await assert.rejects(db.mutate({ table, home: "other", id, remove: true }));
  await db.mutate({ table, home, id, finish: r });
  assert.ok((await load())[0].done);
  await db.mutate({ table, home, id, remove: true });
  assert.deepEqual(await load(), []);
});
test("reclassifying PDF as a photo leaves original intact", async () => {
  const f = fixture(),
    db = f.open(),
    home = f.home;
  const item = (await db.mutate(f.item)).id!;
  const table = "documents";
  const id = (
    await db.mutate({
      table,
      item,
      home,
      file: { ...image, type: "application/pdf" },
      values: { kind: "Чек" },
    })
  ).id!;
  await assert.rejects(
    db.mutate({ table, item, home, id, values: { kind: "Фото" } }),
    /photo_type/,
  );
  assert.equal((await db.load(home)).items[0].documents[0].kind, "Чек");
});
test("parallel stores, conflicting writes and stale edits", async () => {
  const f = fixture(),
    a = f.open(),
    b = f.open();
  f.collide();
  await Promise.all([a.mutate(f.item), b.mutate(f.item)]);
  const state = await a.load(f.home);
  assert.equal(state.homes.length, 2);
  assert.equal(state.items.length, 2);
  const original = state.items[0];
  const edit = {
    ...f.item,
    id: original.id,
    original,
    values: { ...f.item.values, name: "Оновлено" },
  };
  await a.mutate(edit);
  await assert.rejects(
    b.mutate({ ...edit, values: f.item.values }),
    /outdated/,
  );
  assert.equal((await b.load(f.home)).items[0].name, "Оновлено");
});
test("item and photo are saved together, with rollback and retry", async () => {
  const f = fixture(),
    db = f.open();
  f.setFail(true);
  const change = { ...f.item, file: image };
  await assert.rejects(db.mutate(change), /disk/);
  assert.equal(f.files.size, 0);
  assert.equal((await db.load(f.home)).items.length, 0);
  f.setFail(false);
  await db.mutate(change);
  assert.equal((await db.load(f.home)).items[0].documents.length, 1);
  assert.equal(f.files.size, 1);
});
test("home rename, owner and removal survive reload", async () => {
  const f = fixture();
  await f
    .open()
    .mutate({
      home: "",
      id: f.home,
      table: "homes",
      values: { name: "Квартира" },
    });
  assert.deepEqual((await f.open().load("")).homes, [
    { id: f.home, name: "Квартира", created_by: localUser },
  ]);
  await f.open().mutate({ home: "", id: f.home, table: "homes", remove: true });
  assert.deepEqual((await f.open().load("")).homes, []);
});
test("numeric validation is localized", () => {
  for (const [table, key] of [
    ["items", "price"],
    ["items", "warranty_months"],
    ["service_records", "cost"],
  ] as const) {
    for (const value of ["", "   ", "0x64", "1e4"])
      assert.equal(
        validate(table, { ...defaults(table), [key]: value })[key],
        "Вкажіть число",
      );
  }
});
test("expenses use purchase and service years independently and sum cents", () => {
  const item = {
    category: "Кухня",
    price: 0.1,
    purchased_on: "2024-04-01",
    service_records: [
      {
        id: "r",
        description: "Сервіс",
        performed_on: "2025-03-16",
        cost: 31.02,
      },
    ],
  };
  const result = expenses([
    item,
    { ...item, price: 0.2, service_records: [] },
    { ...item, category: "Світло", price: 50, service_records: [] },
  ]);
  assert.equal(result.purchases, 50.3);
  assert.equal(result.service, 31.02);
  assert.equal(result.total, 81.32);
  assert.deepEqual(result.rows, [
    { year: "2025", category: "Кухня", price: 0, cost: 31.02 },
    { year: "2024", category: "Кухня", price: 0.3, cost: 0 },
    { year: "2024", category: "Світло", price: 50, cost: 0 },
  ]);
  assert.equal(expenses([]).total, 0);
});
