import { schemas, fileSchema, invalidPhoto } from "../schemas";
import { complete } from "../warranty";
import type { Change, Snapshot } from "./repository";

export const localUser = "demo";

type LocalStore = {
  read(): Promise<Snapshot>;
  write(data: Snapshot): Promise<void>;
  id(): string;
  saveFile(id: string, file: NonNullable<Change["file"]>): Promise<string>;
  removeFile?(path: string): void;
};

export class CatalogConflict extends Error {}
let pending = Promise.resolve();

export function localRepository(store: LocalStore) {
  async function mutate(c: Change) {
    const data = await store.read();
    const { table, id, home, item, file } = c;
    if (table === "invites" || table === "home_members") throw Error();
    const parent = data.items.find(
      (i) =>
        i.home_id === home &&
        (item
          ? i.id === item
          : table === "reminders" &&
            !!id &&
            i.reminders.some((r) => r.id === id)),
    );
    if (table !== "homes" && !data.homes.some((h) => h.id === home))
      throw Error();
    const list: Record<string, unknown>[] | undefined =
      table === "homes" || table === "items" ? data[table] : parent?.[table];
    if (!list) throw Error();
    const target = list.find((row) => row.id === id);
    if (id && (!target || (table === "items" && target.home_id !== home)))
      throw Error();
    if (c.remove) {
      if (!target) throw Error();
      const paths = data.items.flatMap((i) =>
        i.documents.map((d) => d.file_path),
      );
      list.splice(list.indexOf(target), 1);
      if (table === "homes")
        data.items = data.items.filter((i) => i.home_id !== id);
      await store.write(data);
      if (store.removeFile) {
        const retained = new Set(
          data.items.flatMap((i) => i.documents.map((d) => d.file_path)),
        );
        for (const path of paths)
          if (!retained.has(path)) store.removeFile(path);
      }
      return { id };
    }
    const values = c.finish
      ? complete(c.finish)
      : schemas[table].parse(c.values);
    if (target) {
      if (
        c.original &&
        Object.keys(values).some((key) => target[key] !== c.original?.[key])
      )
        throw Error("outdated");
      if (
        table === "documents" &&
        invalidPhoto(c.values?.kind, target.file_path)
      )
        throw Error("photo_type");
      if (
        c.finish &&
        (target.due_on !== c.finish.due_on ||
          target.repeat !== c.finish.repeat ||
          target.done)
      )
        throw Error("outdated");
      Object.assign(target, values);
      await store.write(data);
      return { id };
    }
    const rowId = store.id();
    const row: Record<string, unknown> = { ...values, id: rowId };
    if (table === "homes") row.created_by = localUser;
    else if (table === "items")
      Object.assign(row, {
        created_by: localUser,
        home_id: home,
        documents: [],
        reminders: [],
        service_records: [],
      });
    else row.item_id = item;
    if (table === "reminders") row.done = false;
    let savedPath: string | undefined;
    if (table === "documents" || (table === "items" && file)) {
      if (
        !file ||
        !fileSchema.safeParse(file).success ||
        ((table === "items" || row.kind === "Фото") &&
          file.type === "application/pdf")
      )
        throw Error("file");
      const documentId = table === "items" ? store.id() : rowId;
      savedPath = await store.saveFile(documentId, file);
      if (table === "items")
        row.documents = [
          {
            id: documentId,
            kind: "Фото",
            item_id: rowId,
            file_path: savedPath,
          },
        ];
      else row.file_path = savedPath;
    }
    list.push(row);
    try {
      await store.write(data);
    } catch (e) {
      if (savedPath) store.removeFile?.(savedPath);
      throw e;
    }
    return { id: rowId };
  }
  return {
    async load(home: string) {
      await pending;
      const data = await store.read();
      return { ...data, items: data.items.filter((i) => i.home_id === home) };
    },
    mutate(change: Change) {
      const result = pending.then(async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            return await mutate(change);
          } catch (error) {
            if (!(error instanceof CatalogConflict) || attempt >= 9)
              throw error;
          }
        }
      });
      pending = result.then(
        () => {},
        () => {},
      );
      return result;
    },
    async signed(path: string) {
      return path;
    },
  };
}
