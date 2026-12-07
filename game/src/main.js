// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { MATCH_SECONDS, STEP, WINS_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_KICKOFF, EVENT_PASS, PHASE_FULLTIME } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readWins() {
  try {
    return Number.parseInt(window.localStorage.getItem(WINS_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveWins(value) {
  try {
    window.localStorage.setItem(WINS_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the win count then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.wins);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let wins = readWins();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Kickoff. Sunset Strikers against Harbour Rovers, ${Math.floor(MATCH_SECONDS / 60)} minutes.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const home = world.state.scoreHome;
    const away = world.state.scoreAway;
    if (home > away) {
      wins += 1;
      saveWins(wins);
    }
    announce(home > away
      ? `Full time. Sunset Strikers win ${home} to ${away}.`
      : home < away
        ? `Full time. Harbour Rovers win ${away} to ${home}.`
        : `Full time. A ${home} all draw.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick();
    else if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_GOAL) {
      audio.cheer();
      const s = world.state;
      announce(`Goal! ${s.scorer} for ${s.scorerTeam === 'home' ? 'Sunset Strikers' : 'Harbour Rovers'}. ${s.scoreHome} to ${s.scoreAway}.`);
    }
    if (events & EVENT_KICKOFF) audio.whistle(false);
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      endGame();
    }
  }

  function step(actions) {
    const move = input.move();
    const click = actions & ACTION_PASS ? input.takeClick() : null;
    const events = world.step(STEP, {
      x: move.x,
      y: move.y,
      shoot: (actions & ACTION_SHOOT) !== 0,
      pass: (actions & ACTION_PASS) !== 0,
      passPoint: click,
    });
    handleEvents(events);
    if (world.state.phase === PHASE_FULLTIME && screen === SCREEN_PLAY) endGame();
  }

  /** Actions are taken once per frame here; the first step of the frame gets the shoot/pass bits. */
  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return true;
    }
    if (actions & ACTION_SHOOT && screen === SCREEN_TITLE) {
      startGame();
      return true;
    }
    // A click anywhere starts the game from the title or the full-time screen.
    if (actions & ACTION_PASS && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return true;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const justStarted = handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = !justStarted;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, wins);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  canvas.addEventListener('pointerdown', () => audio.unlock());
  announce('Sunset Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
