import "dotenv/config";
import { defineConfig } from "prisma/config";

// Migrations need a direct (non-pgbouncer) connection, so prefer the
// unpooled URL when it is set and fall back to the pooled one.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL_UNPOOLED"] ?? process.env["DATABASE_URL"],
  },
});
