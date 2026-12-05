
const API_BASE =
  "https://buk-itms-backend.onrender.com/api";

// CHECK LOGIN
const token = localStorage.getItem("token");
const user = JSON.parse(localStorage.getItem("user") || "null");

if (
  !token ||
  !user ||
  user.role !== "Lecturer"
) {
  window.location.href = "../index.html";
}

// DATE
const currentDate = document.getElementById("currentDate");

if (currentDate) {
  currentDate.textContent =
    new Date().toLocaleDateString("en-GB", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
}

// API REQUEST
async function apiRequest(endpoint) {
  const response = await fetch(API_BASE + endpoint, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Unable to load information."
    );
  }

  return data;
}

// DISPLAY MESSAGE
function showMessage(message, type = "danger") {
  const container = document.getElementById("pageMessage");

  if (container) {
    container.innerHTML = `
      <div class="alert alert-${type}" role="alert">
        ${message}
      </div>
    `;
  }
}

// SAFE TEXT
function safeText(value) {
  return String(value ?? "-").replace(/[&<>"']/g, character => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[character];
  });
}

// LOAD LECTURER PROFILE AND COURSES
async function loadLecturerProfile() {
  try {
    const data = await apiRequest("/lecturers/me");

    if (!data.success || !data.lecturer) {
      throw new Error("Lecturer profile was not returned.");
    }

    const lecturer = data.lecturer;
    const courses = data.courses || [];

    document.getElementById("lecturerName").textContent =
      `${lecturer.first_name} ${lecturer.last_name}`;

    document.getElementById("staffId").textContent =
      lecturer.staff_id || "-";

    document.getElementById("lecturerEmail").textContent =
      lecturer.email || "-";

    document.getElementById("departmentName").textContent =
      lecturer.department_name || "-";

    document.getElementById("courseCount").textContent =
      courses.length;

    const coursesTable =
      document.getElementById("coursesTable");

    if (!courses.length) {
      coursesTable.innerHTML = `
        <tr>
          <td colspan="4" class="text-center">
            No courses have been assigned to you yet.
          </td>
        </tr>
      `;
    } else {
      coursesTable.innerHTML = courses.map(course => `
        <tr>
          <td>${safeText(course.course_code)}</td>
          <td>${safeText(course.course_title)}</td>
          <td>${safeText(course.level)}</td>
          <td>${safeText(course.semester)}</td>
        </tr>
      `).join("");
    }

  } catch (error) {
    showMessage(error.message);
  }
}

// LOAD PERSONAL TEACHING TIMETABLE
async function loadMyTimetable() {
  try {
    const data = await apiRequest("/timetables");

    const timetable = data.data || [];
    const table = document.getElementById("timetableTable");

    document.getElementById("timetableCount").textContent =
      timetable.length;

    if (!timetable.length) {
      table.innerHTML = `
        <tr>
          <td colspan="7" class="text-center">
            No teaching timetable has been assigned to you yet.
          </td>
        </tr>
      `;
      return;
    }

    table.innerHTML = timetable.map(item => `
      <tr>
        <td>
          ${safeText(item.course_code)}
          <br>
          <small>${safeText(item.course_title)}</small>
        </td>

        <td>${safeText(item.day)}</td>
        <td>${safeText(item.lecture_date)}</td>
        <td>
          ${safeText(item.start_time)}
          -
          ${safeText(item.end_time)}
        </td>
        <td>
          ${safeText(item.venue_name)}
          (${safeText(item.venue_code)})
        </td>
        <td>${safeText(item.level)}</td>
        <td>${safeText(item.semester)}</td>
      </tr>
    `).join("");

  } catch (error) {
    document.getElementById("timetableTable").innerHTML = `
      <tr>
        <td colspan="7" class="text-center text-danger">
          ${safeText(error.message)}
        </td>
      </tr>
    `;
  }
}

// LOGOUT
const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", function () {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("username");
  });
}

// LOAD DASHBOARD
loadLecturerProfile();
loadMyTimetable();
