import { PrismaClient } from "@prisma/client";
import "dotenv/config";

let prisma;

try {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const pg = await import("pg");
  const pool = new pg.default.Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  prisma = globalThis.prisma || new PrismaClient({ 
    adapter,
    log:
        process.env.NODE_ENV === "development"
            ? ["query", "error", "warn"]
            : ["error"]
  });
} catch (err) {
  console.warn("⚠️ @prisma/adapter-pg is missing or connection failed, falling back to direct Prisma client");
  prisma = globalThis.prisma || new PrismaClient({
    log:
        process.env.NODE_ENV === "development"
            ? ["query", "error", "warn"]
            : ["error"]
  });
}

const connectDB = async () => {
    try {
        await prisma.$connect();
        console.log("Database connected successfully");
    } catch {
        console.error("Database connection failed");
        process.exit(1);
    }
};

const disconnectDB = async () => {
    await prisma.$disconnect();
};

if (process.env.NODE_ENV !== "production") globalThis.prisma = prisma;

export { prisma, connectDB, disconnectDB };

export default prisma;
