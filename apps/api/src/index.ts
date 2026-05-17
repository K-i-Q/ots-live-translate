import { setDefaultResultOrder } from "node:dns";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

setDefaultResultOrder("ipv4first");

const config = loadConfig();
const app = createApp(config);

app.listen(config.port, () => {
  console.log(
    `OTS Live Translate API listening on http://localhost:${config.port}`
  );
});
