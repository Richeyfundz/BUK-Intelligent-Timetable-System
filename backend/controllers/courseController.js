
const Course = require("../models/courseModel");

// GET ALL COURSES
exports.getAllCourses = (req, res) => {
    Course.getAll((err, courses) => {
        if (err) {
            console.error("Get courses error:", err);
            return res.status(500).json({
                success: false,
                message: "Unable to load courses."
            });
        }

        return res.status(200).json({
            success: true,
            data: courses || []
        });
    });
};

// GET ONE COURSE
exports.getCourseById = (req, res) => {
    const courseId = Number(req.params.id);

    if (!Number.isInteger(courseId) || courseId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid course ID."
        });
    }

    Course.getById(courseId, (err, course) => {
        if (err) {
            console.error("Get course error:", err);
            return res.status(500).json({
                success: false,
                message: "Unable to load course."
            });
        }

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found."
            });
        }

        return res.status(200).json({
            success: true,
            data: course
        });
    });
};

// VALIDATE AND PREPARE COURSE DATA
function prepareCourseData(body) {
    const {
        department_id,
        course_code,
        course_title,
        course_unit,
        course_type,
        level,
        semester
    } = body;

    const type = course_type === "General"
        ? "General"
        : course_type === "Departmental" || !course_type
            ? "Departmental"
            : null;

    if (!type) {
        return {
            error: "Invalid course type."
        };
    }

    if (
        !course_code ||
        !course_title ||
        !semester ||
        !Number.isInteger(Number(course_unit)) ||
        Number(course_unit) <= 0
    ) {
        return {
            error: "Course code, title, valid course unit and semester are required."
        };
    }

    let groups = [];

    if (type === "Departmental") {
        const departmentId = Number(department_id);
        const courseLevel = String(level || "");

        if (
            !Number.isInteger(departmentId) ||
            departmentId <= 0 ||
            !/^(100|200|300|400|500)$/.test(courseLevel)
        ) {
            return {
                error: "Select a valid department and level."
            };
        }

        groups = [{
            department_id: departmentId,
            level: courseLevel
        }];
    } else {
        if (!Array.isArray(body.groups) || body.groups.length === 0) {
            return {
                error: "Add at least one department and level group for a General Course."
            };
        }

        const seen = new Set();

        for (const group of body.groups) {
            const departmentId = Number(group.department_id);
            const courseLevel = String(group.level || "");

            if (
                !Number.isInteger(departmentId) ||
                departmentId <= 0 ||
                !/^(100|200|300|400|500)$/.test(courseLevel)
            ) {
                return {
                    error: "Every General Course group must have a valid department and level."
                };
            }

            const key = `${departmentId}-${courseLevel}`;

            if (seen.has(key)) {
                return {
                    error: "A department and level group cannot be added more than once."
                };
            }

            seen.add(key);

            groups.push({
                department_id: departmentId,
                level: courseLevel
            });
        }
    }

    return {
        data: {
            department_id: groups[0].department_id,
            course_code: String(course_code).trim(),
            course_title: String(course_title).trim(),
            course_unit: Number(course_unit),
            course_type: type,
            level: groups[0].level,
            semester: String(semester).trim(),
            groups
        }
    };
}

// CREATE COURSE
exports.createCourse = (req, res) => {
    const prepared = prepareCourseData(req.body);

    if (prepared.error) {
        return res.status(400).json({
            success: false,
            message: prepared.error
        });
    }

    Course.create(prepared.data, (err, result) => {
        if (err) {
            console.error("Create course error:", err);

            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    success: false,
                    message: "A course with this code already exists."
                });
            }

            if (
                err.code === "ER_NO_REFERENCED_ROW_2" ||
                err.code === "ER_ROW_IS_REFERENCED_2"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "One of the selected departments does not exist."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Unable to create course."
            });
        }

        return res.status(201).json({
            success: true,
            message: "Course created successfully.",
            data: result
        });
    });
};

// UPDATE COURSE
exports.updateCourse = (req, res) => {
    const courseId = Number(req.params.id);

    if (!Number.isInteger(courseId) || courseId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid course ID."
        });
    }

    const prepared = prepareCourseData(req.body);

    if (prepared.error) {
        return res.status(400).json({
            success: false,
            message: prepared.error
        });
    }

    Course.update(courseId, prepared.data, (err, result) => {
        if (err) {
            console.error("Update course error:", err);

            if (err.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    success: false,
                    message: "A course with this code already exists."
                });
            }

            if (
                err.code === "ER_NO_REFERENCED_ROW_2" ||
                err.code === "ER_ROW_IS_REFERENCED_2"
            ) {
                return res.status(400).json({
                    success: false,
                    message: "One of the selected departments does not exist."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Unable to update course."
            });
        }

        if (!result || result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Course not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Course updated successfully."
        });
    });
};

// DELETE COURSE
exports.deleteCourse = (req, res) => {
    const courseId = Number(req.params.id);

    if (!Number.isInteger(courseId) || courseId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid course ID."
        });
    }

    Course.delete(courseId, (err, result) => {
        if (err) {
            console.error("Delete course error:", err);

            if (err.code === "COURSE_NOT_FOUND") {
                return res.status(404).json({
                    success: false,
                    message: "Course not found."
                });
            }

            if (err.code === "COURSE_IN_USE") {
                return res.status(409).json({
                    success: false,
                    message: "This course cannot be deleted because it is already used in a timetable or examination timetable."
                });
            }

            return res.status(500).json({
                success: false,
                message: "Unable to delete course."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Course deleted successfully."
        });
    });
};
