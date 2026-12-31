"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "brightbook-"));
const databasePath = path.join(temporaryDirectory, "test.db");
process.env.DB_PATH = databasePath;

const app = require("../server");

function futureWeekday() {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + 2);
    while (date.getDay() === 0 || date.getDay() === 6) {
        date.setDate(date.getDate() + 1);
    }
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function startServer() {
    return new Promise((resolve) => {
        const server = app.listen(0, () => resolve(server));
    });
}

test("health, services, availability, booking, conflict, and cancellation", async (t) => {
    const server = await startServer();
    t.after(() => {
        server.close();
        require("../db").closeDatabase();
        fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    });

    const origin = `http://127.0.0.1:${server.address().port}`;

    const sweetAlertScript = await fetch(
        `${origin}/vendor/sweetalert2/sweetalert2.all.min.js`
    );
    assert.equal(sweetAlertScript.status, 200);

    const sweetAlertStylesheet = await fetch(
        `${origin}/vendor/sweetalert2/sweetalert2.min.css`
    );
    assert.equal(sweetAlertStylesheet.status, 200);

    const healthResponse = await fetch(`${origin}/api/health`);
    assert.equal(healthResponse.status, 200);
    assert.equal((await healthResponse.json()).status, "ok");

    const servicesResponse = await fetch(`${origin}/api/services`);
    const servicesBody = await servicesResponse.json();
    assert.equal(servicesResponse.status, 200);
    assert.equal(servicesBody.data.length, 3);

    const date = futureWeekday();
    const availabilityResponse = await fetch(
        `${origin}/api/availability?date=${encodeURIComponent(date)}`
    );
    const availabilityBody = await availabilityResponse.json();
    assert.equal(availabilityResponse.status, 200);
    assert.ok(availabilityBody.data.includes("09:00"));

    const booking = {
        customerName: "Alex Morgan",
        customerEmail: "alex@example.com",
        customerPhone: "+1 555 123 4567",
        serviceId: servicesBody.data[0].id,
        appointmentDate: date,
        appointmentTime: "09:00",
        notes: "Test appointment",
    };

    const createResponse = await fetch(`${origin}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(booking),
    });
    const createBody = await createResponse.json();
    assert.equal(createResponse.status, 201);
    assert.equal(createBody.data.status, "confirmed");

    const conflictResponse = await fetch(`${origin}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(booking),
    });
    assert.equal(conflictResponse.status, 409);

    const invalidResponse = await fetch(`${origin}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...booking, customerEmail: "invalid" }),
    });
    assert.equal(invalidResponse.status, 400);

    const cancelResponse = await fetch(`${origin}/api/bookings/${createBody.data.id}`, {
        method: "DELETE",
    });
    assert.equal(cancelResponse.status, 200);
});
