
const express = require("express");
const cors = require("cors");
const path = require("path");
const WebSocket = require("ws");
const admin = require("firebase-admin");
const http = require("http");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const ROOM = "stickman_dance";
const MAX_EVENTS = 500;
const RECONNECT_DELAY = 15000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(PUBLIC_DIR));

// =====================================
// GLOBAL STATUS
// =====================================

let eventQueue = [];
let nextEventId = 1;

let tiktokSocket = null;
let tiktokStatus = "not_configured";
let firebaseStatus = "not_configured";

let reconnectTimer = null;
let shuttingDown = false;
let reconnecting = false;

let database = null;

// =====================================
// FIREBASE INITIALIZATION
// =====================================

function initializeFirebase() {
    const databaseURL = process.env.FIREBASE_DB_URL;
    const serviceAccountJSON =
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    if (!databaseURL || !serviceAccountJSON) {
        console.log("Firebase credentials are missing.");
        firebaseStatus = "not_configured";
        return;
    }

    try {
        const serviceAccount = JSON.parse(
            serviceAccountJSON
        );

        if (serviceAccount.private_key) {
            serviceAccount.private_key =
                serviceAccount.private_key.replace(/\\n/g, "\n");
        }

        if (!admin.apps.length) {
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                databaseURL: databaseURL
            });
        }

        database = admin.database();

        firebaseStatus = "connected";

        console.log("Firebase initialized.");

    } catch (error) {
        firebaseStatus = "error";

        console.error(
            "Firebase initialization failed:",
            error.message
        );
    }
}

// =====================================
// FIREBASE EVENT STORAGE
// =====================================

async function saveEventToFirebase(item) {
    if (!database) return;

    try {
        await database
            .ref(`${ROOM}/events/${item.id}`)
            .set(item);

    } catch (error) {
        console.error(
            "Firebase event save failed:",
            error.message
        );

        firebaseStatus = "error";
    }
}

// =====================================
// EVENT QUEUE
// =====================================

function addEvent(event, source = "manual") {
    const item = {
        id: nextEventId++,
        source: source,
        receivedAt: Date.now(),
        event: event
    };

    eventQueue.push(item);

    if (eventQueue.length > MAX_EVENTS) {
        eventQueue.shift();
    }

    saveEventToFirebase(item);

    return item;
}

// =====================================
// EULERSTREAM MESSAGE HANDLER
// =====================================

function processTikTokMessage(rawData) {
    try {
        const text = Buffer.isBuffer(rawData)
            ? rawData.toString("utf8")
            : String(rawData);

        const data = JSON.parse(text);

        if (data && Array.isArray(data.messages)) {
            for (const message of data.messages) {
                addEvent(message, "tiktok");
            }

            return;
        }

        if (Array.isArray(data)) {
            for (const message of data) {
                addEvent(message, "tiktok");
            }

            return;
        }

        if (data && typeof data === "object") {
            addEvent(data, "tiktok");
        }

    } catch (error) {
        console.error(
            "TikTok message parsing failed:",
            error.message
        );
    }
}

// =====================================
// EULERSTREAM CONNECTION
// =====================================

function connectTikTok() {
    if (shuttingDown || reconnecting) return;

    const apiKey = process.env.EULER_API_KEY;

    const username = (
        process.env.TIKTOK_USERNAME || ""
    ).replace(/^@/, "").trim();

    if (!apiKey || !username) {
        tiktokStatus = "not_configured";

        console.log(
            "EULER_API_KEY or TIKTOK_USERNAME is missing."
        );

        return;
    }

    reconnecting = true;
    tiktokStatus = "connecting";

    try {
        const wsUrl = new URL(
            "wss://ws.eulerstream.com"
        );

        wsUrl.searchParams.set("uniqueId", username);
        wsUrl.searchParams.set("apiKey", apiKey);

        const socket = new WebSocket(wsUrl.toString());

        tiktokSocket = socket;

        socket.on("open", () => {
            console.log("EulerStream connected.");

            tiktokStatus = "connected";
            reconnecting = false;
        });

        socket.on("message", (data) => {
            processTikTokMessage(data);
        });

        socket.on("error", (error) => {
            console.error(
                "EulerStream error:",
                error.message
            );

            tiktokStatus = "error";
        });

        socket.on("close", (code, reason) => {
            console.log(
                "EulerStream disconnected:",
                code,
                reason.toString()
            );

            tiktokStatus = "disconnected";
            reconnecting = false;
            tiktokSocket = null;

            scheduleReconnect();
        });

    } catch (error) {
        console.error(
            "EulerStream connection failed:",
            error.message
        );

        tiktokStatus = "error";
        reconnecting = false;

        scheduleReconnect();
    }
}

// =====================================
// RECONNECT
// =====================================

function scheduleReconnect() {
    if (shuttingDown || reconnectTimer) return;

    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectTikTok();
    }, RECONNECT_DELAY);
}

// =====================================
// DISPLAY PAGE
// =====================================

app.get("/", (req, res) => {
    res.sendFile(
        path.join(PUBLIC_DIR, "stickman_display.html")
    );
});

// =====================================
// SETTING PAGE
// =====================================

app.get("/setting", (req, res) => {
    res.sendFile(
        path.join(PUBLIC_DIR, "stickman_setting.html")
    );
});

// =====================================
// HEALTH API
// =====================================

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        uptime: Math.floor(process.uptime()),
        tiktok: tiktokStatus,
        firebase: firebaseStatus,
        queuedEvents: eventQueue.length
    });
});

// =====================================
// CONNECTION STATUS API
// =====================================

app.get("/api/status", (req, res) => {
    res.json({
        server: "connected",
        tiktok: tiktokStatus,
        firebase: firebaseStatus
    });
});

// =====================================
// RECEIVE MANUAL EVENT
// =====================================

app.post("/api/event", (req, res) => {
    if (
        !req.body ||
        typeof req.body !== "object" ||
        Array.isArray(req.body)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid event data"
        });
    }

    const item = addEvent(req.body, "manual");

    res.json({
        success: true,
        eventId: item.id
    });
});

// =====================================
// SEND EVENTS TO DISPLAY
// =====================================

app.get("/api/events", (req, res) => {
    const after = Math.max(
        0,
        Number.parseInt(req.query.after, 10) || 0
    );

    const events = eventQueue.filter(
        item => item.id > after
    );

    res.json({
        success: true,
        events: events,
        latestEventId: nextEventId - 1
    });
});

// =====================================
// GET SETTINGS
// =====================================

app.get("/api/settings", async (req, res) => {
    if (!database) {
        return res.status(503).json({
            success: false,
            message: "Firebase is not configured"
        });
    }

    try {
        const snapshot = await database
            .ref(`${ROOM}/settings`)
            .once("value");

        res.json({
            success: true,
            settings: snapshot.val() || {}
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Unable to load settings"
        });
    }
});

// =====================================
// SAVE SETTINGS
// =====================================

app.put("/api/settings", async (req, res) => {
    if (!database) {
        return res.status(503).json({
            success: false,
            message: "Firebase is not configured"
        });
    }

    const settingsToken = process.env.SETTINGS_ACCESS_TOKEN;

    if (
        !settingsToken ||
        req.headers["x-settings-token"] !== settingsToken
    ) {
        return res.status(403).json({
            success: false,
            message: "Settings access denied"
        });
    }

    if (
        !req.body ||
        typeof req.body !== "object" ||
        Array.isArray(req.body)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid settings"
        });
    }

    try {
        await database
            .ref(`${ROOM}/settings`)
            .update(req.body);

        res.json({
            success: true,
            message: "Settings saved"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Unable to save settings"
        });
    }
});

// =====================================
// START SERVER
// =====================================

initializeFirebase();

server.listen(PORT, () => {
    console.log(
        `Stickman Dance running on port ${PORT}`
    );

    console.log("Display: /");
    console.log("Setting: /setting");

    connectTikTok();
});

// =====================================
// SHUTDOWN
// =====================================

process.on("SIGTERM", () => {
    shuttingDown = true;

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
    }

    if (tiktokSocket) {
        tiktokSocket.close();
    }

    server.close(() => {
        process.exit(0);
    });
});

