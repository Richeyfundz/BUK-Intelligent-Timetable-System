
// =====================================================
// BUK-ITMS: AI AND MANUAL TIMETABLE MANAGEMENT
// File: js/ai-timetable.js
// =====================================================

const API_BASE_URL =
  "https://buk-itms-backend.onrender.com/api";

const AI_TIMETABLE_URL =
  `${API_BASE_URL}/ai-timetables`;

let generatedTimetable = [];
let availableCourses = [];
let availableLecturers = [];
let availableVenues = [];
let lecturerAssignments = {};

// =====================================================
// AUTHENTICATION
// =====================================================

function clearSession() {
  localStorage.removeItem("loggedIn");
  localStorage.removeItem("username");
  localStorage.removeItem("token");
  localStorage.removeItem("user");

  window.location.href = "../index.html";
}

function getAuthHeaders() {
  const token = localStorage.getItem("token");

  if (
    !token ||
    localStorage.getItem("loggedIn") !== "true"
  ) {
    clearSession();
    throw new Error("Please log in again.");
  }

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  };
}

async function readAPIResponse(response) {
  if (response.status === 401) {
    clearSession();
    throw new Error(
      "Your session has expired. Please log in again."
    );
  }

  const responseText = await response.text();

  let result;

  try {
    result = responseText
      ? JSON.parse(responseText)
      : {};
  } catch {
    throw new Error(
      "The server returned an unexpected response."
    );
  }

  if (!response.ok || result.success === false) {
    const error = new Error(
      result.message ||
      `Request failed (${response.status}).`
    );

    error.details = result;
    throw error;
  }

  return result;
}

// =====================================================
// PAGE INITIALIZATION
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  if (
    localStorage.getItem("loggedIn") !== "true" ||
    !localStorage.getItem("token")
  ) {
    clearSession();
    return;
  }

  const generatorForm =
    document.getElementById("generatorForm");

  const manualForm =
    document.getElementById(
      "adminManualTimetableForm"
    );

  const saveButton =
    document.getElementById("saveTimetable");

  const clearButton =
    document.getElementById("clearTimetable");

  const csvButton =
    document.getElementById("downloadCsv");

  if (generatorForm) {
    generatorForm.addEventListener(
      "submit",
      generateTimetable
    );
  }

  if (manualForm) {
    manualForm.addEventListener(
      "submit",
      createManualTimetable
    );
  }

  if (saveButton) {
    saveButton.addEventListener(
      "click",
      saveTimetable
    );
  }

  if (clearButton) {
    clearButton.addEventListener(
      "click",
      clearTimetable
    );
  }

  if (csvButton) {
    csvButton.addEventListener(
      "click",
      exportCSV
    );
  }

  const manualDate =
    document.getElementById("manualDate");

  if (manualDate) {
    manualDate.addEventListener("change", () => {
      updateManualDay();
    });
  }

  const courseSelect =
    document.getElementById("manualCourse");

  if (courseSelect) {
    courseSelect.addEventListener(
      "change",
      updateLecturerOptions
    );
  }

  loadStoredTimetable();
  initializeManualTimetable();
});

// =====================================================
// LOAD MANUAL TIMETABLE DROPDOWNS
// =====================================================

async function initializeManualTimetable() {
  const form = document.getElementById(
    "adminManualTimetableForm"
  );

  if (!form) return;

  let user = {};

  try {
    user = JSON.parse(
      localStorage.getItem("user") || "{}"
    );
  } catch {
    user = {};
  }

  if (
    String(user.role || "").toLowerCase() !== "admin"
  ) {
    form.closest(".settings-card")?.classList.add("d-none");
    return;
  }

  try {
    showMessage(
      "Loading courses, lecturers and venues...",
      "info"
    );

    const headers = getAuthHeaders();

    const responses = await Promise.all([
      fetch(`${API_BASE_URL}/courses`, { headers }),
      fetch(`${API_BASE_URL}/lecturers`, { headers }),
      fetch(`${API_BASE_URL}/venues`, { headers })
    ]);

    const results = await Promise.all(
      responses.map(readAPIResponse)
    );

    availableCourses = results[0].data || [];
    availableLecturers = results[1].data || [];
    availableVenues = results[2].data || [];

    if (
      !Array.isArray(availableCourses) ||
      !Array.isArray(availableLecturers) ||
      !Array.isArray(availableVenues)
    ) {
      throw new Error(
        "The server returned invalid dropdown data."
      );
    }

    await loadLecturerAssignments();

    populateCourseOptions();
    populateVenueOptions();

    showMessage(
      "Manual timetable form is ready.",
      "success"
    );

  } catch (error) {
    console.error(
      "Manual timetable initialization:",
      error
    );

    showMessage(
      error.message ||
      "Could not load manual timetable information.",
      "danger"
    );
  }
}

// =====================================================
// LOAD LECTURER COURSE ASSIGNMENTS
// =====================================================

async function loadLecturerAssignments() {
  lecturerAssignments = {};

  const headers = getAuthHeaders();

  const requests = availableLecturers.map(
    async (lecturer) => {
      const response = await fetch(
        `${API_BASE_URL}/lecturers/${lecturer.id}/courses`,
        { headers }
      );

      const result = await readAPIResponse(response);

      lecturerAssignments[lecturer.id] =
        Array.isArray(result.data)
          ? result.data.map(Number)
          : [];
    }
  );

  await Promise.all(requests);
}

// =====================================================
// POPULATE COURSE DROPDOWN
// =====================================================

function populateCourseOptions() {
  const select =
    document.getElementById("manualCourse");

  if (!select) return;

  select.innerHTML =
    '<option value="">Select course</option>';

  availableCourses.forEach((course) => {
    const option = document.createElement("option");

    option.value = course.id;

    option.textContent =
      `${course.course_code} - ${course.course_title}` +
      ` (${course.level} Level)`;

    select.appendChild(option);
  });
}

// =====================================================
// POPULATE VENUE DROPDOWN
// =====================================================

function populateVenueOptions() {
  const select =
    document.getElementById("manualVenue");

  if (!select) return;

  select.innerHTML =
    '<option value="">Select venue</option>';

  availableVenues
    .filter((venue) =>
      !venue.status ||
      String(venue.status).toLowerCase() === "available"
    )
    .forEach((venue) => {
      const option = document.createElement("option");

      option.value = venue.id;

      option.textContent =
        `${venue.venue_name} (${venue.venue_code})` +
        ` - Capacity: ${venue.capacity}`;

      select.appendChild(option);
    });
}

// =====================================================
// UPDATE LECTURER DROPDOWN BY COURSE
// =====================================================

function updateLecturerOptions() {
  const courseSelect =
    document.getElementById("manualCourse");

  const lecturerSelect =
    document.getElementById("manualLecturer");

  if (!courseSelect || !lecturerSelect) return;

  const courseId = Number(courseSelect.value);

  lecturerSelect.innerHTML =
    '<option value="">Select lecturer</option>';

  if (!courseId) return;

  const assignedLecturers =
    availableLecturers.filter((lecturer) => {
      const assigned =
        lecturerAssignments[lecturer.id] || [];

      return assigned.includes(courseId);
    });

  assignedLecturers.forEach((lecturer) => {
    const option = document.createElement("option");

    option.value = lecturer.id;

    option.textContent =
      `${lecturer.first_name} ${lecturer.last_name}`;

    lecturerSelect.appendChild(option);
  });

  if (!assignedLecturers.length) {
    lecturerSelect.innerHTML =
      '<option value="">No lecturer assigned to this course</option>';
  }
}

// =====================================================
// AUTOMATICALLY SELECT DAY FROM DATE
// =====================================================

function updateManualDay() {
  const dateInput =
    document.getElementById("manualDate");

  const daySelect =
    document.getElementById("manualDay");

  if (!dateInput || !daySelect || !dateInput.value) {
    return;
  }

  const date = new Date(
    `${dateInput.value}T12:00:00`
  );

  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ];

  daySelect.value = days[date.getDay()];
}

// =====================================================
// CREATE MANUAL TIMETABLE
// =====================================================

async function createManualTimetable(event) {
  event.preventDefault();

  const form = event.currentTarget;

  const saveButton =
    document.getElementById("manualSaveBtn");

  const courseId =
    document.getElementById("manualCourse").value;

  const lecturerId =
    document.getElementById("manualLecturer").value;

  const venueId =
    document.getElementById("manualVenue").value;

  const lectureDate =
    document.getElementById("manualDate").value;

  const day =
    document.getElementById("manualDay").value;

  const startTime =
    document.getElementById("manualStart").value;

  const endTime =
    document.getElementById("manualEnd").value;

  const academicYear =
    document.getElementById("manualYear").value.trim();

  const session =
    document.getElementById("manualSession").value;

  if (
    !courseId ||
    !lecturerId ||
    !venueId ||
    !lectureDate ||
    !day ||
    !startTime ||
    !endTime ||
    !academicYear
  ) {
    showMessage(
      "Complete all manual timetable fields.",
      "warning"
    );
    return;
  }

  if (startTime >= endTime) {
    showMessage(
      "The end time must be later than the start time.",
      "warning"
    );
    return;
  }

  if (day === "Saturday" || day === "Sunday") {
    showMessage(
      "Lectures can only be scheduled Monday to Friday.",
      "warning"
    );
    return;
  }

  if (
    day === "Friday" &&
    startTime < "14:30" &&
    endTime > "13:00"
  ) {
    showMessage(
      "Friday lectures must respect the Jumu'ah prayer break.",
      "warning"
    );
    return;
  }

  if (
    ["Monday", "Tuesday", "Wednesday", "Thursday"]
      .includes(day) &&
    startTime < "14:00" &&
    endTime > "13:00"
  ) {
    showMessage(
      "Lectures must respect the 1 PM to 2 PM prayer break.",
      "warning"
    );
    return;
  }

  const selectedLecturer =
    Number(lecturerId);

  const selectedCourse =
    Number(courseId);

  const assigned =
    lecturerAssignments[selectedLecturer] || [];

  if (!assigned.includes(selectedCourse)) {
    showMessage(
      "The selected lecturer is not assigned to this course.",
      "danger"
    );
    return;
  }

  saveButton.disabled = true;

  saveButton.innerHTML =
    '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

  try {
    const response = await fetch(
      `${API_BASE_URL}/timetables`,
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          course_id: Number(courseId),
          lecturer_id: Number(lecturerId),
          venue_id: Number(venueId),
          day,
          lecture_date: lectureDate,
          start_time: startTime,
          end_time: endTime,
          academic_year: academicYear,
          session
        })
      }
    );

    const result = await readAPIResponse(response);

    showMessage(
      result.message ||
      "Manual timetable created successfully.",
      "success"
    );

    form.reset();

    document.getElementById("manualYear").value =
      document.getElementById("academicYear")?.value ||
      "2026/2027";

    document.getElementById("manualLecturer").innerHTML =
      '<option value="">Select lecturer</option>';

    await loadSavedTimetable();

  } catch (error) {
    console.error(
      "Manual timetable error:",
      error
    );

    showMessage(
      error.message ||
      "Failed to create manual timetable.",
      "danger"
    );
    } finally {
    generateButton.disabled = false;

    generateButton.innerHTML =
      '<i class="bi bi-magic"></i> Generate Timetable';
  }
} // This closes generateTimetable()

// =====================================================
// SAVE AI-GENERATED TIMETABLE

// =====================================================
// GENERATE AI TIMETABLE
// =====================================================


async function generateTimetable(event) {
  event.preventDefault();

  const semester =
    document.getElementById("semester").value;

  const academicYear =
    document.getElementById("academicYear").value.trim();

  const startDate =
    document.getElementById("startDate").value;

  const endDate =
    document.getElementById("endDate").value;

  if (
    !semester ||
    !academicYear ||
    !startDate ||
    !endDate
  ) {
    showMessage(
      "Please complete all timetable settings.",
      "warning"
    );
    return;
  }

  if (startDate > endDate) {
    showMessage(
      "The semester end date cannot be earlier than the start date.",
      "warning"
    );
    return;
  }

  const generateButton =
    document.getElementById("generateBtn");

  const saveButton =
    document.getElementById("saveTimetable");

  generateButton.disabled = true;

  generateButton.innerHTML =
    '<span class="spinner-border spinner-border-sm me-2"></span>Generating...';

  if (saveButton) {
    saveButton.hidden = true;
  }

  clearSummary();

  showMessage(
    "Generating timetable. Please wait...",
    "info"
  );

  try {
    const response = await fetch(
      `${AI_TIMETABLE_URL}/generate`,
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          semester,
          academic_year: academicYear,
          start_date: startDate,
          end_date: endDate
        })
      }
    );

    const result = await readAPIResponse(response);

    let timetable = null;

    if (Array.isArray(result.data)) {
      timetable = result.data;
    } else if (Array.isArray(result.timetable)) {
      timetable = result.timetable;
    } else if (
      Array.isArray(result.generatedTimetable)
    ) {
      timetable = result.generatedTimetable;
    } else if (
      Array.isArray(result.generated_timetable)
    ) {
      timetable = result.generated_timetable;
    } else if (
      result.data &&
      Array.isArray(result.data.timetable)
    ) {
      timetable = result.data.timetable;
    }

    if (!Array.isArray(timetable)) {
      throw new Error(
        "The backend did not return a timetable array."
      );
    }

    if (!timetable.length) {
      generatedTimetable = [];

      localStorage.removeItem("generatedTimetable");

      displayTimetable([]);
      clearSummary();

      showMessage(
        "No timetable entries were generated. Check courses, assignments, venues and dates.",
        "warning"
      );

      return;
    }

    generatedTimetable = timetable.map((item) => ({
      ...item,
      academic_year:
        item.academic_year || academicYear,
      semester:
        item.semester || semester
    }));

    localStorage.setItem(
      "generatedTimetable",
      JSON.stringify(generatedTimetable)
    );

    displayTimetable(generatedTimetable);

    showSummary(generatedTimetable);

    if (saveButton) {
      saveButton.hidden = false;
    }

    showMessage(
      `Timetable generated successfully: ${generatedTimetable.length} session(s). Review before saving.`,
      "success"
    );

  } catch (error) {
    console.error("Generate Timetable Error:", error);

    const missingCourses = error.details?.courses;

    if (
      Array.isArray(missingCourses) &&
      missingCourses.length > 0
    ) {
      const courseList = missingCourses.map((course, index) =>
        `${index + 1}. ${course.course_code} - ${course.course_title} (Level ${course.level})`
      ).join("\n");

      showMessage(
        `TIMETABLE GENERATION STOPPED\n\n${missingCourses.length} course(s) have no assigned lecturer:\n\n${courseList}\n\nGo to Course Lecturer Assignment and assign a lecturer to each course listed above. Your existing assignments are preserved.`,
        "danger"
      );

    } else {
      showMessage(
        error.message || "Failed to generate timetable.",
        "danger"
      );
    }

  } finally {
    generateButton.disabled = false;

    generateButton.innerHTML =
      '<i class="bi bi-magic"></i> Generate Timetable';
  }
}
// =====================================================
// SAVE AI-GENERATED TIMETABLE
// =====================================================

async function saveTimetable() {
  if (!generatedTimetable.length) {
    showMessage(
      "Generate a timetable before saving.",
      "warning"
    );
    return;
  }

  const saveButton =
    document.getElementById("saveTimetable");

  saveButton.disabled = true;

  saveButton.innerHTML =
    '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

  try {
    const response = await fetch(
      `${AI_TIMETABLE_URL}/save`,
      {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          timetable: generatedTimetable
        })
      }
    );

    const result = await readAPIResponse(response);

    generatedTimetable = [];

    localStorage.removeItem("generatedTimetable");

    saveButton.hidden = true;

    await loadSavedTimetable();

    showMessage(
      result.message ||
      "AI-generated timetable saved successfully.",
      "success"
    );

  } catch (error) {
    console.error("Save Timetable Error:", error);

    showMessage(
      error.message ||
      "Failed to save timetable.",
      "danger"
    );

  } finally {
    saveButton.disabled = false;

    saveButton.innerHTML =
      '<i class="bi bi-save"></i> Save Timetable';
  }
}

// =====================================================
// LOAD SAVED TIMETABLES
// =====================================================

async function loadSavedTimetable() {
  try {
    const response = await fetch(
      `${API_BASE_URL}/timetables`,
      {
        method: "GET",
        headers: getAuthHeaders()
      }
    );

    const result = await readAPIResponse(response);

    const timetable =
      Array.isArray(result.data)
        ? result.data
        : [];

    displayTimetable(timetable);
    showSummary(timetable);

  } catch (error) {
    console.error(
      "Load Saved Timetable Error:",
      error
    );
  }
}

// =====================================================
// DISPLAY TIMETABLE
// =====================================================

function displayTimetable(timetable) {
  const tableBody =
    document.getElementById("timetableTable");

  if (!tableBody) return;

  tableBody.innerHTML = "";

  if (
    !Array.isArray(timetable) ||
    !timetable.length
  ) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6"
            class="text-center text-secondary py-4">
          No timetable entries to display.
        </td>
      </tr>
    `;

    return;
  }

  const sorted = [...timetable].sort((a, b) => {
    const dateA = normalizeDate(a.lecture_date);
    const dateB = normalizeDate(b.lecture_date);

    if (dateA !== dateB) {
      return dateA.localeCompare(dateB);
    }

    return normalizeTime(a.start_time).localeCompare(
      normalizeTime(b.start_time)
    );
  });

  const rows = new Map();

  sorted.forEach((course) => {
    const date =
      normalizeDate(course.lecture_date);

    const start =
      normalizeTime(course.start_time);

    const end =
      normalizeTime(course.end_time);

    const key = `${date}|${start}|${end}`;

    if (!rows.has(key)) {
      rows.set(key, {
        date,
        day: course.day || getDayFromDate(date),
        start,
        end,
        courses: []
      });
    }

    rows.get(key).courses.push(course);
  });

  const scheduleRows =
    Array.from(rows.values());

  const dates = new Set(
    scheduleRows.map((row) => row.date)
  );

  dates.forEach((date) => {
    const day = getDayFromDate(date);

    if (day === "Friday") {
      scheduleRows.push({
        date,
        day,
        start: "13:00",
        end: "14:30",
        prayerBreak: "Friday Jumu'ah Prayer Break",
        courses: []
      });
    } else if (
      [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday"
      ].includes(day)
    ) {
      scheduleRows.push({
        date,
        day,
        start: "13:00",
        end: "14:00",
        prayerBreak: "Prayer Break",
        courses: []
      });
    }
  });

  scheduleRows.sort((a, b) => {
    const dateCompare =
      a.date.localeCompare(b.date);

    if (dateCompare !== 0) {
      return dateCompare;
    }

    return a.start.localeCompare(b.start);
  });

  scheduleRows.forEach((row) => {
    const tr = document.createElement("tr");

    if (row.prayerBreak) {
      tr.className = "prayer-row";

      const cell = document.createElement("td");

      cell.colSpan = 6;

      cell.textContent =
        `${row.day} — ${formatDate(row.date)} | ` +
        `${formatTime(row.start)}–${formatTime(row.end)} | ` +
        row.prayerBreak;

      tr.appendChild(cell);
      tableBody.appendChild(tr);

      return;
    }

    const timeCell =
      document.createElement("td");

    timeCell.innerHTML = `
      <strong>${escapeHTML(row.day)}</strong>
      <small class="d-block text-secondary">
        ${escapeHTML(formatDate(row.date))}
      </small>
      <small class="d-block">
        ${escapeHTML(formatTime(row.start))}–
        ${escapeHTML(formatTime(row.end))}
      </small>
    `;

    tr.appendChild(timeCell);

    const columns = [
      "100",
      "200",
      "300",
      "400",
      "other"
    ];

    columns.forEach((column) => {
      const td = document.createElement("td");

      const courses = row.courses.filter(
        (course) => {
          const level = String(course.level ?? "")
            .replace(/\s*level/i, "")
            .trim();

          if (column === "other") {
            return ![
              "100",
              "200",
              "300",
              "400"
            ].includes(level);
          }

          return level === column;
        }
      );

      if (!courses.length) {
        td.innerHTML =
          '<span class="text-muted">—</span>';
      } else {
        courses.forEach((course) => {
          const card =
            document.createElement("div");

          card.className =
            "course-card mb-2";

          card.innerHTML = `
            <strong>
              ${escapeHTML(course.course_code || "Course")}
            </strong>

            <div>
              ${escapeHTML(
                course.course_title ||
                course.title ||
                ""
              )}
            </div>

            <small>
              <i class="bi bi-person"></i>
              ${escapeHTML(
                course.lecturer_name ||
                course.lecturer ||
                "Not provided"
              )}
            </small>

            <small>
              <i class="bi bi-geo-alt"></i>
              ${escapeHTML(
                course.venue_name ||
                course.venue_code ||
                course.venue ||
                "Not provided"
              )}
            </small>
          `;

          td.appendChild(card);
        });
      }

      tr.appendChild(td);
    });

    tableBody.appendChild(tr);
  });
}

// =====================================================
// TIMETABLE SUMMARY
// =====================================================

function showSummary(timetable) {
  const container =
    document.getElementById("timetableSummary");

  if (!container) return;

  if (!Array.isArray(timetable) || !timetable.length) {
    container.innerHTML = "";
    return;
  }

  const courses = new Set(
    timetable.map(
      (item) =>
        item.course_id ??
        item.course_code
    )
  );

  const levels = new Set(
    timetable.map(
      (item) => String(item.level ?? "Other")
    )
  );

  const venues = new Set(
    timetable.map(
      (item) =>
        item.venue_id ??
        item.venue_code ??
        item.venue_name
    )
  );

  const stats = [
    {
      title: "Scheduled Sessions",
      value: timetable.length,
      icon: "bi-calendar-check"
    },
    {
      title: "Courses Scheduled",
      value: courses.size,
      icon: "bi-book"
    },
    {
      title: "Levels Covered",
      value: levels.size,
      icon: "bi-mortarboard"
    },
    {
      title: "Venues Used",
      value: venues.size,
      icon: "bi-building"
    }
  ];

  container.innerHTML = stats.map((stat) => `
    <div class="col-6 col-lg-3">
      <div class="settings-card p-3 h-100">
        <div class="text-secondary small">
          <i class="bi ${stat.icon} me-1"></i>
          ${stat.title}
        </div>
        <div class="fs-3 fw-bold">
          ${stat.value}
        </div>
      </div>
    </div>
  `).join("");
}

function clearSummary() {
  const container =
    document.getElementById("timetableSummary");

  if (container) {
    container.innerHTML = "";
  }
}

// =====================================================
// CLEAR TIMETABLE PREVIEW ONLY
// =====================================================

function clearTimetable() {
  if (!confirm(
    "Clear the current timetable preview?"
  )) {
    return;
  }

  generatedTimetable = [];

  localStorage.removeItem("generatedTimetable");

  displayTimetable([]);
  clearSummary();

  const saveButton =
    document.getElementById("saveTimetable");

  if (saveButton) {
    saveButton.hidden = true;
  }

  showMessage(
    "Timetable preview cleared. Saved database records were not deleted.",
    "info"
  );
}

// =====================================================
// RESTORE PREVIOUS PREVIEW
// =====================================================

function loadStoredTimetable() {
  try {
    const saved =
      localStorage.getItem("generatedTimetable");

    if (!saved) return;

    const parsed = JSON.parse(saved);

    if (
      !Array.isArray(parsed) ||
      !parsed.length
    ) {
      localStorage.removeItem("generatedTimetable");
      return;
    }

    generatedTimetable = parsed;

    displayTimetable(generatedTimetable);
    showSummary(generatedTimetable);

    const saveButton =
      document.getElementById("saveTimetable");

    if (saveButton) {
      saveButton.hidden = false;
    }

    showMessage(
      "A previous timetable preview was restored.",
      "info"
    );

  } catch (error) {
    console.error(
      "Restore Timetable Error:",
      error
    );

    localStorage.removeItem("generatedTimetable");
  }
}

// =====================================================
// EXPORT CSV
// =====================================================

function exportCSV() {
  if (!generatedTimetable.length) {
    showMessage(
      "Generate a timetable before exporting.",
      "warning"
    );
    return;
  }

  const headers = [
    "Academic Year",
    "Semester",
    "Course Code",
    "Course Title",
    "Level",
    "Lecturer",
    "Venue",
    "Day",
    "Date",
    "Start Time",
    "End Time"
  ];

  const rows = generatedTimetable.map(
    (item) => [
      item.academic_year || "",
      item.semester || "",
      item.course_code || "",
      item.course_title || item.title || "",
      item.level || "",
      item.lecturer_name || item.lecturer || "",
      item.venue_name ||
        item.venue_code ||
        item.venue ||
        "",
      item.day || "",
      normalizeDate(item.lecture_date),
      normalizeTime(item.start_time),
      normalizeTime(item.end_time)
    ]
  );

  const csv = [headers, ...rows]
    .map((row) =>
      row.map((value) => {
        const text = String(value ?? "");

        return `"${text.replace(/"/g, '""')}"`;
      }).join(",")
    )
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF" + csv],
    {
      type: "text/csv;charset=utf-8;"
    }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = "BUK-ITMS-AI-Timetable.csv";

  document.body.appendChild(link);

  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showMessage(
    "CSV export prepared successfully.",
    "success"
  );
}

// =====================================================
// MESSAGE DISPLAY
// =====================================================

function showMessage(message, type = "info") {
  const box =
    document.getElementById("statusMessage");

  if (!box) return;

  box.className =
    `alert alert-${type} status-message`;

  box.textContent = message;

  box.classList.remove("d-none");
}

// =====================================================
// DATE AND TIME HELPERS
// =====================================================

function normalizeDate(value) {
  if (!value) return "";

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  const text = String(value);

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }

  const parsed = new Date(text);

  if (Number.isNaN(parsed.getTime())) {
    return text;
  }

  return [
    parsed.getFullYear(),
    String(parsed.getMonth() + 1).padStart(2, "0"),
    String(parsed.getDate()).padStart(2, "0")
  ].join("-");
}

function normalizeTime(value) {
  if (!value) return "";

  const match =
    String(value).match(/^(\d{1,2}):(\d{2})/);

  if (match) {
    return (
      `${match[1].padStart(2, "0")}:${match[2]}`
    );
  }

  return String(value);
}

function formatDate(value) {
  const dateText = normalizeDate(value);

  if (!dateText) return "Date unavailable";

  const parts = dateText.split("-");

  if (parts.length !== 3) return dateText;

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatTime(value) {
  const normalized = normalizeTime(value);

  if (!normalized) return "Time unavailable";

  const parts = normalized.split(":");

  const hour = Number(parts[0]);
  const minute = parts[1] || "00";

  if (Number.isNaN(hour)) return normalized;

  const period = hour >= 12 ? "PM" : "AM";

  const displayHour = hour % 12 || 12;

  return `${displayHour}:${minute} ${period}`;
}

function getDayFromDate(value) {
  const dateText = normalizeDate(value);

  const parts = dateText.split("-");

  if (parts.length !== 3) return "";

  const date = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2])
  );

  return [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ][date.getDay()];
}

// =====================================================
// HTML ESCAPING
// =====================================================

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) => {
      const replacements = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };

      return replacements[character];
    }
  );
}
