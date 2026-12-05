
const db = require("../config/database");

// ATTACH COURSE GROUPS
const attachGroups = (courses, callback) => {
    if (!courses.length) {
        return callback(null, courses);
    }

    const ids = courses.map(course => course.id);
    const placeholders = ids.map(() => "?").join(",");

    const sql = `
        SELECT
            cg.course_id,
            cg.department_id,
            d.department_name,
            cg.level
        FROM course_groups cg
        LEFT JOIN departments d
            ON cg.department_id = d.id
        WHERE cg.course_id IN (${placeholders})
        ORDER BY cg.id ASC
    `;

    db.query(sql, ids, (err, groups) => {
        if (err) return callback(err);

        const grouped = {};

        groups.forEach(group => {
            if (!grouped[group.course_id]) {
                grouped[group.course_id] = [];
            }

            grouped[group.course_id].push({
                department_id: group.department_id,
                department_name: group.department_name,
                level: String(group.level)
            });
        });

        courses.forEach(course => {
            course.groups = grouped[course.id] || [];
            course.course_type =
                course.course_type || "Departmental";
        });

        callback(null, courses);
    });
};

// GET ALL COURSES
exports.getAll = callback => {
    const sql = `
        SELECT
            c.id,
            c.department_id,
            d.department_name,
            c.course_code,
            c.course_title,
            c.course_unit,
            c.course_type,
            c.level,
            c.semester,
            c.created_at
        FROM courses c
        LEFT JOIN departments d
            ON c.department_id = d.id
        ORDER BY c.id DESC
    `;

    db.query(sql, (err, courses) => {
        if (err) return callback(err);

        attachGroups(courses || [], callback);
    });
};

// GET COURSE BY ID
exports.getById = (id, callback) => {
    const sql = `
        SELECT
            c.id,
            c.department_id,
            d.department_name,
            c.course_code,
            c.course_title,
            c.course_unit,
            c.course_type,
            c.level,
            c.semester,
            c.created_at
        FROM courses c
        LEFT JOIN departments d
            ON c.department_id = d.id
        WHERE c.id = ?
    `;

    db.query(sql, [id], (err, courses) => {
        if (err) return callback(err);

        if (!courses || !courses.length) {
            return callback(null, null);
        }

        attachGroups(courses, (groupError, result) => {
            if (groupError) return callback(groupError);

            callback(null, result[0]);
        });
    });
};

// CREATE COURSE AND GROUPS
exports.create = (course, callback) => {
    db.getConnection((connectionError, connection) => {
        if (connectionError) {
            return callback(connectionError);
        }

        connection.beginTransaction(beginError => {
            if (beginError) {
                connection.release();
                return callback(beginError);
            }

            const rollback = error => {
                connection.rollback(() => {
                    connection.release();
                    callback(error);
                });
            };

            const sql = `
                INSERT INTO courses (
                    department_id,
                    course_code,
                    course_title,
                    course_unit,
                    course_type,
                    level,
                    semester
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;

            connection.query(
                sql,
                [
                    course.department_id,
                    course.course_code,
                    course.course_title,
                    course.course_unit,
                    course.course_type,
                    course.level,
                    course.semester
                ],
                (insertError, result) => {
                    if (insertError) {
                        return rollback(insertError);
                    }

                    const groups = course.groups || [];

                    if (!groups.length) {
                        return rollback(
                            new Error("At least one course level is required.")
                        );
                    }

                    const values = groups.map(group => [
                        result.insertId,
                        group.department_id,
                        group.level
                    ]);

                    connection.query(
                        `
                            INSERT INTO course_groups (
                                course_id,
                                department_id,
                                level
                            )
                            VALUES ?
                        `,
                        [values],
                        groupError => {
                            if (groupError) {
                                return rollback(groupError);
                            }

                            connection.commit(commitError => {
                                if (commitError) {
                                    return rollback(commitError);
                                }

                                connection.release();

                                callback(null, {
                                    insertId: result.insertId,
                                    affectedRows: 1
                                });
                            });
                        }
                    );
                }
            );
        });
    });
};

// UPDATE COURSE AND GROUPS
exports.update = (id, course, callback) => {
    db.getConnection((connectionError, connection) => {
        if (connectionError) {
            return callback(connectionError);
        }

        connection.beginTransaction(beginError => {
            if (beginError) {
                connection.release();
                return callback(beginError);
            }

            const rollback = error => {
                connection.rollback(() => {
                    connection.release();
                    callback(error);
                });
            };

            connection.query(
                "SELECT id FROM courses WHERE id = ? FOR UPDATE",
                [id],
                (findError, rows) => {
                    if (findError) {
                        return rollback(findError);
                    }

                    if (!rows.length) {
                        return connection.commit(commitError => {
                            connection.release();

                            if (commitError) {
                                return callback(commitError);
                            }

                            callback(null, {
                                affectedRows: 0
                            });
                        });
                    }

                    const sql = `
                        UPDATE courses
                        SET
                            department_id = ?,
                            course_code = ?,
                            course_title = ?,
                            course_unit = ?,
                            course_type = ?,
                            level = ?,
                            semester = ?
                        WHERE id = ?
                    `;

                    connection.query(
                        sql,
                        [
                            course.department_id,
                            course.course_code,
                            course.course_title,
                            course.course_unit,
                            course.course_type,
                            course.level,
                            course.semester,
                            id
                        ],
                        updateError => {
                            if (updateError) {
                                return rollback(updateError);
                            }

                            connection.query(
                                "DELETE FROM course_groups WHERE course_id = ?",
                                [id],
                                deleteError => {
                                    if (deleteError) {
                                        return rollback(deleteError);
                                    }

                                    const groups = course.groups || [];

                                    if (!groups.length) {
                                        return rollback(
                                            new Error(
                                                "At least one course level is required."
                                            )
                                        );
                                    }

                                    const values = groups.map(group => [
                                        id,
                                        group.department_id,
                                        group.level
                                    ]);

                                    connection.query(
                                        `
                                            INSERT INTO course_groups (
                                                course_id,
                                                department_id,
                                                level
                                            )
                                            VALUES ?
                                        `,
                                        [values],
                                        groupError => {
                                            if (groupError) {
                                                return rollback(groupError);
                                            }

                                            connection.commit(commitError => {
                                                if (commitError) {
                                                    return rollback(commitError);
                                                }

                                                connection.release();

                                                callback(null, {
                                                    affectedRows: 1
                                                });
                                            });
                                        }
                                    );
                                }
                            );
                        }
                    );
                }
            );
        });
    });
};

// SAFE COURSE DELETION
exports.delete = (id, callback) => {
    db.getConnection((connectionError, connection) => {
        if (connectionError) return callback(connectionError);

        const rollback = error => {
            connection.rollback(() => {
                connection.release();
                callback(error);
            });
        };

        connection.beginTransaction(beginError => {
            if (beginError) {
                connection.release();
                return callback(beginError);
            }

            connection.query(
                "SELECT id FROM courses WHERE id = ? FOR UPDATE",
                [id],
                (findError, courses) => {
                    if (findError) return rollback(findError);

                    if (!courses.length) {
                        return rollback(
                            Object.assign(
                                new Error("Course not found"),
                                { code: "COURSE_NOT_FOUND" }
                            )
                        );
                    }

                    connection.query(
                        `
                            SELECT
                                (
                                    SELECT COUNT(*)
                                    FROM timetables
                                    WHERE course_id = ?
                                ) AS lectures,
                                (
                                    SELECT COUNT(*)
                                    FROM exam_timetables
                                    WHERE course_id = ?
                                ) AS exams
                        `,
                        [id, id],
                        (checkError, rows) => {
                            if (checkError) return rollback(checkError);

                            const usage = rows[0];

                            if (
                                Number(usage.lectures) > 0 ||
                                Number(usage.exams) > 0
                            ) {
                                return rollback(
                                    Object.assign(
                                        new Error("Course is already in use."),
                                        {
                                            code: "COURSE_IN_USE",
                                            lectures: Number(usage.lectures),
                                            exams: Number(usage.exams)
                                        }
                                    )
                                );
                            }

                            connection.query(
                                "DELETE FROM course_lecturers WHERE course_id = ?",
                                [id],
                                assignmentError => {
                                    if (assignmentError) {
                                        return rollback(assignmentError);
                                    }

                                    connection.query(
                                        "DELETE FROM courses WHERE id = ?",
                                        [id],
                                        (deleteError, result) => {
                                            if (deleteError) {
                                                return rollback(deleteError);
                                            }

                                            connection.commit(commitError => {
                                                if (commitError) {
                                                    return rollback(commitError);
                                                }

                                                connection.release();
                                                callback(null, result);
                                            });
                                        }
                                    );
                                }
                            );
                        }
                    );
                }
            );
        });
    });
};
