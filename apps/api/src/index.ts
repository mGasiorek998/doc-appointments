import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { db } from "./db/index.js";
import { seedUsers } from "./db/seed.js";
import { env } from "./env.js";

(async () => {
  await seedUsers(db);

  const app = createApp();

  serve({ fetch: app.fetch, port: env.API_PORT }, (info) => {
    console.log(`api listening on http://localhost:${info.port}`);
  });
})();
