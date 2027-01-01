import { build, createServer } from "vite";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
await build({ mode: "demo", build: { outDir: ".site", emptyOutDir: true } });
fs.renameSync(".site/index.html", ".site/preview.html");
const server = await createServer({
  server: { middlewareMode: true, watch: null },
  appType: "custom",
});
try {
  const { default: Landscape } = await server.ssrLoadModule("/Landscape.jsx");
  const svg = renderToStaticMarkup(React.createElement(Landscape)).replace(
    "<svg ",
    '<svg xmlns="http://www.w3.org/2000/svg" ',
  );
  fs.writeFileSync(
    ".site/land.svg",
    svg.replaceAll(
      /translate\((489|527|544) /g,
      (_, x) => "translate(" + (Number(x) - 230) + " ",
    ),
  );
} finally {
  await server.close();
}
fs.cpSync("site/static", ".site", { recursive: true });
fs.cpSync("notices", ".site/notices", { recursive: true });
for (const [pattern, name] of [
  ["inter-latin-wght", "inter"],
  ["dm-serif-display-latin-400", "display"],
]) {
  const match = fs
    .readdirSync(".site/assets")
    .find((file) => file.startsWith(pattern));
  fs.copyFileSync(".site/assets/" + match, ".site/" + name + ".woff2");
}
