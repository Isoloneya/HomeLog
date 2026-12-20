import { useState, useEffect } from "react";
import {
  View,
  ScrollView,
  SafeAreaView,
  Alert,
  Linking,
  Share,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import {
  empty,
  localUser,
  upcoming,
  warranty,
  filterItems,
  dateLabel,
  money,
  message,
  type Change,
  type Table,
  type Reminder,
} from "@homelog/shared";
import {
  api,
  cloud,
  db,
  snapshot,
  watchSession,
  notifications,
  authenticate,
  logout,
} from "../lib/client";
import { Button, Label, Input, Card, useTheme } from "../components/Controls";
import { Editor, type Draft } from "../components/Editor";
import { clearDraft } from "../lib/drafts";
export default function App() {
  const c = useTheme();
  const [uid, user] = useState(db ? "" : localUser),
    [home, select] = useState(""),
    [itemId, open] = useState(""),
    [data, set] = useState(empty);
  const [tab, go] = useState("Речі"),
    [q, search] = useState(""),
    [offline, disconnect] = useState(false);
  const [email, mail] = useState(""),
    [password, pass] = useState(""),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const [draft, edit] = useState<Draft>(),
    [token, invite] = useState("");
  const current = data.homes.find((h) => h.id === home);
  const item = data.items.find((i) => i.id === itemId);
  const owner = current?.created_by === uid;
  const results = filterItems(data.items, q);
  const draftKey =
    !db && draft
      ? JSON.stringify([
          "homelog-draft",
          home,
          draft.table,
          draft.row?.id || itemId,
        ])
      : "";
  useEffect(() => watchSession(user), []);
  async function refresh(id = home) {
    const r = await snapshot(uid, id);
    set(r.data);
    disconnect(r.offline);
    select(r.data.homes.some((h) => h.id === id) ? id : "");
  }
  async function run(f: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    report("");
    try {
      await f();
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (uid) run(() => refresh(""));
    else {
      set(empty);
      select("");
      open("");
      edit(undefined);
    }
  }, [uid]);
  function login(register: boolean) {
    run(async () => {
      const s = await authenticate(email.trim(), password, register);
      pass("");
      if (!s) report("Перевірте пошту та підтвердьте реєстрацію.");
      else
        await snapshot(s.user.id, "").then((r) => {
          set(r.data);
          disconnect(r.offline);
        });
    });
  }
  function change(t: string, id = "") {
    go(t);
    open(id);
    search("");
    report("");
  }
  function mutate(v: Partial<Change>) {
    run(async () => {
      const result = await api.mutate({
        home,
        item: v.finish?.item_id || draft?.row?.item_id || itemId,
        original: draft?.row,
        ...v,
      } as Change);
      if (v.table === "items" && !v.remove && !v.id && v.file) {
        try {
          if (cloud)
            await cloud.mutate({
              home,
              item: result.id,
              table: "documents",
              values: { kind: "Фото" },
              file: v.file,
            });
        } catch {
          report("Річ збережено. Додайте фото повторно в документах.");
        }
        open(result.id);
      }
      if ((v.table === "items" || v.table === "homes") && v.remove) open("");
      if (draftKey) await clearDraft(draftKey);
      edit(undefined);
      await refresh(
        v.table === "homes" && !v.remove && !v.id ? result.id : home,
      );
    });
  }
  function actions(
    table: Table,
    row: { id: string; item_id?: string },
    allow = true,
  ) {
    if (offline) return null;
    return (
      <View style={{ flexDirection: "row" }}>
        <Button text="Редагувати" on={() => edit({ table, row })} />
        {allow && (
          <Button
            text="Видалити"
            on={() =>
              Alert.alert(
                table === "homes" ? "Видалити дім?" : "Видалити запис?",
                table === "homes"
                  ? "Буде видалено всі речі, документи й нагадування цього дому."
                  : "",
                [
                  { text: "Скасувати" },
                  {
                    text: "Видалити",
                    style: "destructive",
                    onPress: () =>
                      mutate({
                        table,
                        item: row.item_id || itemId,
                        id: row.id,
                        remove: true,
                      }),
                  },
                ],
              )
            }
          />
        )}
      </View>
    );
  }
  function reminder(r: Reminder, name?: string) {
    return (
      <Card key={r.id}>
        <Label big>{r.title}</Label>
        <Label>
          {dateLabel(r.due_on)} {r.done ? "✓" : ""}
        </Label>
        {name && <Button text={name} on={() => change("Речі", r.item_id)} />}
        {!offline && !r.done && (
          <Button
            text="Виконано"
            on={() => mutate({ table: "reminders", id: r.id, finish: r })}
          />
        )}
        {actions("reminders", r)}
      </Card>
    );
  }
  function add(table: Table, text: string) {
    return (
      <Button
        primary
        disabled={offline || busy}
        text={text}
        on={() => {
          report("");
          edit({ table });
        }}
      />
    );
  }
  const homes = (
    <>
      <Label big>Мої доми</Label>
      {!data.homes.length && (
        <Label>Створіть перший дім, щоб додати речі.</Label>
      )}
      {data.homes.map((h) => (
        <Card key={h.id}>
          <Button
            text={h.name}
            on={() =>
              run(async () => {
                await refresh(h.id);
                change("Речі");
              })
            }
          />
          {h.created_by === uid && actions("homes", h)}
        </Card>
      ))}
      {add("homes", "Створити дім")}
      {!db ? (
        <Label>Дані зберігаються лише на цьому пристрої.</Label>
      ) : (
        <>
          <Input
            placeholder="Посилання-запрошення"
            value={token}
            onChangeText={invite}
            autoCapitalize="none"
          />
          <Button
            text="Приєднатися"
            disabled={!token || busy || offline}
            on={() =>
              run(async () => {
                await refresh(
                  await cloud!.join(token.trim().split("/").pop()!),
                );
                invite("");
                change("Речі");
              })
            }
          />
          <Label big>Сповіщення</Label>
          {[true, false].map((b) => (
            <Button
              key={String(b)}
              text={b ? "Увімкнути push" : "Вимкнути push"}
              on={() =>
                run(async () => {
                  await notifications(b);
                  report(b ? "Сповіщення увімкнено" : "Сповіщення вимкнено");
                })
              }
            />
          ))}
          <Button text="Вийти" on={() => run(logout)} />
        </>
      )}
    </>
  );
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: c.bg,
        paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 0,
      }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          key={draft?.table || tab + itemId + home}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 48 }}
        >
          <Label big>HomeLog {current ? "· " + current.name : ""}</Label>
          {!!uid && !draft && (
            <Button
              text={offline ? "Офлайн · Спробувати ще" : "Оновити"}
              disabled={busy}
              on={() => run(() => refresh())}
            />
          )}
          {!!error && !draft && <Label>{error}</Label>}
          {!uid ? (
            <>
              <Input
                placeholder="Електронна пошта"
                value={email}
                autoCapitalize="none"
                keyboardType="email-address"
                onChangeText={mail}
              />
              <Input
                placeholder="Пароль"
                secureTextEntry
                value={password}
                onChangeText={pass}
              />
              <Button
                text="Увійти"
                primary
                disabled={busy}
                on={() => login(false)}
              />
              <Button
                text="Реєстрація"
                disabled={busy}
                on={() => login(true)}
              />
            </>
          ) : draft ? (
            <Editor
              key={draftKey}
              draftKey={draftKey}
              draft={draft}
              busy={busy}
              error={error}
              close={() => {
                if (draftKey) void clearDraft(draftKey);
                edit(undefined);
                report("");
              }}
              save={(values, file) =>
                mutate({
                  table: draft.table,
                  id: draft.row?.id as string,
                  values,
                  file,
                })
              }
            />
          ) : !current || tab === "Дім" ? (
            homes
          ) : tab === "Нагадування" ? (
            <>
              <Label big>Нагадування</Label>
              {upcoming(data.items).length ? (
                upcoming(data.items).map((r) => reminder(r, r.item.name))
              ) : (
                <Label>Додайте нагадування у картці речі.</Label>
              )}
            </>
          ) : item ? (
            <>
              <Button text="← До каталогу" on={() => open("")} />
              <Card>
                <Label big>{item.name}</Label>
                <Label>
                  {item.brand} {item.model} · {item.category} · {item.room}
                </Label>
                <Label>
                  {money(item.price)} · {dateLabel(item.purchased_on)}
                </Label>
                <Label>
                  {warranty(item).status}{" "}
                  {item.warranty_months ? dateLabel(warranty(item).end) : ""}
                </Label>
                <Label>{item.barcode}</Label>
                {actions("items", item, owner || item.created_by === uid)}
              </Card>
              {add("documents", "Додати документ")}
              {!item.documents.length && (
                <Label>Додайте фото, чек або інструкцію.</Label>
              )}
              {item.documents.map((d) => (
                <Card key={d.id}>
                  <Button
                    text={d.kind}
                    on={() =>
                      run(async () => {
                        const url = await api.signed(d.file_path);
                        if (!db && Platform.OS === "ios")
                          return Share.share({ url });
                        return Linking.openURL(url);
                      })
                    }
                  />
                  {actions("documents", d)}
                </Card>
              ))}
              {add("reminders", "Додати нагадування")}
              {!item.reminders.length && (
                <Label>Заплануйте перше нагадування.</Label>
              )}
              {item.reminders.map((r) => reminder(r))}
              {add("service_records", "Додати обслуговування")}
              {!item.service_records.length && (
                <Label>Запишіть витрати на ремонт чи догляд.</Label>
              )}
              {item.service_records.map((s) => (
                <Card key={s.id}>
                  <Label>
                    {s.description} · {money(s.cost)} ·{" "}
                    {dateLabel(s.performed_on)}
                  </Label>
                  {actions("service_records", s)}
                </Card>
              ))}
            </>
          ) : (
            <>
              <Input
                placeholder="Пошук речей…"
                value={q}
                onChangeText={search}
              />
              {add("items", "Додати річ")}
              {results.map((i) => (
                <Card key={i.id}>
                  <Label big>{i.name}</Label>
                  <Label>
                    {i.room} · {money(i.price)}
                  </Label>
                  <Button
                    text={warranty(i).status + " →"}
                    on={() => open(i.id)}
                  />
                </Card>
              ))}
              {!data.items.length && (
                <Label>Додайте першу річ до каталогу.</Label>
              )}
              {!!data.items.length && !results.length && (
                <Card>
                  <Label>Нічого не знайдено</Label>
                  <Button text="Очистити пошук" on={() => search("")} />
                </Card>
              )}
            </>
          )}
        </ScrollView>
        {current && !draft && (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-evenly",
              paddingVertical: 12,
              backgroundColor: c.card,
            }}
          >
            {["Речі", "Нагадування", "Дім"].map((t) => (
              <Button
                key={t}
                text={t}
                primary={tab === t}
                on={() => change(t)}
              />
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
