"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const dataDirectory = path.join(__dirname, "data");
fs.mkdirSync(dataDirectory, { recursive: true });

const databasePath = process.env.DB_PATH || path.join(dataDirectory, "appointments.db");
const db = new DatabaseSync(databasePath);

db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        service_id INTEGER NOT NULL,
        appointment_date TEXT NOT NULL,
        appointment_time TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'confirmed',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (service_id) REFERENCES services(id),
        UNIQUE(service_id, appointment_date, appointment_time)
    );
`);

const serviceCount = db.prepare("SELECT COUNT(*) AS count FROM services").get();
if (serviceCount.count === 0) {
    const insertService = db.prepare(`
        INSERT INTO services (name, description, duration_minutes, price)
        VALUES (?, ?, ?, ?)
    `);

    insertService.run(
        "Consultation",
        "Discuss your goals with a qualified professional and create a clear next-step plan.",
        30,
        25
    );
    insertService.run(
        "Personal Session",
        "A focused one-to-one session tailored to your individual needs and objectives.",
        60,
        45
    );
    insertService.run(
        "Follow-up Review",
        "Review progress, answer questions, and adjust your plan based on recent results.",
        45,
        35
    );
}

function listServices() {
    return db.prepare(`
        SELECT id, name, description,
               duration_minutes AS durationMinutes,
               price
        FROM services
        ORDER BY id
    `).all();
}

function getService(id) {
    return db.prepare(`
        SELECT id, name, description,
               duration_minutes AS durationMinutes,
               price
        FROM services
        WHERE id = ?
    `).get(id);
}

function listBookings() {
    return db.prepare(`
        SELECT b.id, b.customer_name AS customerName,
               b.customer_email AS customerEmail,
               b.customer_phone AS customerPhone,
               b.service_id AS serviceId,
               b.appointment_date AS appointmentDate,
               b.appointment_time AS appointmentTime,
               b.notes, b.status, b.created_at AS createdAt,
               s.name AS serviceName
        FROM bookings b
        JOIN services s ON s.id = b.service_id
        ORDER BY b.appointment_date, b.appointment_time
    `).all();
}

function createBooking(booking) {
    const result = db.prepare(`
        INSERT INTO bookings (
            customer_name,
            customer_email,
            customer_phone,
            service_id,
            appointment_date,
            appointment_time,
            notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
        booking.customerName,
        booking.customerEmail,
        booking.customerPhone,
        booking.serviceId,
        booking.appointmentDate,
        booking.appointmentTime,
        booking.notes
    );

    return db.prepare(`
        SELECT b.id, b.customer_name AS customerName,
               b.customer_email AS customerEmail,
               b.customer_phone AS customerPhone,
               b.service_id AS serviceId,
               b.appointment_date AS appointmentDate,
               b.appointment_time AS appointmentTime,
               b.notes, b.status,
               s.name AS serviceName
        FROM bookings b
        JOIN services s ON s.id = b.service_id
        WHERE b.id = ?
    `).get(Number(result.lastInsertRowid));
}

function findBooking(id) {
    return db.prepare(`
        SELECT id, service_id AS serviceId,
               appointment_date AS appointmentDate,
               appointment_time AS appointmentTime,
               status
        FROM bookings
        WHERE id = ?
    `).get(id);
}

function cancelBooking(id) {
    const result = db.prepare(`
        UPDATE bookings
        SET status = 'cancelled'
        WHERE id = ? AND status = 'confirmed'
    `).run(id);
    return result.changes > 0;
}

function closeDatabase() {
    db.close();
}

module.exports = {
    listServices,
    getService,
    listBookings,
    createBooking,
    findBooking,
    cancelBooking,
    closeDatabase,
};
