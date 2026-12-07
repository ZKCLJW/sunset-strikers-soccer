// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// colours, canvas text for the HUD and the panels, and a dotted crowd in the stands that never
// changes (one fixed seed at boot). Text that holds a number is rebuilt only when it changes.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };
const GOAL_TOP = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;
const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
const CROWD_COLORS = ['#e8b4b8', '#b8cce8', '#e8d9b8', '#c9b8e8', '#b8e8c9', '#f0f0f0'];

/** The crowd: 420 dots placed once, so every frame paints the same stands. */
function makeCrowd() {
  const rand = createRandom(20261207);
  const dots = [];
  for (let i = 0; i < 420; i += 1) {
    const band = rand();
    const y = band < 0.5
      ? 8 + rand() * 62
      : FIELD.height - 70 + rand() * 62;
    dots.push({
      x: 12 + rand() * (FIELD.width - 24),
      y,
      r: 2.5 + rand() * 2.5,
      color: CROWD_COLORS[Math.floor(rand() * CROWD_COLORS.length)],
    });
  }
  return dots;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = makeCrowd();
  const scoreLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    canvas.__fieldView = { scale: view.scale, x: view.x, y: view.y };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStands() {
    context.fillStyle = PALETTE.stands;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const dot of crowd) {
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(CENTRE.x, PITCH.y);
    context.lineTo(CENTRE.x, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, 72, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and arcs.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(x0, CENTRE.y - 130, dir * 150, 260);
      context.strokeRect(x0, CENTRE.y - 68, dir * 62, 136);
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      // Net: a pale mesh inside the frame.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(x0, GOAL_TOP, GOAL.depth, GOAL.mouth);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = x0 + 6; gx < x0 + GOAL.depth; gx += 7) {
        context.beginPath();
        context.moveTo(gx, GOAL_TOP);
        context.lineTo(gx, GOAL_BOTTOM);
        context.stroke();
      }
      for (let gy = GOAL_TOP + 8; gy < GOAL_BOTTOM; gy += 9) {
        context.beginPath();
        context.moveTo(x0, gy);
        context.lineTo(x0 + GOAL.depth, gy);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = PALETTE.post;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_TOP);
      context.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_BOTTOM);
      context.stroke();
      context.beginPath();
      context.moveTo(x0, GOAL_TOP);
      context.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_TOP);
      context.stroke();
      context.beginPath();
      context.moveTo(x0, GOAL_BOTTOM);
      context.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, GOAL_BOTTOM);
      context.stroke();
    }
  }

  function drawPlayers(state) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x + 3, p.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Control ring under the human's player.
      if (p.controlled) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
      }
      // Shirt.
      context.fillStyle = team.color;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.trim;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.stroke();
      // Number.
      text(String(p.num), p.x, p.y + 5, 15, p.team === 'home' ? '#3a2400' : '#032723', 'center', true);
      // The human's player's name, below them so it never covers the team names.
      if (p.controlled) {
        text(p.name, p.x, p.y + PLAYER.radius + 20, 15, PALETTE.text, 'center', true);
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(b.x + 3, b.y + BALL.radius + 2, BALL.radius, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ballMark;
    context.beginPath();
    context.arc(b.x - 2, b.y - 1, 3, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(b.x + 4, b.y + 3, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  function drawHud(state) {
    const bar = { x: 250, y: 8, width: FIELD.width - 500, height: 64 };
    context.fillStyle = PALETTE.hud;
    context.fillRect(bar.x, bar.y, bar.width, bar.height);
    context.strokeStyle = PALETTE.hudEdge;
    context.lineWidth = 2;
    context.strokeRect(bar.x, bar.y, bar.width, bar.height);
    const mid = FIELD.width / 2;
    context.textBaseline = 'alphabetic';
    // Clock on the bar's top line, score beneath it, both centred.
    text(clockText(state.timeLeft), mid, bar.y + 24, 19, PALETTE.muted, 'center', true);
    text(scoreLabel(`${state.scoreHome}  :  ${state.scoreAway}`), mid, bar.y + 56, 28, PALETTE.text, 'center', true);
    text(TEAMS.home.short, bar.x + 22, bar.y + 42, 26, TEAMS.home.color, 'left', true);
    text(TEAMS.away.short, bar.x + bar.width - 22, bar.y + 42, 26, TEAMS.away.color, 'right', true);
    // Small team names under the bar.
    text(TEAMS.home.name, bar.x + 22, bar.y + bar.height + 16, 13, PALETTE.muted, 'left');
    text(TEAMS.away.name, bar.x + bar.width - 22, bar.y + bar.height + 16, 13, PALETTE.muted, 'right');
  }

  function drawBanner(title, sub) {
    const w = 560;
    const h = sub ? 132 : 96;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = PALETTE.banner;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + (sub ? 62 : 60), 46, PALETTE.gold, 'center', true);
    if (sub) text(sub, FIELD.width / 2, y + 106, 22, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.banner;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.hudEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.gold, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.text, 'center');
  }

  const TITLE_LINES = [
    'Five-a-side under the floodlights. Two minutes, one winner.',
    'You are the ringed Striker — the game switches to the',
    'Striker nearest the ball. Move with WASD or arrow keys.',
    'Space shoots at goal. Click or X passes to a teammate.',
    'First to the final whistle takes the dusk derby.',
    '',
  ];
  const PAUSED_LINES = ['The ball waits where you left it.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the stands, the pitch, the players, then the HUD or a panel. */
  function draw(state, screen, wins) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands();
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = wins > 0 ? `Derbies won here: ${wins}` : 'No derby won yet — make this the first.';
      drawPanel('Sunset Strikers', TITLE_LINES, 'Press Space or click to kick off');
      return;
    }
    drawHud(state);
    if (state.phase === PHASE_KICKOFF) {
      drawBanner('KICKOFF', state.kickoffTeam === 'home' ? 'Sunset Strikers to start' : 'Harbour Rovers to start');
    } else if (state.phase === PHASE_GOAL) {
      const team = TEAMS[state.scorerTeam];
      drawBanner('GOAL!', `${state.scorer} scores for ${team.name} — ${state.scoreHome} : ${state.scoreAway}`);
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const home = state.scoreHome;
      const away = state.scoreAway;
      const result = home > away ? 'Sunset Strikers win the derby!' : home < away ? 'Harbour Rovers take it.' : 'Honours even — a draw.';
      OVER_LINES[0] = `Full time: ${TEAMS.home.short} ${home} — ${away} ${TEAMS.away.short}`;
      OVER_LINES[1] = result;
      OVER_LINES[2] = wins > 0 ? `Derbies won here: ${wins}` : '';
      drawPanel('Full Time', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
