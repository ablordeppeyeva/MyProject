# BrightBook Appointment Booking

A responsive appointment-booking web application built with HTML5, CSS3, vanilla JavaScript, Node.js, Express, and Node.js built-in SQLite support.

## Problem statement

Customers often need to contact a business by phone or email to ask for availability and make an appointment. BrightBook provides a fast, accessible online booking flow that shows available dates and times, validates information, saves appointments, and allows cancellations.

## Target users

- Customers who need to schedule a consultation or personal service.
- Service businesses that need a lightweight booking system.
- Administrators or staff who can review the persisted booking data through the API.

## Features

- Responsive desktop, tablet, and mobile interface.
- Service catalogue with duration and price.
- Monday-to-Friday availability for the next 90 days.
- Browser and server-side form validation.
- SQLite persistence.
- Booking cancellation.
- SweetAlert2 success confirmation followed by a page refresh after booking.
- Accessible labels, keyboard focus, semantic HTML, status messages, and skip navigation.
- Basic security headers, JSON size limits, parameterised database queries, and API rate limiting.

## Project structure

```text
frontend/
  index.html
  asset/
    css/booking.css
    js/app.js
backend/
  server.js
  db.js
  test/server.test.js
  data/appointments.db
  package.json
```

## Prerequisites

- Node.js 22.5 or newer
- npm

## Installation

From the project root:

```powershell
cd backend
npm install
npm start
```

Open `http://localhost:3000`.

## Development

```powershell
cd backend
npm run dev
```

The development command restarts the server when server files change.

## Testing

```powershell
cd backend
npm test
```

The test suite uses a temporary SQLite database and checks health, services, availability, creation, validation, conflicts, and cancellation.

## API routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Check that the server is running |
| GET | `/api/services` | Retrieve available services |
| GET | `/api/availability?date=YYYY-MM-DD` | Retrieve available booking times |
| GET | `/api/bookings` | Retrieve saved bookings |
| POST | `/api/bookings` | Create a booking |
| DELETE | `/api/bookings/:id` | Cancel a booking |

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `DB_PATH` | `backend/data/appointments.db` | SQLite database location |

Example:

```powershell
$env:PORT="5000"
$env:DB_PATH="C:\temp\brightbook.db"
npm start
```

## Deployment

1. Use Node.js 22.5 or newer on the host.
2. Copy the project and run `cd backend && npm install --omit=dev`.
3. Set a persistent `DB_PATH` outside a temporary build directory.
4. Set `PORT` to the host platform's assigned port.
5. Run `npm start`.
6. Protect the service with HTTPS and configure authentication for administrative operations when deploying beyond the local prototype.

For static hosting, the Express server can serve both the API and [frontend/index.html](/C:/Users/alber/Desktop/github/MyProject/frontend/index.html).

## Functional and non-functional requirements

- **Functional:** view services, check availability, create bookings, list bookings, cancel bookings, and receive validation feedback.
- **Usability:** responsive layout and clear navigation.
- **Reliability:** SQLite persistence and duplicate-slot prevention.
- **Performance:** lightweight local API and static asset delivery.
- **Security:** input validation, parameterised SQL, JSON limits, security headers, and rate limiting.
- **Accessibility:** semantic structure, labels, keyboard-visible focus, status announcements, and colour contrast.