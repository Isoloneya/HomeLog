import { useState } from "react";
import { X } from "lucide-react";
import {
  defaults,
  labels,
  options,
  validate,
  fileSchema,
  invalidPhoto,
  type Table,
  type Change,
  message,
} from "@homelog/shared";
import { authenticate, db } from "../lib/client";
export const titles = {
  homes: "Дім",
  items: "Річ",
  reminders: "Нагадування",
  documents: "Документ",
  service_records: "Обслуговування",
};
export type Editor = { table: Table; row?: Record<string, unknown> };
function draftKey(table: Table, row?: Record<string, unknown>) {
  return JSON.stringify(["homelog", location.pathname, table, row?.id]);
}
export function clearDraft({ table, row }: Editor) {
  if (!db)
    try {
      sessionStorage.removeItem(draftKey(table, row));
    } catch {}
}
function loadDraft(table: Table, row?: Record<string, unknown>) {
  const initial = defaults(table, row);
  if (!db)
    try {
      const stored = JSON.parse(
        sessionStorage.getItem(draftKey(table, row)) || "null",
      );
      if (
        stored &&
        Object.keys(initial).every((k) => typeof stored[k] === "string")
      )
        return { values: stored as Record<string, string>, restored: true };
    } catch {}
  return { values: initial, restored: false };
}
export function Form({
  editor: { table, row },
  close,
  save,
  busy,
  error,
}: {
  editor: Editor;
  close: () => void;
  save: (c: Partial<Change>) => void;
  busy: boolean;
  error: string;
}) {
  const [initial] = useState(() => loadDraft(table, row));
  const [values, set] = useState(initial.values);
  const [draftError, warn] = useState(false);
  function update(next: Record<string, string>) {
    set(next);
    if (!db)
      try {
        sessionStorage.setItem(draftKey(table, row), JSON.stringify(next));
        warn(false);
      } catch {
        warn(true);
      }
  }
  const [file, pick] = useState<File>();
  const [dirty, touch] = useState(false);
  const errors = validate(table, values);
  const upload = table === "documents" && !row;
  const check = fileSchema.safeParse(file);
  const problem = upload
    ? !file
      ? "Оберіть файл"
      : !check.success
        ? check.error.issues[0].message
        : file.type === "application/pdf" && values.kind === "Фото"
          ? "Оберіть JPEG або PNG"
          : ""
    : table === "documents" && invalidPhoto(values.kind, row?.file_path)
      ? "Для фото виберіть JPEG або PNG."
      : "";
  return (
    <div className="shade">
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={(e) => {
          e.preventDefault();
          touch(true);
          if (!problem && !Object.keys(errors).length)
            save({
              table,
              id: row?.id as string,
              values,
              file: file && { body: file, size: file.size, type: file.type },
            });
        }}
      >
        <div className="line">
          <h2>{titles[table]}</h2>
          <button
            type="button"
            aria-label="Закрити"
            disabled={busy}
            onClick={() => {
              clearDraft({ table, row });
              close();
            }}
          >
            <X />
          </button>
        </div>
        {initial.restored && (
          <p>Чернетку відновлено.{upload && " Виберіть файл повторно."}</p>
        )}
        {draftError && (
          <em>Не вдалося зберегти чернетку. Не закривайте форму.</em>
        )}
        <fieldset disabled={busy} className={table === "items" ? "fields" : ""}>
          {Object.entries(values).map(([k, v]) => {
            const attr = {
              value: v,
              onChange: (e: { target: { value: string } }) =>
                update({ ...values, [k]: e.target.value }),
              onBlur: () => touch(true),
            };
            return (
              <label key={k}>
                {labels[k]}
                {options[k] ? (
                  <select {...attr}>
                    {Object.entries(options[k]).map(([a, b]) => (
                      <option value={a} key={a}>
                        {b}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...attr}
                    type={k.endsWith("_on") ? "date" : "text"}
                    inputMode={
                      ["cost", "price", "warranty_months"].includes(k)
                        ? "decimal"
                        : "text"
                    }
                  />
                )}
                {dirty && <em>{errors[k]}</em>}
                {k === "kind" && !upload && problem && <em>{problem}</em>}
              </label>
            );
          })}
          {upload && (
            <label>
              JPEG, PNG або PDF до 10 МБ
              <input
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  touch(true);
                }}
              />
              {dirty && <em>{problem}</em>}
            </label>
          )}
        </fieldset>
        <em>{error}</em>
        <button className="primary w-full" disabled={busy}>
          {busy ? "Збереження…" : error ? "Спробувати ще" : "Зберегти"}
        </button>
      </form>
    </div>
  );
}
export function Auth({ mode, next }: { mode: string; next: string }) {
  const [info, show] = useState(""),
    [busy, wait] = useState(false);
  const action = (
    {
      login: "Увійти",
      register: "Зареєструватися",
      forgot: "Надіслати лист",
      reset: "Змінити пароль",
    } as Record<string, string>
  )[mode];
  const suffix = "?next=" + encodeURIComponent(next);
  return (
    <form
      className="auth"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        wait(true);
        try {
          show(
            await authenticate(
              mode,
              String(f.get("email")),
              String(f.get("password")),
              next,
            ),
          );
        } catch (e) {
          show(message(e));
        } finally {
          wait(false);
        }
      }}
    >
      <h2>{action}</h2>
      {db ? (
        <>
          {mode !== "reset" && (
            <label>
              Електронна пошта
              <input type="email" name="email" required />
            </label>
          )}
          {mode !== "forgot" && (
            <label>
              Пароль
              <input type="password" minLength={6} name="password" required />
            </label>
          )}
          <p>{info}</p>
          <button disabled={busy} className="primary w-full">
            {action}
          </button>
          <a href={(mode === "login" ? "/register" : "/login") + suffix}>
            {mode === "login" ? "Створити акаунт" : "До входу"}
          </a>
          {mode === "login" && <a href="/forgot">Забули пароль?</a>}
        </>
      ) : (
        <>
          <p>Для входу налаштуйте Supabase.</p>
          <a href="/homes/demo">Демокаталог</a>
        </>
      )}
    </form>
  );
}
