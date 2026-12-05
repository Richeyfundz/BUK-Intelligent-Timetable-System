
const API_BASE_URL =
  "https://buk-itms-backend.onrender.com/api";

document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("token");
  let user = null;

  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch (error) {
    user = null;
  }

  // ADMIN ACCESS CHECK
  if (
    localStorage.getItem("loggedIn") !== "true" ||
    !token ||
    !user ||
    String(user.role).toLowerCase() !== "admin"
  ) {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("username");
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.location.href = "../index.html";
    return;
  }

  // CURRENT DATE
  const today = new Date();

  const currentDate = document.getElementById("currentDate");
  const todayDate = document.getElementById("todayDate");

  if (currentDate) {
    currentDate.textContent =
      today.toLocaleDateString("en-GB", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
  }

  if (todayDate) {
    todayDate.textContent =
      today.toLocaleDateString("en-GB");
  }

  // LOAD DASHBOARD STATISTICS
  loadStatistics(token);

  // LOGOUT
  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn) {
    logoutBtn.addEventListener("click", logout);
  }
});

// GET DATA ARRAY
function getDataArray(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (response && Array.isArray(response.data)) {
    return response.data;
  }

  return [];
}

// LOAD STATISTICS
async function loadStatistics(token) {
  const endpoints = [
    { url: "/faculties", id: "facultyCount" },
    { url: "/departments", id: "departmentCount" },
    { url: "/courses", id: "courseCount" },
    { url: "/lecturers", id: "lecturerCount" },
    { url: "/students", id: "studentCount" },
    { url: "/venues", id: "venueCount" }
  ];

  await Promise.all(
    endpoints.map(async (item) => {
      const element = document.getElementById(item.id);

      if (!element) return;

      try {
        const response = await fetch(
          API_BASE_URL + item.url,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json"
            }
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load statistics.");
        }

        const data = await response.json();
        const records = getDataArray(data);

        element.textContent = records.length;

      } catch (error) {
        console.error(
          `Dashboard error (${item.url}):`,
          error
        );

        element.textContent = "0";
      }
    })
  );
}

// LOGOUT
function logout(event) {
  event.preventDefault();

  if (confirm("Are you sure you want to logout?")) {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("username");
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    window.location.href = "../index.html";
  }
}
