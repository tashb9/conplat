const express = require("express");
const swaggerUi = require("swagger-ui-express");
const path = require("path");
const amqp = require("amqplib");
const { createPublisher, QUEUE_NAME } = require("./broker");

const PORT = Number(process.env.PORT) || 3001;
const CATEGORIES = ["Maintenance", "Equipment", "IT and Wi-Fi", "Cleaning", "Facilities", "Other"];

function createApp({ publisher, isBrokerReady = () => true }) {
    const app = express();
    app.use(express.json({ limit: "32kb" }));
    app.use(express.static(path.join(__dirname, "public")));

    app.get("/health", (req, res) => {
        if (!isBrokerReady()) return res.status(503).json({ status: "unavailable", service: "rabbitmq" });
        res.json({ status: "ok" });
    });

    app.get("/categories", (req, res) => res.json({ categories: CATEGORIES }));

    app.post("/submit", async (req, res) => {
        const { title, description, location, category } = req.body || {};
        const fields = { title: 255, description: 5000, location: 255, category: 100 };

        for (const [field, maxLength] of Object.entries(fields)) {
            const value = req.body?.[field];
            if (typeof value !== "string" || !value.trim()) {
                return res.status(400).json({ message: `Please provide a valid ${field}.` });
            }
            if (value.trim().length > maxLength) {
                return res.status(400).json({ message: `${field} must be ${maxLength} characters or fewer.` });
            }
        }

        if (!CATEGORIES.includes(category.trim())) {
            return res.status(400).json({ message: "Please select a valid issue category." });
        }
        if (!isBrokerReady()) {
            return res.status(503).json({ message: "Issue service is connecting to the message queue. Please try again." });
        }

        const issue = {
            title: title.trim(),
            description: description.trim(),
            location: location.trim(),
            category: category.trim(),
            submittedAt: new Date().toISOString()
        };

        try {
            await publisher(issue);
            return res.status(202).json({ message: "Issue submitted successfully.", submittedAt: issue.submittedAt });
        } catch (error) {
            console.error("Issue publish failed:", error.message);
            return res.status(503).json({ message: "We could not queue your report. Please try again." });
        }
    });

    app.use((error, req, res, next) => {
        if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Request body must be valid JSON." });
        console.error("Submission API error:", error.message);
        res.status(500).json({ message: "Unexpected submission service error." });
    });

    const swaggerDocument = {
        openapi: "3.0.0",
        info: { title: "CampusFix Submission API", version: "1.0.0" },
        paths: {
            "/categories": { get: { summary: "List accepted issue categories", responses: { 200: { description: "Available categories" } } } },
            "/submit": {
                post: {
                    summary: "Queue a campus issue report",
                    requestBody: { required: true, content: { "application/json": { schema: {
                        type: "object", required: ["title", "description", "location", "category"],
                        properties: {
                            title: { type: "string", maxLength: 255 },
                            description: { type: "string", maxLength: 5000 },
                            location: { type: "string", maxLength: 255 },
                            category: { type: "string", enum: CATEGORIES }
                        }
                    } } } },
                    responses: { 202: { description: "Issue queued" }, 400: { description: "Invalid issue fields" }, 503: { description: "RabbitMQ unavailable" } }
                }
            }
        }
    };
    app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
    return app;
}

async function start() {
    const rabbitUrl = process.env.RABBITMQ_URL;
    if (!rabbitUrl) throw new Error("RABBITMQ_URL must be configured");

    let channel;
    let connecting = false;
    const connectRabbitMQ = async () => {
        if (connecting) return;
        connecting = true;
        try {
            while (!channel) {
                try {
                    const connection = await amqp.connect(rabbitUrl);
                    const nextChannel = await connection.createConfirmChannel();
                    await nextChannel.assertQueue(QUEUE_NAME, { durable: true });
                    channel = nextChannel;
                    connection.on("close", () => {
                        channel = undefined;
                        console.error("RabbitMQ connection closed; reconnecting");
                        void connectRabbitMQ();
                    });
                    connection.on("error", error => console.error("RabbitMQ connection error:", error.message));
                    console.log(`Connected to RabbitMQ queue ${QUEUE_NAME}`);
                } catch (error) {
                    console.error("RabbitMQ connection failed:", error.message);
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
            }
        } finally {
            connecting = false;
        }
    };

    const app = createApp({
        publisher: createPublisher(() => channel),
        isBrokerReady: () => Boolean(channel)
    });
    const server = app.listen(PORT, () => console.log(`CampusFix submission service listening on ${PORT}`));
    void connectRabbitMQ();

    const shutdown = async () => {
        server.close();
        try { await channel?.close(); } catch {}
        process.exit(0);
    };
    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
}

if (require.main === module) start().catch(error => {
    console.error("Submission service startup failed:", error.message);
    process.exit(1);
});

module.exports = { createApp, CATEGORIES };
