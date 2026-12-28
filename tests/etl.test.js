const test = require("node:test");
const assert = require("node:assert/strict");
const { processMessage, QUEUE_NAME, FAILED_QUEUE_NAME } = require("../etl-app/processor");

function message(issue, headers = {}) { return { content: Buffer.from(JSON.stringify(issue)), properties: { headers, contentType: "application/json" } }; }
const valid = { title: "Door", description: "Broken", location: "Hall", category: "Maintenance", submittedAt: "2026-12-10T10:00:00Z" };

test("ETL saves valid issue and acknowledges only after insert", async () => {
  const calls = [];
  const db = { query: async (sql, params) => { calls.push(sql); if (sql.startsWith("SELECT")) return [[{ id: 2 }]]; return [{ affectedRows: 1 }]; } };
  const channel = { ack: () => calls.push("ACK"), nack: () => calls.push("NACK"), sendToQueue() { throw Error("unexpected"); } };
  assert.equal(await processMessage(channel, db, message(valid)), "saved");
  assert.equal(calls.at(-1), "ACK");
  assert.equal(calls.filter(x => x === "ACK").length, 1);
});

test("ETL republishes database failures with a bounded retry count", async () => {
  let options;
  const channel = { acked: false, nacked: false, ack() { this.acked = true; }, nack() { this.nacked = true; }, sendToQueue(queue, body, opts, cb) { assert.equal(queue, QUEUE_NAME); options = opts; cb(); } };
  const db = { query: async sql => { if (sql.startsWith("SELECT")) return [[], []]; return [{ affectedRows: 1 }]; } };
  assert.equal(await processMessage(channel, db, message(valid)), "retry");
  assert.equal(options.headers["x-campusfix-retries"], 1);
  assert.equal(channel.acked, true);
  assert.equal(channel.nacked, false);
});

test("ETL sends exhausted failures to durable failed queue", async () => {
  let sentQueue;
  const channel = { assertQueue: async (name, opts) => { assert.equal(name, FAILED_QUEUE_NAME); assert.equal(opts.durable, true); }, ack() {}, nack() {}, sendToQueue(queue, body, opts, cb) { sentQueue = queue; cb(); } };
  const db = { query: async sql => { if (sql.startsWith("SELECT")) return [[], []]; return [{ affectedRows: 1 }]; } };
  assert.equal(await processMessage(channel, db, message(valid, { "x-campusfix-retries": 3 })), "failed");
  assert.equal(sentQueue, FAILED_QUEUE_NAME);
});
