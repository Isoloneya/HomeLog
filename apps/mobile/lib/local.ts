import Cache from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import {
  empty,
  localRepository,
  localUser,
  type Snapshot,
} from "@homelog/shared";

const key = "homelog:local:v1";
function documentFile(name: string) {
  if (!/^homelog-[a-z0-9-]+\.(png|jpeg|pdf)$/.test(name)) throw Error("file");
  return new File(Paths.document, name);
}
const local = localRepository({
  async read(): Promise<Snapshot> {
    const raw = await Cache.getItem(key);
    return raw
      ? JSON.parse(raw)
      : {
          ...empty,
          homes: [{ id: "local", name: "Мій дім", created_by: localUser }],
          items: [],
        };
  },
  write: (data) => Cache.setItem(key, JSON.stringify(data)),
  id: () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
  async saveFile(id, file) {
    const name = "homelog-" + id + "." + file.type.split("/")[1];
    const dest = documentFile(name);
    dest.create();
    try {
      dest.write(new Uint8Array(file.body as ArrayBuffer));
    } catch (e) {
      dest.delete();
      throw e;
    }
    return name;
  },
  removeFile(name) {
    const file = documentFile(name);
    if (file.exists) file.delete();
  },
});
export const deviceCatalog = {
  ...local,
  async signed(name: string) {
    return documentFile(name).uri;
  },
};
