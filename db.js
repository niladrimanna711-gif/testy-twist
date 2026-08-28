// db.js — picks MongoDB (durable, for Render) when MONGODB_URI is set, else local JSON file (for Termux testing).
if (process.env.MONGODB_URI) {
  module.exports = require("./db-mongo");
} else {
  module.exports = require("./db-file");
}
