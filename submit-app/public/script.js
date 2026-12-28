const form = document.getElementById("issueForm");
const categorySelect = document.getElementById("category");
const message = document.getElementById("message");
const submitButton = document.getElementById("submitButton");

async function loadCategories() {
    try {
        const response = await fetch("/categories");
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.categories)) throw new Error(data.message || "Could not load issue categories.");
        for (const category of data.categories) {
            const option = document.createElement("option");
            option.value = category;
            option.textContent = category;
            categorySelect.appendChild(option);
        }
    } catch (error) {
        message.textContent = error.message;
        message.classList.add("error");
        categorySelect.disabled = true;
        submitButton.disabled = true;
    }
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "";
    message.className = "message";
    submitButton.disabled = true;
    submitButton.firstElementChild.textContent = "Sending report…";

    const report = Object.fromEntries(new FormData(form).entries());
    try {
        const response = await fetch("/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(report)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to submit your report.");
        message.textContent = "Thanks — your report has been sent to the campus team.";
        message.classList.add("success");
        form.reset();
    } catch (error) {
        message.textContent = error.message || "Something went wrong. Please try again.";
        message.classList.add("error");
    } finally {
        submitButton.disabled = false;
        submitButton.firstElementChild.textContent = "Send issue report";
    }
});

loadCategories();
