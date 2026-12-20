"use client";
import { prepareOffline } from "../lib/offline";
import { useState, useEffect } from "react";
import {
  House,
  LayoutGrid,
  Bell,
  ChartColumn,
  Users,
  LogOut,
  Pencil,
  Trash2,
  Check,
  Plus,
  Menu,
  ChevronDown,
  Clipboard,
} from "lucide-react";
import {
  dateLabel,
  money,
  warranty,
  message,
  upcoming,
  empty,
  options,
  type Change,
  type Table,
} from "@homelog/shared";
import { api, db, catalog, live, logout, currentUserId } from "../lib/client";
import { Form, Auth, titles, clearDraft, type Editor } from "./Forms";
import { Catalog, Picture, Stats, Status } from "./Catalog";
export default function HomeLog() {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  const [, page = "", id = "", tab = "", itemId = ""] = path.split("/");
  const home = page === "homes" ? id : "",
    base = "/homes/" + home;
  const [data, set] = useState(empty),
    [uid, user] = useState(""),
    [ready, show] = useState(false),
    [busy, wait] = useState(false),
    [offline, disconnect] = useState(false),
    [error, report] = useState(""),
    [editor, edit] = useState<Editor>(),
    [menu, expand] = useState(false);
  const auth = ["login", "register", "forgot", "reset"].includes(page);
  const [next, after] = useState("/homes");
  async function load(u: string) {
    const r = await catalog(u, home);
    if (home && !r.data.homes.some((h) => h.id === home)) {
      location.replace("/homes");
      return;
    }
    set(r.data);
    disconnect(r.offline || !navigator.onLine);
  }
  useEffect(() => {
    let active = true;
    let currentUser = "";
    prepareOffline().catch(() => {});
    async function init() {
      const redirect = new URLSearchParams(location.search).get("next");
      if (redirect && /^\/invite\/[a-f0-9-]+$/.test(redirect)) after(redirect);
      if (auth) {
        if (!db) location.replace("/homes/demo");
        return;
      }
      const u = await currentUserId();
      if (!active) return;
      if (!u) {
        location.replace("/login?next=" + encodeURIComponent(path));
        return;
      }
      currentUser = u;
      user(u);
      if (!page) {
        location.replace(db ? "/homes" : "/homes/demo");
        return;
      }
      if (page !== "invite") await load(u);
    }
    init()
      .catch((e) => report(message(e)))
      .finally(() => show(true));
    const online = () => {
      if (currentUser) load(currentUser).catch((e) => report(message(e)));
    };
    const lost = () => disconnect(true);
    window.addEventListener("offline", lost);
    window.addEventListener("online", online);
    return () => {
      active = false;
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", online);
    };
  }, [path]);
  const current = data.homes.find((h) => h.id === home),
    owner = current?.created_by === uid;
  const item = data.items.find((i) => i.id === itemId);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    report("");
    wait(true);
    try {
      await action();
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  function save(change: Partial<Change>) {
    if (offline && db) {
      report("Відновіть зв’язок для внесення змін.");
      return;
    }
    if (change.remove && !confirm("Видалити запис і всі пов’язані дані?"))
      return;
    run(async () => {
      await api.mutate({
        home,
        item: change.finish?.item_id || editor?.row?.item_id || itemId,
        original: editor?.row,
        ...change,
      } as Change);
      if (editor) clearDraft(editor);
      edit(undefined);
      if (change.remove && change.table === "items") {
        location.assign(base);
        return;
      }
      await load(uid);
    });
  }
  function add(table: Table, row?: Record<string, unknown>) {
    report("");
    edit({ table, row });
  }
  function controls(
    table: Table,
    row: { id: string; item_id?: string },
    canDelete = true,
  ) {
    return (
      <div className="actions">
        <button aria-label="Редагувати" onClick={() => add(table, row)}>
          <Pencil />
        </button>
        {canDelete && (
          <button
            aria-label="Видалити"
            onClick={() =>
              save({
                table,
                item: row.item_id || itemId,
                id: row.id,
                remove: true,
              })
            }
          >
            <Trash2 />
          </button>
        )}
      </div>
    );
  }
  function reminders(all: boolean) {
    const list = upcoming(all ? data.items : item ? [item] : []);
    return list.length ? (
      list.map((r) => (
        <div className="entry" key={r.id}>
          <button
            className="done"
            aria-label="Виконано"
            disabled={(!!db && offline) || busy}
            onClick={() => save({ table: "reminders", finish: r, id: r.id })}
          >
            <Check />
          </button>
          <div className="grow">
            <b>{r.title}</b>
            <p>
              {dateLabel(r.due_on)} · {options.repeat[r.repeat]}{" "}
              {all && (
                <a href={base + "/items/" + r.item.id}>· {r.item.name}</a>
              )}
            </p>
          </div>
          {controls("reminders", r)}
        </div>
      ))
    ) : (
      <p>Додайте нагадування в картці речі.</p>
    );
  }
  const count = upcoming(data.items).length;
  function heading(t: Table) {
    return (
      <div className="line">
        <h2>{t === "documents" ? "Документи" : titles[t]}</h2>
        <button aria-label={"Додати · " + titles[t]} onClick={() => add(t)}>
          <Plus />
        </button>
      </div>
    );
  }
  function link(token: string) {
    return location.origin + "/invite/" + token;
  }
  const nav = [
    ["", "Речі", LayoutGrid],
    ["reminders", "Нагадування", Bell],
    ["stats", "Статистика", ChartColumn],
    ["members", "Учасники", Users],
  ] as const;
  return (
    <>
      <header>
        <div className="wrap top">
          <a href="/homes" className="logo">
            <i>
              <House strokeWidth={2.4} />
            </i>
            HomeLog
          </a>
          {current && (
            <>
              <div className="choose">
                <select
                  aria-label="Дім"
                  value={home}
                  onChange={(e) => location.assign("/homes/" + e.target.value)}
                >
                  {data.homes.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                  <option value="">Усі доми</option>
                </select>
                <ChevronDown size={15} />
              </div>
              <nav className={menu ? "open" : ""}>
                {nav.map(([k, title, Icon]) => (
                  <a
                    key={k}
                    className={
                      tab === k || (!k && tab === "items") ? "here" : ""
                    }
                    href={base + (k ? "/" + k : "")}
                  >
                    <Icon size={18} />
                    {title}
                    {k === "reminders" && !!count && <small>{count}</small>}
                  </a>
                ))}
              </nav>
              <button
                className="menu"
                aria-label="Меню"
                onClick={() => expand(!menu)}
              >
                <Menu />
              </button>
            </>
          )}
          {uid && (
            <button
              className="avatar"
              title={db ? "Вийти" : "Дані зберігаються в цьому браузері"}
              onClick={() => (db ? logout(uid) : location.assign("/homes"))}
            >
              {db ? <LogOut size={18} /> : "Лок."}
            </button>
          )}
        </div>
      </header>
      <main className="wrap">
        {offline && (
          <div className="notice">
            {db
              ? "Офлайн · Збережена копія. Для змін відновіть зв’язок."
              : "Офлайн · Зміни зберігаються на цьому пристрої."}
          </div>
        )}
        {error && !editor && <em role="alert">{error}</em>}
        {!ready ? (
          <p>Завантаження…</p>
        ) : auth ? (
          <Auth mode={page} next={next} />
        ) : page === "invite" ? (
          <div className="panel">
            <h2>Запрошення до дому</h2>
            {!error && live && (
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () =>
                    location.assign("/homes/" + (await live!.join(id))),
                  )
                }
              >
                Приєднатися
              </button>
            )}
            {!live && <p>Запрошення доступні після підключення Supabase.</p>}
            <a href="/homes">Мої доми</a>
          </div>
        ) : !current ? (
          <>
            <div className="line">
              <h1>Мої доми</h1>
              <button className="primary" onClick={() => add("homes")}>
                <Plus />
                Створити дім
              </button>
            </div>
            <div className="panel">
              {!data.homes.length && (
                <p>Створіть перший дім для своїх речей.</p>
              )}
              {data.homes.map((h) => (
                <div className="entry" key={h.id}>
                  <a className="grow" href={"/homes/" + h.id}>
                    {h.name} →
                  </a>
                  {h.created_by === uid && controls("homes", h)}
                </div>
              ))}
            </div>
          </>
        ) : tab === "members" ? (
          <>
            <h1>Учасники</h1>
            <div className="panel">
              {data.members.map((m) => (
                <div className="entry" key={m.user_id}>
                  <b>{m.user_id === uid ? "Ви" : m.user_id}</b>
                  {m.role === "owner" ? "Власник" : "Учасник"}
                  {owner && m.role !== "owner" && (
                    <button
                      onClick={() =>
                        save({
                          table: "home_members",
                          remove: true,
                          id: m.user_id,
                        })
                      }
                    >
                      Видалити
                    </button>
                  )}
                </div>
              ))}
            </div>
            {owner && (
              <div className="panel">
                <h2>Запрошення</h2>
                {db ? (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => save({ table: "invites" })}
                  >
                    Створити посилання на 7 днів
                  </button>
                ) : (
                  <p>Запрошення доступні після підключення Supabase.</p>
                )}
                {data.invites.map((i) => (
                  <div className="entry" key={i.id}>
                    <input
                      readOnly
                      value={link(i.token)}
                      onClick={(e) => e.currentTarget.select()}
                    />
                    <button
                      title="Копіювати"
                      onClick={() =>
                        run(() => navigator.clipboard.writeText(link(i.token)))
                      }
                    >
                      <Clipboard />
                    </button>
                    <button
                      onClick={() =>
                        save({ table: "invites", remove: true, id: i.id })
                      }
                    >
                      Відкликати
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : tab === "stats" ? (
          <Stats items={data.items} />
        ) : tab === "reminders" ? (
          <>
            <h1>Нагадування</h1>
            <div className="panel">{reminders(true)}</div>
          </>
        ) : tab === "items" ? (
          <>
            <a className="back" href={base}>
              ← Усі речі
            </a>
            {!item ? (
              <p>Річ не знайдено</p>
            ) : (
              <>
                <div className="panel detail">
                  <Picture item={item} />
                  <section className="grow">
                    <div className="line">
                      <h1>{item.name}</h1>
                      {controls(
                        "items",
                        item,
                        owner || item.created_by === uid,
                      )}
                    </div>
                    <p>
                      {item.brand} {item.model} · {item.room} · {item.category}
                    </p>
                    <h2>{money(item.price)}</h2>
                    <p>
                      Куплено {dateLabel(item.purchased_on)}{" "}
                      {item.barcode && " · " + item.barcode}
                    </p>
                    <Status item={item} />{" "}
                    {!!item.warranty_months &&
                      " до " + dateLabel(warranty(item).end)}
                  </section>
                </div>
                <div className="panel">
                  {heading("documents")}
                  {!item.documents.length && (
                    <p>Прикріпіть чек, талон, інструкцію або фото.</p>
                  )}
                  {item.documents.map((d) => (
                    <div className="entry" key={d.id}>
                      <button
                        onClick={() =>
                          run(async () => {
                            const a = document.createElement("a");
                            a.href = await api.signed(d.file_path);
                            a.target = "_blank";
                            a.rel = "noopener";
                            if (!db) a.download = d.kind;
                            a.click();
                          })
                        }
                      >
                        {d.kind} ↗
                      </button>
                      {controls("documents", d)}
                    </div>
                  ))}
                </div>
                <div className="panel">
                  {heading("reminders")}
                  {reminders(false)}
                  {item.reminders
                    .filter((r) => r.done)
                    .map((r) => (
                      <div className="entry" key={r.id}>
                        ✓ {r.title}
                        <button
                          onClick={() =>
                            save({ table: "reminders", id: r.id, remove: true })
                          }
                        >
                          Видалити
                        </button>
                      </div>
                    ))}
                </div>
                <div className="panel">
                  {heading("service_records")}
                  {!item.service_records.length && (
                    <p>Запишіть перше обслуговування.</p>
                  )}
                  {item.service_records.map((s) => (
                    <div className="entry" key={s.id}>
                      {dateLabel(s.performed_on)} · {s.description}
                      <b>{money(s.cost)}</b>
                      {controls("service_records", s)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <Catalog base={base} items={data.items} add={() => add("items")} />
        )}
        {editor && (
          <Form
            editor={editor}
            close={() => {
              edit(undefined);
              report("");
            }}
            save={save}
            busy={busy || (!!db && offline)}
            error={error}
          />
        )}
      </main>
    </>
  );
}
