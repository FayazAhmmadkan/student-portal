// ===================================
// 1. IMPORTS, CONSTANTS & ACCOUNTS
// ===================================

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const ROOT = __dirname;

// Load local secrets from .env when present (see .env.example; never committed).
const ENV_FILE = path.join(ROOT, ".env");

if (fs.existsSync(ENV_FILE)) {
    process.loadEnvFile(ENV_FILE);
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";

const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "school.db");

const SESSION_COOKIE = "eduportal_sid";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 60 * 1000;
const LOGIN_LIMIT = 8;
const BODY_LIMIT_BYTES = 100 * 1024;

// Passwords come from .env (ADMIN_PASSWORD, HEAD_PASSWORD) so no credentials
// live in this file. They only seed the database on first run; they are
// hashed before they touch disk and are never included in any HTTP response.
function requirePassword(name) {
    const value = process.env[name];

    if (typeof value !== "string" || value.length === 0) {
        console.error("Missing " + name + " in .env. Copy .env.example to .env and fill it in.");
        process.exit(1);
    }

    return value;
}

const SEED_ACCOUNTS = [
    {
        id: "admin",
        name: "Fayaz Ahmad",
        role: "administrator",
        title: "Administrator",
        email: "fayazahmadfa07@gmail.com",
        password: requirePassword("ADMIN_PASSWORD")
    },
    {
        id: "head",
        name: "Sana Malik",
        role: "head",
        title: "School Head",
        email: "head@eduportal.edu",
        password: requirePassword("HEAD_PASSWORD")
    }
];


// ===================================
// 2. DATABASE
// ===================================

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);

db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        role          TEXT NOT NULL,
        title         TEXT NOT NULL,
        email         TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
    );
`);

seedAccounts();

function seedAccounts() {
    const existing = db.prepare("SELECT COUNT(*) AS total FROM users").get().total;

    if (existing > 0) {
        return;
    }

    const insert = db.prepare(`
        INSERT INTO users (id, name, role, title, email, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    SEED_ACCOUNTS.forEach(function (account) {
        insert.run(
            account.id,
            account.name,
            account.role,
            account.title,
            account.email,
            hashPassword(account.password),
            new Date().toISOString()
        );
    });
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");

    return "scrypt$" + salt + "$" + hash;
}

function verifyPassword(password, stored) {
    const parts = String(stored || "").split("$");

    if (parts.length !== 3 || parts[0] !== "scrypt") {
        return false;
    }

    let actual = null;

    try {
        actual = crypto.scryptSync(password, parts[1], 64);
    } catch (error) {
        return false;
    }

    const expected = Buffer.from(parts[2], "hex");

    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function findUser(id) {
    return db.prepare("SELECT * FROM users WHERE id = ?").get(id) || null;
}

// Everything the browser is allowed to know about an account.
function publicUser(row) {
    return {
        id: row.id,
        name: row.name,
        role: row.role,
        title: row.title,
        email: row.email
    };
}


// ===================================
// 3. HTTP HELPERS
// ===================================

const SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin"
};

function sendJson(response, status, payload, extraHeaders) {
    const body = JSON.stringify(payload);

    response.writeHead(status, Object.assign({
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store"
    }, SECURITY_HEADERS, extraHeaders || {}));

    response.end(body);
}

function sendText(response, status, message) {
    response.writeHead(status, Object.assign({
        "Content-Type": "text/plain; charset=utf-8"
    }, SECURITY_HEADERS));

    response.end(message);
}

function readJson(request) {
    return new Promise(function (resolve, reject) {
        let size = 0;
        const chunks = [];

        request.on("data", function (chunk) {
            size += chunk.length;

            if (size > BODY_LIMIT_BYTES) {
                reject(new Error("Body too large"));
                request.destroy();
                return;
            }

            chunks.push(chunk);
        });

        request.on("end", function () {
            if (chunks.length === 0) {
                resolve({});
                return;
            }

            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch (error) {
                reject(new Error("Invalid JSON"));
            }
        });

        request.on("error", reject);
    });
}

function parseCookies(request) {
    const header = request.headers.cookie || "";
    const cookies = {};

    header.split(";").forEach(function (pair) {
        const index = pair.indexOf("=");

        if (index === -1) {
            return;
        }

        cookies[pair.slice(0, index).trim()] = decodeURIComponent(pair.slice(index + 1).trim());
    });

    return cookies;
}


// ===================================
// 4. SESSIONS
// ===================================

// Only a hash of the token is stored, so a leaked database cannot be replayed.
function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

function createSession(response, userId) {
    const token = crypto.randomBytes(32).toString("base64url");
    const now = Date.now();

    db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
        hashToken(token),
        userId,
        new Date(now).toISOString(),
        new Date(now + SESSION_TTL_MS).toISOString()
    );

    response.setHeader("Set-Cookie", [
        SESSION_COOKIE + "=" + token,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        "Max-Age=" + Math.floor(SESSION_TTL_MS / 1000)
    ].join("; "));
}

function endSession(request, response) {
    const token = parseCookies(request)[SESSION_COOKIE];

    if (token) {
        db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    }

    response.setHeader("Set-Cookie", SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function sessionFor(request) {
    const token = parseCookies(request)[SESSION_COOKIE];

    if (!token) {
        return null;
    }

    const row = db.prepare(`
        SELECT sessions.created_at AS started_at, users.*
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(hashToken(token), new Date().toISOString());

    if (!row) {
        return null;
    }

    return { user: publicUser(row), since: row.started_at };
}


// ===================================
// 5. LOGIN THROTTLING
// ===================================

// Small enough for one process: per-address counters that reset every minute.
const loginAttempts = new Map();

function isThrottled(address) {
    const now = Date.now();
    const entry = loginAttempts.get(address);

    if (!entry || now > entry.resetAt) {
        loginAttempts.set(address, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
        return false;
    }

    entry.count++;

    return entry.count > LOGIN_LIMIT;
}

function clearThrottle(address) {
    loginAttempts.delete(address);
}


// ===================================
// 6. API ROUTES
// ===================================

const routes = new Map();

function route(method, pathname, handler) {
    routes.set(method + " " + pathname, handler);
}

route("POST", "/api/login", async function (request, response) {
    const address = request.socket.remoteAddress || "unknown";

    if (isThrottled(address)) {
        sendJson(response, 429, { error: "Too many attempts. Wait a minute and try again." });
        return;
    }

    const body = await readJson(request);
    const accountId = typeof body.user === "string" ? body.user.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    const row = findUser(accountId);

    if (!row || !verifyPassword(password, row.password_hash)) {
        // The same message for both cases, so the form cannot be used to probe ids.
        sendJson(response, 401, { error: "That password does not match the selected account." });
        return;
    }

    clearThrottle(address);
    createSession(response, row.id);

    sendJson(response, 200, {
        user: publicUser(row),
        since: new Date().toISOString()
    });
});

route("POST", "/api/logout", async function (request, response) {
    endSession(request, response);
    sendJson(response, 200, { ok: true });
});

route("GET", "/api/me", async function (request, response) {
    const session = sessionFor(request);

    if (!session) {
        sendJson(response, 401, { error: "Not signed in." });
        return;
    }

    sendJson(response, 200, session);
});

route("GET", "/api/accounts", async function (request, response) {
    const session = sessionFor(request);

    if (!session) {
        sendJson(response, 401, { error: "Not signed in." });
        return;
    }

    const rows = db.prepare("SELECT * FROM users ORDER BY id").all();

    sendJson(response, 200, { accounts: rows.map(publicUser) });
});


// ===================================
// 7. STATIC FILES
// ===================================

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
};

// Anything that is not part of the shipped app stays private.
const PRIVATE_FILES = ["server.js", "package.json", "package-lock.json", ".gitignore"];
const PRIVATE_PREFIXES = [".git", ".vscode", ".qoder", "data", "node_modules"];

function isPrivate(relative) {
    const firstSegment = relative.split(path.sep)[0];

    return PRIVATE_PREFIXES.indexOf(firstSegment) !== -1 ||
        PRIVATE_FILES.indexOf(relative) !== -1 ||
        /\.db(-wal|-shm)?$/i.test(relative);
}

function serveStatic(request, response) {
    let pathname = "/";

    try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch (error) {
        sendText(response, 400, "Bad request");
        return;
    }

    if (pathname === "/") {
        pathname = "/index.html";
    }

    if (pathname === "/favicon.ico") {
        response.writeHead(204, SECURITY_HEADERS);
        response.end();
        return;
    }

    const filePath = path.join(ROOT, pathname);
    const relative = path.relative(ROOT, filePath);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        sendText(response, 403, "Forbidden");
        return;
    }

    if (isPrivate(relative)) {
        sendText(response, 404, "Not found");
        return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension];

    if (!contentType) {
        sendText(response, 404, "Not found");
        return;
    }

    fs.readFile(filePath, function (error, content) {
        if (error) {
            sendText(response, 404, "Not found");
            return;
        }

        response.writeHead(200, Object.assign({
            "Content-Type": contentType,
            "Content-Length": content.length,
            // The three app files change constantly during development.
            "Cache-Control": extension === ".jpg" || extension === ".png" || extension === ".webp"
                ? "public, max-age=86400"
                : "no-cache"
        }, SECURITY_HEADERS));

        response.end(content);
    });
}


// ===================================
// 8. SERVER
// ===================================

const server = http.createServer(async function (request, response) {
    const pathname = (function () {
        try {
            return new URL(request.url, "http://localhost").pathname;
        } catch (error) {
            return "";
        }
    })();

    if (!pathname.startsWith("/api/")) {
        serveStatic(request, response);
        return;
    }

    // One line per API call, so a login that never arrives is visible here.
    response.on("finish", function () {
        console.log("api  " + request.method + " " + pathname + " -> " + response.statusCode);
    });

    const handler = routes.get(request.method + " " + pathname);

    if (!handler) {
        sendJson(response, 404, { error: "Unknown endpoint." });
        return;
    }

    try {
        await handler(request, response);
    } catch (error) {
        const status = error.message === "Invalid JSON" || error.message === "Body too large" ? 400 : 500;

        if (status === 500) {
            console.error("Unhandled error on " + pathname + ":", error);
        }

        sendJson(response, status, { error: status === 400 ? error.message : "Something went wrong." });
    }
});

server.on("error", function (error) {
    if (error.code === "EADDRINUSE") {
        console.error("Port " + PORT + " is already in use. Stop the other server or set PORT.");
        process.exit(1);
    }

    throw error;
});

server.listen(PORT, HOST, function () {
    console.log("EduPortal is running at http://" + HOST + ":" + PORT);
    console.log("Accounts: " + SEED_ACCOUNTS.map(function (account) {
        return account.id;
    }).join(", ") + " (demo passwords, change before deploying)");
});

function shutdown() {
    server.close();
    db.close();
    process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
