
const express = require("express");
const router = express.Router();

const timetableController =
  require("../controllers/timetableController");

const {
  authenticateToken,
  requireAdmin
} = require("../authMiddleware");

// Retrieve timetables
router.get(
  "/",
  authenticateToken,
  timetableController.getTimetables
);

// Admin and Lecturer can create manual timetables
router.post(
  "/",
  authenticateToken,
  timetableController.createTimetable
);

// Only Admin can clear all timetables
router.delete(
  "/clear",
  authenticateToken,
  requireAdmin,
  timetableController.clearTimetables
);

module.exports = router;
