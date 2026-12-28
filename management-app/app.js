const express = require("express");
const path = require("path");
const mysql = require("mysql2/promise");
const swaggerUi = require("swagger-ui-express");

const STATUSES = ["Pending", "In Progress", "Resolved"];

function createApp({ db }) {
  const app = express();
  app.use(express.json({ limit: "16kb" }));
  app.use(express.static(path.join(__dirname, "public")));
  app.get("/health", async (req, res) => {
    try { await db.query("SELECT 1"); res.json({ status: "ok" }); }
    catch { res.status(503).json({ status: "unavailable", service: "mysql" }); }
  });
  app.get("/issues", async (req, res) => {
    try {
      const [issues] = await db.query(`SELECT i.id, i.title, i.description, i.location, c.name AS category,
        i.status, i.submitted_at AS submittedAt FROM issues i JOIN categories c ON c.id = i.category_id
        ORDER BY i.submitted_at DESC, i.id DESC`);
      res.json({ issues });
    } catch (error) { console.error("Issue retrieval failed:", error.message); res.status(503).json({ message: "Issues are temporarily unavailable." }); }
  });
  app.patch("/issues/:id/status", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ message: "Issue ID must be a positive integer." });
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: "Issue ID must be a positive integer." });
    if (!STATUSES.includes(status)) return res.status(400).json({ message: `Status must be one of: ${STATUSES.join(", ")}.` });
    try {
      const [result] = await db.query("UPDATE issues SET status = ? WHERE id = ?", [status, id]);
      if (!result.affectedRows) {
        const [rows] = await db.query("SELECT id FROM issues WHERE id = ?", [id]);
        if (!rows.length) return res.status(404).json({ message: "Issue not found." });
      }
      res.json({ id, status });
    } catch (error) { console.error("Issue status update failed:", error.message); res.status(503).json({ message: "Status could not be updated." }); }
  });
  app.use("/management-docs", swaggerUi.serve, swaggerUi.setup({
    openapi: "3.0.0", info: { title: "CampusFix Management API", version: "1.0.0" },
    paths: { "/issues": { get: { summary: "List submitted issues", responses: { 200: { description: "Issue list" } } } },
      "/issues/{id}/status": { patch: { summary: "Update issue status", parameters: [{ in: "path", name: "id", required: true, schema: { type: "integer" } }], requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["status"], properties: { status: { type: "string", enum: STATUSES } } } } } }, responses: { 200: { description: "Updated" }, 400: { description: "Invalid input" }, 404: { description: "Missing issue" } } } } }
  }));
  app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Request body must be valid JSON." });
    console.error("Management API error:", error.message);
    res.status(500).json({ message: "Unexpected management service error." });
  });
  return app;
}

if (require.main === module) {
  const db = mysql.createPool({ host: process.env.DB_HOST || "mysql", user: process.env.DB_USER || "root", password: process.env.DB_PASSWORD, database: process.env.DB_NAME || "campusfixdb", waitForConnections: true, connectionLimit: 10 });
  const port = Number(process.env.PORT) || 3002;
  createApp({ db }).listen(port, () => console.log(`CampusFix management service listening on ${port}`));
}

module.exports = { createApp, STATUSES };
