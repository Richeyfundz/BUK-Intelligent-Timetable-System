
const mysql = require("mysql2");
const fs = require("fs");
require("dotenv").config();

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  ssl: {
    ca: fs.readFileSync("/etc/secrets/raff-ca.crt"),
  },

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
});

db.on("connection", (connection) => {
  connection.on("error", (err) => {
    console.error("❌ MySQL Connection Error:", err.message);
  });
});

db.getConnection((err, connection) => {
  if (err) {
    console.error(
      "❌ MySQL Connection Failed:",
      err.message
    );
    return;
  }

  console.log("✅ MySQL Connected Successfully");
  connection.release();
});

module.exports = db;
