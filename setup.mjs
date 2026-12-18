import { existsSync, readFileSync, writeFileSync } from "node:fs";
for (const app of ["web", "mobile"]) {
  const path = "apps/" + app + "/.env";
  if (!existsSync(path))
    writeFileSync(
      path,
      readFileSync(".env.example", "utf8")
        .split("\n")
        .filter((s) => s.startsWith(app === "web" ? "NEXT" : "EXPO"))
        .join("\n") + "\n",
    );
}
