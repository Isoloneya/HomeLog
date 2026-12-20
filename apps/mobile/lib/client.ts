import * as Secure from "expo-secure-store";
import { AppState } from "react-native";
import { deviceCatalog } from "./local";
import Cache from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { File } from "expo-file-system";
import {
  createClient,
  repository,
  fileSchema,
  checked,
  type Snapshot,
} from "@homelog/shared";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL,
  key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const storage = {
  async getItem(key: string) {
    const count = Number(await Secure.getItemAsync(key));
    if (!count) return null;
    return (
      await Promise.all(
        Array.from({ length: count }, (_, i) =>
          Secure.getItemAsync(key + "-" + i),
        ),
      )
    ).join("");
  },
  async removeItem(key: string) {
    const count = Number(await Secure.getItemAsync(key));
    await Secure.deleteItemAsync(key);
    for (let i = 0; i < count; i++) await Secure.deleteItemAsync(key + "-" + i);
  },
  async setItem(key: string, value: string) {
    await storage.removeItem(key);
    const parts = value.match(/.{1,450}/gsu) || [];
    for (const [i, s] of parts.entries())
      await Secure.setItemAsync(key + "-" + i, s);
    await Secure.setItemAsync(key, String(parts.length));
  },
};
export const db =
  process.env.EXPO_PUBLIC_USE_CLOUD === "true" && url && key
    ? createClient(url, key, {
        auth: {
          storage,
          persistSession: true,
          detectSessionInUrl: false,
          autoRefreshToken: true,
        },
      })
    : null;
export const cloud = db && repository(db);
export const api = cloud ?? deviceCatalog;
export function watchSession(user: (id: string) => void) {
  const client = db;
  if (!client) return;
  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((_, s) => user(s?.user.id || ""));
  const state = AppState.addEventListener("change", (s) =>
    s === "active"
      ? client.auth.startAutoRefresh()
      : client.auth.stopAutoRefresh(),
  );
  return () => {
    subscription.unsubscribe();
    state.remove();
  };
}
export async function snapshot(uid: string, home: string) {
  if (!cloud) return { data: await deviceCatalog.load(home), offline: false };
  const name = "catalog:" + uid + ":" + home;
  try {
    const data = await api!.load(home);
    await Cache.setItem(name, JSON.stringify({ ...data, invites: [] })).catch(
      () => {},
    );
    if (home)
      await Cache.setItem(
        "catalog:" + uid + ":",
        JSON.stringify({ ...data, items: [], members: [], invites: [] }),
      ).catch(() => {});
    return { data, offline: false };
  } catch (e) {
    const value = await Cache.getItem(name);
    if (!value || !/network|fetch/i.test((e as Error).message)) throw e;
    return { data: JSON.parse(value) as Snapshot, offline: true };
  }
}
export async function authenticate(
  email: string,
  password: string,
  register: boolean,
) {
  if (register)
    return checked(await db!.auth.signUp({ email, password })).session;
  const { data, error } = await db!.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data.session;
}
export async function notifications(enable: boolean) {
  if (!enable) {
    const old = await Secure.getItemAsync("device");
    if (old) await cloud!.device(old, true);
    await Secure.deleteItemAsync("device");
    return;
  }
  const projectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID || Constants.easConfig?.projectId;
  if (!projectId) throw new Error("push_project_missing");
  await Notifications.setNotificationChannelAsync("default", {
    name: "Нагадування",
    importance: Notifications.AndroidImportance.HIGH,
  });
  if (!(await Notifications.requestPermissionsAsync()).granted)
    throw new Error("push_permission_denied");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await cloud!.device(token);
  await Secure.setItemAsync("device", token);
}
export async function logout() {
  await notifications(false);
  checked({
    data: null,
    error: (await db!.auth.signOut({ scope: "local" })).error,
  });
  await Cache.multiRemove(
    (await Cache.getAllKeys()).filter((k) => k.startsWith("catalog:")),
  );
}
export async function attachment(uri: string, type: string) {
  const file = new File(uri);
  if (!fileSchema.safeParse({ type, size: file.size }).success)
    throw Error("file");
  return { type, size: file.size, body: await file.arrayBuffer() };
}
