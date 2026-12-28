const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../management-app/app");
const { withServer } = require("./helpers");

test("GET /issues returns joined issue data", async () => {
  const rows = [{ id: 1, title: "Fan", category: "Equipment", status: "Pending" }];
  const db = { query: async sql => { assert.match(sql, /JOIN categories/); return [rows]; } };
  await withServer(createApp({ db }), async url => {
    const response = await fetch(`${url}/issues`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).issues, rows);
  });
});

test("PATCH /issues/:id/status validates status and updates an issue", async () => {
  let params;
  const db = { query: async (sql, values) => {
    if (sql.startsWith("UPDATE")) { params = values; return [{ affectedRows: values[1] === 5 ? 1 : 0 }]; }
    return [values[0] === 5 ? [{ id: 5 }] : []];
  } };
  await withServer(createApp({ db }), async url => {
    const good = await fetch(`${url}/issues/5/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "Resolved" }) });
    assert.equal(good.status, 200);
    assert.deepEqual(params, ["Resolved", 5]);
    const invalid = await fetch(`${url}/issues/5/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "Done" }) });
    assert.equal(invalid.status, 400);
    const missing = await fetch(`${url}/issues/8/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "Pending" }) });
    assert.equal(missing.status, 404);
  });
});

test("PATCH rejects malformed issue IDs", async () => {
  await withServer(createApp({ db: { query: async () => [{ affectedRows: 1 }] } }), async url => {
    const response = await fetch(`${url}/issues/nope/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "Pending" }) });
    assert.equal(response.status, 400);
  });
});
