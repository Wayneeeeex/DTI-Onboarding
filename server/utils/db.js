import { PrismaClient } from "@prisma/client";
import "dotenv/config";

let prisma;

try {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const pg = await import("pg");
  const pool = new pg.default.Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  prisma = globalThis.prisma || new PrismaClient({ adapter });
} catch (err) {
  console.warn("⚠️ @prisma/adapter-pg is missing or connection failed, falling back to direct Prisma client");
  prisma = globalThis.prisma || new PrismaClient();
}

if (process.env.NODE_ENV !== "production") globalThis.prisma = prisma;

export default prisma;
