const list = document.querySelector("#issues");
const message = document.querySelector("#message");
const statuses = ["Pending", "In Progress", "Resolved"];
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

async function loadIssues() {
  message.textContent = "Loading issues…";
  try {
    const response = await fetch("/issues");
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not load issues.");
    const issues = data.issues || [];
    document.querySelector("#open-count").textContent = issues.filter(i => i.status !== "Resolved").length;
    document.querySelector("#resolved-count").textContent = issues.filter(i => i.status === "Resolved").length;
    message.textContent = issues.length ? `${issues.length} report${issues.length === 1 ? "" : "s"}` : "No issues have been reported yet.";
    list.innerHTML = issues.map(issue => `<article class="card"><div class="card-head"><div><span class="category">${esc(issue.category)}</span><h2>${esc(issue.title)}</h2></div><time>${esc(new Date(issue.submittedAt).toLocaleString())}</time></div><p class="location">${esc(issue.location)}</p><p class="description">${esc(issue.description)}</p><div class="card-foot"><label>Status <select data-status-id="${Number(issue.id)}">${statuses.map(s => `<option${s === issue.status ? " selected" : ""}>${s}</option>`).join("")}</select></label><button data-save-id="${Number(issue.id)}">Save status</button></div></article>`).join("");
  } catch (error) { message.textContent = error.message; list.replaceChildren(); }
}
list.addEventListener("click", async event => {
  const button = event.target.closest("[data-save-id]");
  if (!button) return;
  const id = button.dataset.saveId;
  const status = list.querySelector(`[data-status-id="${id}"]`).value;
  button.disabled = true;
  try {
    const response = await fetch(`/issues/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Status update failed.");
    await loadIssues();
  } catch (error) { message.textContent = error.message; button.disabled = false; }
});
document.querySelector("#refresh").addEventListener("click", loadIssues);
loadIssues();
