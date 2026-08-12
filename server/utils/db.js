import PrismaClientPkg from "@prisma/client";
import "dotenv/config";

const PrismaClient = PrismaClientPkg.PrismaClient || PrismaClientPkg.default?.PrismaClient || PrismaClientPkg;

let prisma;

if (globalThis.__prismaSingleton) {
  prisma = globalThis.__prismaSingleton;
} else {
  try {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const pg = await import("pg");

    const pool = new pg.default.Pool({ 
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30000,
      keepAlive: true,
      ssl: process.env.DATABASE_URL?.includes('supabase') || process.env.DATABASE_URL?.includes('sslmode=require')
        ? { rejectUnauthorized: false }
        : undefined
    });

    pool.on('error', (err) => {
      console.warn('PG pool connection warning:', err.message);
    });
    
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ 
      adapter,
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
    });
  } catch (err) {
    console.warn("⚠️ @prisma/adapter-pg is missing or connection failed, falling back to direct Prisma client");
    prisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
    });
  }

  if (process.env.NODE_ENV !== "production") {
    globalThis.__prismaSingleton = prisma;
  }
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

export { prisma, connectDB, disconnectDB };
export default prisma;
