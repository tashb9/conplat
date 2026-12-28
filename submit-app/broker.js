const QUEUE_NAME = "campus_issues_queue";

function createPublisher(getChannel) {
    return issue => {
        const channel = getChannel();
        if (!channel) {
            const error = new Error("RabbitMQ is not connected");
            error.code = "QUEUE_UNAVAILABLE";
            return Promise.reject(error);
        }

        return new Promise((resolve, reject) => {
            try {
                channel.sendToQueue(
                    QUEUE_NAME,
                    Buffer.from(JSON.stringify(issue)),
                    { persistent: true, contentType: "application/json" },
                    error => error ? reject(error) : resolve()
                );
            } catch (error) {
                reject(error);
            }
        });
    };
}

module.exports = { QUEUE_NAME, createPublisher };
