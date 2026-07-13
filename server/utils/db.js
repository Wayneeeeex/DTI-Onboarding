import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = globalThis.prisma || new PrismaClient({
    adapter,
    log:
        process.env.NODE_ENV === "development"
            ? ["query", "error", "warn"]
            : ["error"]
});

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
