import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  schemas,
  fileSchema,
  type Home,
  type Item,
  type Table,
  type Reminder,
} from "../schemas";
import { complete } from "../warranty";
export { createClient };
export type Member = { user_id: string; role: string };
export type Invite = { id: string; token: string; expires_at: string };
export type Snapshot = {
  homes: Home[];
  items: Item[];
  members: Member[];
  invites: Invite[];
};
export type Attachment = {
  type: string;
  size: number;
  body: Blob | ArrayBuffer;
};
export type Change = {
  table: Table | "invites" | "home_members";
  id?: string;
  values?: Record<string, string>;
  original?: Record<string, unknown>;
  home: string;
  item?: string;
  finish?: Reminder;
  file?: Attachment;
  remove?: boolean;
};
export const empty: Snapshot = {
  homes: [],
  items: [],
  members: [],
  invites: [],
};
export function message(e: unknown) {
  const error = e as { code?: string; message?: string };
  if (error.message === "photo_type") return "Для фото виберіть JPEG або PNG.";
  if (error.message === "outdated")
    return "Запис змінився. Оновіть каталог і спробуйте ще раз.";
  if (e instanceof Error && e.name === "QuotaExceededError")
    return "Бракує місця. Звільніть пам’ять і спробуйте ще раз.";
  if (error.message === "push_project_missing")
    return "Для сповіщень потрібно підключити проєкт Expo EAS.";
  if (error.message === "push_permission_denied")
    return "Дозвольте сповіщення для HomeLog у налаштуваннях пристрою.";
  if (error.message === "invalid_invite" || error.code === "22P02")
    return "Запрошення недійсне, уже використане або прострочене.";
  if (error.code === "invalid_credentials") return "Невірна пошта або пароль.";
  if (error.code === "email_not_confirmed")
    return "Підтвердьте електронну пошту.";
  if (error.code === "42501" || error.code === "PGRST116")
    return "Бракує прав або запис уже видалено.";
  if (error.code === "23514") return "Перевірте дані форми.";
  if (error.code === "over_email_send_rate_limit")
    return "Забагато листів. Спробуйте пізніше.";
  if (error.code === "weak_password") return "Оберіть надійніший пароль.";
  if (error.message === "file")
    return "Перевірте файл і повторіть завантаження.";
  if (/network|fetch/i.test(error.message || ""))
    return "Немає зв’язку. Спробуйте ще раз.";
  return "Не вдалося виконати дію. Спробуйте ще раз.";
}
export function checked<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
export function repository(db: SupabaseClient) {
  async function load(home: string): Promise<Snapshot> {
    const homes = checked(
      await db.from("homes").select("*").order("name"),
    ) as Home[];
    if (!homes.some((h) => h.id === home)) return { ...empty, homes };
    const items: Item[] = [];
    for (;;) {
      const page = checked(
        await db
          .from("items")
          .select("*,documents(*),reminders(*),service_records(*)")
          .eq("home_id", home)
          .order("id")
          .range(items.length, items.length + 499),
      ) as Item[];
      items.push(...page);
      if (page.length < 500) break;
    }
    const members = checked(
      await db.from("home_members").select("*").eq("home_id", home),
    ) as Member[];
    const invites = checked(
      await db
        .from("invites")
        .select("*")
        .eq("home_id", home)
        .gt("expires_at", new Date().toISOString()),
    ) as Invite[];
    return { homes, items, members, invites };
  }
  async function mutate(c: Change) {
    const { table, id, home, item, values, file } = c;
    if (c.remove) {
      let q = db.from(table).delete();
      q =
        table === "home_members"
          ? q.eq("home_id", home).eq("user_id", id)
          : q.eq("id", id);
      checked(await q.select().single());
      return;
    }
    if (table === "home_members") throw Error();
    if (table === "invites")
      return checked(
        await db.from(table).insert({ home_id: home }).select().single(),
      );
    const payload: Record<string, unknown> = c.finish
      ? complete(c.finish)
      : schemas[table].parse(values);
    if (id)
      return checked(
        await db.from(table).update(payload).eq("id", id).select().single(),
      );
    if (table === "items") payload.home_id = home;
    else if (table !== "homes") payload.item_id = item;
    if (table === "documents") {
      if (
        !file ||
        !fileSchema.safeParse(file).success ||
        (payload.kind === "Фото" && file.type === "application/pdf")
      )
        throw Error("file");
      const path = [
        home,
        item,
        Date.now() +
          "_" +
          Math.random().toString(36).slice(2) +
          "." +
          file.type.split("/")[1],
      ].join("/");
      const upload = await db.storage
        .from("documents")
        .upload(path, file.body, { contentType: file.type });
      if (upload.error) throw Error("file");
      payload.file_path = path;
    }
    return checked(await db.from(table).insert(payload).select().single());
  }
  return {
    load,
    mutate,
    async signed(path: string) {
      return checked(
        await db.storage.from("documents").createSignedUrl(path, 300),
      )!.signedUrl;
    },
    async join(token: string) {
      return checked(await db.rpc("accept_invite", { token })) as string;
    },
    async device(token: string, remove = false) {
      checked(
        remove
          ? await db.from("push_tokens").delete().eq("token", token)
          : await db.from("push_tokens").upsert({ token }),
      );
    },
  };
}
export function filterItems(
  items: Item[],
  q: string,
  category = "",
  room = "",
  status = "",
) {
  return items.filter(
    (i) =>
      (!category || i.category === category) &&
      (!room || i.room === room) &&
      (!status ||
        (status === "На гарантії"
          ? i.warranty_months > 0 && warranty(i).days >= 0
          : warranty(i).status === status)) &&
      [i.name, i.brand, i.model, i.barcode, i.room, i.category]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
}
import { warranty } from "../warranty";
export function upcoming(items: Item[]) {
  return items
    .flatMap((i) =>
      i.reminders.filter((r) => !r.done).map((r) => ({ ...r, item: i })),
    )
    .sort((a, b) => a.due_on.localeCompare(b.due_on));
}
