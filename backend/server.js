
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

const db = require("./config/database");
const setupDatabase = require("./setupDatabase");

// Middleware
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// Routes
const authRoutes = require("./routes/authRoutes");
const facultyRoutes = require("./routes/facultyRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const courseRoutes = require("./routes/courseRoutes");
const lecturerRoutes = require("./routes/lecturerRoutes");
const studentRoutes = require("./routes/studentRoutes");
const venueRoutes = require("./routes/venueRoutes");
const examTimetableRoutes = require("./routes/exam-timetableRoutes");
const courseLecturerRoutes = require("./routes/courseLecturerRoutes");
const aiTimetableRoutes = require("./routes/aiTimetableRoutes");
const userRoutes = require("./routes/userRoutes");
const timetableRoutes = require("./routes/timetableRoutes");

// Register API endpoints
app.use("/api/auth", authRoutes);
app.use("/api/faculties", facultyRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/lecturers", lecturerRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/venues", venueRoutes);
app.use("/api/exam-timetables", examTimetableRoutes);
app.use("/api/course-lecturers", courseLecturerRoutes);
app.use("/api/ai-timetables", aiTimetableRoutes);
app.use("/api/users", userRoutes);
app.use("/api/timetables", timetableRoutes);

// Database setup page
app.get("/setup", (req, res) => {
  res.type("html").send(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>BUK-ITMS Database Setup</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          background: #f5f7fb;
          padding: 20px;
        }
        main {
          max-width: 420px;
          margin: 40px auto;
          background: white;
          padding: 24px;
          border-radius: 12px;
        }
        input, button {
          width: 100%;
          box-sizing: border-box;
          padding: 14px;
          margin-top: 12px;
          font-size: 16px;
        }
        button {
          background: #0056a6;
          color: white;
          border: 0;
          border-radius: 6px;
        }
        pre {
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
      </style>
    </head>
    <body>
      <main>
        <h2>BUK-ITMS Database Setup</h2>
        <p>Enter your database setup key.</p>
        <input id="key" type="password" placeholder="Setup key">
        <button id="run">Create Database</button>
        <pre id="result"></pre>
      </main>

      <script>
        document.getElementById("run").addEventListener("click", async () => {
          const key = document.getElementById("key").value;
          const result = document.getElementById("result");

          if (!key) {
            result.textContent = "Enter your setup key.";
            return;
          }

          result.textContent = "Setting up database...";

          try {
            const response = await fetch("/api/setup-database", {
              method: "POST",
              headers: { "x-setup-key": key }
            });

            const data = await response.json();
            result.textContent = JSON.stringify(data, null, 2);
          } catch (error) {
            result.textContent = "Database setup failed.";
          }
        });
      </script>
    </body>
    </html>
  `);
});

// Protected database setup
app.post("/api/setup-database", async (req, res) => {
  if (
    !process.env.DB_SETUP_KEY ||
    req.get("x-setup-key") !== process.env.DB_SETUP_KEY
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  try {
    const result = await setupDatabase();
    return res.json(result);
  } catch (error) {
    console.error("Database setup failed:", error);

    return res.status(500).json({
      success: false,
      message: "Database setup failed.",
      error: error.message
    });
  }
});

// Protected removal of old DEMO records only
app.post("/api/remove-demo-data", async (req, res) => {
  if (
    !process.env.DB_SETUP_KEY ||
    req.get("x-setup-key") !== process.env.DB_SETUP_KEY
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  let connection;

  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    // Find demo course IDs
    const [demoCourses] = await connection.query(
      "SELECT id FROM courses WHERE course_code LIKE 'DEMO-%'"
    );

    const courseIds = demoCourses.map(row => row.id);

    // Find demo lecturer IDs
    const [demoLecturers] = await connection.query(
      "SELECT id FROM lecturers WHERE staff_id LIKE 'DEMO-%'"
    );

    const lecturerIds = demoLecturers.map(row => row.id);

    // Remove timetable records belonging to demo courses
    if (courseIds.length) {
      await connection.query(
        "DELETE FROM timetables WHERE course_id IN (?)",
        [courseIds]
      );

      await connection.query(
        "DELETE FROM exam_timetables WHERE course_id IN (?)",
        [courseIds]
      );

      await connection.query(
        "DELETE FROM course_lecturers WHERE course_id IN (?)",
        [courseIds]
      );

      await connection.query(
        "DELETE FROM course_groups WHERE course_id IN (?)",
        [courseIds]
      );

      await connection.query(
        "DELETE FROM courses WHERE id IN (?)",
        [courseIds]
      );
    }

    // Remove assignments belonging to demo lecturers
    if (lecturerIds.length) {
      await connection.query(
        "DELETE FROM course_lecturers WHERE lecturer_id IN (?)",
        [lecturerIds]
      );

      await connection.query(
        "DELETE FROM lecturers WHERE id IN (?)",
        [lecturerIds]
      );
    }

    // Remove demo students
    await connection.query(
      "DELETE FROM students WHERE matric_no LIKE 'DEMO-%'"
    );

    // Remove demo venues
    await connection.query(
      "DELETE FROM venues WHERE venue_code LIKE 'DEMO-%'"
    );

    await connection.commit();

    return res.json({
      success: true,
      message: "Old DEMO records removed.",
      removedDemoCourses: courseIds.length,
      removedDemoLecturers: lecturerIds.length
    });

  } catch (error) {
    if (connection) await connection.rollback();

    console.error("Demo cleanup failed:", error);

    return res.status(500).json({
      success: false,
      message: "Demo cleanup failed. No partial cleanup was committed.",
      error: error.message
    });

  } finally {
    if (connection) connection.release();
  }
});

// Bulk course import
app.post("/api/bulk-import-courses", async (req, res) => {
  if (
    !process.env.DB_SETUP_KEY ||
    req.get("x-setup-key") !== process.env.DB_SETUP_KEY
  ) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  const courses = req.body.courses;

  if (!Array.isArray(courses) || courses.length === 0) {
    return res.status(400).json({
      success: false,
      message: "No courses supplied."
    });
  }

  if (courses.length > 100) {
    return res.status(400).json({
      success: false,
      message: "Maximum import is 100 courses."
    });
  }

  let connection;

  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [departments] = await connection.query(
      "SELECT id, department_name FROM departments"
    );

    const departmentMap = {};

    departments.forEach(department => {
      departmentMap[
        department.department_name.trim().toLowerCase()
      ] = department.id;
    });

    let inserted = 0;
    let skipped = 0;

    for (const course of courses) {
      const code = String(course.course_code || "").trim();
      const title = String(course.course_title || "").trim();
      const semester = String(course.semester || "").trim();
      const unit = Number(course.course_unit);
      const type = course.course_type || "Departmental";

      if (
        !code ||
        !title ||
        !Number.isInteger(unit) ||
        unit <= 0 ||
        !["First Semester", "Second Semester"].includes(semester) ||
        !["General", "Departmental"].includes(type)
      ) {
        throw new Error("Invalid course data: " + code);
      }

      let groups = [];

      if (type === "Departmental") {
        const departmentName = String(
          course.department || ""
        ).trim().toLowerCase();

        const departmentId = departmentMap[departmentName];

        if (
          !departmentId ||
          !["100", "200", "300", "400"].includes(String(course.level))
        ) {
          throw new Error("Invalid department or level: " + code);
        }

        groups.push({
          department_id: departmentId,
          level: String(course.level)
        });

      } else {
        if (!Array.isArray(course.groups) || !course.groups.length) {
          throw new Error("General course needs level groups: " + code);
        }

        groups = course.groups.map(group => ({
          department_id: null,
          level: String(group.level)
        }));

        const levels = groups.map(group => group.level);

        if (
          levels.some(level =>
            !["100", "200", "300", "400"].includes(level)
          ) ||
          new Set(levels).size !== levels.length
        ) {
          throw new Error("Invalid or repeated General Course level: " + code);
        }
      }

      const [existing] = await connection.query(
        "SELECT id FROM courses WHERE course_code = ?",
        [code]
      );

      if (existing.length) {
        skipped++;
        continue;
      }

      const [result] = await connection.query(
        `INSERT INTO courses
        (department_id, course_code, course_title,
         course_unit, course_type, level, semester)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          type === "General" ? null : groups[0].department_id,
          code,
          title,
          unit,
          type,
          groups[0].level,
          semester
        ]
      );

      for (const group of groups) {
        await connection.query(
          `INSERT INTO course_groups
          (course_id, department_id, level)
          VALUES (?, ?, ?)`,
          [result.insertId, group.department_id, group.level]
        );
      }

      inserted++;
    }

    await connection.commit();

    return res.json({
      success: true,
      message: "Course import completed.",
      inserted,
      skipped
    });

  } catch (error) {
    if (connection) await connection.rollback();

    console.error("Bulk course import error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });

  } finally {
    if (connection) connection.release();
  }
});

// Backend test route
app.get("/", (req, res) => {
  res.send(
    "BUK Intelligent Timetable Management System Backend Running..."
  );
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
