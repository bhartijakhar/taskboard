const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
require('dotenv').config();

const dbFile = path.resolve(process.cwd(), process.env.DB_PATH || './taskboard.db');
const schemaFile = path.resolve(process.cwd(), './database/schema.sql');

const db = new Database(dbFile);
db.pragma('foreign_keys = ON');

const schemaSql = fs.readFileSync(schemaFile, 'utf8');
db.exec(schemaSql);

module.exports = db;