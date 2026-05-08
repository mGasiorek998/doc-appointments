import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";

export const createApp = () => {
  const app = new Hono();

  app.use("*", logger());
  app.use("*", cors());

  app.get("/health", (c) => c.json({ status: "ok" }));

  const echoSchema = z.object({
    message: z.string().min(1),
  });

  app.post("/echo", zValidator("json", echoSchema), (c) => {
    const { message } = c.req.valid("json");
    return c.json({ echoed: message });
  });

  return app;
};

export type AppType = ReturnType<typeof createApp>;
