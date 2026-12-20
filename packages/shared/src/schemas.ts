import { z } from "zod";
import { today } from "./warranty";
const text = z
  .string()
  .trim()
  .min(2, "Мінімум 2 символи")
  .max(100, "До 100 символів");
const field = z
  .string()
  .trim()
  .min(1, "Заповніть поле")
  .max(100, "До 100 символів");
const date = z.iso
  .date("Вкажіть дату РРРР-ММ-ДД")
  .refine((d) => d >= "1900-01-01", "Вкажіть дату з 1900 року");
const number = z
  .union(
    [
      z.number(),
      z
        .string()
        .trim()
        .regex(/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/, "Вкажіть число"),
    ],
    { error: "Вкажіть число" },
  )
  .transform((x) => Number(String(x).replace(",", ".")));
const amount = number.pipe(
  z
    .number({ error: "Вкажіть число" })
    .min(0, "Від 0 ₴")
    .max(10000000, "До 10 млн ₴")
    .multipleOf(0.01, "До двох знаків після коми"),
);
export const schemas = {
  homes: z.object({ name: text }),
  items: z.object({
    name: text,
    category: field,
    room: field,
    brand: z.string().trim(),
    model: z.string().trim(),
    purchased_on: date.refine(
      (d) => d <= today(),
      "Дата покупки в майбутньому",
    ),
    price: amount,
    warranty_months: number.pipe(
      z
        .int("Лише ціле число")
        .min(0, "Від 0 місяців")
        .max(120, "До 120 місяців"),
    ),
    barcode: z.string().trim(),
  }),
  reminders: z.object({
    title: text,
    due_on: date.refine((d) => d >= today(), "Дата не раніше сьогодні"),
    repeat: z.enum(["none", "month", "year"]),
  }),
  service_records: z.object({
    performed_on: date,
    description: field,
    cost: amount,
  }),
  documents: z.object({ kind: z.enum(["Чек", "Талон", "Інструкція", "Фото"]) }),
};
export const fileSchema = z.object({
  type: z.enum(["image/jpeg", "image/png", "application/pdf"], {
    error: "Оберіть JPEG, PNG або PDF",
  }),
  size: z.number().positive("Порожній файл").max(10485760, "Файл понад 10 МБ"),
});
export function invalidPhoto(kind: unknown, path: unknown) {
  return (
    kind === "Фото" &&
    typeof path === "string" &&
    /^(?:data:application\/pdf[;,])|\.pdf(?:$|[?#])/i.test(path)
  );
}
export type Table = keyof typeof schemas;
export type Row<T extends Table> = z.output<(typeof schemas)[T]> & {
  id: string;
};
export type Home = Row<"homes"> & { created_by: string };
export type Reminder = Row<"reminders"> & { done: boolean; item_id: string };
export type Item = Row<"items"> & {
  home_id: string;
  created_by: string;
  documents: (Row<"documents"> & { file_path: string })[];
  reminders: Reminder[];
  service_records: Row<"service_records">[];
};
export const labels: Record<string, string> = {
  name: "Назва",
  category: "Категорія",
  room: "Кімната",
  brand: "Бренд",
  model: "Модель",
  purchased_on: "Дата покупки",
  price: "Ціна, ₴",
  warranty_months: "Гарантія, міс.",
  barcode: "Штрихкод",
  title: "Назва",
  due_on: "Дата",
  repeat: "Повторення",
  performed_on: "Дата",
  description: "Опис",
  cost: "Вартість, ₴",
  kind: "Тип документа",
};
export const options: Record<string, Record<string, string>> = {
  repeat: { none: "Без повторення", month: "Щомісяця", year: "Щороку" },
  kind: { Чек: "Чек", Талон: "Талон", Інструкція: "Інструкція", Фото: "Фото" },
};
export function defaults(
  t: Table,
  row: Record<string, unknown> = {},
): Record<string, string> {
  return Object.fromEntries(
    Object.keys(schemas[t].shape).map((k) => [
      k,
      String(
        row[k] ??
          (k.endsWith("_on")
            ? today()
            : options[k]
              ? Object.keys(options[k])[0]
              : ["price", "cost", "warranty_months"].includes(k)
                ? 0
                : ""),
      ),
    ]),
  );
}
export function validate(t: Table, values: Record<string, string>) {
  const result = schemas[t].safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((i) => [i.path[0], i.message]),
      );
}
