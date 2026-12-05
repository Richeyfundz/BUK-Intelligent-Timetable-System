
const db = require("../config/database");
const bcrypt = require("bcryptjs");

// =====================================================
// GET ALL USERS
// =====================================================

exports.getUsers = (req, res) => {
  const sql = `
    SELECT
      u.id,
      u.username,
      u.full_name,
      u.email,
      u.role,
      u.status,
      u.lecturer_id,
      l.staff_id
    FROM users u
    LEFT JOIN lecturers l ON u.lecturer_id = l.id
    ORDER BY u.id ASC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Get users error:", err);

      return res.status(500).json({
        success: false,
        message: "Failed to load users."
      });
    }

    res.json({
      success: true,
      data: results
    });
  });
};

// =====================================================
// CREATE NEW USER
// =====================================================

exports.createUser = async (req, res) => {
  const {
    username,
    full_name,
    email,
    password,
    role,
    status,
    lecturer_id
  } = req.body || {};

  if (!username || !email || !password) {
    return res.status(400).json({
      success: false,
      message: "Username, email and password are required."
    });
  }

  const accountRole = role || "Admin";

  if (!["Admin", "Lecturer"].includes(accountRole)) {
    return res.status(400).json({
      success: false,
      message: "Select a valid user role."
    });
  }

  if (accountRole === "Lecturer" && !lecturer_id) {
    return res.status(400).json({
      success: false,
      message: "Select an existing lecturer profile."
    });
  }

  if (accountRole === "Admin" && lecturer_id) {
    return res.status(400).json({
      success: false,
      message: "An Admin account cannot be linked to a lecturer."
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must contain at least 8 characters."
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    const createAccount = (name) => {
      const sql = `
        INSERT INTO users
        (
          username,
          full_name,
          email,
          password,
          role,
          status,
          lecturer_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      const values = [
        username.trim(),
        name,
        email.trim(),
        hashedPassword,
        accountRole,
        status || "Active",
        accountRole === "Lecturer" ? lecturer_id : null
      ];

      db.query(sql, values, (err, result) => {
        if (err) {
          console.error("Create user error:", err);

          if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
              success: false,
              message:
                "Username, email or lecturer account already exists."
            });
          }

          return res.status(500).json({
            success: false,
            message: "Failed to create user."
          });
        }

        return res.status(201).json({
          success: true,
          message: "User created successfully.",
          data: {
            id: result.insertId,
            username: username.trim(),
            full_name: name,
            email: email.trim(),
            role: accountRole,
            status: status || "Active",
            lecturer_id:
              accountRole === "Lecturer" ? lecturer_id : null
          }
        });
      });
    };

    // Admin accounts do not need lecturer profiles.
    if (accountRole === "Admin") {
      if (!full_name || !full_name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Full name is required for an Admin account."
        });
      }

      return createAccount(full_name.trim());
    }

    // Verify that the selected lecturer exists.
    db.query(
      `SELECT id, first_name, last_name
       FROM lecturers
       WHERE id = ?
       LIMIT 1`,
      [lecturer_id],
      (err, lecturers) => {
        if (err) {
          console.error("Lecturer lookup error:", err);

          return res.status(500).json({
            success: false,
            message: "Unable to verify lecturer profile."
          });
        }

        if (!lecturers.length) {
          return res.status(404).json({
            success: false,
            message: "Selected lecturer profile was not found."
          });
        }

        const lecturer = lecturers[0];

        const lecturerName = [
          lecturer.first_name,
          lecturer.last_name
        ].filter(Boolean).join(" ");

        // Do not allow duplicate accounts for one lecturer.
        db.query(
          `SELECT id
           FROM users
           WHERE lecturer_id = ?
           LIMIT 1`,
          [lecturer_id],
          (checkError, linkedUsers) => {
            if (checkError) {
              console.error("Lecturer account check error:", checkError);

              return res.status(500).json({
                success: false,
                message: "Unable to check lecturer account."
              });
            }

            if (linkedUsers.length) {
              return res.status(409).json({
                success: false,
                message:
                  "This lecturer already has a login account."
              });
            }

            return createAccount(
              full_name && full_name.trim()
                ? full_name.trim()
                : lecturerName || username.trim()
            );
          }
        );
      }
    );
  } catch (error) {
    console.error("Create user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create user."
    });
  }
};

// =====================================================
// UPDATE USER
// =====================================================

exports.updateUser = async (req, res) => {
  const {
    id,
    username,
    full_name,
    email,
    password,
    role,
    status
  } = req.body || {};

  if (!id || !username || !full_name || !email) {
    return res.status(400).json({
      success: false,
      message: "id, username, full_name and email are required."
    });
  }

  try {
    let sql;
    let values;

    if (password && password.trim() !== "") {
      const hashedPassword = await bcrypt.hash(password, 10);

      sql = `
        UPDATE users
        SET
          username = ?,
          full_name = ?,
          email = ?,
          password = ?,
          role = ?,
          status = ?
        WHERE id = ?
      `;

      values = [
        username.trim(),
        full_name.trim(),
        email.trim(),
        hashedPassword,
        role || "Admin",
        status || "Active",
        id
      ];
    } else {
      sql = `
        UPDATE users
        SET
          username = ?,
          full_name = ?,
          email = ?,
          role = ?,
          status = ?
        WHERE id = ?
      `;

      values = [
        username.trim(),
        full_name.trim(),
        email.trim(),
        role || "Admin",
        status || "Active",
        id
      ];
    }

    db.query(sql, values, (err, result) => {
      if (err) {
        console.error("Update user error:", err);

        if (err.code === "ER_DUP_ENTRY") {
          return res.status(409).json({
            success: false,
            message: "Username or email already exists."
          });
        }

        return res.status(500).json({
          success: false,
          message: "Failed to update user."
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: "User not found."
        });
      }

      res.json({
        success: true,
        message: "User updated successfully."
      });
    });
  } catch (error) {
    console.error("Update user error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update user."
    });
  }
};

// =====================================================
// DELETE USER
// =====================================================

exports.deleteUser = (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({
      success: false,
      message: "User ID is required."
    });
  }

  db.query(
    "DELETE FROM users WHERE id = ?",
    [id],
    (err, result) => {
      if (err) {
        console.error("Delete user error:", err);

        return res.status(500).json({
          success: false,
          message: "Failed to delete user."
        });
      }

      if (!result.affectedRows) {
        return res.status(404).json({
          success: false,
          message: "User not found."
        });
      }

      res.json({
        success: true,
        message: "User deleted successfully."
      });
    }
  );
};

// =====================================================
// ACTIVATE / DEACTIVATE USER
// =====================================================

exports.toggleUserStatus = (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({
      success: false,
      message: "User ID is required."
    });
  }

  db.query(
    "SELECT status FROM users WHERE id = ?",
    [id],
    (err, results) => {
      if (err) {
        console.error("Get user status error:", err);

        return res.status(500).json({
          success: false,
          message: "Failed to get user status."
        });
      }

      if (!results.length) {
        return res.status(404).json({
          success: false,
          message: "User not found."
        });
      }

      const newStatus =
        results[0].status === "Active" ? "Inactive" : "Active";

      db.query(
        "UPDATE users SET status = ? WHERE id = ?",
        [newStatus, id],
        (updateErr) => {
          if (updateErr) {
            console.error("Update user status error:", updateErr);

            return res.status(500).json({
              success: false,
              message: "Failed to change user status."
            });
          }

          res.json({
            success: true,
            message:
              newStatus === "Active"
                ? "User activated successfully."
                : "User deactivated successfully.",
            status: newStatus
          });
        }
      );
    }
  );
};
