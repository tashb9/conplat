const QUEUE_NAME = "campus_issues_queue";
const FAILED_QUEUE_NAME = "campus_issues_failed_queue";
const MAX_RETRIES = 3;

function parseIssue(message) {
  const value = JSON.parse(message.content.toString());
  const limits = { title: 255, description: 5000, location: 255, category: 100 };
  for (const [field, max] of Object.entries(limits)) {
    if (typeof value[field] !== "string" || !value[field].trim() || value[field].trim().length > max) throw new Error(`Invalid ${field}`);
  }
  const date = new Date(value.submittedAt);
  if (!value.submittedAt || Number.isNaN(date.getTime())) throw new Error("Invalid submission date");
  return { title: value.title.trim(), description: value.description.trim(), location: value.location.trim(), category: value.category.trim(), submittedAt: date.toISOString().slice(0, 19).replace("T", " ") };
}

async function saveIssue(db, issue) {
  await db.query("INSERT IGNORE INTO categories (name) VALUES (?)", [issue.category]);
  const [rows] = await db.query("SELECT id FROM categories WHERE name = ?", [issue.category]);
  if (!rows.length) throw new Error("Unable to retrieve issue category");
  await db.query("INSERT INTO issues (category_id, title, description, location, status, submitted_at) VALUES (?, ?, ?, ?, ?, ?)", [rows[0].id, issue.title, issue.description, issue.location, "Pending", issue.submittedAt]);
}

function publishConfirmed(channel, queue, content, options) {
  return new Promise((resolve, reject) => {
    try { channel.sendToQueue(queue, content, options, error => error ? reject(error) : resolve()); }
    catch (error) { reject(error); }
  });
}

async function processMessage(channel, db, message) {
  try {
    const issue = parseIssue(message);
    await saveIssue(db, issue);
    channel.ack(message);
    return "saved";
  } catch (error) {
    const headers = message.properties?.headers || {};
    const retries = Number(headers["x-campusfix-retries"] || 0);
    const retry = retries < MAX_RETRIES;
    const destination = retry ? QUEUE_NAME : FAILED_QUEUE_NAME;
    try {
      if (!retry) await channel.assertQueue(FAILED_QUEUE_NAME, { durable: true });
      await publishConfirmed(channel, destination, message.content, {
        persistent: true,
        contentType: message.properties?.contentType || "application/json",
        headers: { ...headers, "x-campusfix-retries": retry ? retries + 1 : retries, "x-campusfix-error": String(error.message).slice(0, 300) }
      });
      channel.ack(message);
      console.error(`Issue processing failed; message ${retry ? `queued for retry ${retries + 1}/${MAX_RETRIES}` : "sent to failed queue"}:`, error.message);
      return retry ? "retry" : "failed";
    } catch (publishError) {
      console.error("Could not safely requeue failed issue:", publishError.message);
      channel.nack(message, false, true);
      return "requeued";
    }
  }
}

module.exports = { QUEUE_NAME, FAILED_QUEUE_NAME, MAX_RETRIES, parseIssue, saveIssue, processMessage };
