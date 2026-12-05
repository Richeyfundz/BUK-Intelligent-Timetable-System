
// =============================================
// BUK-ITMS SETTINGS MODULE
// User Management + Lecturer Account Linking
// =============================================

const API_BASE =
  "https://buk-itms-backend.onrender.com/api";

const USERS_API = `${API_BASE}/users`;
const LECTURERS_API = `${API_BASE}/lecturers`;

const sidebar = document.getElementById("sidebar");
const sidebarOpen = document.getElementById("sidebarOpen");
const sidebarClose = document.getElementById("sidebarClose");
const sidebarOverlay = document.getElementById("sidebarOverlay");

const userForm = document.getElementById("userForm");
const userSelect = document.getElementById("userSelect");
const userMessage = document.getElementById("userMessage");
const saveUserBtn = document.getElementById("saveUserBtn");

const roleField = document.getElementById("role");
const fullNameField = document.getElementById("fullName");

let users = [];
let lecturers = [];

let lecturerSelect = null;
let lecturerSelectContainer = null;

// =============================================
// AUTHENTICATION
// =============================================

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("loggedIn");
  localStorage.removeItem("username");
}

function checkAuthentication() {
  const token = localStorage.getItem("token");
  const loggedIn =
    localStorage.getItem("loggedIn") === "true";

  if (!token || !loggedIn) {
    clearSession();
    window.location.replace("../index.html");
    return false;
  }

  return true;
}

async function apiRequest(url, options = {}) {
  const token = localStorage.getItem("token");

  if (!token) {
    clearSession();
    window.location.replace("../index.html");

    throw new Error("Session expired. Please log in again.");
  }

  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${token}`
  };

  if (options.body) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const responseText = await response.text();

  let result = {};

  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      result = { message: responseText };
    }
  }

  if (response.status === 401) {
    clearSession();
    window.location.replace("../index.html");

    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok || result.success === false) {
    throw new Error(
      result.message || `Request failed (${response.status}).`
    );
  }

  return result;
}

// =============================================
// SIDEBAR CONTROLS
// =============================================

function openSidebarMenu() {
  if (!sidebar) return;

  sidebar.classList.add("sidebar-open");
  sidebarOverlay?.classList.add("show");

  sidebarOpen?.setAttribute("aria-expanded", "true");
}

function closeSidebarMenu() {
  if (!sidebar) return;

  sidebar.classList.remove("sidebar-open");
  sidebarOverlay?.classList.remove("show");

  sidebarOpen?.setAttribute("aria-expanded", "false");
}

sidebarOpen?.addEventListener("click", openSidebarMenu);
sidebarClose?.addEventListener("click", closeSidebarMenu);
sidebarOverlay?.addEventListener("click", closeSidebarMenu);

document.addEventListener("keydown", function(event) {
  if (event.key === "Escape") {
    closeSidebarMenu();
  }
});

document.querySelectorAll("#sidebar a").forEach(function(link) {
  link.addEventListener("click", closeSidebarMenu);
});

document.getElementById("logoutBtn")?.addEventListener(
  "click",
  function(event) {
    event.preventDefault();

    clearSession();
    window.location.replace("../index.html");
  }
);

// =============================================
// MESSAGE DISPLAY
// =============================================

function showMessage(message, type = "info") {
  if (!userMessage) {
    alert(message);
    return;
  }

  userMessage.className = `alert alert-${type}`;
  userMessage.textContent = message;
}

function clearMessage() {
  if (!userMessage) return;

  userMessage.className = "alert d-none";
  userMessage.textContent = "";
}

// =============================================
// RESPONSE HANDLING
// =============================================

function extractUsers(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result.data)) return result.data;
  if (Array.isArray(result.users)) return result.users;

  return [];
}

function extractLecturers(result) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result.data)) return result.data;
  if (Array.isArray(result.lecturers)) return result.lecturers;

  return [];
}

// =============================================
// CREATE LECTURER PROFILE SELECTOR
// =============================================

function createLecturerSelector() {
  if (!roleField || lecturerSelect) return;

  lecturerSelectContainer = document.createElement("div");

  lecturerSelectContainer.className = "col-md-6";
  lecturerSelectContainer.id = "lecturerSelectContainer";
  lecturerSelectContainer.style.display = "none";

  lecturerSelectContainer.innerHTML = `
    <label for="lecturerProfileSelect" class="form-label">
      Select Lecturer Profile
    </label>

    <select
      id="lecturerProfileSelect"
      class="form-select">
      <option value="">Loading lecturer profiles...</option>
    </select>

    <small class="text-muted">
      Select the existing lecturer profile for this account.
    </small>
  `;

  const roleColumn = roleField.closest(".col-md-6");

  if (roleColumn) {
    roleColumn.after(lecturerSelectContainer);
  } else {
    roleField.parentElement.appendChild(lecturerSelectContainer);
  }

  lecturerSelect = document.getElementById(
    "lecturerProfileSelect"
  );

  lecturerSelect.addEventListener("change", function() {
    updateLecturerFullName();
  });
}

// =============================================
// LOAD LECTURER PROFILES
// =============================================

async function loadLecturers() {
  if (!lecturerSelect) return;

  lecturerSelect.innerHTML =
    '<option value="">Loading lecturer profiles...</option>';

  try {
    const result = await apiRequest(LECTURERS_API);

    lecturers = extractLecturers(result);

    const linkedLecturerIds = new Set(
      users
        .filter(user => user.lecturer_id)
        .map(user => String(user.lecturer_id))
    );

    lecturerSelect.innerHTML =
      '<option value="">-- Select Lecturer --</option>';

    lecturers.forEach(function(lecturer) {
      const option = document.createElement("option");

      option.value = lecturer.id;

      const name = [
        lecturer.first_name,
        lecturer.last_name
      ].filter(Boolean).join(" ");

      const staffId = lecturer.staff_id || "No Staff ID";

      const linked = linkedLecturerIds.has(
        String(lecturer.id)
      );

      option.textContent =
        `${name} (${staffId})${linked ? " - Already linked" : ""}`;

      // Allow the current user to retain their own linked profile.
      const currentUserId =
        document.getElementById("userId")?.value;

      const currentUser = users.find(
        user => String(user.id) === String(currentUserId)
      );

      const isCurrentLink =
        currentUser &&
        String(currentUser.lecturer_id) === String(lecturer.id);

      if (linked && !isCurrentLink) {
        option.disabled = true;
      }

      lecturerSelect.appendChild(option);
    });

    if (lecturers.length === 0) {
      lecturerSelect.innerHTML =
        '<option value="">No lecturer profiles found</option>';
    }
  } catch (error) {
    console.error("Load lecturers error:", error);

    lecturerSelect.innerHTML =
      '<option value="">Unable to load lecturer profiles</option>';

    showMessage(
      error.message || "Failed to load lecturer profiles.",
      "danger"
    );
  }
}

// =============================================
// UPDATE FULL NAME FROM SELECTED LECTURER
// =============================================

function updateLecturerFullName() {
  if (!lecturerSelect || !fullNameField) return;

  const lecturer = lecturers.find(
    item =>
      String(item.id) === String(lecturerSelect.value)
  );

  if (!lecturer) return;

  fullNameField.value = [
    lecturer.first_name,
    lecturer.last_name
  ].filter(Boolean).join(" ");
}

// =============================================
// ROLE HANDLING
// =============================================

function updateRoleOptions() {
  if (!roleField) return;

  roleField.innerHTML = `
    <option value="Admin">Admin</option>
    <option value="Lecturer">Lecturer</option>
  `;
}

async function handleRoleChange() {
  const selectedRole = roleField?.value;

  if (!lecturerSelectContainer) return;

  if (selectedRole === "Lecturer") {
    lecturerSelectContainer.style.display = "";

    await loadLecturers();
  } else {
    lecturerSelectContainer.style.display = "none";

    if (lecturerSelect) {
      lecturerSelect.value = "";
    }
  }
}

roleField?.addEventListener("change", handleRoleChange);

// =============================================
// LOAD USERS
// =============================================

async function loadUsers(selectedId = "") {
  if (!userSelect) return;

  userSelect.innerHTML =
    '<option value="">Loading users...</option>';

  try {
    const result = await apiRequest(USERS_API);

    users = extractUsers(result);

    userSelect.innerHTML =
      '<option value="">-- Select a user --</option>';

    users.forEach(function(user) {
      const option = document.createElement("option");

      option.value = user.id;

      option.textContent =
        `${user.username || "User"} - ${user.full_name || ""}`;

      userSelect.appendChild(option);
    });

    if (selectedId) {
      userSelect.value = String(selectedId);

      if (userSelect.value) {
        loadSelectedUser();
      }
    }

    if (users.length === 0) {
      showMessage("No users found.", "warning");
    } else {
      clearMessage();
    }
  } catch (error) {
    console.error("Load users error:", error);

    userSelect.innerHTML =
      '<option value="">Unable to load users</option>';

    showMessage(
      error.message || "Failed to load users.",
      "danger"
    );
  }
}

// =============================================
// SELECT EXISTING USER
// =============================================

function loadSelectedUser() {
  const selectedId = userSelect?.value;

  const user = users.find(
    item => String(item.id) === String(selectedId)
  );

  if (!user) return;

  document.getElementById("userId").value = user.id;

  document.getElementById("username").value =
    user.username || "";

  document.getElementById("fullName").value =
    user.full_name || "";

  document.getElementById("email").value =
    user.email || "";

  document.getElementById("password").value = "";

  roleField.value = user.role || "Admin";

  document.getElementById("status").value =
    user.status || "Active";

  handleRoleChange().then(function() {
    if (lecturerSelect && user.lecturer_id) {
      lecturerSelect.value = String(user.lecturer_id);
    }
  });

  if (saveUserBtn) {
    saveUserBtn.innerHTML =
      '<i class="bi bi-save"></i> Update User';
  }

  clearMessage();
}

userSelect?.addEventListener("change", loadSelectedUser);

// =============================================
// START NEW USER
// =============================================

function startNewUser() {
  userForm?.reset();

  const idField = document.getElementById("userId");
  const statusField = document.getElementById("status");

  if (idField) idField.value = "";

  if (userSelect) {
    userSelect.value = "";
  }

  if (roleField) {
    roleField.value = "Admin";
  }

  if (statusField) {
    statusField.value = "Active";
  }

  if (lecturerSelect) {
    lecturerSelect.value = "";
  }

  if (lecturerSelectContainer) {
    lecturerSelectContainer.style.display = "none";
  }

  if (saveUserBtn) {
    saveUserBtn.innerHTML =
      '<i class="bi bi-person-plus"></i> Create User';
  }

  clearMessage();
}

document.getElementById("newUserBtn")?.addEventListener(
  "click",
  startNewUser
);

document.getElementById("reloadUsersBtn")?.addEventListener(
  "click",
  function() {
    loadUsers(userSelect?.value || "");
  }
);

// =============================================
// CREATE OR UPDATE USER
// =============================================

userForm?.addEventListener("submit", async function(event) {
  event.preventDefault();
  clearMessage();

  const id = document.getElementById("userId").value.trim();

  const password =
    document.getElementById("password").value;

  const selectedRole = roleField.value;

  const userData = {
    username:
      document.getElementById("username").value.trim(),

    full_name:
      fullNameField.value.trim(),

    email:
      document.getElementById("email").value.trim(),

    role: selectedRole,

    status:
      document.getElementById("status").value
  };

  if (id) {
    userData.id = Number(id);
  }

  if (password.trim()) {
    userData.password = password;
  }

  if (
    !userData.username ||
    !userData.full_name ||
    !userData.email
  ) {
    showMessage(
      "Complete all required fields.",
      "warning"
    );
    return;
  }

  if (!id && !password.trim()) {
    showMessage(
      "A password is required when creating a new user.",
      "warning"
    );
    return;
  }

  if (!id && selectedRole === "Lecturer") {
    if (!lecturerSelect?.value) {
      showMessage(
        "Select a lecturer profile before creating the account.",
        "warning"
      );
      return;
    }

    userData.lecturer_id = Number(lecturerSelect.value);
  }

  if (
    id &&
    selectedRole === "Lecturer"
  ) {
    const existingUser = users.find(
      user => String(user.id) === String(id)
    );

    if (
      !existingUser ||
      !existingUser.lecturer_id ||
      String(existingUser.lecturer_id) !==
        String(lecturerSelect?.value)
    ) {
      showMessage(
        "Changing or adding a lecturer profile to an existing account is not supported here. Create a new linked Lecturer account instead.",
        "warning"
      );
      return;
    }
  }

  if (saveUserBtn) {
    saveUserBtn.disabled = true;
  }

  try {
    const result = await apiRequest(
      id
        ? `${USERS_API}/${encodeURIComponent(id)}`
        : USERS_API,
      {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(userData)
      }
    );

    showMessage(
      result.message ||
        (id
          ? "User updated successfully."
          : "User created successfully."),
      "success"
    );

    await loadUsers(id || "");

    if (!id) {
      startNewUser();
    }
  } catch (error) {
    console.error("Save user error:", error);

    showMessage(
      error.message || "Failed to save user.",
      "danger"
    );
  } finally {
    if (saveUserBtn) {
      saveUserBtn.disabled = false;
    }
  }
});

// =============================================
// EXPORT LOCAL DATA
// This is not a complete database backup.
// =============================================

document.getElementById("backupBtn")?.addEventListener(
  "click",
  function() {
    const keys = [
      "faculties",
      "departments",
      "courses",
      "lecturers",
      "students",
      "venues",
      "generatedTimetable",
      "examTimetable"
    ];

    const backup = {
      system: "BUK ITMS",
      createdAt: new Date().toISOString(),
      data: {}
    };

    keys.forEach(function(key) {
      const value = localStorage.getItem(key);

      if (value !== null) {
        backup.data[key] = value;
      }
    });

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "BUK_ITMS_Backup.json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }
);

// =============================================
// CLEAR LOCAL DATA ONLY
// =============================================

document.getElementById("clearBtn")?.addEventListener(
  "click",
  function() {
    const confirmed = confirm(
      "Clear locally stored timetable data? " +
      "This will not delete database records."
    );

    if (!confirmed) return;

    const keys = [
      "faculties",
      "departments",
      "courses",
      "lecturers",
      "students",
      "venues",
      "generatedTimetable",
      "examTimetable"
    ];

    keys.forEach(function(key) {
      localStorage.removeItem(key);
    });

    alert("Local timetable data cleared.");
  }
);

// =============================================
// INITIALIZE SETTINGS PAGE
// =============================================

function initializeSettings() {
  const currentDate =
    document.getElementById("currentDate");

  if (currentDate) {
    currentDate.textContent =
      new Date().toLocaleDateString();
  }

  createLecturerSelector();
  updateRoleOptions();

  if (checkAuthentication()) {
    loadUsers();
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeSettings
  );
} else {
  initializeSettings();
}
