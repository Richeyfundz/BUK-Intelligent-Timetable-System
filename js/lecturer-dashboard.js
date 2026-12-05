
const API_BASE = "https://buk-itms-backend.onrender.com/api";

const token = localStorage.getItem("token");
let assignedCourses = [];

document.addEventListener("DOMContentLoaded", () => {
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  if (
    localStorage.getItem("loggedIn") !== "true" ||
    !token ||
    user.role !== "Lecturer"
  ) {
    clearSession();
    window.location.href = "../index.html";
    return;
  }

  document.getElementById("logoutBtn")
    .addEventListener("click", logout);

  document.getElementById("timetableForm")
    .addEventListener("submit", saveTimetable);

  document.getElementById("lecture_date")
    .addEventListener("change", updateDay);

  loadDashboard();
});

// AUTHENTICATION

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("loggedIn");
  localStorage.removeItem("username");
}

function logout() {
  clearSession();
  window.location.href = "../index.html";
}

// API REQUEST

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });

  const result = await response.json().catch(() => ({}));

  if (response.status === 401) {
    clearSession();
    window.location.href = "../index.html";
    throw new Error("Your session has expired. Please log in again.");
  }

  if (!response.ok || result.success === false) {
    throw new Error(
      result.message || `Request failed (${response.status})`
    );
  }

  return result;
}

// LOAD DASHBOARD

async function loadDashboard() {
  try {
    await Promise.all([
      loadProfileAndCourses(),
      loadVenues(),
      loadTimetable()
    ]);
  } catch (error) {
    showMessage(error.message, "danger");
  }
}

// LOAD PROFILE AND ASSIGNED COURSES

async function loadProfileAndCourses() {
  const result = await apiRequest("/lecturers/me");

  const lecturer = result.lecturer;
  assignedCourses = result.courses || [];

  document.getElementById("lecturerProfile").innerHTML = `
    <p><strong>Name:</strong>
      ${escapeHTML(lecturer.first_name)} ${escapeHTML(lecturer.last_name)}
    </p>
    <p><strong>Staff ID:</strong>
      ${escapeHTML(lecturer.staff_id)}
    </p>
    <p><strong>Email:</strong>
      ${escapeHTML(lecturer.email)}
    </p>
    <p><strong>Department:</strong>
      ${escapeHTML(lecturer.department_name || "Not specified")}
    </p>
  `;

  const courseBody = document.getElementById("coursesBody");
  const courseSelect = document.getElementById("course_id");

  courseBody.innerHTML = "";
  courseSelect.innerHTML =
    '<option value="">Select assigned course</option>';

  if (!assignedCourses.length) {
    courseBody.innerHTML = `
      <tr><td colspan="4">No courses assigned to your profile.</td></tr>
    `;
    return;
  }

  assignedCourses.forEach(course => {
    const row = document.createElement("tr");

    row.innerHTML = `
      <td>${escapeHTML(course.course_code)}</td>
      <td>${escapeHTML(course.course_title)}</td>
      <td>${escapeHTML(course.level)}</td>
      <td>${escapeHTML(course.semester)}</td>
    `;

    courseBody.appendChild(row);

    const option = document.createElement("option");
    option.value = course.id;
    option.textContent =
      `${course.course_code} - ${course.course_title}`;

    courseSelect.appendChild(option);
  });
}

// LOAD VENUES

async function loadVenues() {
  const result = await apiRequest("/venues");
  const venues = result.data || [];

  const select = document.getElementById("venue_id");

  select.innerHTML = '<option value="">Select venue</option>';

  venues.forEach(venue => {
    const option = document.createElement("option");
    option.value = venue.id;
    option.textContent =
      `${venue.venue_name} (${venue.venue_code})`;

    select.appendChild(option);
  });
}

// AUTOMATICALLY SELECT DAY FROM DATE

function updateDay() {
  const value = document.getElementById("lecture_date").value;

  if (!value) return;

  const date = new Date(`${value}T12:00:00`);

  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ];

  const day = days[date.getDay()];
  const daySelect = document.getElementById("day");

  daySelect.value = day;

  if (day === "Saturday" || day === "Sunday") {
    showMessage(
      "Lectures can only be scheduled from Monday to Friday.",
      "warning"
    );
  }
}

// SAVE MANUAL TIMETABLE

async function saveTimetable(event) {
  event.preventDefault();

  const button = document.getElementById("saveTimetableBtn");

  const data = {
    course_id: document.getElementById("course_id").value,
    venue_id: document.getElementById("venue_id").value,
    lecture_date: document.getElementById("lecture_date").value,
    day: document.getElementById("day").value,
    start_time: document.getElementById("start_time").value,
    end_time: document.getElementById("end_time").value,
    academic_year: document.getElementById("academic_year").value.trim(),
    session: document.getElementById("session").value
  };

  if (data.start_time >= data.end_time) {
    showMessage("End time must be later than start time.", "danger");
    return;
  }

  if (!data.course_id || !data.venue_id || !data.lecture_date ||
      !data.day || !data.start_time || !data.end_time ||
      !data.academic_year) {
    showMessage("Please complete all required fields.", "danger");
    return;
  }

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const result = await apiRequest("/timetables", {
      method: "POST",
      body: JSON.stringify(data)
    });

    showMessage(
      result.message || "Timetable created successfully.",
      "success"
    );

    document.getElementById("timetableForm").reset();

    await loadTimetable();
  } catch (error) {
    showMessage(error.message, "danger");
  } finally {
    button.disabled = false;
    button.textContent = "Save Timetable";
  }
}

// LOAD PERSONAL TIMETABLE

async function loadTimetable() {
  const body = document.getElementById("timetableBody");

  try {
    const result = await apiRequest("/timetables");
    const rows = result.data || [];

    body.innerHTML = "";

    if (!rows.length) {
      body.innerHTML = `
        <tr><td colspan="6" class="text-center">
          No timetable records found.
        </td></tr>
      `;
      return;
    }

    rows.forEach(item => {
      const row = document.createElement("tr");

      row.innerHTML = `
        <td>${formatDate(item.lecture_date)}</td>
        <td>${escapeHTML(item.day)}</td>
        <td>${formatTime(item.start_time)} - ${formatTime(item.end_time)}</td>
        <td>${escapeHTML(item.course_code)} - ${escapeHTML(item.course_title)}</td>
        <td>${escapeHTML(item.venue_name || item.venue_code || "")}</td>
        <td>${escapeHTML(item.level)}</td>
      `;

      body.appendChild(row);
    });
  } catch (error) {
    body.innerHTML = `
      <tr><td colspan="6" class="text-danger">
        ${escapeHTML(error.message)}
      </td></tr>
    `;
  }
}

// MESSAGE DISPLAY

function showMessage(message, type = "success") {
  const box = document.getElementById("messageBox");

  box.innerHTML = "";

  const alert = document.createElement("div");
  alert.className = `alert alert-${type}`;
  alert.textContent = message;

  box.appendChild(alert);
}

// FORMATTING

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  return date.toLocaleDateString("en-GB");
}

function formatTime(value) {
  if (!value) return "";

  return String(value).slice(0, 5);
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]
  );
}
