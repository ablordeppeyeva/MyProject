"use strict";

const path = require("node:path");
const express = require("express");
const database = require("./db");

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

app.use((request, response, next) => {
    if (request.headers.origin &&
        /^https?:\/\/(?:localhost|127\.0\.0\.1)(:\\d+)?$/.test(request.headers.origin)) {
        response.setHeader("Access-Control-Allow-Origin", request.headers.origin);
        response.setHeader("Vary", "Origin");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
        response.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    }

    if (request.method === "OPTIONS") {
        return response.sendStatus(204);
    }

    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self';"
    );
    next();
});

const rateBuckets = new Map();
app.use("/api", (request, response, next) => {
    const key = request.ip;
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + 60_000 };

    if (now > bucket.resetAt) {
        bucket.count = 0;
        bucket.resetAt = now + 60_000;
    }

    bucket.count += 1;
    rateBuckets.set(key, bucket);

    if (bucket.count > 120) {
        return response.status(429).json({
            success: false,
            message: "Too many requests. Please try again shortly.",
        });
    }
    next();
});

function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T12:00:00`);
    return !Number.isNaN(date.getTime()) &&
        date.getFullYear() === Number(value.slice(0, 4)) &&
        date.getMonth() + 1 === Number(value.slice(5, 7)) &&
        date.getDate() === Number(value.slice(8, 10));
}

function isValidTime(value) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function cleanText(value, maxLength) {
    if (typeof value !== "string") return "";
    return value.trim().replace(/[\u0000-\u001F\u007F]/g, "").slice(0, maxLength);
}

function generateSlots() {
    const slots = [];
    for (let hour = 9; hour < 17; hour += 1) {
        slots.push(`${String(hour).padStart(2, "0")}:00`);
        slots.push(`${String(hour).padStart(2, "0")}:30`);
    }
    return slots;
}

function validateBooking(body) {
    const errors = {};
    const customerName = cleanText(body.customerName, 80);
    const customerEmail = cleanText(body.customerEmail, 120).toLowerCase();
    const customerPhone = cleanText(body.customerPhone, 20);
    const appointmentDate = cleanText(body.appointmentDate, 10);
    const appointmentTime = cleanText(body.appointmentTime, 5);
    const notes = cleanText(body.notes, 500);
    const serviceId = Number(body.serviceId);

    if (customerName.length < 2) errors.customerName = "Name must contain at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
        errors.customerEmail = "Enter a valid email address.";
    }
    if (!/^[+()\d\s-]{7,20}$/.test(customerPhone)) {
        errors.customerPhone = "Enter a valid phone number.";
    }
    if (!Number.isInteger(serviceId) || !database.getService(serviceId)) {
        errors.serviceId = "Select a valid service.";
    }
    if (!isValidDate(appointmentDate)) {
        errors.appointmentDate = "Enter a valid date.";
    } else {
        const date = new Date(`${appointmentDate}T12:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const latest = new Date(today);
        latest.setDate(latest.getDate() + 90);

        if (date < today) errors.appointmentDate = "Date cannot be in the past.";
        if (date > latest) errors.appointmentDate = "Date must be within the next 90 days.";
        if (date.getDay() === 0 || date.getDay() === 6) {
            errors.appointmentDate = "Bookings are available Monday to Friday.";
        }
    }
    if (!isValidTime(appointmentTime)) {
        errors.appointmentTime = "Select a valid time.";
    }

    return {
        errors,
        value: {
            customerName,
            customerEmail,
            customerPhone,
            serviceId,
            appointmentDate,
            appointmentTime,
            notes,
        },
    };
}

app.get("/api/health", (request, response) => {
    response.json({ success: true, status: "ok" });
});

app.get("/api/services", (request, response) => {
    response.json({ success: true, data: database.listServices() });
});

app.get("/api/availability", (request, response) => {
    const date = cleanText(request.query.date, 10);
    if (!isValidDate(date)) {
        return response.status(400).json({
            success: false,
            message: "Enter a valid date.",
        });
    }

    const dateObject = new Date(`${date}T12:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dateObject < today || dateObject.getDay() === 0 || dateObject.getDay() === 6) {
        return response.json({ success: true, data: [] });
    }

    const occupied = new Set(
        database.listBookings()
            .filter((booking) =>
                booking.appointmentDate === date &&
                booking.status === "confirmed"
            )
            .map((booking) => booking.appointmentTime)
    );

    const available = generateSlots().filter((slot) => !occupied.has(slot));
    response.json({ success: true, data: available });
});

app.get("/api/bookings", (request, response) => {
    response.json({ success: true, data: database.listBookings() });
});

app.post("/api/bookings", (request, response) => {
    if (!request.body || typeof request.body !== "object") {
        return response.status(400).json({
            success: false,
            message: "A valid JSON booking is required.",
        });
    }

    const { errors, value } = validateBooking(request.body);
    if (Object.keys(errors).length > 0) {
        return response.status(400).json({
            success: false,
            message: "Please correct the highlighted fields.",
            errors,
        });
    }

    if (database.findBookingBySlot &&
        database.findBookingBySlot(value.serviceId, value.appointmentDate, value.appointmentTime)) {
        return response.status(409).json({
            success: false,
            message: "That time is no longer available. Please choose another.",
        });
    }

    try {
        const booking = database.createBooking(value);
        response.status(201).json({ success: true, data: booking });
    } catch (error) {
        if (String(error.message).includes("UNIQUE")) {
            return response.status(409).json({
                success: false,
                message: "That time is no longer available. Please choose another.",
            });
        }
        throw error;
    }
});

app.delete("/api/bookings/:id", (request, response) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id < 1) {
        return response.status(400).json({
            success: false,
            message: "Invalid booking identifier.",
        });
    }

    const existing = database.findBooking(id);
    if (!existing) {
        return response.status(404).json({
            success: false,
            message: "Booking not found.",
        });
    }

    if (!database.cancelBooking(id)) {
        return response.status(409).json({
            success: false,
            message: "This booking is already cancelled.",
        });
    }
    response.json({ success: true, message: "Booking cancelled." });
});

const frontendDirectory = path.join(__dirname, "..", "frontend");
const sweetAlertDirectory = path.join(
    __dirname,
    "node_modules",
    "sweetalert2",
    "dist"
);
app.use("/vendor/sweetalert2", express.static(sweetAlertDirectory));
app.use(express.static(frontendDirectory));

app.use((error, request, response, next) => {
    if (error instanceof SyntaxError && "body" in error) {
        return response.status(400).json({
            success: false,
            message: "The request contains invalid JSON.",
        });
    }
    console.error(error);
    response.status(500).json({
        success: false,
        message: "An unexpected server error occurred.",
    });
});

if (require.main === module) {
    app.listen(port, () => {
        console.log(`BrightBook is running at http://localhost:${port}`);
    });
}

module.exports = app;
