import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addMonths,
  complete,
  warranty,
  schemas,
  defaults,
  fileSchema,
} from "@homelog/shared";
test("calendar clamps and inclusive warranty limits", () => {
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(addMonths("2024-02-29", 12), "2025-02-28");
  const check = (now: string) =>
    warranty({ purchased_on: "2025-01-31", warranty_months: 12 }, now).status;
  assert.deepEqual(
    ["2025-12-31", "2026-01-01", "2026-01-31", "2026-02-01"].map(check),
    ["Діє", "Закінчується", "Закінчується", "Закінчилась"],
  );
});
test("repeat skips missed cycles", () => {
  for (const [repeat, expected] of [
    ["none", { done: true }],
    ["month", { due_on: "2026-02-28" }],
    ["year", { due_on: "2027-01-31" }],
  ] as const)
    assert.deepEqual(
      complete({ due_on: "2025-01-31", repeat }, "2026-02-01"),
      expected,
    );
});
test("input boundaries", () => {
  const valid = {
    ...defaults("items"),
    name: "TV",
    room: "A",
    category: "B",
    price: "10000000",
    warranty_months: "120",
  };
  assert.ok(schemas.items.safeParse(valid).success);
  for (const extra of [
    { price: "" },
    { name: "x" },
    { price: "10000001" },
    { price: "-1" },
    { warranty_months: "1.1" },
    { warranty_months: "121" },
    { purchased_on: "2099-01-01" },
  ])
    assert.ok(!schemas.items.safeParse({ ...valid, ...extra }).success);
  assert.ok(
    !schemas.reminders.safeParse({
      title: "XX",
      due_on: "2000-01-01",
      repeat: "year",
    }).success,
  );
  assert.ok(
    fileSchema.safeParse({ type: "application/pdf", size: 10485760 }).success,
  );
  assert.ok(
    !fileSchema.safeParse({ type: "image/jpeg", size: 10485761 }).success,
  );
  assert.ok(!fileSchema.safeParse({ type: "image/svg+xml", size: 1 }).success);
});
