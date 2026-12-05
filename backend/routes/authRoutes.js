
const express = require("express");
const router = express.Router();

const {
  login,
  registerLecturer,
} = require("../controllers/authController");

// Admin and lecturer login
router.post("/login", login);

// Lecturer self-registration
router.post("/register-lecturer", registerLecturer);

module.exports = router;
