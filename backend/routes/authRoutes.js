const express = require("express");
const router = express.Router();

const {
  login,
  registerLecturer,
  getRegistrationDepartments
} = require("../controllers/authController");

// Login
router.post("/login", login);

// Public department list for registration
router.get(
  "/registration-departments",
  getRegistrationDepartments
);

// Lecturer registration
router.post(
  "/register-lecturer",
  registerLecturer
);

module.exports = router;
