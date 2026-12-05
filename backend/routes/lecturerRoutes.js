
const express = require("express");
const router = express.Router();

const lecturerController =
  require("../controllers/lecturerController");

const {
  authenticateToken,
  requireAdmin,
  requireLecturer,
} = require("../authMiddleware");

// LOGGED-IN LECTURER PROFILE AND COURSES
router.get(
  "/me",
  authenticateToken,
  requireLecturer,
  lecturerController.getMyProfile
);

// GET ALL LECTURERS
router.get(
  "/",
  authenticateToken,
  lecturerController.getAllLecturers
);

// GET COURSES FOR DROPDOWN
router.get(
  "/courses",
  authenticateToken,
  lecturerController.getCourses
);

// GET LECTURER BY ID
router.get(
  "/:id",
  authenticateToken,
  lecturerController.getLecturerById
);

// CREATE LECTURER
router.post(
  "/",
  authenticateToken,
  requireAdmin,
  lecturerController.createLecturer
);

// UPDATE LECTURER
router.put(
  "/:id",
  authenticateToken,
  requireAdmin,
  lecturerController.updateLecturer
);

// DELETE LECTURER
router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  lecturerController.deleteLecturer
);

// GET ASSIGNED COURSES
router.get(
  "/:id/courses",
  authenticateToken,
  lecturerController.getAssignedCourses
);

// SAVE ASSIGNED COURSES
router.put(
  "/:id/courses",
  authenticateToken,
  requireAdmin,
  lecturerController.assignCourses
);

module.exports = router;
