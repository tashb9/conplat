const amqp = require("amqplib");
const mysql = require("mysql2/promise");
const { QUEUE_NAME, FAILED_QUEUE_NAME, processMessage } = require("./processor");

const db = mysql.createPool({ host: process.env.DB_HOST || "mysql", user: process.env.DB_USER || "root", password: process.env.DB_PASSWORD, database: process.env.DB_NAME || "campusfixdb", waitForConnections: true, connectionLimit: 10 });

async function start() {
  if (!process.env.RABBITMQ_URL) throw new Error("RABBITMQ_URL must be configured");
  await db.query("SELECT 1");
  const connection = await amqp.connect(process.env.RABBITMQ_URL);
  const channel = await connection.createConfirmChannel();
  await channel.assertQueue(QUEUE_NAME, { durable: true });
  await channel.assertQueue(FAILED_QUEUE_NAME, { durable: true });
  channel.prefetch(1);
  console.log(`Waiting for messages in ${QUEUE_NAME}; failures go to ${FAILED_QUEUE_NAME}`);
  await channel.consume(QUEUE_NAME, message => { if (message) void processMessage(channel, db, message); });
  connection.on("error", error => console.error("RabbitMQ connection error:", error.message));
  connection.on("close", () => { console.error("RabbitMQ connection closed; stopping for container restart"); process.exit(1); });
  const shutdown = async () => { try { await channel.close(); await connection.close(); await db.end(); } finally { process.exit(0); } };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

if (require.main === module) start().catch(error => { console.error("ETL startup failed:", error.message); process.exit(1); });
