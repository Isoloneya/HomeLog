import { useEffect, useState } from "react";
import { readDraft, writeDraft } from "../lib/drafts";
import { Text, View, Image } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Camera from "expo-image-picker";
import * as Picker from "expo-document-picker";
import {
  defaults,
  validate,
  invalidPhoto,
  labels,
  options,
  type Table,
  type Attachment,
  message,
} from "@homelog/shared";
import { attachment } from "../lib/client";
import { Label, Button, Input } from "./Controls";
export type Draft = { table: Table; row?: Record<string, unknown> };
export function Editor({
  draftKey,
  draft: { table, row },
  save,
  close,
  busy,
  error,
}: {
  draftKey: string;
  draft: Draft;
  save: (values: Record<string, string>, file?: Attachment) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const [v, set] = useState(() => defaults(table, row)),
    [touched, touch] = useState(false);
  const [permission, request] = useCameraPermissions();
  const [scan, scanning] = useState(false),
    [file, pick] = useState<Attachment>(),
    [preview, show] = useState(""),
    [problem, warn] = useState("");
  const errors = validate(table, v);
  const doc = table === "documents" && !row;
  const [loading, load] = useState(!!draftKey),
    [notice, notify] = useState("");
  const [picking, selecting] = useState(false);
  const photoError =
    table === "documents" &&
    invalidPhoto(
      v.kind,
      row?.file_path ?? (file?.type === "application/pdf" ? "file.pdf" : ""),
    );
  useEffect(() => {
    if (!draftKey) return;
    let active = true;
    readDraft(draftKey)
      .then((saved) => {
        if (
          active &&
          saved &&
          Object.keys(defaults(table)).every(
            (k) => typeof saved[k] === "string",
          )
        ) {
          set(saved);
          notify(
            "Чернетку відновлено." + (doc ? " Виберіть файл повторно." : ""),
          );
        }
      })
      .catch(() => {
        if (active) notify("Не вдалося прочитати чернетку.");
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      active = false;
    };
  }, [draftKey, table, doc]);
  function change(k: string, value: string) {
    const next = { ...v, [k]: value };
    set(next);
    if (draftKey)
      void writeDraft(draftKey, next).catch(() =>
        notify("Не вдалося зберегти чернетку. Не закривайте форму."),
      );
    touch(true);
  }
  async function choose(camera: boolean) {
    selecting(true);
    try {
      warn("");
      if (camera && !(await Camera.requestCameraPermissionsAsync()).granted) {
        pick(undefined);
        show("");
        warn("Дозвольте доступ до камери.");
        return;
      }
      const result = camera
        ? await Camera.launchCameraAsync({ quality: 0.75 })
        : await Picker.getDocumentAsync({
            type: ["image/jpeg", "image/png", "application/pdf"],
          });
      if (result.canceled) return;
      const a = result.assets[0];
      const type = a.mimeType || "image/jpeg";
      pick(await attachment(a.uri, type));
      show(type === "application/pdf" ? "PDF" : a.uri);
    } catch (e) {
      pick(undefined);
      show("");
      warn(message(e));
    } finally {
      selecting(false);
    }
  }
  if (loading) return <Label>Завантаження…</Label>;
  return (
    <>
      <Label big>{row ? "Редагування" : "Новий запис"}</Label>
      {!!notice && <Label>{notice}</Label>}
      {Object.entries(v).map(([k, value]) => (
        <View key={k}>
          <Label>{labels[k]}</Label>
          {options[k] ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {Object.entries(options[k]).map(([id, name]) => (
                <Button
                  key={id}
                  primary={id === value}
                  text={name}
                  on={() => change(k, id)}
                />
              ))}
            </View>
          ) : (
            <Input
              value={value}
              onChangeText={(s) => change(k, s)}
              placeholder={k.endsWith("_on") ? "РРРР-ММ-ДД" : ""}
              keyboardType={
                ["price", "cost", "warranty_months"].includes(k)
                  ? "decimal-pad"
                  : "default"
              }
            />
          )}
          {touched && errors[k] && (
            <Text style={{ color: "#e45c63" }}>{errors[k]}</Text>
          )}
          {k === "kind" && photoError && (
            <Text style={{ color: "#e45c63" }}>
              Для фото виберіть JPEG або PNG.
            </Text>
          )}
        </View>
      ))}
      {table === "items" && (
        <>
          <Button
            text={scan ? "Закрити сканер" : "Сканувати штрихкод"}
            on={async () => {
              if (scan) {
                scanning(false);
                return;
              }
              if (permission?.granted || (await request()).granted)
                scanning(true);
              else warn("Дозвольте доступ до камери.");
            }}
          />
          {scan && (
            <CameraView
              style={{ height: 260 }}
              onBarcodeScanned={(r) => {
                change("barcode", r.data);
                scanning(false);
              }}
            />
          )}
        </>
      )}
      {(doc || (table === "items" && !row)) && (
        <>
          <Button text="Зробити фото" on={() => choose(true)} />
          {doc && <Button text="Обрати файл" on={() => choose(false)} />}
          {preview === "PDF" ? (
            <Label>PDF</Label>
          ) : (
            !!preview && (
              <Image
                source={{ uri: preview }}
                style={{ height: 150 }}
                resizeMode="contain"
              />
            )
          )}
        </>
      )}
      {!!(problem || error) && <Label>{problem || error}</Label>}
      <Button
        disabled={busy || picking || photoError}
        primary
        text={busy ? "Збереження…" : "Зберегти"}
        on={() => {
          touch(true);
          if (doc && !file) {
            warn("Оберіть файл");
            return;
          }
          if (!Object.keys(errors).length) save(v, file);
        }}
      />
      <Button disabled={busy} text="Скасувати" on={close} />
    </>
  );
}
