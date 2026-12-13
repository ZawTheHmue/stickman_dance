
const canvas = document.getElementById('liveCanvas');
const ctx = canvas.getContext('2d');

// ==========================================
// 1. LAYOUT COORDINATES
// ==========================================
const LAYOUT = {
  door: { x: 875, y: 255, w: 155, h: 225 },
  danceFloor: { x: 135, y: 495, w: 735, h: 985 },
  leftSign: { x: 16, y: 540, w: 104, h: 890 },
  rightSign: { x: 960, y: 540, w: 104, h: 890 }
};

const COMMENT_COLOR_SIGNS = [
  { label: 'နီ', color: '#d32f2f' },
  { label: 'ပြာ', color: '#1976d2' },
  { label: 'စိမ်း', color: '#2e7d32' },
  { label: 'ခရမ်း', color: '#7b1fa2' },
  { label: 'လိမ္မော်', color: '#ef6c00' },
  { label: 'စိမ်းပြာ', color: '#00838f' },
  { label: 'ပန်းရင့်', color: '#c2185b' }
];

const GIFT_DANCE_SIGNS = [
  { label: 'လှိုင်း', styleIndex: 1, icon: '〰️' },
  { label: 'ဒစ်စကို', styleIndex: 2, icon: '🕺' },
  { label: 'ခုန်ပေါက်', styleIndex: 3, icon: '⬆️' },
  { label: 'ခြေကန်', styleIndex: 4, icon: '🦵' },
  { label: 'လက်မြှောက်', styleIndex: 5, icon: '🙌' },
  { label: 'လှည့်ကွက်', styleIndex: 6, icon: '🌀' },
  { label: 'ဟစ်ဟော့', styleIndex: 7, icon: '🔥' }
];

// ==========================================
// 2. NOTEBOOK PAPER BACKGROUND
// ==========================================
const bgCanvas = document.createElement('canvas');
bgCanvas.width = 1080;
bgCanvas.height = 1920;
const bgCtx = bgCanvas.getContext('2d');

function buildNotebookBackground() {
  bgCtx.fillStyle = '#fcf9f0';
  bgCtx.fillRect(0, 0, 1080, 1920);

  for (let i = 0; i < 4500; i++) {
    const gx = Math.random() * 1080;
    const gy = Math.random() * 1920;

    bgCtx.fillStyle = Math.random() > 0.5
      ? 'rgba(180,165,140,0.08)'
      : 'rgba(255,255,255,0.25)';

    bgCtx.fillRect(gx, gy, 2, 2);
  }

  const topMargin = 220;
  const lineSpacing = 52;

  bgCtx.strokeStyle = 'rgba(92, 148, 212, 0.42)';
  bgCtx.lineWidth = 2;

  for (let y = topMargin; y < 1880; y += lineSpacing) {
    bgCtx.beginPath();
    bgCtx.moveTo(0, y);
    bgCtx.lineTo(1080, y);
    bgCtx.stroke();
  }

  bgCtx.strokeStyle = 'rgba(218, 56, 56, 0.72)';
  bgCtx.lineWidth = 3;
  bgCtx.beginPath();
  bgCtx.moveTo(118, 0);
  bgCtx.lineTo(118, 1920);
  bgCtx.stroke();

  bgCtx.lineWidth = 1.5;
  bgCtx.beginPath();
  bgCtx.moveTo(126, 0);
  bgCtx.lineTo(126, 1920);
  bgCtx.stroke();

  bgCtx.strokeStyle = 'rgba(80, 80, 80, 0.35)';
  bgCtx.lineWidth = 2;
  bgCtx.beginPath();
  bgCtx.moveTo(810, 195);
  bgCtx.lineTo(1030, 195);
  bgCtx.stroke();

  bgCtx.fillStyle = 'rgba(70, 70, 70, 0.55)';
  bgCtx.font = 'bold 22px "Segoe UI", sans-serif';
  bgCtx.fillText('DATE:', 815, 185);
}

buildNotebookBackground();

function drawMyanmarDateTime() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yangon',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());

  const get = t => parts.find(p => p.type === t)?.value || '';

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = 'italic 22px "Segoe UI",sans-serif';
  ctx.fillStyle = '#333';
  ctx.fillText(
    `${get('day')}/${get('month')}/${get('year')}`,
    875,
    185
  );

  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#c62828';
  ctx.fillText(
    `${get('hour')}:${get('minute')}:${get('second')}`,
    815,
    222
  );

  ctx.font = '14px "Segoe UI",sans-serif';
  ctx.fillStyle = '#333';
  ctx.fillText('(GMT +6:30)', 970, 222);

  ctx.restore();
}

// ==========================================
// 3. HELPER FUNCTIONS
// ==========================================
function formatShortName(rawName) {
  const clean = (rawName || 'User').trim();
  return clean.slice(0, 3) + '...' + clean.slice(-1);
}

function drawSketchLine(
  c,
  x1,
  y1,
  x2,
  y2,
  color = '#2b2b2b',
  width = 3
) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();

  c.globalAlpha = 0.35;
  c.lineWidth = width * 0.6;
  c.beginPath();
  c.moveTo(x1 + 1.5, y1 - 1);
  c.lineTo(x2 - 1, y2 + 1.5);
  c.stroke();
  c.restore();
}

function drawRoundedRect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

// ==========================================
// 4. PENCIL DOOR & SIGN BARS
// ==========================================
let doorOpenAmount = 0;
let doorKeepOpenTimer = 0;

function drawPencilDoor() {
  const { x, y, w, h } = LAYOUT.door;
  ctx.save();

  ctx.fillStyle = '#262626';
  ctx.fillRect(x, y, w, h);

  drawSketchLine(ctx, x - 6, y + h, x - 6, y - 6, '#222', 4.5);
  drawSketchLine(ctx, x - 6, y - 6, x + w + 6, y - 6, '#222', 4.5);
  drawSketchLine(ctx, x + w + 6, y - 6, x + w + 6, y + h, '#222', 4.5);
  drawSketchLine(ctx, x - 22, y + h, x + w + 22, y + h, '#222', 4);

  const leafW = w * (1 - doorOpenAmount * 0.78);
  const swingOffsetY = doorOpenAmount * 18;

  ctx.fillStyle = '#f4efe1';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + leafW, y + swingOffsetY);
  ctx.lineTo(x + leafW, y + h - swingOffsetY * 0.5);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  drawSketchLine(ctx, x, y, x + leafW, y + swingOffsetY, '#2b2b2b', 3.5);
  drawSketchLine(ctx, x + leafW, y + swingOffsetY, x + leafW, y + h - swingOffsetY * 0.5, '#2b2b2b', 3.5);
  drawSketchLine(ctx, x + leafW, y + h - swingOffsetY * 0.5, x, y + h, '#2b2b2b', 3.5);
  drawSketchLine(ctx, x, y + h, x, y, '#2b2b2b', 3.5);

  if (leafW > 25) {
    const padX = leafW * 0.18;

    ctx.strokeStyle = 'rgba(45,45,45,0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + padX, y + 22 + swingOffsetY * 0.5, leafW - padX * 2, 70);
    ctx.strokeRect(x + padX, y + 115 + swingOffsetY * 0.3, leafW - padX * 2, 75);

    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath();
    ctx.arc(
      x + leafW - Math.max(10, leafW * 0.15),
      y + h * 0.54,
      5.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.fillStyle = '#333';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTRANCE', x + w / 2, y - 14);

  ctx.restore();
}

let leftActiveIdx = -1;
let leftPulse = 0;
let rightActiveIdx = -1;
let rightPulse = 0;

function drawSideSignBars() {
  drawSevenItemBar(
    LAYOUT.leftSign,
    '💬',
    'CMT',
    'color',
    COMMENT_COLOR_SIGNS,
    leftActiveIdx,
    leftPulse
  );

  drawSevenItemBar(
    LAYOUT.rightSign,
    '🎁',
    'GIFT',
    'dance',
    GIFT_DANCE_SIGNS,
    rightActiveIdx,
    rightPulse
  );
}

function drawSevenItemBar(
  rect,
  headerIcon,
  headerTitle,
  mode,
  items,
  activeIdx,
  pulse
) {
  ctx.save();

  ctx.fillStyle = 'rgba(255, 253, 246, 0.92)';
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 18);
  ctx.fill();

  ctx.strokeStyle = '#2c2c2c';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  const cx = rect.x + rect.w / 2;

  ctx.fillStyle = '#242424';
  drawRoundedRect(ctx, rect.x + 8, rect.y + 8, rect.w - 16, 68, 12);
  ctx.fill();

  ctx.fillStyle = '#fffdf7';
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headerIcon, cx, rect.y + 36);

  ctx.font = '900 17px "Segoe UI", sans-serif';
  ctx.fillText(headerTitle, cx, rect.y + 62);

  const listTop = rect.y + 88;
  const listHeight = rect.h - 100;
  const slotGap = 10;
  const slotH = (listHeight - slotGap * (items.length - 1)) / items.length;
  const slotW = rect.w - 16;
  const slotX = rect.x + 8;

  items.forEach((item, idx) => {
    const sy = listTop + idx * (slotH + slotGap);
    const isActive = idx === activeIdx;
    const boost = isActive ? pulse : 0;

    ctx.save();

    const midX = slotX + slotW / 2;
    const midY = sy + slotH / 2;
    const scale = 1 + boost * 0.08;

    ctx.translate(midX, midY);
    ctx.scale(scale, scale);
    ctx.translate(-midX, -midY);

    ctx.fillStyle = isActive ? '#fff3cd' : '#faf6ea';
    drawRoundedRect(ctx, slotX, sy, slotW, slotH, 12);
    ctx.fill();

    ctx.strokeStyle = isActive ? '#c62828' : 'rgba(50, 50, 50, 0.45)';
    ctx.lineWidth = isActive ? 3 : 1.8;
    ctx.stroke();

    ctx.fillStyle = 'rgba(40,40,40,0.65)';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(idx + 1), slotX + 8, sy + 18);

    if (mode === 'color') {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(midX, sy + slotH * 0.42, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#222';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#1e1e1e';
      ctx.font = 'bold 15px "Pyidaungsu", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.label, midX, sy + slotH - 10);
    } else {
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.icon, midX, sy + slotH * 0.45);

      ctx.fillStyle = '#1e1e1e';
      ctx.font = 'bold 14px "Pyidaungsu", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.label, midX, sy + slotH - 10);
    }

    ctx.restore();
  });

  ctx.restore();
}

// ==========================================
// 5. STICKMAN DANCER
// ==========================================
const DANCE_NAMES = [
  'Disco', 'Hip Hop', 'Robot', 'Moonwalk', 'Breakdance',
  'Shuffle', 'Popping', 'Locking', 'Salsa', 'Tango',
  'Jazz', 'Ballet', 'Swing', 'Twist', 'Funky',
  'Wave', 'Groove', 'Freestyle', 'Electric Slide', 'B-Boy'
];

const DANCE_STYLES = [
  'disco', 'hipHop', 'bounce', 'wave', 'breakKick',
  'spinJump', 'handsUp', 'grooveSpin', 'hipHop', 'grooveSpin',
  'wave', 'handsUp', 'bounce', 'breakKick', 'disco',
  'wave', 'grooveSpin', 'bounce', 'spinJump', 'breakKick'
];

class StickmanDancer {
  constructor(userId, username, avatarUrl) {
    this.userId = userId;
    this.rawName = username;
    this.displayName = formatShortName(username);
    this.color = '#1f1f1f';
    this.colorIndex = -1;

    this.danceStyle = Math.floor(Math.random() * DANCE_NAMES.length);
    this.danceName = DANCE_NAMES[this.danceStyle];
    this.danceSignIndex = -1;

    this.x = LAYOUT.door.x + LAYOUT.door.w * 0.5;
    this.y = LAYOUT.door.y + LAYOUT.door.h - 10;

    const padX = 75;
    const padTop = 90;
    const padBottom = 40;

    this.targetX = LAYOUT.danceFloor.x + padX +
      Math.random() * (LAYOUT.danceFloor.w - padX * 2);

    this.targetY = LAYOUT.danceFloor.y + padTop +
      Math.random() * (LAYOUT.danceFloor.h - padTop - padBottom);

    this.state = 'walking';
    this.phase = Math.random() * Math.PI * 2;
    this.tempo = 0.78 + (this.danceStyle % 5) * 0.13;
    this.speed = 3.2 + Math.random() * 1.2;
    this.scale = 0.85;

    this.avatarImg = null;
    this.avatarLoaded = false;

    if (avatarUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        this.avatarImg = img;
        this.avatarLoaded = true;
      };

      img.src = avatarUrl;
    }
  }

  changeColor(colorCode) {
    const entry = (window.currentStickmanConfig?.comments || [])
      .flatMap(x => x.items || [])
      .find(x =>
        String(x.color).toUpperCase() ===
        String(colorCode).toUpperCase()
      );

    const palette = {
      R: '#ef5350',
      B: '#42a5f5',
      G: '#66bb6a',
      Y: '#fdd835',
      P: '#ab47bc',
      O: '#ff9800',
      C: '#26c6da',
      M: '#ec407a',
      W: '#ffffff',
      K: '#424242'
    };

    this.color = palette[colorCode] || entry?.hex || '#ef5350';
  }

  changeDanceMove(danceName) {
    const idx = DANCE_NAMES.findIndex(
      n => n.toLowerCase() === String(danceName || '').toLowerCase()
    );

    if (idx >= 0) {
      this.danceStyle = idx;
      this.danceName = DANCE_NAMES[idx];
      this.tempo = 0.78 + (idx % 5) * 0.13;
    }
  }

  update() {
    this.phase += 0.14 * this.tempo;

    if (this.state === 'walking' || this.state === 'leaving') {
      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 6) {
        this.x = this.targetX;
        this.y = this.targetY;
        this.state = this.state === 'leaving' ? 'remove' : 'dancing';
        this.scale = 1.0;
      } else {
        this.x += (dx / dist) * this.speed;
        this.y += (dy / dist) * this.speed;

        const progress = Math.min(
          1,
          Math.max(0, (this.y - 470) / 350)
        );

        this.scale = 0.82 + progress * 0.18;
      }
    } else {
      this.x += Math.sin(this.phase * 0.25) * 0.45;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);

    const t = this.phase;
    const style = this.state === 'walking'
      ? 'walk'
      : DANCE_STYLES[this.danceStyle];

    const headRadius = 25;
    let bounceY = 0;
    let hipX = 0;
    let shoulderX = 0;
    let jumpOffset = 0;

    let lFoot = { x: -16, y: 0 };
    let rFoot = { x: 16, y: 0 };
    let lKnee = { x: -12, y: -24 };
    let rKnee = { x: 12, y: -24 };
    let lHand = { x: -28, y: -62 };
    let rHand = { x: 28, y: -62 };
    let lElbow = { x: -22, y: -74 };
    let rElbow = { x: 22, y: -74 };

    if (style === 'walk') {
      bounceY = Math.abs(Math.sin(t * 1.4)) * -6;

      lFoot = {
        x: Math.sin(t * 1.4) * 18,
        y: Math.max(0, -Math.cos(t * 1.4)) * -8
      };

      rFoot = {
        x: -Math.sin(t * 1.4) * 18,
        y: Math.max(0, Math.cos(t * 1.4)) * -8
      };

      lHand = { x: -Math.sin(t * 1.4) * 20, y: -56 };
      rHand = { x: Math.sin(t * 1.4) * 20, y: -56 };

    } else if (style === 'bounce') {
      bounceY = Math.abs(Math.sin(t)) * -10;
      hipX = Math.sin(t * 0.5) * 7;
      shoulderX = -Math.sin(t * 0.5) * 5;

      lKnee = { x: -16 + hipX * 0.5, y: -24 + bounceY * 0.5 };
      rKnee = { x: 16 + hipX * 0.5, y: -24 + bounceY * 0.5 };

      lElbow = { x: -26 + shoulderX, y: -72 + bounceY };
      rElbow = { x: 26 + shoulderX, y: -72 + bounceY };

      lHand = {
        x: -34 + Math.sin(t) * 10,
        y: -88 + Math.cos(t) * 8 + bounceY
      };

      rHand = {
        x: 34 - Math.sin(t) * 10,
        y: -88 - Math.cos(t) * 8 + bounceY
      };

    } else if (style === 'wave') {
      bounceY = Math.sin(t * 1.2) * -8;
      hipX = Math.sin(t * 0.8) * 10;
      shoulderX = Math.sin(t * 0.8 - 0.5) * 10;

      lElbow = { x: -28 + shoulderX, y: -82 + Math.sin(t) * 12 };
      lHand = { x: -48 + shoulderX, y: -92 + Math.sin(t - 0.8) * 16 };

      rElbow = { x: 28 + shoulderX, y: -82 + Math.sin(t - 1.4) * 12 };
      rHand = { x: 48 + shoulderX, y: -92 + Math.sin(t - 2.2) * 16 };

    } else if (style === 'disco') {
      const beat = Math.sin(t * 1.3);
      bounceY = Math.abs(beat) * -12;
      hipX = beat * 11;
      shoulderX = -beat * 8;

      if (beat >= 0) {
        rElbow = { x: 26, y: -95 + bounceY };
        rHand = { x: 44, y: -124 + bounceY };
        lElbow = { x: -22, y: -72 + bounceY };
        lHand = { x: -12, y: -52 + bounceY };
      } else {
        lElbow = { x: -26, y: -95 + bounceY };
        lHand = { x: -44, y: -124 + bounceY };
        rElbow = { x: 22, y: -72 + bounceY };
        rHand = { x: 12, y: -52 + bounceY };
      }

    } else if (style === 'spinJump') {
      jumpOffset = Math.max(0, Math.sin(t * 1.1)) * -26;
      bounceY = jumpOffset;

      lFoot = {
        x: -18 - Math.abs(jumpOffset) * 0.4,
        y: jumpOffset * 0.7
      };

      rFoot = {
        x: 18 + Math.abs(jumpOffset) * 0.4,
        y: jumpOffset * 0.7
      };

      lKnee = { x: -20, y: -24 + jumpOffset * 0.85 };
      rKnee = { x: 20, y: -24 + jumpOffset * 0.85 };

      lElbow = { x: -30, y: -90 + jumpOffset };
      lHand = { x: -40, y: -118 + jumpOffset };
      rElbow = { x: 30, y: -90 + jumpOffset };
      rHand = { x: 40, y: -118 + jumpOffset };

    } else if (style === 'breakKick') {
      const kick = Math.sin(t * 1.2);
      bounceY = -6;
      hipX = -kick * 8;

      if (kick > 0) {
        rKnee = { x: 24, y: -32 };
        rFoot = { x: 44, y: -28 };
      } else {
        lKnee = { x: -24, y: -32 };
        lFoot = { x: -44, y: -28 };
      }

      lElbow = { x: -25, y: -80 };
      lHand = { x: -42, y: -68 };
      rElbow = { x: 25, y: -80 };
      rHand = { x: 42, y: -68 };

    } else if (style === 'handsUp') {
      bounceY = Math.abs(Math.sin(t * 1.1)) * -10;
      const armSwing = Math.sin(t * 1.5) * 14;

      lElbow = { x: -28, y: -102 + bounceY };
      lHand = { x: -34 + armSwing, y: -130 + bounceY };

      rElbow = { x: 28, y: -102 + bounceY };
      rHand = { x: 34 - armSwing, y: -130 + bounceY };

    } else if (style === 'grooveSpin') {
      bounceY = Math.sin(t * 1.2) * -8;
      hipX = Math.cos(t * 0.9) * 14;
      shoulderX = Math.sin(t * 0.9) * 14;

      lHand = { x: -38 + shoulderX * 0.5, y: -78 + bounceY };
      rHand = { x: 38 + shoulderX * 0.5, y: -96 + bounceY };

    } else if (style === 'hipHop') {
      const b = Math.abs(Math.sin(t * 1.4));
      bounceY = b * -14;
      hipX = Math.sin(t * 0.7) * 12;

      lKnee = { x: -18, y: -20 + bounceY * 0.6 };
      rKnee = { x: 18, y: -26 + bounceY * 0.6 };

      lHand = { x: -34, y: -64 + bounceY };
      rHand = { x: 36, y: -104 + bounceY };
    }

    const v = this.danceStyle;
    const wave = Math.sin(t * (0.65 + (v % 6) * 0.11) + v * 0.37);

    hipX += wave * ((v % 3) + 2) * 1.8;

    bounceY += Math.sin(
      t * (0.8 + (v % 5) * 0.09) + v
    ) * ((v % 4) + 1) * 1.25;

    lHand = {
      x: lHand.x + wave * ((v % 5) + 1) * 2.2,
      y: lHand.y + Math.cos(t + v * 0.31) * ((v % 4) + 1) * 2.4
    };

    rHand = {
      x: rHand.x - wave * ((v % 5) + 1) * 2.2,
      y: rHand.y + Math.sin(t + v * 0.27) * ((v % 4) + 1) * 2.4
    };

    const hip = { x: hipX, y: -46 + bounceY };
    const neck = { x: shoulderX, y: -88 + bounceY };
    const headCenter = {
      x: shoulderX,
      y: -88 - headRadius + bounceY
    };

    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 24 + jumpOffset * 0.25, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = this.color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(neck.x, neck.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(lKnee.x, lKnee.y);
    ctx.lineTo(lFoot.x, lFoot.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(rKnee.x, rKnee.y);
    ctx.lineTo(rFoot.x, rFoot.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(neck.x, neck.y + 6);
    ctx.lineTo(lElbow.x, lElbow.y);
    ctx.lineTo(lHand.x, lHand.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(neck.x, neck.y + 6);
    ctx.lineTo(rElbow.x, rElbow.y);
    ctx.lineTo(rHand.x, rHand.y);
    ctx.stroke();

    // Avatar
    ctx.save();
    ctx.beginPath();
    ctx.arc(headCenter.x, headCenter.y, headRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (this.avatarLoaded && this.avatarImg) {
      ctx.drawImage(
        this.avatarImg,
        headCenter.x - headRadius,
        headCenter.y - headRadius,
        headRadius * 2,
        headRadius * 2
      );
    } else {
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(
        headCenter.x - headRadius,
        headCenter.y - headRadius,
        headRadius * 2,
        headRadius * 2
      );

      ctx.fillStyle = this.color;
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        this.rawName.charAt(0).toUpperCase(),
        headCenter.x,
        headCenter.y + 1
      );
    }

    ctx.restore();

    ctx.strokeStyle = this.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(headCenter.x, headCenter.y, headRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '900 21px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(252, 249, 240, 0.9)';
    ctx.strokeText(
      this.displayName,
      headCenter.x,
      headCenter.y - headRadius - 6
    );

    ctx.fillStyle = this.color;
    ctx.fillText(
      this.displayName,
      headCenter.x,
      headCenter.y - headRadius - 6
    );

    ctx.restore();
  }
}

// ==========================================
// 6. DANCER MANAGER & VIEWER EVENTS
// ==========================================
const MAX_DANCERS = 100;
const dancers = new Map();
const viewers = new Map();

function handleUserJoin(userId, username, avatarUrl, isFollower = false) {
  if (!userId) return;

  const v = viewers.get(userId) || {
    userId,
    username,
    avatarUrl,
    isFollower: !!isFollower,
    followed: false,
    liked: false,
    createdAt: Date.now()
  };

  v.username = username || v.username;
  v.avatarUrl = avatarUrl || v.avatarUrl;
  v.isFollower = v.isFollower || !!isFollower;
  viewers.set(userId, v);

  if (v.isFollower && v.liked) {
    return createDancer(v);
  }

  return null;
}

function createDancer(v) {
  if (dancers.has(v.userId)) {
    return dancers.get(v.userId);
  }

  const active = Array.from(dancers.values()).filter(
    d => d.state !== 'leaving' && d.state !== 'remove'
  );

  if (active.length >= MAX_DANCERS) {
    const oldest = active.sort(
      (a, b) => a.enteredAt - b.enteredAt
    )[0];

    if (oldest) {
      oldest.state = 'leaving';
      oldest.targetX = LAYOUT.door.x + LAYOUT.door.w * 0.5;
      oldest.targetY = LAYOUT.door.y + LAYOUT.door.h - 8;
      oldest.speed = 4.2;
    }
  }

  const dancer = new StickmanDancer(
    v.userId,
    v.username,
    v.avatarUrl
  );

  dancer.enteredAt = Date.now();
  dancers.set(v.userId, dancer);
  doorKeepOpenTimer = 95;

  return dancer;
}

function handleUserFollow(userId) {
  const v = viewers.get(userId);
  if (!v) return;

  v.followed = true;
  v.isFollower = true;

  if (v.liked) {
    createDancer(v);
  }
}

function handleUserLike(userId, username, avatarUrl, isFollower) {
  let v = viewers.get(userId);

  if (!v) {
    v = {
      userId,
      username,
      avatarUrl,
      isFollower: !!isFollower,
      followed: !!isFollower,
      liked: false,
      createdAt: Date.now()
    };

    viewers.set(userId, v);
  }

  if (isFollower === true) {
    v.isFollower = true;
    v.followed = true;
  }

  v.liked = true;

  if (v.isFollower || v.followed) {
    createDancer(v);
  }
}

function handleUserComment(userId, username, avatarUrl, comment) {
  const dancer = dancers.get(userId);
  if (!dancer) return;

  const text = String(comment || '').trim().toUpperCase();

  const items = (window.currentStickmanConfig?.comments || [])
    .flatMap(x => x.on ? x.items || [] : []);

  const match = items.find(
    x => String(x.text || '').trim().toUpperCase() === text
  );

  if (match) {
    dancer.changeColor(match.color);
  }
}

function handleUserGift(userId, username, avatarUrl, giftName) {
  const dancer = dancers.get(userId);
  if (!dancer) return;

  const items = (window.currentStickmanConfig?.gifts || [])
    .flatMap(x => x.on ? x.items || [] : []);

  const match = items.find(
    x => String(x.gift || '').toLowerCase() ===
      String(giftName || '').toLowerCase()
  );

  if (match) {
    dancer.changeDanceMove(match.dance);
  }
}

// ==========================================
// 7. MAIN RENDER LOOP
// ==========================================
function animate() {
  ctx.drawImage(bgCanvas, 0, 0);
  drawMyanmarDateTime();

  if (doorKeepOpenTimer > 0) {
    doorKeepOpenTimer--;
    doorOpenAmount += (1 - doorOpenAmount) * 0.18;
  } else {
    doorOpenAmount += (0 - doorOpenAmount) * 0.12;
  }

  drawPencilDoor();

  leftPulse *= 0.88;
  rightPulse *= 0.88;

  const sortedDancers = Array.from(dancers.values())
    .sort((a, b) => a.y - b.y);

  for (const dancer of sortedDancers) {
    dancer.update();

    if (dancer.state === 'remove') {
      dancers.delete(dancer.userId);
      continue;
    }

    dancer.draw(ctx);
  }

  requestAnimationFrame(animate);
}

animate();

// ==========================================
// 8. EVENT INPUT
// ==========================================
function normalizeEvent(data) {
  const id =
    data.userId ||
    data.uniqueId ||
    data.unique_id ||
    data.user?.uniqueId ||
    data.user?.id;

  const name =
    data.nickname ||
    data.username ||
    data.user?.nickname ||
    data.uniqueId ||
    'Viewer';

  const avatar =
    data.avatarUrl ||
    data.profilePictureUrl ||
    data.user?.avatarUrl;

  return { id, name, avatar };
}

let giftAlertTimer = null;

function showGiftAlert(sender, giftName) {
  const el = document.getElementById('marqueeOverlay');
  const c = window.currentStickmanConfig;
  const previous = el.textContent;

  el.textContent =
    `🎁 ${sender} — ${giftName} ပေးပို့သည့်အတွက် ကျေးဇူးတင်ပါသည်`;

  el.style.display = 'block';
  el.style.background = 'rgba(20,20,20,.72)';
  el.style.color = '#fff';
  el.style.zIndex = '5';

  if (giftAlertTimer) {
    clearTimeout(giftAlertTimer);
  }

  giftAlertTimer = setTimeout(() => {
    el.textContent = c.marquee?.text || previous;
    el.style.background = c.marquee?.bg || 'transparent';
    el.style.color = c.marquee?.color || '#fff';
    el.style.display = c.marquee?.on === false ? 'none' : 'block';
    el.style.zIndex = '';
  }, 5000);
}

function onStickmanEvent(ev) {
  const data = ev?.detail || ev?.data || ev || {};
  const { id, name, avatar } = normalizeEvent(data);

  if (!id) return;

  const type = String(data.type || data.event || '').toLowerCase();

  if (type === 'reset') {
    dancers.clear();
    viewers.clear();
    return;
  }

  const follower =
    data.isFollower === true ||
    data.is_follower === true ||
    data.followStatus === 'following';

  if (type.includes('join')) {
    handleUserJoin(id, name, avatar, follower);
  } else if (type.includes('follow')) {
    handleUserFollow(id);
  } else if (type.includes('like')) {
    handleUserLike(id, name, avatar, follower);
  } else if (type.includes('comment')) {
    handleUserComment(
      id,
      name,
      avatar,
      data.comment || data.commentText || data.text
    );
  } else if (type.includes('gift')) {
    const giftName = data.giftName || data.gift?.name || data.gift;
    handleUserGift(id, name, avatar, giftName);
    showGiftAlert(name, giftName || 'Gift');
  }
}

window.addEventListener('stickman-event', onStickmanEvent);

window.addEventListener('message', e => {
  if (e.data?.type === 'stickman-event') {
    onStickmanEvent(e.data.event);
  }

  if (e.data?.type === 'stickman-config') {
    window.currentStickmanConfig = e.data.config;
    renderOverlays();
  }
});

try {
  const channel = new BroadcastChannel('stickman_events_v1');
  channel.onmessage = e => onStickmanEvent(e.data);
} catch (e) {}

window.addEventListener('storage', e => {
  if (e.key === 'stickman_event_v1' && e.newValue) {
    try {
      onStickmanEvent(JSON.parse(e.newValue));
    } catch (_) {}
  }
});

// Server event polling
async function pollStickmanEvents() {
  try {
    const r = await fetch('/api/stickman/events', {
      cache: 'no-store'
    });

    if (r.ok) {
      const payload = await r.json();

      (
        Array.isArray(payload)
          ? payload
          : (payload.events || [])
      ).forEach(onStickmanEvent);
    }
  } catch (e) {}

  setTimeout(pollStickmanEvents, 1200);
}

if (
  location.protocol === 'http:' ||
  location.protocol === 'https:'
) {
  pollStickmanEvents();
}

// ==========================================
// 9. SETTINGS OVERLAYS
// ==========================================
const SETTINGS_KEY = 'stickman_settings_v1';

const overlayDefaults = {
  marquee: {
    on: true,
    text: 'TikTok Live မှ ကြိုဆိုပါတယ်',
    x: 0,
    y: 0,
    fontSize: 34,
    color: '#ffffff',
    bg: 'transparent',
    speed: 12
  },

  text: {
    on: true,
    text: 'မှတ်ချက်များကို ရေးသားနိုင်ပါသည်',
    x: 0,
    y: 9,
    fontSize: 28,
    color: '#ffffff',
    bg: '#fff4c2'
  },

  gifts: [
    {
      on: true,
      orientation: 'vertical',
      x: 1,
      y: 30,
      count: 1,
      items: [{ gift: 'Rose', dance: 'Disco' }]
    },
    {
      on: true,
      orientation: 'vertical',
      x: 82,
      y: 30,
      count: 1,
      items: [{ gift: 'TikTok', dance: 'Hip Hop' }]
    }
  ],

  comments: [
    {
      on: true,
      orientation: 'vertical',
      x: 1,
      y: 60,
      count: 1,
      items: [{ text: 'R', color: 'R' }]
    },
    {
      on: true,
      orientation: 'vertical',
      x: 82,
      y: 60,
      count: 1,
      items: [{ text: 'B', color: 'B' }]
    }
  ]
};

function loadOverlaySettings() {
  try {
    return {
      ...overlayDefaults,
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
    };
  } catch (e) {
    return overlayDefaults;
  }
}

window.currentStickmanConfig = loadOverlaySettings();

const stage = document.getElementById('stage-wrapper');

if (new URLSearchParams(location.search).get('edit') === '1') {
  stage.classList.add('edit-mode');
}

function placeOverlay(el, cfg) {
  const fs = Number(cfg.fontSize) || 28;

  const charsPerLine = Math.max(
    8,
    Math.floor(stage.clientWidth / (fs * 0.55))
  );

  const lines = el.id === 'marqueeOverlay'
    ? 1
    : String(cfg.text || '').split('\n').reduce(
        (n, line) =>
          n + Math.max(1, Math.ceil(line.length / charsPerLine)),
        0
      );

  el.style.left = (cfg.x || 0) + '%';
  el.style.top = (cfg.y || 0) + '%';
  el.style.fontSize = fs + 'px';
  el.style.color = cfg.color || '#fff';
  el.style.background = cfg.bg || 'transparent';
  el.style.display = cfg.on === false ? 'none' : 'block';
  el.style.height = (fs * 1.35 * lines) + 'px';
  el.style.minHeight = el.style.height;
}

function renderOverlays() {
  const c = window.currentStickmanConfig;
  const audio = document.getElementById('stickmanMusic');

  if (c.musicUrl && audio.src !== c.musicUrl) {
    audio.src = c.musicUrl;
  }

  if (c.musicOn && audio.src) {
    audio.play().catch(() => {});
  } else {
    audio.pause();
  }

  const m = document.getElementById('marqueeOverlay');
  const t = document.getElementById('textOverlay');

  m.textContent = c.marquee?.text || '';
  t.textContent = c.text?.text || '';

  placeOverlay(m, c.marquee || overlayDefaults.marquee);
  placeOverlay(t, c.text || overlayDefaults.text);

  m.style.animation =
    `marqueeScroll ${Math.max(2, Number(c.marquee?.speed) || 12)}s linear infinite`;

  renderSigns('gift', c.gifts || []);
  renderSigns('comment', c.comments || []);
}

function renderSigns(kind, list) {
  list.forEach((b, i) => {
    const el = document.getElementById(kind + i);
    if (!el) return;

    el.innerHTML = '';
    el.className = 'sign-overlay ' + (b.orientation || 'vertical');
    el.style.left = (b.x || 0) + '%';
    el.style.top = (b.y || 0) + '%';
    el.style.display = b.on === false ? 'none' : 'flex';

    (b.items || []).forEach(it => {
      const chip = document.createElement('div');
      chip.className = 'sign-chip';

      chip.textContent = kind === 'gift'
        ? `${it.gift} · ${it.dance}`
        : `${it.text} · ${it.color}`;

      el.appendChild(chip);
    });
  });
}

renderOverlays();

if (window.opener) {
  try {
    window.opener.postMessage({ type: 'stickman-ready' }, '*');
  } catch (e) {}
}

window.addEventListener('storage', e => {
  if (e.key === SETTINGS_KEY) {
    window.currentStickmanConfig = loadOverlaySettings();
    renderOverlays();
  }
});

// ==========================================
// 10. DRAG-TO-POSITION EDIT MODE
// ==========================================
let drag = null;

stage.querySelectorAll(
  '.live-overlay,.sign-overlay'
).forEach(el => {
  el.addEventListener('pointerdown', e => {
    if (!stage.classList.contains('edit-mode')) return;

    drag = {
      el,
      startX: e.clientX,
      startY: e.clientY,
      left: parseFloat(el.style.left) || 0,
      top: parseFloat(el.style.top) || 0
    };

    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  el.addEventListener('pointermove', e => {
    if (!drag || drag.el !== el) return;

    const r = stage.getBoundingClientRect();

    el.style.left = Math.max(
      0,
      Math.min(
        99,
        drag.left + (e.clientX - drag.startX) / r.width * 100
      )
    ) + '%';

    el.style.top = Math.max(
      0,
      Math.min(
        99,
        drag.top + (e.clientY - drag.startY) / r.height * 100
      )
    ) + '%';
  });

  el.addEventListener('pointerup', () => {
    if (!drag || drag.el !== el) return;

    const c = window.currentStickmanConfig;
    const x = parseFloat(el.style.left) || 0;
    const y = parseFloat(el.style.top) || 0;
    const id = el.id;

    if (id === 'marqueeOverlay') {
      c.marquee.x = x;
      c.marquee.y = y;
    } else if (id === 'textOverlay') {
      c.text.x = x;
      c.text.y = y;
    } else {
      const m = id.match(/^(gift|comment)(\d)$/);

      if (m) {
        const b = c[
          m[1] === 'gift' ? 'gifts' : 'comments'
        ][Number(m[2])];

        b.x = x;
        b.y = y;
      }
    }

    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify(c)
      );
    } catch (e) {}

    if (window.opener) {
      try {
        window.opener.postMessage(
          {
            type: 'stickman-config-update',
            config: c
          },
          '*'
        );
      } catch (e) {}
    }

    drag = null;
  });
});

