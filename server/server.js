const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 4000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "users.json");

app.use(cors());
app.use(express.json({ limit: "1mb" }));

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify({ users: [] }, null, 2), "utf8");
    }
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw || "{}");
    return { users: Array.isArray(parsed.users) ? parsed.users : [] };
  } catch (err) {
    return { users: [] };
  }
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function generateUnique001Id(users) {
  const existing = new Set(users.map((u) => String(u.id)));
  for (let attempt = 0; attempt < 200; attempt++) {
    let tail = "";
    for (let i = 0; i < 7; i++) {
      tail += String(crypto.randomInt(0, 10));
    }
    const candidate = "001" + tail;
    if (!existing.has(candidate)) return candidate;
  }
  return "001" + String(Date.now()).slice(-7);
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), s, 64).toString("hex");
  return `${s}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const parts = storedHash.split(":");
  const salt = parts[0];
  const expected = parts[1];
  const actualBuf = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expected, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function sanitizeUser(u) {
  return {
    id: String(u.id),
    name: String(u.name || ""),
    username: String(u.username || ""),
    friends: Array.isArray(u.friends) ? u.friends : []
  };
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, version: "0.1" });
});

app.post("/api/auth/register", (req, res) => {
  const name = String((req.body && req.body.name) || "").trim();
  const rawUsername = String((req.body && req.body.username) || "").trim();
  const password = String((req.body && req.body.password) || "");

  if (!name || !rawUsername || password.length < 4) {
    return res.status(400).json({ ok: false, error: "Invalid registration fields" });
  }

  const username = rawUsername.replace(/^@+/, "").toLowerCase();
  const db = readDb();

  const taken = db.users.some((u) => String(u.username || "").toLowerCase() === username);
  if (taken) {
    return res.status(409).json({ ok: false, error: "Username already exists" });
  }

  const newUser = {
    id: generateUnique001Id(db.users),
    name,
    username,
    passwordHash: hashPassword(password),
    friends: [],
    createdAt: Date.now()
  };

  db.users.push(newUser);
  writeDb(db);

  return res.status(201).json({ ok: true, user: sanitizeUser(newUser) });
});

app.post("/api/auth/login", (req, res) => {
  const identifier = String((req.body && (req.body.username || req.body.name)) || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  const password = String((req.body && req.body.password) || "");

  if (!identifier || !password) {
    return res.status(400).json({ ok: false, error: "Credentials required" });
  }

  const db = readDb();
  const user = db.users.find(
    (u) =>
      String(u.username || "").toLowerCase() === identifier ||
      String(u.name || "").toLowerCase() === identifier
  );

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ ok: false, error: "Invalid credentials" });
  }

  return res.json({ ok: true, user: sanitizeUser(user) });
});

app.get("/api/users/search", (req, res) => {
  const q = String((req.query && req.query.id) || "").replace(/\D/g, "").trim();
  if (!q) {
    return res.json({ ok: true, results: [] });
  }
  const db = readDb();
  const matches = db.users
    .filter((u) => String(u.id || "").includes(q))
    .slice(0, 15)
    .map((u) => ({
      id: String(u.id),
      name: String(u.name || ""),
      username: String(u.username || "")
    }));

  return res.json({ ok: true, results: matches });
});

app.post("/api/friends/add", (req, res) => {
  const ownerId = String((req.body && req.body.ownerId) || "").trim();
  const friendId = String((req.body && req.body.friendId) || "").trim();

  if (!ownerId || !friendId || ownerId === friendId) {
    return res.status(400).json({ ok: false, error: "Invalid friend request" });
  }

  const db = readDb();
  const owner = db.users.find((u) => String(u.id) === ownerId);
  const friend = db.users.find((u) => String(u.id) === friendId);

  if (!owner || !friend) {
    return res.status(404).json({ ok: false, error: "User not found" });
  }

  owner.friends = Array.isArray(owner.friends) ? owner.friends : [];
  const exists = owner.friends.some((f) => String(f.id) === String(friend.id));
  if (!exists) {
    owner.friends.unshift({
      id: String(friend.id),
      name: String(friend.name || ""),
      username: String(friend.username || ""),
      addedAt: Date.now()
    });
    writeDb(db);
  }

  return res.json({ ok: true, friends: owner.friends });
});

app.listen(PORT, () => {
  console.log(`ZAKI v0.1 server running at http://localhost:${PORT}`);
});
