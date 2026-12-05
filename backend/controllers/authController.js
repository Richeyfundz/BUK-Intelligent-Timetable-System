
const db = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// ===============================
// LOGIN
// ===============================
exports.login = (req, res) => {
  const { username, password, role } = req.body || {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    !username.trim() ||
    !password
  ) {
    return res.status(400).json({
      success: false,
      message: "Username and password are required.",
    });
  }

  let selectedRole = null;

  if (role) {
    const normalizedRole =
      typeof role === "string" ? role.trim().toLowerCase() : "";

    if (normalizedRole === "admin") {
      selectedRole = "Admin";
    } else if (normalizedRole === "lecturer") {
      selectedRole = "Lecturer";
    } else {
      return res.status(400).json({
        success: false,
        message: "Select a valid login type.",
      });
    }
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Login service is temporarily unavailable.",
    });
  }

  const sql = `
    SELECT id, username, password, role, status
    FROM users
    WHERE username = ?
    LIMIT 1
  `;

  db.query(sql, [username.trim()], async (err, results) => {
    if (err) {
      console.error("Login database query failed:", err.message);
      return res.status(500).json({
        success: false,
        message: "Unable to process login at this time.",
      });
    }

    if (!results || results.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password.",
      });
    }

    const user = results[0];

    try {
      const match = await bcrypt.compare(password, user.password);

      if (!match) {
        return res.status(401).json({
          success: false,
          message: "Invalid username or password.",
        });
      }

      if (
        typeof user.status !== "string" ||
        user.status.toLowerCase() !== "active"
      ) {
        return res.status(403).json({
          success: false,
          message: "This account is inactive. Contact an administrator.",
        });
      }

      const accountRole =
        typeof user.role === "string" ? user.role.trim() : "";

      if (!["Admin", "Lecturer"].includes(accountRole)) {
        return res.status(403).json({
          success: false,
          message: "This account does not have a valid access role.",
        });
      }

      if (selectedRole && selectedRole !== accountRole) {
        return res.status(403).json({
          success: false,
          message: `This account is not registered for ${selectedRole} login.`,
        });
      }

      const token = jwt.sign(
        {
          id: user.id,
          username: user.username,
          role: accountRole,
        },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
      );

      return res.json({
        success: true,
        message: "Login successful.",
        token,
        user: {
          id: user.id,
          username: user.username,
          role: accountRole,
        },
      });
    } catch (error) {
      console.error("Login verification failed:", error.message);
      return res.status(500).json({
        success: false,
        message: "Unable to process login at this time.",
      });
    }
  });
};


// ===============================
// LECTURER SELF-REGISTRATION
// Supports both existing and new lecturers.
// ===============================
exports.registerLecturer = async (req, res) => {
  const {
    staff_id,
    first_name,
    last_name,
    department_id,
    email,
    username,
    password,
    confirmPassword,
  } = req.body || {};

  const staffId = String(staff_id || "").trim();
  const firstName = String(first_name || "").trim();
  const lastName = String(last_name || "").trim();
  const lecturerEmail = String(email || "").trim().toLowerCase();
  const lecturerUsername = String(username || "").trim();
  const departmentId = Number(department_id);

  if (
    !staffId ||
    !lecturerEmail ||
    !lecturerUsername ||
    !password ||
    !confirmPassword
  ) {
    return res.status(400).json({
      success: false,
      message: "Complete all required registration fields.",
    });
  }

  if (
    staffId.length > 100 ||
    firstName.length > 100 ||
    lastName.length > 100 ||
    lecturerEmail.length > 150 ||
    lecturerUsername.length > 100
  ) {
    return res.status(400).json({
      success: false,
      message: "One or more fields are too long.",
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lecturerEmail)) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address.",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 8 characters.",
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      message: "Passwords do not match.",
    });
  }

  const connection = await db.promise().getConnection();

  try {
    await connection.beginTransaction();

    // Check whether the username or email already belongs to an account.
    const [existingUsers] = await connection.query(
      `SELECT id
       FROM users
       WHERE username = ?
          OR LOWER(email) = ?
       LIMIT 1
       FOR UPDATE`,
      [lecturerUsername, lecturerEmail]
    );

    if (existingUsers.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "Username or email is already registered.",
      });
    }

    // Look for an existing lecturer by Staff ID or email.
    const [lecturers] = await connection.query(
      `SELECT id, staff_id, first_name, last_name, email
       FROM lecturers
       WHERE staff_id = ?
          OR LOWER(email) = ?
       LIMIT 1
       FOR UPDATE`,
      [staffId, lecturerEmail]
    );

    let lecturerId;
    let finalFirstName;
    let finalLastName;

    if (lecturers.length > 0) {
      // Existing lecturer: both Staff ID and email must match.
      const lecturer = lecturers[0];

      if (
        lecturer.staff_id !== staffId ||
        String(lecturer.email || "").trim().toLowerCase() !== lecturerEmail
      ) {
        await connection.rollback();

        return res.status(409).json({
          success: false,
          message:
            "Staff ID or email belongs to another lecturer record. Check your details or contact the administrator.",
        });
      }

      lecturerId = lecturer.id;
      finalFirstName = lecturer.first_name;
      finalLastName = lecturer.last_name;

      // Prevent a second account for the same lecturer.
      const [linkedUsers] = await connection.query(
        `SELECT id
         FROM users
         WHERE lecturer_id = ?
         LIMIT 1
         FOR UPDATE`,
        [lecturerId]
      );

      if (linkedUsers.length > 0) {
        await connection.rollback();

        return res.status(409).json({
          success: false,
          message:
            "This lecturer already has a login account. Contact the administrator.",
        });
      }
    } else {
      // New lecturer: profile information is required.
      if (!firstName || !lastName || !Number.isInteger(departmentId) || departmentId < 1) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message:
            "For a new lecturer, enter first name, last name and select a department.",
        });
      }

      // Check that the selected department exists.
      const [departments] = await connection.query(
        `SELECT id
         FROM departments
         WHERE id = ?
         LIMIT 1`,
        [departmentId]
      );

      if (departments.length === 0) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: "The selected department does not exist.",
        });
      }

      // Create the lecturer profile.
      const [lecturerResult] = await connection.query(
        `INSERT INTO lecturers
         (department_id, staff_id, first_name, last_name, email)
         VALUES (?, ?, ?, ?, ?)`,
        [
          departmentId,
          staffId,
          firstName,
          lastName,
          lecturerEmail,
        ]
      );

      lecturerId = lecturerResult.insertId;
      finalFirstName = firstName;
      finalLastName = lastName;
    }

    // Create the linked lecturer login account.
    const hashedPassword = await bcrypt.hash(password, 10);

    const fullName = [
      finalFirstName,
      finalLastName,
    ].filter(Boolean).join(" ");

    await connection.query(
      `INSERT INTO users
       (username, full_name, email, password, role, status, lecturer_id)
       VALUES (?, ?, ?, ?, 'Lecturer', 'Active', ?)`,
      [
        lecturerUsername,
        fullName || lecturerUsername,
        lecturerEmail,
        hashedPassword,
        lecturerId,
      ]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message:
        "Lecturer registration successful. You can now log in.",
    });

  } catch (error) {
    await connection.rollback();

    console.error("Lecturer registration failed:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message:
          "Staff ID, username, email or lecturer account is already registered.",
      });
    }

    if (
      error.code === "ER_NO_REFERENCED_ROW_2" ||
      error.code === "ER_NO_REFERENCED_ROW"
    ) {
      return res.status(400).json({
        success: false,
        message: "The selected department is invalid.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to complete lecturer registration.",
    });

  } finally {
    connection.release();
  }
};
// PUBLIC: LOAD DEPARTMENTS FOR LECTURER REGISTRATION
exports.getRegistrationDepartments = (req, res) => {
  const sql = `
    SELECT id, department_name
    FROM departments
    ORDER BY department_name ASC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Registration departments error:", err);

      return res.status(500).json({
        success: false,
        message: "Unable to load departments."
      });
    }

    return res.json({
      success: true,
      data: results
    });
  });
};
