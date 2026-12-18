import { useState, useEffect } from "react";
import {
  Search,
  Plus,
  Package,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Wallet,
  LayoutGrid,
  List,
  ArrowUpRight,
  ChevronDown,
} from "lucide-react";
import {
  filterItems,
  money,
  warranty,
  dateLabel,
  type Item,
} from "@homelog/shared";
import { api, db } from "../lib/client";
import { Art } from "./Art";
export function Picture({ item }: { item: Item }) {
  const path = item.documents.find((d) => d.kind === "Фото")?.file_path;
  const [url, set] = useState("");
  useEffect(() => {
    let active = true;
    set("");
    if (!path) return;
    const load = () =>
      api
        .signed(path)
        .then((v) => {
          if (active) set(v);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 240000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path]);
  return (
    <div className="pic" data-color={item.id.at(-1)}>
      {url ? (
        <img src={url} alt={item.name} />
      ) : !db && item.id.startsWith("sample") ? (
        <Art index={Number(item.id.at(-1))} />
      ) : (
        <Package size={58} strokeWidth={1.2} />
      )}
    </div>
  );
}
export function Status({ item }: { item: Item }) {
  const { status } = warranty(item);
  return (
    <span className="badge" data-status={status}>
      {status}
    </span>
  );
}
export function Catalog({
  items,
  add,
  base,
}: {
  items: Item[];
  add: () => void;
  base: string;
}) {
  const [q, search] = useState(""),
    [cat, category] = useState(""),
    [place, room] = useState(""),
    [state, status] = useState(""),
    [list, toggle] = useState(false);
  const results = filterItems(items, q, cat, place, state);
  function filter(
    title: string,
    v: string,
    set: (s: string) => void,
    values: string[],
  ) {
    return (
      <div className="select">
        <select
          aria-label={title}
          value={v}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">{title}</option>
          {Array.from(new Set(values)).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <ChevronDown size={16} />
      </div>
    );
  }
  const soon = items.filter(
    (i) => warranty(i).status === "Закінчується",
  ).length;
  return (
    <>
      <div className="line heading">
        <h1>Мої речі</h1>
        <button className="primary" onClick={add}>
          <Plus />
          Додати річ
        </button>
      </div>
      <div className="metrics">
        <div>
          <i>
            <Package />
          </i>
          <section>
            Усього речей<strong>{items.length}</strong>
          </section>
        </div>
        <div>
          <i>
            <Wallet />
          </i>
          <section>
            Загальна вартість
            <strong>{money(items.reduce((n, i) => n + i.price, 0))}</strong>
          </section>
        </div>
        <button onClick={() => status("На гарантії")}>
          <i>
            <ShieldCheck />
          </i>
          <section>
            На гарантії
            <strong>
              {
                items.filter((i) => warranty(i).days >= 0 && i.warranty_months)
                  .length
              }
            </strong>
          </section>
        </button>
        <button onClick={() => status("Закінчується")}>
          <i>
            <ShieldAlert />
          </i>
          <section>
            Спливає за 30 днів<strong>{soon}</strong>
          </section>
        </button>
      </div>
      <div className="filters">
        <div className="search">
          <Search size={20} />
          <input
            type="search"
            placeholder="Пошук речей…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {filter(
          "Усі категорії",
          cat,
          category,
          items.map((i) => i.category),
        )}
        {filter(
          "Усі кімнати",
          place,
          room,
          items.map((i) => i.room),
        )}
        {filter("Гарантія", state, status, [
          "На гарантії",
          "Діє",
          "Закінчується",
          "Закінчилась",
          "Без гарантії",
        ])}
        <div className="switch">
          {[LayoutGrid, List].map((Icon, j) => (
            <button
              key={j}
              aria-label={j ? "Список" : "Сітка"}
              className={list === !!j ? "active" : ""}
              onClick={() => toggle(!!j)}
            >
              <Icon size={18} />
            </button>
          ))}
        </div>
      </div>
      {!results.length ? (
        <div className="panel">
          {items.length ? (
            <button
              onClick={() => {
                status("");
                category("");
                room("");
                search("");
              }}
            >
              Нічого не знайдено · Скинути фільтри
            </button>
          ) : (
            <button onClick={add}>Додайте першу річ</button>
          )}
        </div>
      ) : null}
      <div className={list ? "rows" : "cards"}>
        {results.map((i) => (
          <a className="card" key={i.id} href={base + "/items/" + i.id}>
            <Picture item={i} />
            <Status item={i} />
            <div className="caption">
              <h3>
                {i.name}
                <ArrowUpRight size={18} />
              </h3>
              <p>
                {i.brand} {i.model}
              </p>
            </div>
            <div className="foot">
              <span>
                <MapPin size={15} />
                {i.room}
              </span>
              <b>{money(i.price)}</b>
            </div>
            {list && (
              <p>
                {i.warranty_months ? "до " + dateLabel(warranty(i).end) : "—"}
              </p>
            )}
          </a>
        ))}
      </div>
    </>
  );
}
export function Stats({ items }: { items: Item[] }) {
  const rows: Record<
    string,
    { price: number; cost: number; category: string; year: string }
  > = {};
  for (const i of items) {
    function group(d: string) {
      const year = d.slice(0, 4);
      return (rows[year + ":" + i.category] ??= {
        year,
        category: i.category,
        price: 0,
        cost: 0,
      });
    }
    group(i.purchased_on).price += i.price;
    for (const s of i.service_records) group(s.performed_on).cost += s.cost;
  }
  const values = Object.values(rows).sort((a, b) =>
    b.year.localeCompare(a.year),
  );
  return (
    <>
      <h1>Статистика витрат</h1>
      <div className="panel">
        <h2>
          Разом · {money(values.reduce((n, r) => n + r.price + r.cost, 0))}
        </h2>
        {!items.length && "Додайте речі, щоб побачити витрати."}
        {values.map((r) => (
          <div className="entry" key={r.year + ":" + r.category}>
            <b>
              {r.year} · {r.category}
            </b>
            <span>Покупки · {money(r.price)}</span>
            <span>Сервіс · {money(r.cost)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
