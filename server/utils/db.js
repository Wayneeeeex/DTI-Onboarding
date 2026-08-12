import "dotenv/config";
process.env.PRISMA_CLIENT_ENGINE_TYPE = "binary";

import PrismaClientPkg from "@prisma/client";

const PrismaClient = PrismaClientPkg.PrismaClient || PrismaClientPkg.default?.PrismaClient || PrismaClientPkg;

let prisma;

if (globalThis.__prismaSingleton) {
  prisma = globalThis.__prismaSingleton;
} else {
  prisma = new PrismaClient({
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
