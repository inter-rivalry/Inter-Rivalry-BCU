
const board = document.getElementById("board");
const scoreDisplay = document.getElementById("score");
const comboDisplay = document.getElementById("combo");
const pet = document.getElementById("pet");
const message = document.getElementById("message");
const soundBtn = document.getElementById("soundBtn");

let score = 0;
let combo = 0;
let soundEnabled = true;
let audioContext = null;

const pets = ["🐻", "🐱", "🐰", "🐼", "🐸"];
const reactions = [
  "YAY! That was satisfying!",
  "POP POP POP!",
  "You're amazing!",
  "Let's keep going!",
  "Hehe! Another one!"
];

function playPop() {
  if (!soundEnabled) return;

  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();

    if (audioContext.state === "suspended") audioContext.resume();

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(450, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      100, audioContext.currentTime + 0.09
    );

    gain.gain.setValueAtTime(0.15, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001, audioContext.currentTime + 0.1
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch (error) {
    console.log("Audio unavailable");
  }
}

function createBubble() {
  const bubble = document.createElement("button");
  bubble.className = "bubble";
  bubble.setAttribute("aria-label", "Pop bubble");

  const colors = [
    ["#ffffff", "#ff91c8", "#db398b"],
    ["#ffffff", "#8ceaff", "#2684db"],
    ["#ffffff", "#aaffbb", "#28a66c"],
    ["#ffffff", "#ffe48a", "#d99b24"],
    ["#ffffff", "#c5a5ff", "#7044cf"]
  ];

  const color = colors[Math.floor(Math.random() * colors.length)];

  bubble.style.background =
    `radial-gradient(circle at 30% 25%, ${color[0]}, ${color[1]} 30%, ${color[2]} 75%)`;

  bubble.addEventListener("click", () => {
    if (bubble.classList.contains("popped")) return;

    bubble.classList.add("popped");

    score += 10;
    combo++;

    scoreDisplay.textContent = score;
    comboDisplay.textContent = "x" + combo;

    playPop();

    if (combo % 5 === 0) {
      pet.textContent = pets[Math.floor(Math.random() * pets.length)];
      message.textContent = reactions[Math.floor(Math.random() * reactions.length)];
    }

    setTimeout(() => {
      bubble.remove();

      if (board.children.length === 0) {
        fillBoard();
      }
    }, 220);
  });

  return bubble;
}

function fillBoard() {
  board.innerHTML = "";

  for (let i = 0; i < 25; i++) {
    board.appendChild(createBubble());
  }
}

document.getElementById("restart").addEventListener("click", () => {
  score = 0;
  combo = 0;
  scoreDisplay.textContent = 0;
  comboDisplay.textContent = "x0";
  pet.textContent = "🐻";
  message.textContent = "Hey! Let's pop something!";
  fillBoard();
});

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? "🔊" : "🔇";
});

fillBoard();
