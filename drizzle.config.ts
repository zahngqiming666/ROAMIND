import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle",
  schema: ["./db/schema.ts","./db/payment.schema.ts","./db/operations.schema.ts","./db/platform.schema.ts","./db/dialogue.schema.ts","./db/media-bindings.schema.ts","./db/journey.schema.ts","./db/journey-media.schema.ts","./db/journey-collaboration.schema.ts","./db/journey-sharing.schema.ts","./db/journey-services.schema.ts","./db/journey-copy.schema.ts","./db/journey-memory.schema.ts","./db/account-deletion.schema.ts"],
  dialect: "sqlite",
});
