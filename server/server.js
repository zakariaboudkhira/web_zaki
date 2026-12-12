const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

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
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.users) ? parsed : { users: [] };
  } catch (e) {
    return { users: [] };
  }
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function generateUniqueId(users) {
  const used = new Set(users.map((u) => String(u.id)));
  for (let i = 0; i < 200; i++) {
    let tail = "";
    for (let j = 0; j < 7; j++) {
      tail += String(Math.floor(Math.random() * 10));
    }
    const candidate = "001" + tail;
    if (!used.has(candidate)) return candidate;
  }
  return "001" + String(Date.now()).slice(-7);
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/api/users", (req, res) => {
  const db = readDb();
  const safeUsers = db.users.map((u) => ({
    id: String(u.id),
    name: String(u.name || ""),
    username: String(u.username || ""),
    friends: Array.isArray(u.friends) ? u.friends : []
  }));
  res.json({ users: safeUsers });
});

app.post("/api/auth/register", (req, res) => {
  const name = String(req.body.name || "").trim();
  const username = String(req.body.username || "").trim().replace(/^@+/, "");
  const password = String(req.body.password || "");

  if (!name || !username || !password) {
    return res.status(400).json({ error: "Missing fields" });
  }

  const db = readDb();
  const exists = db.users.find(
    (u) => String(u.username || "").toLowerCase() === username.toLowerCase()
  );
  if (exists) {
    return res.status(409).json({ error: "Username already exists" });
  }

  const newUser = {
    id: generateUniqueId(db.users),
    name,
    username: username.toLowerCase(),
    password,
    friends: []
  };

  db.users.push(newUser);
  writeDb(db);

  return res.status(201).json({
    user: {
      id: newUser.id,
      name: newUser.name,
      username: newUser.username,
      friends: newUser.friends
    }
  });
});

app.post("/api/auth/login", (req, res) => {
  const identifier = String(req.body.identifier || req.body.username || "").trim().replace(/^@+/, "");
  const password = String(req.body.password || "");

  const db = readDb();
  const found = db.users.find(
    (u) =>
      String(u.username || "").toLowerCase() === identifier.toLowerCase() ||
      String(u.name || "").toLowerCase() === identifier.toLowerCase()
  );

  if (!found) {
    return res.status(404).json({ error: "Account not found" });
  }
  if (found.password !== password) {
    return res.status(401).json({ error: "Invalid password" });
  }

  return res.json({
    user: {
      id: found.id,
      name: found.name,
      username: found.username,
      friends: Array.isArray(found.friends) ? found.friends : []
    }
  });
});

app.post("/api/friends/add", (req, res) => {
  const userId = String(req.body.userId || "").trim();
  const friendId = String(req.body.friendId || "").trim();

  const db = readDb();
  const me = db.users.find((u) => String(u.id) === userId);
  const target = db.users.find((u) => String(u.id) === friendId);

  if (!me || !target) {
    return res.status(404).json({ error: "User not found" });
  }
  if (me.id === target.id) {
    return res.status(400).json({ error: "Cannot add self" });
  }

  me.friends = Array.isArray(me.friends) ? me.friends : [];
  if (!me.friends.some((f) => String(f.id) === String(target.id))) {
    me.friends.unshift({
      id: target.id,
      name: target.name,
      username: target.username,
      addedAt: Date.now()
    });
    writeDb(db);
  }

  return res.json({ friends: me.friends });
});

app.listen(PORT, () => {
  console.log("ZAKI server listening on port " + PORT);
});
