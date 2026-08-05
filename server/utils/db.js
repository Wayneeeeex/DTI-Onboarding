import { PrismaClient } from "@prisma/client";
import "dotenv/config";

let prisma;

try {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const pg = await import("pg");
  const pool = new pg.default.Pool({ 
  connectionString: process.env.DATABASE_URL,
  max: 10, // Set the maximum number of connections in the pool
  idleTimeoutMillis: 10000, // Set the idle timeout for connections
  connectionTimeoutMillis: 5000, // Set the connection timeout
  statement_timeout: 8000, // Set the statement timeout
  query_timeout: 8000, // Set the query timeout
});

  pool.on('error', (err) => {
    console.error('Unexpected PG pool error:', err.message);
  });
  
  const adapter = new PrismaPg(pool);
  prisma = new PrismaClient({ 
    adapter,
    log:
        process.env.NODE_ENV === "development"
            ? ["error", "warn"]
            : ["error"]
  });
} catch (err) {
  console.warn("⚠️ @prisma/adapter-pg is missing or connection failed, falling back to direct Prisma client");
  prisma = new PrismaClient({
    log:
        process.env.NODE_ENV === "development"
            ? ["error", "warn"]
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



export { prisma, connectDB, disconnectDB };

export default prisma;
