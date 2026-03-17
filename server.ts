import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const db = new Database("chorus.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    section TEXT NOT NULL,
    phone TEXT,
    status TEXT DEFAULT 'Active',
    join_date TEXT DEFAULT CURRENT_DATE,
    remarks TEXT
  );

  CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT,
    location TEXT,
    remarks TEXT,
    include_in_stats INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    remarks TEXT,
    FOREIGN KEY (activity_id) REFERENCES activities (id),
    FOREIGN KEY (member_id) REFERENCES members (id)
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL,
    section TEXT
  );
`);

// Seed initial users
const defaultPassword = "123";
const ensureUser = (username: string, role: string, section: string | null) => {
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  if (!user) {
    db.prepare("INSERT INTO users (username, password, role, section) VALUES (?, ?, ?, ?)").run(username, defaultPassword, role, section);
  }
};

ensureUser("conductor", "SuperAdmin", null);
ensureUser("admin", "Admin", null);

const sections = ["女高音", "女低音", "男高音", "男低音", "民乐队", "管乐队", "女小合", "男小合", "朗诵组", "模特组"];
sections.forEach(s => {
  ensureUser(`${s}_leader`, "SectionLeader", s);
});

// Check if remarks column exists in members table
const tableInfo = db.prepare("PRAGMA table_info(members)").all() as any[];
if (!tableInfo.some(col => col.name === 'remarks')) {
  db.exec("ALTER TABLE members ADD COLUMN remarks TEXT");
}

// Check if password column exists in users table
const userTableInfo = db.prepare("PRAGMA table_info(users)").all() as any[];
if (!userTableInfo.some(col => col.name === 'password')) {
  db.exec("ALTER TABLE users ADD COLUMN password TEXT DEFAULT '123'");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  
  // Auth
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password) as any;
    if (user) {
      const { password, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } else {
      res.status(401).json({ error: "用户名或密码错误" });
    }
  });

  app.get("/api/users", (req, res) => {
    const users = db.prepare("SELECT id, username, role, section FROM users").all();
    res.json(users);
  });

  app.post("/api/users/reset-password", (req, res) => {
    const { userId, newPassword } = req.body;
    db.prepare("UPDATE users SET password = ? WHERE id = ?").run(newPassword, userId);
    res.json({ success: true });
  });

  app.post("/api/users/change-password", (req, res) => {
    const { userId, oldPassword, newPassword } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND password = ?").get(userId, oldPassword);
    if (user) {
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(newPassword, userId);
      res.json({ success: true });
    } else {
      res.status(401).json({ error: "旧密码错误" });
    }
  });

  // Members
  app.get("/api/members", (req, res) => {
    const { section } = req.query;
    let members;
    if (section && section !== 'All') {
      members = db.prepare("SELECT * FROM members WHERE section = ?").all(section);
    } else {
      members = db.prepare("SELECT * FROM members").all();
    }
    res.json(members);
  });

  app.post("/api/members", (req, res) => {
    const { name, section, phone, remarks } = req.body;
    const result = db.prepare("INSERT INTO members (name, section, phone, remarks) VALUES (?, ?, ?, ?)").run(name, section, phone, remarks);
    res.json({ id: result.lastInsertRowid });
  });

  app.put("/api/members/:id", (req, res) => {
    const { name, section, phone, status, remarks } = req.body;
    db.prepare("UPDATE members SET name = ?, section = ?, phone = ?, status = ?, remarks = ? WHERE id = ?").run(name, section, phone, status, remarks, req.params.id);
    res.json({ success: true });
  });

  // Activities
  app.get("/api/activities", (req, res) => {
    const activities = db.prepare("SELECT * FROM activities ORDER BY date DESC").all();
    res.json(activities);
  });

  app.post("/api/activities", (req, res) => {
    const { name, type, date, start_time, location, remarks } = req.body;
    const result = db.prepare("INSERT INTO activities (name, type, date, start_time, location, remarks) VALUES (?, ?, ?, ?, ?, ?)")
      .run(name, type, date, start_time, location, remarks);
    res.json({ id: result.lastInsertRowid });
  });

  // Attendance
  app.get("/api/attendance/:activityId", (req, res) => {
    const attendance = db.prepare("SELECT * FROM attendance WHERE activity_id = ?").all(req.params.activityId);
    res.json(attendance);
  });

  app.post("/api/attendance", (req, res) => {
    const records = req.body; // Array of { activity_id, member_id, status, remarks }
    const insert = db.prepare("INSERT OR REPLACE INTO attendance (activity_id, member_id, status, remarks) VALUES (?, ?, ?, ?)");
    const transaction = db.transaction((data) => {
      for (const record of data) {
        // Find existing record to update or insert new
        const existing = db.prepare("SELECT id FROM attendance WHERE activity_id = ? AND member_id = ?").get(record.activity_id, record.member_id) as { id: number } | undefined;
        if (existing) {
          db.prepare("UPDATE attendance SET status = ?, remarks = ? WHERE id = ?").run(record.status, record.remarks, existing.id);
        } else {
          insert.run(record.activity_id, record.member_id, record.status, record.remarks);
        }
      }
    });
    transaction(records);
    res.json({ success: true });
  });

  // Stats
  app.get("/api/stats/member/:memberId", (req, res) => {
    const stats = db.prepare(`
      SELECT 
        COUNT(*) as total_activities,
        SUM(CASE WHEN status = '出席' THEN 1 ELSE 0 END) as present_count,
        SUM(CASE WHEN status = '迟到' THEN 1 ELSE 0 END) as late_count,
        SUM(CASE WHEN status = '请假' OR status = '请假离境' THEN 1 ELSE 0 END) as leave_count,
        SUM(CASE WHEN status = '缺席' THEN 1 ELSE 0 END) as absent_count
      FROM attendance a
      JOIN activities act ON a.activity_id = act.id
      WHERE a.member_id = ? AND act.include_in_stats = 1
    `).get(req.params.memberId);
    res.json(stats);
  });

  app.get("/api/stats/overview", (req, res) => {
    const overview = db.prepare(`
      SELECT 
        m.section,
        COUNT(DISTINCT m.id) as member_count,
        SUM(CASE WHEN a.status = '出席' THEN 1 ELSE 0 END) as total_present,
        SUM(CASE WHEN a.status = '迟到' THEN 1 ELSE 0 END) as total_late,
        SUM(CASE WHEN a.status = '缺席' THEN 1 ELSE 0 END) as total_absent,
        COUNT(a.id) as total_records
      FROM members m
      LEFT JOIN attendance a ON m.id = a.member_id
      LEFT JOIN activities act ON a.activity_id = act.id
      WHERE act.include_in_stats = 1 OR act.id IS NULL
      GROUP BY m.section
    `).all();
    res.json(overview);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve("dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
