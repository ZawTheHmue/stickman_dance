JavaScript

const express = require("express");
const cors = require("cors");
const path = require("path");
const WebSocket = require("ws");
const http = require("http");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const CLIENT_DIR = path.join(__dirname, "client");

const ROOM = "stickman_dance";
const MAX_EVENTS = 500;
const RECONNECT_DELAY = 15000;

// =====================================
// MIDDLEWARE
// =====================================

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use(express.static(PUBLIC_DIR));
app.use("/client", express.static(CLIENT_DIR));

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

// =====================================
// FIREBASE REST CONFIG
// =====================================

function getFirebaseBaseURL() {
    const value = process.env.FIREBASE_DB_URL;

    if (!value) return null;

    return value
        .trim()
        .replace(/\/+$/, "")
        .replace(/\.json$/, "");
}

function firebaseURL(databasePath) {
    const baseURL = getFirebaseBaseURL();

    if (!baseURL) {
        throw new Error("FIREBASE_DB_URL is missing");
    }

    return `${baseURL}/${databasePath}.json`;
}

async function firebaseRequest(
    databasePath,
    method = "GET",
    data = null
) {
    const url = firebaseURL(databasePath);

    const options = {
        method,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
        const errorText = await response.text();

        throw new Error(
            `Firebase HTTP ${response.status}: ${errorText}`
        );
    }

    const text = await response.text();

    return text ? JSON.parse(text) : null;
}

// =====================================
// FIREBASE INITIALIZATION
// =====================================

async function initializeFirebase() {
    if (!process.env.FIREBASE_DB_URL) {
        firebaseStatus = "not_configured";
        console.log("FIREBASE_DB_URL is missing.");
        return;
    }

    firebaseStatus = "connecting";

    try {
        await firebaseRequest(
            `${ROOM}/settings`,
            "GET"
        );

        firebaseStatus = "connected";
        console.log("Firebase REST API connected.");

    } catch (error) {
        firebaseStatus = "error";

        console.error(
            "Firebase connection failed:",
            error.message
        );
    }
}

// =====================================
// FIREBASE EVENT STORAGE
// =====================================

async function saveEventToFirebase(item) {
    if (firebaseStatus !== "connected") return;

    try {
        await firebaseRequest(
            `${ROOM}/events/${item.id}`,
            "PUT",
            item
        );

    } catch (error) {
        firebaseStatus = "error";

        console.error(
            "Firebase event save failed:",
            error.message
        );
    }
}

// =====================================
// EVENT QUEUE
// =====================================

function addEvent(event, source = "manual") {
    const item = {
        id: nextEventId++,
        source,
        receivedAt: Date.now(),
        event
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
    if (
        shuttingDown ||
        reconnecting ||
        tiktokSocket
    ) {
        return;
    }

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
        tiktokSocket = null;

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

function sendEvents(req, res) {
    const parsedAfter = Number.parseInt(
        req.query.after,
        10
    );

    const after = Number.isFinite(parsedAfter)
        ? Math.max(0, parsedAfter)
        : 0;

    const events = eventQueue.filter(
        item => item.id > after
    );

    res.json({
        success: true,
        events,
        latestEventId: nextEventId - 1
    });
}

app.get("/api/events", sendEvents);
app.get("/api/stickman/events", sendEvents);

// =====================================
// GET SETTINGS
// =====================================

async function getSettings(req, res) {
    if (firebaseStatus !== "connected") {
        return res.status(503).json({
            success: false,
            message: "Firebase is not connected"
        });
    }

    try {
        const settings = await firebaseRequest(
            `${ROOM}/settings`,
            "GET"
        );

        res.json({
            success: true,
            settings: settings || {}
        });

    } catch (error) {
        console.error(
            "Settings load failed:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Unable to load settings"
        });
    }
}

app.get("/api/settings", getSettings);
app.get("/api/stickman/settings", getSettings);

// =====================================
// SAVE SETTINGS
// =====================================

async function saveSettings(req, res) {
    if (firebaseStatus !== "connected") {
        return res.status(503).json({
            success: false,
            message: "Firebase is not connected"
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
        await firebaseRequest(
            `${ROOM}/settings`,
            "PATCH",
            req.body
        );

        res.json({
            success: true,
            message: "Settings saved"
        });

    } catch (error) {
        console.error(
            "Settings save failed:",
            error.message
        );

        res.status(500).json({
            success: false,
            message: "Unable to save settings"
        });
    }
}

app.put("/api/settings", saveSettings);
app.put("/api/stickman/settings", saveSettings);

// =====================================
// START SERVER
// =====================================

server.listen(PORT, async () => {
    console.log(
        `Stickman Dance running on port ${PORT}`
    );

    console.log("Display: /");
    console.log("Setting: /setting");
    console.log("Client assets: /client/");

    await initializeFirebase();

    connectTikTok();
});

// =====================================
// SHUTDOWN
// =====================================

function shutdown() {
    if (shuttingDown) return;

    shuttingDown = true;

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    if (tiktokSocket) {
        tiktokSocket.close();
        tiktokSocket = null;
    }

    server.close(() => {
        process.exit(0);
    });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
