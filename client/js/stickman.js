(() => {
  "use strict";

  const canvas = document.getElementById("liveCanvas");
  if (!canvas) {
    console.error("Stickman: #liveCanvas not found");
    return;
  }

  const ctx = canvas.getContext("2d", { alpha: false });
  const W = canvas.width || 1080;
  const H = canvas.height || 1920;

  const MAX_DANCERS = 100;
  const dancers = new Map();
  const viewers = new Map();

  const LAYOUT = {
    door: { x: 875, y: 255, w: 155, h: 225 },
    danceFloor: { x: 135, y: 495, w: 735, h: 985 },
    leftSign: { x: 16, y: 540, w: 104, h: 890 },
    rightSign: { x: 960, y: 540, w: 104, h: 890 }
  };

  const DEFAULTS = {
    marquee: {
      enabled: true,
      text: "TikTok Live Stickman Dance",
      fontSize: 34,
      color: "#ffffff",
      background: "#222222"
    },
    text: {
      enabled: true,
      text: "",
      fontSize: 30,
      color: "#ffffff",
      background: "#333333"
    },
    gifts: [],
    comments: [],
    music: {
      enabled: false,
      volume: 0.5,
      url: ""
    }
  };

  const DANCE_STYLES = [
    "bounce", "sway", "spin", "jump", "wave",
    "robot", "shuffle", "twist", "hop", "lean",
    "clap", "step", "swing", "moonwalk", "disco",
    "run", "kick", "wiggle", "march", " freestyle"
  ];

  let config = loadSettings();
  let lastClockUpdate = 0;
  let clockText = "";
  let lastFrame = 0;
  let frameAccumulator = 0;
  let animationRunning = false;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function mergeSettings(base, incoming) {
    const result = clone(base);

    if (!incoming || typeof incoming !== "object") return result;

    for (const key of Object.keys(incoming)) {
      const value = incoming[key];

      if (Array.isArray(value)) {
        result[key] = clone(value);
      } else if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value)
      ) {
        result[key] = {
          ...(result[key] || {}),
          ...clone(value)
        };
      } else {
        result[key] = value;
      }
    }

    return result;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem("stickman_settings_v1");
      return mergeSettings(DEFAULTS, raw ? JSON.parse(raw) : {});
    } catch (error) {
      console.warn("Stickman settings load failed:", error);
      return clone(DEFAULTS);
    }
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function normalizeUserId(data) {
    return String(
      data.userId ||
      data.uniqueId ||
      data.unique_id ||
      data.user?.uniqueId ||
      data.user?.id ||
      data.username ||
      data.nickname ||
      "viewer"
    );
  }

  function normalizeEvent(raw) {
    let data = raw?.detail || raw?.data || raw || {};

    if (data.event && typeof data.event === "object") {
      data = data.event;
    }

    if (data.data && typeof data.data === "object") {
      data = data.data;
    }

    const type = String(
      data.type ||
      data.eventType ||
      data.event ||
      ""
    ).toLowerCase();

    const user = data.user || {};

    return {
      ...data,
      type,
      userId: normalizeUserId(data),
      username:
        data.username ||
        data.nickname ||
        user.nickname ||
        user.uniqueId ||
        "Viewer",
      avatar:
        data.avatar ||
        data.avatarUrl ||
        data.profilePictureUrl ||
        user.avatarUrl ||
        user.profilePictureUrl ||
        "",
      comment:
        data.comment ||
        data.text ||
        data.content ||
        "",
      giftName:
        data.giftName ||
        data.gift ||
        data.name ||
        "Gift",
      giftCount: Number(data.giftCount || data.repeatCount || 1)
    };
  }

  class StickmanDancer {
    constructor(user, styleIndex = null) {
      this.id = user.id;
      this.name = user.name || "Viewer";
      this.avatarUrl = user.avatar || "";
      this.style = DANCE_STYLES[
        styleIndex === null
          ? Math.floor(Math.random() * DANCE_STYLES.length)
          : styleIndex % DANCE_STYLES.length
      ];

      this.x = random(230, 790);
      this.y = random(760, 1320);
      this.targetX = random(220, 800);
      this.targetY = random(780, 1330);

      this.scale = random(0.8, 1.15);
      this.phase = random(0, Math.PI * 2);
      this.speed = random(0.7, 1.5);
      this.rotation = 0;
      this.age = 0;
      this.opacity = 1;
      this.color = `hsl(${Math.floor(random(0, 360))}, 75%, 55%)`;

      this.image = null;
      this.imageLoaded = false;

      if (this.avatarUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          this.image = img;
          this.imageLoaded = true;
        };
        img.onerror = () => {
          this.imageLoaded = false;
        };
        img.src = this.avatarUrl;
      }
    }

    update(dt) {
      this.age += dt;
      this.phase += 0.08 * this.speed * dt;

      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;

      this.x += dx * 0.012 * dt;
      this.y += dy * 0.012 * dt;

      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        this.targetX = random(220, 800);
        this.targetY = random(780, 1330);
      }

      if (this.leaving) {
        this.opacity -= 0.04 * dt;
      }
    }

    draw(ctx) {
      const t = this.phase;
      const s = this.scale;
      const bounce = Math.sin(t * 2) * 15;
      const sway = Math.sin(t) * 0.18;

      ctx.save();
      ctx.translate(this.x, this.y + bounce);
      ctx.rotate(sway);
      ctx.scale(s, s);
      ctx.globalAlpha = Math.max(0, this.opacity);

      const headY = -105;
      const bodyTop = -70;
      const bodyBottom = 20;

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(0, 85, 42, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Avatar or stickman head
      if (this.imageLoaded && this.image) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, headY, 27, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.image, -27, headY - 27, 54, 54);
        ctx.restore();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#202020";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, headY, 25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.strokeStyle = "#202020";
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Body
      ctx.beginPath();
      ctx.moveTo(0, bodyTop);
      ctx.lineTo(0, bodyBottom);
      ctx.stroke();

      let leftArm = -Math.sin(t) * 38;
      let rightArm = Math.sin(t + 1) * 38;
      let leftLeg = Math.sin(t + 1) * 35;
      let rightLeg = Math.sin(t) * 35;

      switch (this.style) {
        case "jump":
          leftArm = -65;
          rightArm = 65;
          leftLeg = -35;
          rightLeg = 35;
          break;
        case "robot":
          leftArm = Math.sin(t * 2) * 18 - 45;
          rightArm = Math.sin(t * 2) * 18 + 45;
          break;
        case "clap":
          leftArm = 25 + Math.sin(t * 3) * 8;
          rightArm = -25 - Math.sin(t * 3) * 8;
          break;
        case "spin":
          ctx.rotate(Math.sin(t) * 0.3);
          break;
        case "moonwalk":
          leftLeg = Math.sin(t) * 12;
          rightLeg = -Math.sin(t) * 12;
          break;
        case "disco":
          leftArm = -75;
          rightArm = 25;
          break;
        case "kick":
          leftLeg = -60;
          rightLeg = 10;
          break;
        case "march":
          leftLeg = Math.sin(t * 2) * 40;
          rightLeg = -Math.sin(t * 2) * 40;
          break;
      }

      // Arms
      ctx.beginPath();
      ctx.moveTo(0, -55);
      ctx.lineTo(-42 + leftArm, -5);
      ctx.moveTo(0, -55);
      ctx.lineTo(42 + rightArm, -5);
      ctx.stroke();

      // Legs
      ctx.beginPath();
      ctx.moveTo(0, bodyBottom);
      ctx.lineTo(-25 + leftLeg, 75);
      ctx.moveTo(0, bodyBottom);
      ctx.lineTo(25 + rightLeg, 75);
      ctx.stroke();

      // Username
      ctx.fillStyle = "#171717";
      ctx.font = "bold 20px Arial";
      ctx.textAlign = "center";
      ctx.fillText(this.name.slice(0, 16), 0, 120);

      ctx.restore();
    }
  }

  function createDancer(user) {
    const id = String(user.id);

    if (dancers.has(id)) {
      dancers.delete(id);
    }

    // Enforce the 100-dancer limit before adding another dancer.
    while (dancers.size >= MAX_DANCERS) {
      const oldestId = dancers.keys().next().value;
      if (oldestId === undefined) break;
      dancers.delete(oldestId);
    }

    const dancer = new StickmanDancer(user);
    dancers.set(id, dancer);
    return dancer;
  }

  function updateViewer(id, patch) {
    const current = viewers.get(id) || {
      id,
      name: "Viewer",
      avatar: "",
      followed: false,
      liked: false,
      joinedAt: Date.now()
    };

    Object.assign(current, patch);
    viewers.set(id, current);

    return current;
  }

  function maybeCreateDancer(viewer) {
    if (viewer.followed && viewer.liked) {
      createDancer({
        id: viewer.id,
        name: viewer.name,
        avatar: viewer.avatar
      });
    }
  }

  function handleStickmanEvent(raw) {
    const ev = normalizeEvent(raw);
    const id = ev.userId;

    if (!ev.type) return;

    const viewer = updateViewer(id, {
      name: ev.username,
      avatar: ev.avatar || viewers.get(id)?.avatar || ""
    });

    switch (ev.type) {
      case "join":
      case "viewer":
      case "member":
      case "roomuser":
        maybeCreateDancer(viewer);
        break;

      case "follow":
      case "followed":
        viewer.followed = true;
        maybeCreateDancer(viewer);
        break;

      case "like":
      case "liked":
        viewer.liked = true;
        maybeCreateDancer(viewer);
        break;

      case "comment":
      case "chat":
      case "message":
        showComment(ev);
        break;

      case "gift":
      case "gifted":
        showGift(ev);
        break;

      case "reset":
        dancers.clear();
        viewers.clear();
        break;

      default:
        break;
    }
  }

  function showComment(ev) {
    const text = ev.comment;
    if (!text) return;

    const el = document.getElementById("textOverlay");
    if (!el) return;

    el.textContent = `${ev.username}: ${text}`;
    el.style.display = "block";
  }

  function showGift(ev) {
    const marquee = document.getElementById("marqueeOverlay");
    if (!marquee) return;

    const previous = marquee.textContent;
    const giftText = `${ev.username} ပေးပို့သော ${ev.giftName} × ${ev.giftCount}`;

    marquee.textContent = giftText;
    marquee.style.display = "block";

    window.clearTimeout(showGift._timer);
    showGift._timer = window.setTimeout(() => {
      marquee.textContent =
        config.marquee?.text || previous || "";
      renderOverlays();
    }, 5000);
  }

  function drawBackground() {
    ctx.fillStyle = "#f7f1df";
    ctx.fillRect(0, 0, W, H);

    // Notebook paper lines
    ctx.strokeStyle = "rgba(90,140,190,0.22)";
    ctx.lineWidth = 2;

    for (let y = 90; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(220,90,90,0.45)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(125, 0);
    ctx.lineTo(125, H);
    ctx.stroke();

    drawClock();
    drawDoor();
    drawSignBars();
  }

  function drawClock() {
    const now = Date.now();

    if (now - lastClockUpdate > 1000) {
      lastClockUpdate = now;
      clockText = new Intl.DateTimeFormat("my-MM", {
        dateStyle: "medium",
        timeStyle: "medium"
      }).format(new Date());
    }

    ctx.fillStyle = "#242424";
    ctx.font = "bold 27px Arial";
    ctx.textAlign = "left";
    ctx.fillText(clockText, 155, 80);
  }

  function drawDoor() {
    const d = LAYOUT.door;

    ctx.save();

    ctx.fillStyle = "#b77b43";
    ctx.strokeStyle = "#57391f";
    ctx.lineWidth = 9;
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.strokeRect(d.x, d.y, d.w, d.h);

    ctx.strokeStyle = "#e6bd7b";
    ctx.lineWidth = 5;
    ctx.strokeRect(d.x + 15, d.y + 15, d.w - 30, d.h - 30);

    ctx.fillStyle = "#f5d47e";
    ctx.beginPath();
    ctx.arc(d.x + d.w - 25, d.y + d.h / 2, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSignBars() {
    drawSignBar(
      LAYOUT.leftSign,
      "#f1d36d",
      "COMMENT"
    );

    drawSignBar(
      LAYOUT.rightSign,
      "#f0a35d",
      "GIFT / DANCE"
    );
  }

  function drawSignBar(rect, color, title) {
    ctx.save();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#443b31";
    ctx.lineWidth = 5;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    ctx.translate(rect.x + rect.w / 2, rect.y + 25);
    ctx.rotate(Math.PI / 2);

    ctx.fillStyle = "#272727";
    ctx.font = "bold 22px Arial";
    ctx.textAlign = "center";
    ctx.fillText(title, 0, 0);

    ctx.restore();
  }

  function renderDancers(dt) {
    const list = Array.from(dancers.values());

    list.sort((a, b) => a.y - b.y);

    for (const dancer of list) {
      dancer.update(dt);
      dancer.draw(ctx);

      if (dancer.opacity <= 0) {
        dancers.delete(dancer.id);
      }
    }
  }

  function animate(timestamp) {
    if (!animationRunning) return;

    requestAnimationFrame(animate);

    if (!lastFrame) lastFrame = timestamp;

    const elapsed = Math.min(timestamp - lastFrame, 100);
    lastFrame = timestamp;

    frameAccumulator += elapsed;

    // Render at approximately 30 FPS.
    if (frameAccumulator < 33) return;

    const dt = frameAccumulator / 16.67;
    frameAccumulator = 0;

    drawBackground();
    renderDancers(dt);
  }

  function renderOverlays() {
    const marquee = document.getElementById("marqueeOverlay");
    const text = document.getElementById("textOverlay");

    if (marquee) {
      marquee.textContent = config.marquee?.text || "";
      marquee.style.display =
        config.marquee?.enabled === false ? "none" : "block";

      if (config.marquee?.color) {
        marquee.style.color = config.marquee.color;
      }
      if (config.marquee?.background) {
        marquee.style.background = config.marquee.background;
      }
      if (config.marquee?.fontSize) {
        marquee.style.fontSize = `${config.marquee.fontSize}px`;
      }
    }

    if (text) {
      text.textContent = config.text?.text || "";
      text.style.display =
        config.text?.enabled === false || !config.text?.text
          ? "none"
          : "block";

      if (config.text?.color) {
        text.style.color = config.text.color;
      }
      if (config.text?.background) {
        text.style.background = config.text.background;
      }
      if (config.text?.fontSize) {
        text.style.fontSize = `${config.text.fontSize}px`;
      }
    }

    renderSignSettings("gift", config.gifts);
    renderSignSettings("comment", config.comments);
    applyMusicSettings();
  }

  function renderSignSettings(kind, items) {
    const list = Array.isArray(items) ? items : [];

    for (let i = 0; i < 12; i++) {
      const element = document.getElementById(`${kind}Sign${i}`);
      if (!element) continue;

      const item = list[i];

      if (!item) {
        element.style.display = "none";
        continue;
      }

      element.style.display =
        item.enabled === false ? "none" : "block";

      if (item.text !== undefined) {
        element.textContent = item.text;
      }

      if (item.color) element.style.color = item.color;
      if (item.background) {
        element.style.background = item.background;
      }
    }
  }

  function applyMusicSettings() {
    const audio = document.getElementById("stickmanMusic");
    if (!audio) return;

    const music = config.music || {};

    audio.volume = Math.max(
      0,
      Math.min(1, Number(music.volume ?? 0.5))
    );

    if (music.url && audio.src !== music.url) {
      audio.src = music.url;
    }

    if (music.enabled && music.url) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  function applySettings(incoming) {
    config = mergeSettings(config, incoming || {});

    try {
      localStorage.setItem(
        "stickman_settings_v1",
        JSON.stringify(config)
      );
    } catch (error) {
      console.warn("Could not save settings locally:", error);
    }

    renderOverlays();
  }

  function setupEditMode() {
    const params = new URLSearchParams(location.search);
    if (params.get("edit") !== "1") return;

    const hint = document.getElementById("editHint");
    if (hint) hint.style.display = "block";

    const movableIds = [
      "marqueeOverlay",
      "textOverlay",
      "giftSign0",
      "giftSign1",
      "commentSign0",
      "commentSign1"
    ];

    for (const id of movableIds) {
      const el = document.getElementById(id);
      if (!el) continue;

      el.style.outline = "2px dashed #e04b4b";
      el.style.cursor = "move";
      el.style.touchAction = "none";

      let startX = 0;
      let startY = 0;
      let originalLeft = 0;
      let originalTop = 0;

      el.addEventListener("pointerdown", (event) => {
        event.preventDefault();

        const rect = el.getBoundingClientRect();
        startX = event.clientX;
        startY = event.clientY;
        originalLeft = rect.left;
        originalTop = rect.top;

        el.setPointerCapture(event.pointerId);
      });

      el.addEventListener("pointerup", (event) => {
        if (!el.hasPointerCapture(event.pointerId)) return;

        const dx = event.clientX - startX;
        const dy = event.clientY - startY;

        el.style.position = "fixed";
        el.style.left = `${originalLeft + dx}px`;
        el.style.top = `${originalTop + dy}px`;
        el.style.right = "auto";
        el.style.bottom = "auto";

        const positions = config.positions || {};
        positions[id] = {
          left: el.style.left,
          top: el.style.top
        };
        config.positions = positions;

        try {
          localStorage.setItem(
            "stickman_settings_v1",
            JSON.stringify(config)
          );
        } catch (_) {}

        window.StickmanSync?.publishSettings?.(config);

        if (window.opener) {
          window.opener.postMessage({
            type: "stickman-config-update",
            config
          }, "*");
        }

        if (hint) {
          hint.textContent = "Position saved";
        }
      });
    }

    applySavedPositions();
  }

  function applySavedPositions() {
    const positions = config.positions || {};

    for (const [id, position] of Object.entries(positions)) {
      const el = document.getElementById(id);
      if (!el || !position) continue;

      el.style.position = "fixed";
      if (position.left) el.style.left = position.left;
      if (position.top) el.style.top = position.top;
      el.style.right = "auto";
      el.style.bottom = "auto";
    }
  }

  // The sync script owns BroadcastChannel, storage and server polling.
  // This file only handles the events it dispatches.
  window.addEventListener("stickman-event", (event) => {
    handleStickmanEvent(event);
  });

  window.addEventListener("stickman-settings-updated", (event) => {
    applySettings(event.detail || window.currentStickmanConfig || {});
  });

  window.handleStickmanEvent = handleStickmanEvent;
  window.renderOverlays = renderOverlays;
  window.currentStickmanConfig = config;

  renderOverlays();
  setupEditMode();

  animationRunning = true;
  requestAnimationFrame(animate);

  console.log("Stickman Dance initialized.");
})();
