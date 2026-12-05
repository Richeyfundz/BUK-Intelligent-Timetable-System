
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

  if (role !== undefined && role !== null && role !== "") {
    if (typeof role !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid login type.",
      });
    }

    const normalizedRole = role.trim().toLowerCase();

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
    console.error("Login configuration error: JWT_SECRET is missing.");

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

      if (accountRole !== "Admin" && accountRole !== "Lecturer") {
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
      console.error(
        "Login password verification or token generation failed:",
        error.message
      );

      return res.status(500).json({
        success: false,
        message: "Unable to process login at this time.",
      });
    }
  });
};
