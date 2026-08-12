import PrismaClientPkg from "@prisma/client";
import { PrismaMariaDB } from "@prisma/adapter-mariadb";
import mariadb from "mariadb";
import "dotenv/config";

const PrismaClient = PrismaClientPkg.PrismaClient || PrismaClientPkg.default?.PrismaClient || PrismaClientPkg;

let prisma;

if (globalThis.__prismaSingleton) {
  prisma = globalThis.__prismaSingleton;
} else {
  const pool = mariadb.createPool(process.env.DATABASE_URL);
  const adapter = new PrismaMariaDB(pool);

  prisma = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
  });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__prismaSingleton = prisma;
  }
}

const connectDB = async () => {
  try {
    await prisma.$connect();
    console.log("Database connected successfully");
  } catch (err) {
    console.error("Database connection failed:", err.message);
    process.exit(1);
  }
};

const disconnectDB = async () => {
  await prisma.$disconnect();
};

export { prisma, connectDB, disconnectDB };
export default prisma;
