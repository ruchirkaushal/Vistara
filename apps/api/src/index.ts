import config from "./config.ts";
import db from "./db/index.ts";
import { createApp } from "./app.ts";

await db.ready();
// while developing, only this computer can reach the server (login codes are shown on screen)
createApp().listen(config.port, config.isProd ? "0.0.0.0" : "127.0.0.1", () => console.log(`VISTARA API on http://localhost:${config.port} (database: ${db.kind})`));
