
 // =============================================
 // BUK-ITMS COURSE MANAGEMENT
 // Departmental and General Courses
 // =============================================

const API_BASE_URL =
  "https://buk-itms-backend.onrender.com/api";

const API_URL = `${API_BASE_URL}/courses`;
const DEPARTMENT_API_URL = `${API_BASE_URL}/departments`;

let departments = [];

// =============================================
// AUTHENTICATION
// =============================================

function getToken() {
  return localStorage.getItem("token");
}

function getRequestOptions(options = {}) {
  const token = getToken();

  return {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  };
}

async function apiRequest(url, options = {}) {
  if (!getToken()) {
    clearSession();
    window.location.href = "../index.html";
    throw new Error("Your session has expired. Please log in again.");
  }

  const response = await fetch(url, getRequestOptions(options));

  if (response.status === 401) {
    clearSession();
    window.location.href = "../index.html";
    throw new Error("Your session has expired. Please log in again.");
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message || `Request failed (${response.status})`
    );
  }

  return result;
}

function clearSession() {
  localStorage.removeItem("loggedIn");
  localStorage.removeItem("username");
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

function getDataArray(result) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.data)) return result.data;
  return [];
}

// =============================================
// PAGE INITIALIZATION
// =============================================

document.addEventListener("DOMContentLoaded", async function () {
  if (
    localStorage.getItem("loggedIn") !== "true" ||
    !getToken()
  ) {
    clearSession();
    window.location.href = "../index.html";
    return;
  }

  const currentDate = document.getElementById("currentDate");

  if (currentDate) {
    currentDate.textContent = new Date().toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  const form = document.getElementById("courseForm");

  if (form) {
    form.addEventListener("submit", handleCourseSubmit);
    form.addEventListener("reset", resetCourseForm);
  }

  const typeSelect = document.getElementById("courseType");

  if (typeSelect) {
    typeSelect.addEventListener("change", toggleCourseType);
  }

  const addGroupButton = document.getElementById("addGeneralGroup");

  if (addGroupButton) {
    addGroupButton.addEventListener("click", addGeneralGroup);
  }

  const searchInput = document.getElementById("searchCourse");

  if (searchInput) {
    searchInput.addEventListener("input", searchCourse);
  }

  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn) {
    logoutBtn.addEventListener("click", logout);
  }

  await loadDepartments();
  toggleCourseType();
  await loadCourses();
});

// =============================================
// LOAD DEPARTMENTS
// =============================================

async function loadDepartments() {
  const departmentSelect = document.getElementById("courseDepartment");

  try {
    const result = await apiRequest(DEPARTMENT_API_URL);

    departments = getDataArray(result);

    if (departmentSelect) {
      departmentSelect.innerHTML =
        '<option value="">Select Department</option>';

      departments.forEach(department => {
        const option = document.createElement("option");

        option.value = department.id;
        option.textContent = department.department_name;

        departmentSelect.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Department loading error:", error);

    if (departmentSelect) {
      departmentSelect.innerHTML =
        '<option value="">Unable to load departments</option>';
    }
  }
}

// =============================================
// COURSE TYPE DISPLAY
// =============================================

function toggleCourseType() {
  const type = document.getElementById("courseType")?.value;

  const departmentalFields =
    document.getElementById("departmentalFields");

  const generalFields =
    document.getElementById("generalCourseFields");

  const departmentSelect =
    document.getElementById("courseDepartment");

  const levelSelect =
    document.getElementById("courseLevel");

  if (!departmentalFields || !generalFields) return;

  if (type === "General") {
    departmentalFields.style.display = "none";
    generalFields.style.display = "block";

    if (departmentSelect) departmentSelect.required = false;
    if (levelSelect) levelSelect.required = false;

    const groupContainer = document.getElementById("generalGroups");

    if (groupContainer && groupContainer.children.length === 0) {
      addGeneralGroup();
    }
  } else {
    departmentalFields.style.display = "block";
    generalFields.style.display = "none";

    if (departmentSelect) departmentSelect.required = true;
    if (levelSelect) levelSelect.required = true;
  }
}

// =============================================
// GENERAL COURSE GROUPS
// =============================================

function addGeneralGroup(selectedDepartment = "", selectedLevel = "") {
  const container = document.getElementById("generalGroups");

  if (!container) return;

  const row = document.createElement("div");
  row.className = "general-group-row";

  const departmentColumn = document.createElement("div");
  departmentColumn.className = "mb-3";

  const departmentLabel = document.createElement("label");
  departmentLabel.className = "form-label";
  departmentLabel.textContent = "Department";

  const departmentSelect = document.createElement("select");
  departmentSelect.className = "form-select general-department";
  departmentSelect.required = true;

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = "Select Department";

  departmentSelect.appendChild(defaultOption);

  departments.forEach(department => {
    const option = document.createElement("option");

    option.value = department.id;
    option.textContent = department.department_name;

    departmentSelect.appendChild(option);
  });

  departmentSelect.value = String(selectedDepartment || "");

  departmentColumn.append(
    departmentLabel,
    departmentSelect
  );

  const levelColumn = document.createElement("div");
  levelColumn.className = "mb-3";

  const levelLabel = document.createElement("label");
  levelLabel.className = "form-label";
  levelLabel.textContent = "Level";

  const levelSelect = document.createElement("select");
  levelSelect.className = "form-select general-level";
  levelSelect.required = true;

  ["100", "200", "300", "400", "500"].forEach(level => {
    const option = document.createElement("option");

    option.value = level;
    option.textContent = level;

    levelSelect.appendChild(option);
  });

  levelSelect.value = String(selectedLevel || "100");

  levelColumn.append(
    levelLabel,
    levelSelect
  );

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "btn btn-outline-danger btn-sm";
  removeButton.innerHTML =
    '<i class="bi bi-trash"></i> Remove Group';

  removeButton.addEventListener("click", function () {
    row.remove();
  });

  row.append(
    departmentColumn,
    levelColumn,
    removeButton
  );

  container.appendChild(row);
}

// =============================================
// READ GENERAL COURSE GROUPS
// =============================================

function getGeneralGroups() {
  const rows = document.querySelectorAll(".general-group-row");
  const groups = [];

  rows.forEach(row => {
    const departmentId =
      row.querySelector(".general-department")?.value;

    const level =
      row.querySelector(".general-level")?.value;

    if (departmentId && level) {
      groups.push({
        department_id: Number(departmentId),
        level: String(level)
      });
    }
  });

  return groups;
}

// =============================================
// HANDLE COURSE SUBMISSION
// =============================================

async function handleCourseSubmit(event) {
  event.preventDefault();

  const form = event.currentTarget;

  const courseCode =
    document.getElementById("courseCode").value.trim();

  const courseTitle =
    document.getElementById("courseTitle").value.trim();

  const courseUnit =
    document.getElementById("courseUnit").value;

  const courseType =
    document.getElementById("courseType").value;

  const semester =
    document.getElementById("courseSemester").value;

  if (!courseCode || !courseTitle || !courseUnit || !semester) {
    alert("Please complete all required course information.");
    return;
  }

  let departmentId = null;
  let level = null;
  let groups = [];

  if (courseType === "General") {
    groups = getGeneralGroups();

    if (groups.length === 0) {
      alert("Add at least one department and level group.");
      return;
    }

    const uniqueGroups = new Set(
      groups.map(group =>
        `${group.department_id}-${group.level}`
      )
    );

    if (uniqueGroups.size !== groups.length) {
      alert("You have selected the same department and level more than once.");
      return;
    }

    // Keep the first group in legacy course fields.
    departmentId = groups[0].department_id;
    level = groups[0].level;
  } else {
    departmentId =
      document.getElementById("courseDepartment").value;

    level =
      document.getElementById("courseLevel").value;

    if (!departmentId || !level) {
      alert("Select a department and level.");
      return;
    }

    groups = [{
      department_id: Number(departmentId),
      level: String(level)
    }];
  }

  const course = {
    department_id: departmentId,
    course_code: courseCode,
    course_title: courseTitle,
    course_unit: Number(courseUnit),
    course_type: courseType,
    level: level,
    semester: semester,
    groups: groups
  };

  const editId = form.dataset.editId;
  const submitButton = form.querySelector('button[type="submit"]');

  if (submitButton) submitButton.disabled = true;

  try {
    const result = await apiRequest(
      editId ? `${API_URL}/${editId}` : API_URL,
      {
        method: editId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(course)
      }
    );

    alert(
      result.message ||
      (editId
        ? "Course updated successfully."
        : "Course saved successfully.")
    );

    form.reset();
    delete form.dataset.editId;

    resetGeneralGroups();
    toggleCourseType();

    if (submitButton) {
      submitButton.innerHTML =
        '<i class="bi bi-save"></i> Save Course';
    }

    await loadCourses();
  } catch (error) {
    console.error("Save course error:", error);
    alert("Unable to save course: " + error.message);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

// =============================================
// RESET GENERAL COURSE GROUPS
// =============================================

function resetGeneralGroups() {
  const container = document.getElementById("generalGroups");

  if (container) container.innerHTML = "";
}

// =============================================
// RESET FORM
// =============================================

function resetCourseForm() {
  const form = document.getElementById("courseForm");

  if (form) {
    delete form.dataset.editId;

    const submitButton =
      form.querySelector('button[type="submit"]');

    if (submitButton) {
      submitButton.innerHTML =
        '<i class="bi bi-save"></i> Save Course';
    }
  }

  resetGeneralGroups();

  setTimeout(toggleCourseType, 0);
}

// =============================================
// LOAD COURSES
// =============================================

async function loadCourses() {
  const table = document.getElementById("courseTable");

  if (!table) return;

  table.innerHTML = `
    <tr>
      <td colspan="7" class="text-center">Loading courses...</td>
    </tr>
  `;

  try {
    const result = await apiRequest(API_URL);
    const courses = getDataArray(result);

    table.innerHTML = "";

    if (courses.length === 0) {
      table.innerHTML = `
        <tr>
          <td colspan="7" class="text-center">No courses found.</td>
        </tr>
      `;
      return;
    }

    courses.forEach(course => {
      const row = document.createElement("tr");

      const groups = Array.isArray(course.groups)
        ? course.groups
        : [];

      let groupNames = "";

      if (groups.length > 0) {
        groupNames = groups.map(group => {
          const departmentName =
            group.department_name || group.department || "";

          return `${departmentName} (${group.level})`;
        }).join(", ");
      } else {
        groupNames = course.department_name || "";
      }

      const values = [
        course.course_code,
        course.course_title,
        course.course_unit,
        course.course_type || "Departmental",
        groupNames,
        course.level
      ];

      values.forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value ?? "";
        row.appendChild(cell);
      });

      const actions = document.createElement("td");

      const editButton = document.createElement("button");
      editButton.className = "btn btn-warning btn-sm me-1";
      editButton.title = "Edit Course";
      editButton.innerHTML =
        '<i class="bi bi-pencil-square"></i>';

      editButton.addEventListener("click", () => {
        editCourse(course.id);
      });

      const deleteButton = document.createElement("button");
      deleteButton.className = "btn btn-danger btn-sm";
      deleteButton.title = "Delete Course";
      deleteButton.innerHTML =
        '<i class="bi bi-trash"></i>';

      deleteButton.addEventListener("click", () => {
        deleteCourse(course.id);
      });

      actions.append(editButton, deleteButton);
      row.appendChild(actions);
      table.appendChild(row);
    });
  } catch (error) {
    console.error("Load courses error:", error);

    table.innerHTML = `
      <tr>
        <td colspan="7" class="text-center text-danger">
          Unable to load courses: ${escapeHTML(error.message)}
        </td>
      </tr>
    `;
  }
}

// =============================================
// EDIT COURSE
// =============================================

async function editCourse(id) {
  try {
    const result = await apiRequest(`${API_URL}/${id}`);
    const course = result.data || result;

    document.getElementById("courseCode").value =
      course.course_code || "";

    document.getElementById("courseTitle").value =
      course.course_title || "";

    document.getElementById("courseUnit").value =
      course.course_unit || "";

    document.getElementById("courseSemester").value =
      course.semester || "First";

    const type =
      course.course_type || "Departmental";

    document.getElementById("courseType").value = type;

    const departmentSelect =
      document.getElementById("courseDepartment");

    const levelSelect =
      document.getElementById("courseLevel");

    if (departmentSelect) {
      departmentSelect.value = course.department_id || "";
    }

    if (levelSelect) {
      levelSelect.value = course.level || "100";
    }

    resetGeneralGroups();

    if (type === "General") {
      const groups = Array.isArray(course.groups)
        ? course.groups
        : [];

      groups.forEach(group => {
        addGeneralGroup(
          group.department_id,
          group.level
        );
      });

      if (groups.length === 0) {
        addGeneralGroup();
      }
    }

    toggleCourseType();

    const form = document.getElementById("courseForm");
    form.dataset.editId = id;

    const submitButton =
      form.querySelector('button[type="submit"]');

    if (submitButton) {
      submitButton.innerHTML =
        '<i class="bi bi-save"></i> Update Course';
    }

    form.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  } catch (error) {
    console.error("Edit course error:", error);
    alert("Unable to load course: " + error.message);
  }
}

// =============================================
// DELETE COURSE
// =============================================

async function deleteCourse(id) {
  if (!confirm("Delete this course?")) return;

  try {
    const result = await apiRequest(`${API_URL}/${id}`, {
      method: "DELETE"
    });

    alert(result.message || "Course deleted successfully.");

    await loadCourses();
  } catch (error) {
    console.error("Delete course error:", error);
    alert("Unable to delete course: " + error.message);
  }
}

// =============================================
// SEARCH COURSE
// =============================================

function searchCourse() {
  const searchInput =
    document.getElementById("searchCourse");

  if (!searchInput) return;

  const keyword = searchInput.value.toLowerCase();

  document.querySelectorAll("#courseTable tr").forEach(row => {
    row.style.display =
      row.textContent.toLowerCase().includes(keyword)
        ? ""
        : "none";
  });
}

// =============================================
// SAFE HTML
// =============================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => {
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

// =============================================
// LOGOUT
// =============================================

function logout(event) {
  if (event) event.preventDefault();

  if (confirm("Are you sure you want to logout?")) {
    clearSession();
    window.location.href = "../index.html";
  }
}
