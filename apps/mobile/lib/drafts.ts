import Cache from "@react-native-async-storage/async-storage";

let pending = Promise.resolve();

export async function readDraft(key: string) {
  await pending;
  return JSON.parse((await Cache.getItem(key)) || "null");
}
export function writeDraft(key: string, values: Record<string, string>) {
  const save = pending.then(() => Cache.setItem(key, JSON.stringify(values)));
  pending = save.catch(() => {});
  return save;
}
export function clearDraft(key: string) {
  pending = pending.then(() => Cache.removeItem(key)).catch(() => {});
  return pending;
}
