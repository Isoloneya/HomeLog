import { test } from "node:test";
import assert from "node:assert/strict";
import {
  empty,
  localRepository,
  defaults,
  type Snapshot,
} from "@homelog/shared";
test("local homes, item, photo, reminders and cascade survive reopening", async () => {
  let saved = JSON.stringify(empty);
  const removed: string[] = [];
  let id = 0;
  const open = () =>
    localRepository({
      read: async () => JSON.parse(saved) as Snapshot,
      write: async (data) => {
        saved = JSON.stringify(data);
      },
      id: () => String(++id),
      saveFile: async (name) => name + ".png",
      removeFile: (name) => removed.push(name),
    });
  const local = open();
  const home = (
    await local.mutate({ table: "homes", home: "", values: { name: "Дім" } })
  ).id!;
  const item = (
    await local.mutate({
      table: "items",
      home,
      values: {
        ...defaults("items"),
        name: "TV",
        room: "Зала",
        category: "Техніка",
      },
    })
  ).id!;
  await Promise.all([
    local.mutate({
      table: "documents",
      home,
      item,
      file: { body: new ArrayBuffer(3), size: 3, type: "image/png" },
      values: { kind: "Фото" },
    }),
    local.mutate({
      table: "reminders",
      home,
      item,
      values: { ...defaults("reminders"), title: "Тест" },
    }),
  ]);
  const row = (await open().load(home)).items[0];
  assert.equal(row.documents[0].file_path, "3.png");
  assert.equal(row.reminders[0].done, false);
  await local.mutate({
    table: "reminders",
    home,
    item,
    id: row.reminders[0].id,
    finish: row.reminders[0],
  });
  assert.equal((await open().load(home)).items[0].reminders[0].done, true);
  await local.mutate({ table: "homes", home: "", id: home, remove: true });
  assert.deepEqual(removed, ["3.png"]);
  assert.deepEqual(await open().load(home), empty);
});
