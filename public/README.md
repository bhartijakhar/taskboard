# TaskBoard – Kanban Task Management System

A full-stack Kanban task management web application built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, and **Vanilla HTML/CSS/JavaScript**.

## Features
- **Authentication:** User registration and login with `bcrypt` password hashing and `JWT` token authentication.
- **Boards & Role-Based Access:** Create boards (auto-generates *To Do*, *In Progress*, and *Done* columns), invite members by email, and manage owner/member permissions.
- **Columns & Tasks:** Add/rename/delete columns, create/edit/delete tasks with priority levels (`Low`, `Medium`, `High`), due dates, and member assignments.
- **Drag-and-Drop Reordering:** Move tasks across columns or reorder within a column backed by atomic SQLite transactions.
- **Search, Filter & Comments:** Real-time search by keyword, filter by priority or assignee, and collaborate via task comments.

## Tech Stack
- **Backend:** Node.js, Express, better-sqlite3, jsonwebtoken, bcrypt, dotenv, cors
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (Fetch API, HTML5 Drag & Drop)
- **Database:** SQLite3 with foreign key constraints

## Setup & Run Locally

1. **Install dependencies:**
   ```bash
   npm install