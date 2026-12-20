import { createClient, repository, type Snapshot } from "@homelog/shared";
import { demo } from "./demo";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db =
  process.env.NEXT_PUBLIC_USE_CLOUD === "true" && url && key
    ? createClient(url, key)
    : null;
export const live = db ? repository(db) : null;
export const api = live || demo;
export async function currentUserId() {
  return db ? (await db.auth.getSession()).data.session?.user.id : "demo";
}
export async function catalog(uid: string, home: string) {
  const key = "homelog:" + uid + ":" + home;
  try {
    const data = await api.load(home);
    if (live)
      try {
        localStorage.setItem(key, JSON.stringify({ ...data, invites: [] }));
        localStorage.setItem(
          "homelog:" + uid + ":",
          JSON.stringify({ ...data, items: [], members: [], invites: [] }),
        );
      } catch {}
    return { data, offline: false };
  } catch (e) {
    const cached = localStorage.getItem(key);
    if (
      !cached ||
      (navigator.onLine && !/fetch|network/i.test((e as Error).message))
    )
      throw e;
    return { data: JSON.parse(cached) as Snapshot, offline: true };
  }
}
export async function logout(uid: string) {
  for (const k of Object.keys(localStorage))
    if (k.startsWith("homelog:" + uid + ":") && live)
      localStorage.removeItem(k);
  if (db) await db.auth.signOut({ scope: "local" });
  location.assign("/login");
}
export async function authenticate(
  mode: string,
  email: string,
  password: string,
  next: string,
) {
  if (!db) return "У деморежимі доступний лише локальний каталог.";
  const redirect = location.origin + next;
  const result =
    mode === "register"
      ? await db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirect },
        })
      : mode === "forgot"
        ? await db.auth.resetPasswordForEmail(email, {
            redirectTo: location.origin + "/reset",
          })
        : mode === "reset"
          ? await db.auth.updateUser({ password })
          : await db.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
  if (
    mode === "forgot" ||
    (mode === "register" && !("session" in result.data && result.data.session))
  )
    return "Перевірте пошту та перейдіть за посиланням у листі.";
  location.assign(next);
  return "";
}
