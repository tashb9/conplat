const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp, CATEGORIES } = require("../submit-app/app");
const { createPublisher, QUEUE_NAME } = require("../submit-app/broker");
const { withServer } = require("./helpers");

test("GET /categories lists accepted categories", async () => {
  await withServer(createApp({ publisher: async () => {} }), async url => {
    const response = await fetch(`${url}/categories`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).categories, CATEGORIES);
  });
});

test("POST /submit validates and queues a timestamped issue", async () => {
  let sent;
  await withServer(createApp({ publisher: async issue => { sent = issue; } }), async url => {
    const response = await fetch(`${url}/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Broken fan", description: "Stopped working", location: "Room 4", category: "Equipment" }) });
    assert.equal(response.status, 202);
    assert.equal(sent.title, "Broken fan");
    assert.ok(!Number.isNaN(Date.parse(sent.submittedAt)));
  });
});

test("POST /submit rejects invalid fields without publishing", async () => {
  let published = false;
  await withServer(createApp({ publisher: async () => { published = true; } }), async url => {
    const response = await fetch(`${url}/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "x", description: "", location: "Room 4", category: "Equipment" }) });
    assert.equal(response.status, 400);
    assert.equal(published, false);
    const category = await fetch(`${url}/submit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "x", description: "y", location: "z", category: "Unknown" }) });
    assert.equal(category.status, 400);
  });
});

test("broker publisher sends persistent JSON to the durable issue queue", async () => {
  let call;
  const publish = createPublisher(() => ({ sendToQueue: (...args) => { call = args; args[3](); } }));
  await publish({ title: "x" });
  assert.equal(call[0], QUEUE_NAME);
  assert.deepEqual(JSON.parse(call[1].toString()), { title: "x" });
  assert.equal(call[2].persistent, true);
});
