"use strict";

const state = {
    services: [],
};

const API_BASE = window.location.hostname === "localhost" &&
    window.location.port !== "3000"
    ? "http://localhost:3000"
    : "";

function loadSweetAlert() {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = `${API_BASE}/vendor/sweetalert2/sweetalert2.min.css`;
    document.head.append(stylesheet);

    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `${API_BASE}/vendor/sweetalert2/sweetalert2.all.min.js`;
        script.onload = resolve;
        script.onerror = () => reject(new Error("SweetAlert2 could not be loaded."));
        document.head.append(script);
    });
}

const sweetAlertReady = loadSweetAlert();

const elements = {
    navToggle: document.querySelector(".nav-toggle"),
    navLinks: document.querySelector(".nav-links"),
    servicesGrid: document.querySelector("#services-grid"),
    serviceSelect: document.querySelector("#service"),
    dateInput: document.querySelector("#appointment-date"),
    timeSelect: document.querySelector("#appointment-time"),
    form: document.querySelector("#booking-form"),
    formStatus: document.querySelector("#form-status"),
    appointmentsList: document.querySelector("#appointments-list"),
    refreshAppointments: document.querySelector("#refresh-appointments"),
};

async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {}),
        },
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || "The request could not be completed.");
    }
    return data;
}

function escapeHtml(value) {
    const span = document.createElement("span");
    span.textContent = String(value);
    return span.innerHTML;
}

function formatTime(time) {
    const [hours, minutes] = time.split(":").map(Number);
    const date = new Date(2000, 0, 1, hours, minutes);
    return new Intl.DateTimeFormat("en", {
        hour: "numeric",
        minute: "2-digit",
    }).format(date);
}

function toLocalDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function setMinimumDate() {
    const today = new Date();
    elements.dateInput.min = toLocalDateString(today);

    const latest = new Date(today);
    latest.setDate(latest.getDate() + 90);
    elements.dateInput.max = toLocalDateString(latest);
}

function renderServices(services) {
    state.services = services;
    elements.servicesGrid.innerHTML = services.map((service, index) => `
        <article class="service-card">
            <div class="service-icon" aria-hidden="true">${["●", "◆", "■"][index % 3]}</div>
            <h3>${escapeHtml(service.name)}</h3>
            <p>${escapeHtml(service.description)}</p>
            <div class="service-meta">${service.durationMinutes} minutes · $${Number(service.price).toFixed(2)}</div>
        </article>
    `).join("");

    elements.serviceSelect.innerHTML =
        '<option value="">Select a service</option>' +
        services.map((service) =>
            `<option value="${service.id}">${escapeHtml(service.name)} — ${service.durationMinutes} min</option>`
        ).join("");
}

async function loadServices() {
    try {
        const result = await apiRequest("/api/services");
        renderServices(result.data);
    } catch (error) {
        elements.servicesGrid.innerHTML =
            '<p class="empty-state">Services could not be loaded. Please refresh the page.</p>';
    }
}

async function loadAvailability() {
    const date = elements.dateInput.value;
    if (!date) {
        elements.timeSelect.innerHTML = '<option value="">Select a date first</option>';
        elements.timeSelect.disabled = true;
        return;
    }

    elements.timeSelect.disabled = true;
    elements.timeSelect.innerHTML = '<option value="">Loading times...</option>';

    try {
        const serviceId = elements.serviceSelect.value;
        const query = serviceId ? `&serviceId=${encodeURIComponent(serviceId)}` : "";
        const result = await apiRequest(`/api/availability?date=${encodeURIComponent(date)}${query}`);
        elements.timeSelect.innerHTML =
            '<option value="">Select a time</option>' +
            result.data.map((time) => `<option value="${time}">${formatTime(time)}</option>`).join("");
        elements.timeSelect.disabled = result.data.length === 0;
        if (result.data.length === 0) {
            elements.timeSelect.innerHTML = '<option value="">No available times</option>';
        }
    } catch (error) {
        elements.timeSelect.innerHTML = '<option value="">Unable to load times</option>';
    }
}

function clearFieldError(fieldName) {
    const field = elements.form.elements[fieldName];
    const error = document.querySelector(`#${field.id}-error`);
    field.removeAttribute("aria-invalid");
    if (error) error.textContent = "";
}

function setFieldError(fieldName, message) {
    const field = elements.form.elements[fieldName];
    const error = document.querySelector(`#${field.id}-error`);
    field.setAttribute("aria-invalid", "true");
    if (error) error.textContent = message;
}

function validateForm() {
    let valid = true;
    const values = Object.fromEntries(new FormData(elements.form).entries());

    ["customerName", "customerEmail", "customerPhone", "serviceId", "appointmentDate", "appointmentTime"].forEach(clearFieldError);

    if (values.customerName.trim().length < 2) {
        setFieldError("customerName", "Enter at least 2 characters.");
        valid = false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.customerEmail)) {
        setFieldError("customerEmail", "Enter a valid email address.");
        valid = false;
    }
    if (!/^[+()\d\s-]{7,20}$/.test(values.customerPhone)) {
        setFieldError("customerPhone", "Enter a valid phone number.");
        valid = false;
    }
    if (!values.serviceId) {
        setFieldError("serviceId", "Select a service.");
        valid = false;
    }
    if (!values.appointmentDate) {
        setFieldError("appointmentDate", "Select a date.");
        valid = false;
    }
    if (!values.appointmentTime) {
        setFieldError("appointmentTime", "Select a time.");
        valid = false;
    }

    return valid;
}

function setFormStatus(message, type) {
    elements.formStatus.textContent = message;
    elements.formStatus.className = `form-status ${type || ""}`;
}

async function submitBooking(event) {
    event.preventDefault();
    setFormStatus("", "");
    if (!validateForm()) {
        setFormStatus("Please correct the highlighted fields.", "error");
        return;
    }

    const submitButton = elements.form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Saving...";

    try {
        const values = Object.fromEntries(new FormData(elements.form).entries());
        const result = await apiRequest("/api/bookings", {
            method: "POST",
            body: JSON.stringify(values),
        });

        try {
            await sweetAlertReady;
            await window.Swal.fire({
                icon: "success",
                title: "Booking confirmed!",
                text: `${result.data.serviceName} is booked for ${formatTime(result.data.appointmentTime)} on ${result.data.appointmentDate}.`,
                confirmButtonText: "Done",
                confirmButtonColor: "#2f67a8",
            });
        } catch (error) {
            console.error(error);
            setFormStatus(
                "Your appointment is confirmed, but the confirmation dialog could not be displayed.",
                "success"
            );
            await new Promise((resolve) => window.setTimeout(resolve, 1800));
        }

        window.location.reload();
    } catch (error) {
        setFormStatus(error.message, "error");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Confirm appointment";
    }
}

async function loadAppointments() {
    elements.appointmentsList.innerHTML = "<p>Loading appointments...</p>";
    try {
        const result = await apiRequest("/api/bookings");
        const appointments = result.data.filter((appointment) => appointment.status === "confirmed");
        if (appointments.length === 0) {
            elements.appointmentsList.innerHTML =
                '<div class="empty-state">You have no upcoming appointments.</div>';
            return;
        }

        elements.appointmentsList.innerHTML = appointments.map((appointment) => {
            const date = new Date(`${appointment.appointmentDate}T12:00:00`);
            const day = String(date.getDate()).padStart(2, "0");
            const month = new Intl.DateTimeFormat("en", { month: "short" }).format(date);
            return `
                <article class="appointment-card">
                    <div class="appointment-date">
                        <strong>${day}</strong>
                        <span>${month}</span>
                    </div>
                    <div class="appointment-info">
                        <h3>${escapeHtml(appointment.serviceName)}</h3>
                        <p>${formatTime(appointment.appointmentTime)} · ${escapeHtml(appointment.customerName)}</p>
                    </div>
                    <button class="cancel-button" type="button" data-booking-id="${appointment.id}">
                        Cancel
                    </button>
                </article>
            `;
        }).join("");
    } catch (error) {
        elements.appointmentsList.innerHTML =
            '<div class="empty-state">Appointments could not be loaded.</div>';
    }
}

async function cancelAppointment(button) {
    const confirmed = window.confirm("Cancel this appointment?");
    if (!confirmed) return;

    button.disabled = true;
    try {
        await apiRequest(`/api/bookings/${encodeURIComponent(button.dataset.bookingId)}`, {
            method: "DELETE",
        });
        await loadAppointments();
    } catch (error) {
        window.alert(error.message);
        button.disabled = false;
    }
}

elements.navToggle.addEventListener("click", () => {
    const open = elements.navLinks.classList.toggle("open");
    elements.navToggle.setAttribute("aria-expanded", String(open));
});

elements.navLinks.addEventListener("click", (event) => {
    if (event.target.matches("a")) {
        elements.navLinks.classList.remove("open");
        elements.navToggle.setAttribute("aria-expanded", "false");
    }
});

elements.serviceSelect.addEventListener("change", loadAvailability);
elements.dateInput.addEventListener("change", loadAvailability);
elements.form.addEventListener("submit", submitBooking);
elements.refreshAppointments.addEventListener("click", loadAppointments);
elements.appointmentsList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-booking-id]");
    if (button) cancelAppointment(button);
});

document.querySelector("#current-year").textContent = new Date().getFullYear();
setMinimumDate();
loadServices();
loadAppointments();
