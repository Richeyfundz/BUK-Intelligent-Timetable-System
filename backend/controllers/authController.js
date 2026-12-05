
const db = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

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


// Lecturer self-registration
exports.registerLecturer = async (req, res) => {
  const {
    staff_id,
    email,
    username,
    password,
    confirmPassword,
  } = req.body || {};

  if (
    !staff_id ||
    !email ||
    !username ||
    !password ||
    !confirmPassword
  ) {
    return res.status(400).json({
      success: false,
      message: "All registration fields are required.",
    });
  }

  const staffId = String(staff_id).trim();
  const lecturerEmail = String(email).trim().toLowerCase();
  const lecturerUsername = String(username).trim();

  if (
    staffId.length > 100 ||
    lecturerEmail.length > 150 ||
    lecturerUsername.length > 100
  ) {
    return res.status(400).json({
      success: false,
      message: "One or more fields are too long.",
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

    const [lecturers] = await connection.query(
      `SELECT id, first_name, last_name, email
       FROM lecturers
       WHERE staff_id = ?
         AND LOWER(email) = ?
       LIMIT 1
       FOR UPDATE`,
      [staffId, lecturerEmail]
    );

    if (lecturers.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: "Staff ID and email do not match an existing lecturer record.",
      });
    }

    const lecturer = lecturers[0];

    const [linkedUsers] = await connection.query(
      "SELECT id FROM users WHERE lecturer_id = ? LIMIT 1",
      [lecturer.id]
    );

    if (linkedUsers.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: "This lecturer already has a login account. Contact the administrator.",
      });
    }

    const [existingUsers] = await connection.query(
      `SELECT id FROM users
       WHERE username = ? OR LOWER(email) = ?
       LIMIT 1`,
      [lecturerUsername, lecturerEmail]
    );

    if (existingUsers.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: "Username or email is already in use.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const fullName = [
      lecturer.first_name,
      lecturer.last_name,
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
        lecturer.id,
      ]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: "Lecturer account created successfully. You can now log in.",
    });
  } catch (error) {
    await connection.rollback();

    console.error("Lecturer registration failed:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "Username, email, or lecturer account is already registered.",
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
