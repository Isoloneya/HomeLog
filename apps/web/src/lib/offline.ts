export async function prepareOffline() {
  if (
    process.env.NODE_ENV !== "production" ||
    !("serviceWorker" in navigator) ||
    !navigator.onLine
  )
    return;
  await navigator.serviceWorker.register("/offline.js");
  const ready = await navigator.serviceWorker.ready;
  const files = performance.getEntriesByType("resource").map((e) => e.name);
  ready.active?.postMessage({ type: "preload", files });
}
