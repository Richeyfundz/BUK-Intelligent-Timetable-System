
const API_BASE_URL = "https://buk-itms-backend.onrender.com/api";
const API_URL = `${API_BASE_URL}/courses`;
const DEPARTMENT_API_URL = `${API_BASE_URL}/departments`;

let departments = [];

function getToken() {
    return localStorage.getItem("token");
}

function clearSession() {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("username");
    localStorage.removeItem("token");
    localStorage.removeItem("user");
}

function getRequestOptions(options = {}) {
    return {
        ...options,
        headers: {
            ...(options.headers || {}),
            Authorization: `Bearer ${getToken()}`
        }
    };
}

async function apiRequest(url, options = {}) {
    if (
        localStorage.getItem("loggedIn") !== "true" ||
        !getToken()
    ) {
        clearSession();
        window.location.href = "../index.html";
        throw new Error("Your session has expired.");
    }

    const response = await fetch(url, getRequestOptions(options));

    if (response.status === 401) {
        clearSession();
        window.location.href = "../index.html";
        throw new Error("Your session has expired.");
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.message || `Request failed (${response.status})`
        );
    }

    return result;
}

function getDataArray(result) {
    if (Array.isArray(result)) return result;
    if (result && Array.isArray(result.data)) return result.data;
    return [];
}

document.addEventListener("DOMContentLoaded", async () => {
    if (
        localStorage.getItem("loggedIn") !== "true" ||
        !getToken()
    ) {
        clearSession();
        window.location.href = "../index.html";
        return;
    }

    const date = document.getElementById("currentDate");

    if (date) {
        date.textContent = new Date().toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    document.getElementById("courseForm")
        ?.addEventListener("submit", handleCourseSubmit);

    document.getElementById("courseForm")
        ?.addEventListener("reset", resetCourseForm);

    document.getElementById("courseDepartment")
        ?.addEventListener("change", toggleDepartmentSelection);

    document.getElementById("searchCourse")
        ?.addEventListener("input", searchCourse);

    document.getElementById("logoutBtn")
        ?.addEventListener("click", logout);

    await loadDepartments();
    toggleDepartmentSelection();
    await loadCourses();
});

// LOAD DEPARTMENTS
async function loadDepartments() {
    const select = document.getElementById("courseDepartment");

    try {
        const result = await apiRequest(DEPARTMENT_API_URL);
        departments = getDataArray(result);

        if (!select) return;

        select.innerHTML = `
            <option value="">Select Department</option>
        `;

        departments.forEach(department => {
            const option = document.createElement("option");
            option.value = department.id;
            option.textContent = department.department_name;
            select.appendChild(option);
        });

        // General Course is a special dropdown option,
        // not a real database department.
        const generalOption = document.createElement("option");
        generalOption.value = "GENERAL";
        generalOption.textContent = "General Course";
        select.appendChild(generalOption);

    } catch (error) {
        console.error("Department loading error:", error);

        if (select) {
            select.innerHTML =
                '<option value="">Unable to load departments</option>';
        }
    }
}

// SWITCH BETWEEN DEPARTMENTAL AND GENERAL COURSE
function toggleDepartmentSelection() {
    const department =
        document.getElementById("courseDepartment");

    const level =
        document.getElementById("courseLevel");

    const generalFields =
        document.getElementById("generalCourseFields");

    const generalLevels =
        document.querySelectorAll(".general-level");

    if (!department || !level || !generalFields) return;

    const isGeneral = department.value === "GENERAL";

    if (isGeneral) {
        level.disabled = true;
        level.required = false;

        generalFields.style.display = "block";

        generalLevels.forEach(item => {
            item.disabled = false;
        });
    } else {
        level.disabled = false;
        level.required = true;

        generalFields.style.display = "none";

        generalLevels.forEach(item => {
            item.checked = false;
        });
    }
}

// GET SELECTED GENERAL COURSE LEVELS
function getSelectedGeneralLevels() {
    return Array.from(
        document.querySelectorAll(".general-level:checked")
    ).map(item => String(item.value));
}

// BUILD COURSE DATA
function prepareCourseData() {
    const departmentValue =
        document.getElementById("courseDepartment").value;

    const courseCode =
        document.getElementById("courseCode").value.trim();

    const courseTitle =
        document.getElementById("courseTitle").value.trim();

    const courseUnit =
        Number(document.getElementById("courseUnit").value);

    const semester =
        document.getElementById("courseSemester").value;

    if (!courseCode || !courseTitle ||
        !Number.isInteger(courseUnit) || courseUnit <= 0) {
        throw new Error(
            "Enter a valid course code, title and course unit."
        );
    }

    if (!departmentValue) {
        throw new Error("Select a department or General Course.");
    }

    const isGeneral = departmentValue === "GENERAL";

    let groups = [];

    if (isGeneral) {
        const levels = getSelectedGeneralLevels();

        if (levels.length === 0) {
            throw new Error(
                "Select at least one level for the General Course."
            );
        }

        groups = levels.map(level => ({
            department_id: null,
            level
        }));

    } else {
        const departmentId = Number(departmentValue);

        const level =
            document.getElementById("courseLevel").value;

        if (!departmentId || !level) {
            throw new Error("Select a department and level.");
        }

        groups = [{
            department_id: departmentId,
            level: String(level)
        }];
    }

    return {
        department_id: isGeneral
            ? null
            : Number(departmentValue),

        course_code: courseCode,
        course_title: courseTitle,
        course_unit: courseUnit,

        course_type: isGeneral
            ? "General"
            : "Departmental",

        level: groups[0].level,
        semester,
        groups
    };
}

// SAVE OR UPDATE COURSE
async function handleCourseSubmit(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');

    let course;

    try {
        course = prepareCourseData();
    } catch (error) {
        alert(error.message);
        return;
    }

    const editId = form.dataset.editId;

    button.disabled = true;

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

        alert(result.message || "Course saved successfully.");

        form.reset();
        delete form.dataset.editId;

        button.innerHTML =
            '<i class="bi bi-save"></i> Save Course';

        toggleDepartmentSelection();
        await loadCourses();

    } catch (error) {
        console.error("Save course error:", error);
        alert("Unable to save course: " + error.message);

    } finally {
        button.disabled = false;
    }
}

// RESET FORM
function resetCourseForm() {
    const form = document.getElementById("courseForm");

    setTimeout(() => {
        delete form.dataset.editId;

        const button =
            form.querySelector('button[type="submit"]');

        if (button) {
            button.innerHTML =
                '<i class="bi bi-save"></i> Save Course';
        }

        toggleDepartmentSelection();
    }, 0);
}

// LOAD COURSES
async function loadCourses() {
    const table = document.getElementById("courseTable");

    table.innerHTML = `
        <tr>
            <td colspan="7" class="text-center">
                Loading courses...
            </td>
        </tr>
    `;

    try {
        const result = await apiRequest(API_URL);
        const courses = getDataArray(result);

        table.innerHTML = "";

        if (!courses.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center">
                        No courses found.
                    </td>
                </tr>
            `;
            return;
        }

        courses.forEach(course => {
            const row = document.createElement("tr");
            const groups = Array.isArray(course.groups)
                ? course.groups
                : [];

            const levels = groups.length
                ? [...new Set(
                    groups.map(group => String(group.level))
                )]
                : [String(course.level || "")];

            const isGeneral = course.course_type === "General";

            const departmentName = isGeneral
                ? "General Course"
                : (course.department_name || "");

            const values = [
                course.course_code,
                course.course_title,
                course.course_unit,
                isGeneral ? "General Course" : "Departmental",
                departmentName,
                levels.join(", ") +
                    (levels.length ? " Level" : "")
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value ?? "";
                row.appendChild(cell);
            });

            const actions = document.createElement("td");

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className =
                "btn btn-warning btn-sm me-1";
            editButton.innerHTML =
                '<i class="bi bi-pencil-square"></i>';
            editButton.title = "Edit Course";
            editButton.addEventListener(
                "click",
                () => editCourse(course.id)
            );

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "btn btn-danger btn-sm";
            deleteButton.innerHTML =
                '<i class="bi bi-trash"></i>';
            deleteButton.title = "Delete Course";
            deleteButton.addEventListener(
                "click",
                () => deleteCourse(course.id)
            );

            actions.append(editButton, deleteButton);
            row.appendChild(actions);

            table.appendChild(row);
        });

    } catch (error) {
        console.error("Load courses error:", error);

        table.innerHTML = `
            <tr>
                <td colspan="7" class="text-center text-danger">
                    Unable to load courses:
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;
    }
}

// EDIT COURSE
async function editCourse(id) {
    try {
        const result = await apiRequest(`${API_URL}/${id}`);
        const course = result.data || result;

        const form = document.getElementById("courseForm");

        document.getElementById("courseCode").value =
            course.course_code || "";

        document.getElementById("courseTitle").value =
            course.course_title || "";

        document.getElementById("courseUnit").value =
            course.course_unit || "";

        document.getElementById("courseSemester").value =
            course.semester || "First";

        const groups = Array.isArray(course.groups)
            ? course.groups
            : [];

        if (course.course_type === "General") {
            document.getElementById("courseDepartment").value =
                "GENERAL";

            document.querySelectorAll(".general-level")
                .forEach(item => {
                    item.checked = groups.some(
                        group =>
                            String(group.level) === item.value
                    );
                });

        } else {
            const group = groups[0] || course;

            document.getElementById("courseDepartment").value =
                group.department_id ||
                course.department_id ||
                "";

            document.getElementById("courseLevel").value =
                group.level || course.level || "100";
        }

        toggleDepartmentSelection();

        form.dataset.editId = id;

        const button =
            form.querySelector('button[type="submit"]');

        button.innerHTML =
            '<i class="bi bi-save"></i> Update Course';

        form.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {
        console.error("Edit course error:", error);
        alert("Unable to load course: " + error.message);
    }
}

// DELETE COURSE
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

// SEARCH COURSES
function searchCourse() {
    const keyword =
        document.getElementById("searchCourse")
            .value.toLowerCase();

    document.querySelectorAll("#courseTable tr")
        .forEach(row => {
            row.style.display =
                row.textContent.toLowerCase().includes(keyword)
                    ? ""
                    : "none";
        });
}

// ESCAPE HTML
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// LOGOUT
function logout(event) {
    if (event) event.preventDefault();

    if (confirm("Are you sure you want to logout?")) {
        clearSession();
        window.location.href = "../index.html";
    }
}
