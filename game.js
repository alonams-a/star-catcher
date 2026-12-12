// קובץ JavaScript = "המוח" של הדף: כאן כל ההתנהגות והחוקים של המשחק

// ===== 1. מוצאים את האלמנטים מה-HTML =====
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d"); // ctx = "מכחול" שבעזרתו מציירים על הקנבס
const scoreBox = document.getElementById("scoreBox");
const livesEl = document.getElementById("lives");
const bestBox = document.getElementById("bestBox");
const menu = document.getElementById("menu");
const endButtons = document.getElementById("endButtons");
const againBtn = document.getElementById("againBtn");
const soundBtn = document.getElementById("soundBtn");

// ===== 2. משתנים = "הזיכרון" של המשחק =====
let basket = { x: 170, y: 450, width: 60, height: 20, speed: 7 };
let items = [];        // כל הדברים שנופלים (ריבועים ופצצות)
let popups = [];       // טקסטים קטנים שעולים למעלה, כמו "+1"
let score = 0;         // במצב קלאסי: הניקוד. במצב שלבים: כמה כוכבים נתפסו בשלב
let lives = 4;
let frame = 0;         // סופר כמה "תמונות" (פריימים) כבר צוירו
const keys = {};       // אילו מקשים לחוצים כרגע

// מצב המשחק: "menu" (תפריט), "playing" (משחקים), "levelDone" (עברת שלב), "gameOver" (הפסדת)
let state = "menu";
// סוג המשחק: "classic" (קלאסי) או "levels" (שלבים)
let mode = "classic";
let level = 1;

// ===== 3. שיאים: נשמרים בדפדפן גם אחרי שסוגרים את הדף =====
// localStorage = "מגירה" קטנה בדפדפן ששומרת מידע לתמיד
// try/catch = "נסה, ואם נכשל - אל תקרוס". יש אתרים שחוסמים את המגירה הזו.
let bestClassic = 0;
let bestLevel = 0;
try {
  bestClassic = Number(localStorage.getItem("bestClassic")) || 0;
  bestLevel = Number(localStorage.getItem("bestLevel")) || 0;
} catch (e) {}

function saveBest() {
  try {
    localStorage.setItem("bestClassic", bestClassic);
    localStorage.setItem("bestLevel", bestLevel);
  } catch (e) {}
}

// ===== 4. הגדרות של כל שלב =====
// במקום לכתוב כל שלב ביד, נוסחה אחת מחשבת אותו לפי המספר שלו.
// ככה יש אינסוף שלבים, וכל אחד קצת יותר קשה מהקודם.
function levelSettings(n) {
  return {
    target: 5 + (n - 1) * 3,                    // כמה כוכבים צריך לתפוס: 5, 8, 11...
    bombChance: Math.min(0.3 + n * 0.08, 0.8),  // יותר ויותר פצצות (עד 80%)
    spawnEvery: Math.max(40 - n * 3, 16),       // פריטים נופלים לעיתים קרובות יותר
    speed: 2 + n * 0.4,                         // ונופלים מהר יותר
  };
}

// ===== 5. צלילים: הדפדפן יודע לייצר צלילים בעצמו =====
let soundOn = true;
let audio = null;

// הדפדפן מרשה להפעיל צלילים רק אחרי שהשחקן לחץ על משהו, לכן קוראים לזה מכפתורי ההתחלה
function initAudio() {
  try {
    if (!audio) audio = new AudioContext();
    audio.resume();
  } catch (e) {}
}

function beep(freq, duration, type = "sine") {
  if (!soundOn || !audio) return;
  const osc = audio.createOscillator();   // "מחולל צליל"
  const gain = audio.createGain();        // "כפתור ווליום"
  osc.type = type;
  osc.frequency.value = freq;             // גובה הצליל
  gain.gain.setValueAtTime(0.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}

const sounds = {
  star: () => beep(880, 0.12),
  bomb: () => beep(120, 0.4, "sawtooth"),
  miss: () => beep(300, 0.2, "triangle"),
  win: () => { beep(660, 0.15); setTimeout(() => beep(880, 0.15), 150); setTimeout(() => beep(1100, 0.3), 300); },
  lose: () => { beep(400, 0.2, "triangle"); setTimeout(() => beep(250, 0.4, "triangle"), 200); },
};

soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  soundBtn.textContent = soundOn ? "🔊 צלילים" : "🔇 בלי צלילים";
});

// ===== 6. קלט: מקלדת, עכבר ומגע =====
document.addEventListener("keydown", (e) => { keys[e.key] = true; });
document.addEventListener("keyup", (e) => { keys[e.key] = false; });

function moveBasketTo(clientX) {
  // ממירים את מיקום העכבר/האצבע במסך למיקום בתוך הקנבס
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) * (canvas.width / rect.width);
  basket.x = x - basket.width / 2;
}
canvas.addEventListener("mousemove", (e) => moveBasketTo(e.clientX));
canvas.addEventListener("touchmove", (e) => moveBasketTo(e.touches[0].clientX));

// ===== 7. יצירת פריט חדש שנופל מלמעלה =====
function spawnItem() {
  let bombChance, speed;
  if (mode === "classic") {
    bombChance = 0.25;
    speed = 2 + Math.random() * 2 + score / 20; // ככל שהניקוד עולה - נופל מהר יותר
  } else {
    const s = levelSettings(level);
    bombChance = s.bombChance;
    speed = s.speed + Math.random() * 1.5;
  }
  items.push({
    x: Math.random() * (canvas.width - 30) + 15,
    y: -20,
    speed: speed,
    type: Math.random() < bombChance ? "bomb" : "star",
  });
}

// ===== 8. עדכון: מזיזים הכל ובודקים התנגשויות =====
function update() {
  // הזזת הסל עם החיצים
  if (keys["ArrowLeft"]) basket.x -= basket.speed;
  if (keys["ArrowRight"]) basket.x += basket.speed;
  // לא נותנים לסל לצאת מהמסך
  basket.x = Math.max(0, Math.min(canvas.width - basket.width, basket.x));

  // יוצרים פריט חדש כל כמה פריימים
  frame++;
  const spawnEvery = mode === "classic" ? 40 : levelSettings(level).spawnEvery;
  if (frame % spawnEvery === 0) spawnItem();

  for (const item of items) {
    item.y += item.speed;

    // האם הפריט נגע בסל?
    const caught =
      item.y > basket.y - 10 &&
      item.y < basket.y + basket.height &&
      item.x > basket.x &&
      item.x < basket.x + basket.width;

    if (caught) {
      item.done = true;
      if (item.type === "star") {
        score++;
        sounds.star();
        popups.push({ text: "+1", x: item.x, y: basket.y - 10, life: 40, color: "#ffd54a" });
      } else {
        lives--;
        sounds.bomb();
        popups.push({ text: "💥", x: item.x, y: basket.y - 10, life: 40, color: "#ff5252" });
      }
    } else if (item.y > canvas.height + 20) {
      item.done = true;
      // במצב קלאסי פספוס כוכב עולה בחיים. במצב שלבים - לא (יש שם מספיק פצצות...)
      if (item.type === "star" && mode === "classic") {
        lives--;
        sounds.miss();
      }
    }
  }
  // מוחקים מהרשימה פריטים שסיימו
  items = items.filter((item) => !item.done);

  // מזיזים את הטקסטים הקטנים למעלה עד שהם נעלמים
  for (const p of popups) { p.y -= 1; p.life--; }
  popups = popups.filter((p) => p.life > 0);

  // בדיקת ניצחון והפסד
  if (lives <= 0) return endGame(false);
  if (mode === "levels" && score >= levelSettings(level).target) return endGame(true);
}

// ===== 9. ציור: מנקים את המסך ומציירים הכל מחדש =====
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";

  // הסל
  ctx.fillStyle = "#ffd54a";
  ctx.fillRect(basket.x, basket.y, basket.width, basket.height);

  // הפריטים הנופלים (אימוג'י הם פשוט טקסט!)
  ctx.font = "28px Arial";
  for (const item of items) {
    ctx.fillText(item.type === "star" ? "⬜" : "💣", item.x, item.y);
  }

  // הטקסטים הקטנים ("+1")
  ctx.font = "bold 22px Arial";
  for (const p of popups) {
    ctx.globalAlpha = p.life / 40; // נעשים שקופים לאט לאט
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // פס התקדמות במצב שלבים
  if (mode === "levels" && state === "playing") {
    const target = levelSettings(level).target;
    ctx.fillStyle = "#333a5c";
    ctx.fillRect(10, 10, canvas.width - 20, 8);
    ctx.fillStyle = "#ffd54a";
    ctx.fillRect(10, 10, (canvas.width - 20) * Math.min(score / target, 1), 8);
  }

  updateHud();
}

// מעדכנים את לוח התוצאות שמעל הקנבס
function updateHud() {
  livesEl.textContent = "❤️".repeat(Math.max(0, lives)) || "—";
  if (mode === "classic") {
    scoreBox.innerHTML = "ניקוד: <b>" + score + "</b>";
    bestBox.innerHTML = "שיא: <b>" + bestClassic + "</b>";
  } else {
    scoreBox.innerHTML = "שלב " + level + " · ⬜ <b>" + score + "/" + levelSettings(level).target + "</b>";
    bestBox.innerHTML = "שלב שיא: <b>" + bestLevel + "</b>";
  }
}

// כתיבת מסך הודעה (תפריט, ניצחון, הפסד) על הקנבס
function drawMessage(lines) {
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  let y = 190;
  for (const [text, size, color] of lines) {
    ctx.font = size + "px Arial";
    ctx.fillStyle = color || "white";
    ctx.fillText(text, canvas.width / 2, y);
    y += size + 22;
  }
}

// ===== 10. לולאת המשחק: הלב של כל משחק =====
// הדפדפן קורא לפונקציה הזו בערך 60 פעמים בשנייה: עדכן -> צייר -> שוב
function gameLoop() {
  if (state !== "playing") return;
  update();
  if (state === "playing") draw(); // אם המשחק נגמר בעדכון, endGame כבר צייר את המסך
  requestAnimationFrame(gameLoop);
}

// ===== 11. התחלה, סוף ותפריט =====
function startGame(newMode, newLevel) {
  initAudio();
  mode = newMode;
  level = newLevel || 1;
  score = 0;
  lives = 3;
  items = [];
  popups = [];
  frame = 0;
  basket.x = 170;
  state = "playing";
  menu.classList.add("hidden");
  endButtons.classList.add("hidden");
  gameLoop();
}

function endGame(won) {
  state = won ? "levelDone" : "gameOver";
  draw();

  if (mode === "classic") {
    const newRecord = score > bestClassic;
    if (newRecord) { bestClassic = score; saveBest(); }
    sounds.lose();
    drawMessage([
      ["המשחק נגמר!", 36],
      ["ניקוד: " + score, 26],
      newRecord ? ["🎉 שיא חדש! 🎉", 26, "#ffd54a"] : ["השיא שלך: " + bestClassic, 20, "#bbb"],
    ]);
    againBtn.textContent = "שחק שוב";
  } else if (won) {
    const newRecord = level > bestLevel;
    if (newRecord) { bestLevel = level; saveBest(); }
    sounds.win();
    drawMessage([
      ["🏆 עברת את שלב " + level + "!", 32, "#ffd54a"],
      ["בשלב " + (level + 1) + " צריך לתפוס " + levelSettings(level + 1).target + " כוכבים", 18],
      newRecord ? ["שיא חדש!", 22, "#ffd54a"] : ["", 10],
    ]);
    againBtn.textContent = "לשלב הבא ←";
  } else {
    sounds.lose();
    drawMessage([
      ["💥 נפסלת בשלב " + level, 32],
      ["תפסת " + score + " מתוך " + levelSettings(level).target + " כוכבים", 20],
    ]);
    againBtn.textContent = "נסה שוב";
  }
  updateHud();
  endButtons.classList.remove("hidden");
}

function showMenu() {
  state = "menu";
  items = [];
  popups = [];
  draw();
  drawMessage([
    ["בחרו מצב משחק", 32],
    ["♾️ קלאסי: תפסו כמה שיותר. השיא: " + bestClassic, 17, "#ffd54a"],
    ["🏆 שלבים: תפסו מספיק כוכבים בין הפצצות", 17, "#ffd54a"],
    ["השלב הכי רחוק שהגעתם: " + bestLevel, 17, "#bbb"],
  ]);
  menu.classList.remove("hidden");
  endButtons.classList.add("hidden");
}

// ===== 12. מחברים את הכפתורים לפונקציות =====
document.getElementById("classicBtn").addEventListener("click", () => startGame("classic"));
document.getElementById("levelsBtn").addEventListener("click", () => startGame("levels", 1));
document.getElementById("menuBtn").addEventListener("click", showMenu);
againBtn.addEventListener("click", () => {
  if (state === "levelDone") startGame("levels", level + 1); // לשלב הבא
  else startGame(mode, level);                               // אותו מצב/שלב מחדש
});

showMenu(); // מתחילים מהתפריט
