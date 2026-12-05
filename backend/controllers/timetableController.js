
const db = require("../config/database");

// GET SAVED TIMETABLES
exports.getTimetables = (req, res) => {
  const isLecturer = req.user.role === "Lecturer";

  if (isLecturer && !req.user.lecturer_id) {
    return res.status(403).json({
      success: false,
      message: "Your account is not linked to a lecturer profile."
    });
  }

  const sql = `
    SELECT
      t.id,
      t.course_id,
      c.course_code,
      c.course_title,
      t.lecturer_id,
      CONCAT(l.first_name, ' ', l.last_name) AS lecturer_name,
      t.venue_id,
      v.venue_name,
      v.venue_code,
      t.level,
      t.semester,
      t.day,
      t.lecture_date,
      t.start_time,
      t.end_time,
      t.session,
      t.academic_year
    FROM timetables t
    LEFT JOIN courses c ON t.course_id = c.id
    LEFT JOIN lecturers l ON t.lecturer_id = l.id
    LEFT JOIN venues v ON t.venue_id = v.id
    ${isLecturer ? "WHERE t.lecturer_id = ?" : ""}
    ORDER BY t.lecture_date, t.start_time, t.level
  `;

  db.query(
    sql,
    isLecturer ? [req.user.lecturer_id] : [],
    (error, rows) => {
      if (error) {
        console.error("Get timetables error:", error);

        return res.status(500).json({
          success: false,
          message: "Failed to retrieve timetables."
        });
      }

      res.json({
        success: true,
        count: rows.length,
        data: rows
      });
    }
  );
};

// CREATE MANUAL TIMETABLE
exports.createTimetable = (req, res) => {
  const {
    course_id,
    lecturer_id,
    venue_id,
    day,
    lecture_date,
    start_time,
    end_time,
    academic_year,
    session
  } = req.body;

  const isLecturer = req.user.role === "Lecturer";

  const selectedLecturer = isLecturer
    ? Number(req.user.lecturer_id)
    : Number(lecturer_id);

  const courseId = Number(course_id);
  const venueId = Number(venue_id);

  if (
    !courseId ||
    !selectedLecturer ||
    !venueId ||
    !day ||
    !lecture_date ||
    !start_time ||
    !end_time ||
    !academic_year
  ) {
    return res.status(400).json({
      success: false,
      message: "Complete all required timetable fields."
    });
  }

  if (
    !["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
      .includes(day)
  ) {
    return res.status(400).json({
      success: false,
      message: "Select a valid lecture day."
    });
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(lecture_date) ||
    !/^\d{2}:\d{2}(:\d{2})?$/.test(start_time) ||
    !/^\d{2}:\d{2}(:\d{2})?$/.test(end_time) ||
    start_time >= end_time
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid date and lecture time."
    });
  }

  const date = new Date(`${lecture_date}T12:00:00`);

  const actualDay = [
    "Sunday", "Monday", "Tuesday",
    "Wednesday", "Thursday", "Friday", "Saturday"
  ][date.getDay()];

  if (
    Number.isNaN(date.getTime()) ||
    actualDay !== day
  ) {
    return res.status(400).json({
      success: false,
      message: "The selected day does not match the lecture date."
    });
  }

  if (
    day === "Friday" &&
    start_time < "14:30:00" &&
    end_time > "13:00:00"
  ) {
    return res.status(400).json({
      success: false,
      message: "Friday lectures must respect the Jumu'ah break."
    });
  }

  if (
    ["Monday", "Tuesday", "Wednesday", "Thursday"].includes(day) &&
    start_time < "14:00:00" &&
    end_time > "13:00:00"
  ) {
    return res.status(400).json({
      success: false,
      message: "Lectures must respect the 1 PM to 2 PM break."
    });
  }

  const courseSql = `
    SELECT level, semester
    FROM courses
    WHERE id = ?
    LIMIT 1
  `;

  db.query(courseSql, [courseId], (courseError, courses) => {
    if (courseError) {
      console.error("Course lookup error:", courseError);

      return res.status(500).json({
        success: false,
        message: "Unable to verify the selected course."
      });
    }

    if (!courses.length) {
      return res.status(404).json({
        success: false,
        message: "Selected course was not found."
      });
    }

    const course = courses[0];

    const assignmentSql = `
      SELECT id
      FROM course_lecturers
      WHERE course_id = ?
        AND lecturer_id = ?
      LIMIT 1
    `;

    db.query(
      assignmentSql,
      [courseId, selectedLecturer],
      (assignmentError, assignments) => {
        if (assignmentError) {
          console.error("Course assignment error:", assignmentError);

          return res.status(500).json({
            success: false,
            message: "Unable to verify lecturer assignment."
          });
        }

        if (!assignments.length) {
          return res.status(403).json({
            success: false,
            message: "This lecturer is not assigned to the selected course."
          });
        }

        const clashSql = `
          SELECT
            t.id,
            t.lecturer_id,
            t.venue_id,
            t.level
          FROM timetables t
          WHERE t.lecture_date = ?
            AND t.start_time < ?
            AND t.end_time > ?
            AND (
              t.lecturer_id = ?
              OR t.venue_id = ?
              OR t.level = ?
            )
          LIMIT 1
        `;

        db.query(
          clashSql,
          [
            lecture_date,
            end_time,
            start_time,
            selectedLecturer,
            venueId,
            course.level
          ],
          (clashError, clashes) => {
            if (clashError) {
              console.error("Timetable clash check error:", clashError);

              return res.status(500).json({
                success: false,
                message: "Unable to check timetable conflicts."
              });
            }

            if (clashes.length) {
              return res.status(409).json({
                success: false,
                message: "A lecturer, venue, or student-level timetable conflict was detected."
              });
            }

            const insertSql = `
              INSERT INTO timetables (
                course_id,
                lecturer_id,
                venue_id,
                level,
                semester,
                day,
                lecture_date,
                start_time,
                end_time,
                session,
                academic_year
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;

            db.query(
              insertSql,
              [
                courseId,
                selectedLecturer,
                venueId,
                course.level,
                course.semester,
                day,
                lecture_date,
                start_time,
                end_time,
                session || "Lecture",
                academic_year
              ],
              (insertError, result) => {
                if (insertError) {
                  console.error("Create timetable error:", insertError);

                  return res.status(500).json({
                    success: false,
                    message: "Failed to save the timetable."
                  });
                }

                res.status(201).json({
                  success: true,
                  message: "Timetable created successfully.",
                  id: result.insertId
                });
              }
            );
          }
        );
      }
    );
  });
};

// CLEAR ALL SAVED TIMETABLES
exports.clearTimetables = (req, res) => {
  db.query("DELETE FROM timetables", (error, result) => {
    if (error) {
      console.error("Clear timetable error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to clear saved timetables."
      });
    }

    res.json({
      success: true,
      message: `${result.affectedRows} saved timetable records cleared.`,
      deleted: result.affectedRows
    });
  });
};
