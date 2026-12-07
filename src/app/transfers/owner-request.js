export async function uploadRequest(key, action, fields = {}) {
    const response = await fetch("/api/transfers", {
        method: "POST",
        headers: {"Content-Type": "application/json", Authorization: "Bearer " + key},
        body: JSON.stringify({action, ...fields}),
    });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error || "Upload request failed.");
        error.status = response.status;
        throw error;
    }
    return data;
}
