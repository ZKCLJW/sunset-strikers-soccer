// The match itself, with no drawing and no browser in it: two five-a-side teams, a ball with
// friction and bounces, goals, a two-minute clock, kickoff, goal celebrations and the full-time
// whistle. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react (sounds, announcements) without the world knowing about screens. Nothing here
// allocates after createWorld returns.

import { BALL, FIELD, FORMATION, GOAL, GOAL_SECONDS, KICKOFF_SECONDS, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOOT, SQUADS, TEAMS } from './config.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_GOAL = 1;
export const EVENT_KICK = 2;
export const EVENT_PASS = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_KICKOFF = 16;

const GOAL_TOP = PITCH.y + (PITCH.height - GOAL.mouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + GOAL.mouth;
const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a formation slot sits on the pitch for the team attacking in `direction`. */
function slotPosition(slot, direction) {
  const fx = direction === 1 ? slot.x : 1 - slot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + slot.y * PITCH.height };
}

export function createWorld(random) {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    for (let i = 0; i < FORMATION.length; i += 1) {
      const slot = FORMATION[i];
      const home = slotPosition(slot, team.attack);
      players.push({
        team: teamKey,
        role: slot.role,
        name: SQUADS[teamKey][i],
        num: i + 1,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        homeX: home.x,
        homeY: home.y,
        facing: team.attack,
        controlled: false,
        shield: 0,
      });
    }
  }

  const ball = { x: CENTRE.x, y: CENTRE.y, vx: 0, vy: 0, owner: null };
  let lastKicker = null;
  /** Seconds after a tackle during which nobody may pick the ball up, so the tackler's team
   *  can actually win it instead of the carrier re-collecting it on the next step. */
  let pickupDelay = 0;
  const state = {
    players,
    ball,
    scoreHome: 0,
    scoreAway: 0,
    timeLeft: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_SECONDS,
    kickoffTeam: 'home',
    scorer: null,
    scorerTeam: null,
  };

  function goalTarget(teamKey) {
    // The goal the team attacks: home shoots right, away shoots left.
    return teamKey === 'home'
      ? { x: PITCH.x + PITCH.width, y: CENTRE.y }
      : { x: PITCH.x, y: CENTRE.y };
  }

  function ownGoal(teamKey) {
    return teamKey === 'home'
      ? { x: PITCH.x, y: CENTRE.y }
      : { x: PITCH.x + PITCH.width, y: CENTRE.y };
  }

  function setPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.facing = TEAMS[p.team].attack;
      p.shield = 0;
    }
    // The kickoff team's forward starts on the ball.
    const forward = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    forward.x = CENTRE.x - TEAMS[kickoffTeam].attack * 26;
    forward.y = CENTRE.y;
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = forward;
    forward.shield = PLAYER.shield;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.timeLeft = MATCH_SECONDS;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_SECONDS;
    state.kickoffTeam = 'home';
    state.scorer = null;
    state.scorerTeam = null;
    setPositions('home');
  }

  /** The home player the human drives: the outfield player nearest the ball. */
  function nearestHomeOutfield() {
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function updateControlled() {
    const next = nearestHomeOutfield();
    for (const p of players) p.controlled = p === next;
  }

  function kickBall(player, tx, ty, power) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * power;
    ball.vy = (dy / len) * power;
    ball.owner = null;
    lastKicker = player;
    player.shield = 0;
  }

  function shoot(player) {
    const target = goalTarget(player.team);
    const aimY = target.y + (random() * 2 - 1) * SHOOT.aimError;
    kickBall(player, target.x, aimY, SHOOT.power);
    return EVENT_KICK;
  }

  /** Pass to the teammate best placed in the direction of `point` (or straight ahead). */
  function pass(player, point) {
    let best = null;
    let bestScore = -Infinity;
    const dirX = point ? point.x - player.x : player.facing;
    const dirY = point ? point.y - player.y : 0;
    const dirLen = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 40 || d > 620) continue;
      const alignment = (dx * ux + dy * uy) / d;
      const score = alignment * 2 - d / 620 + (mate.role === 'FW' ? 0.25 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return 0;
    kickBall(player, best.x, best.y, PASS.power);
    return EVENT_PASS;
  }

  /** Steer a player towards a point at up to `speed`. */
  function steer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    const wantX = d > 4 ? (dx / d) * speed : 0;
    const wantY = d > 4 ? (dy / d) * speed : 0;
    const k = Math.min(1, (PLAYER.accel * dt) / PLAYER.maxSpeed);
    player.vx += (wantX - player.vx) * k;
    player.vy += (wantY - player.vy) * k;
    if (Math.abs(player.vx) > 4 || Math.abs(player.vy) > 4) player.facing = player.vx >= 0 ? 1 : -1;
  }

  function movePlayer(player, dt) {
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (player.shield > 0) player.shield -= dt;
  }

  /** Push overlapping players apart so the pack never stacks on one spot. */
  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }
  }

  /** Decide what an AI player does this step. `input` is the human's move for the controlled one. */
  function aiMove(player, input, dt) {
    const target = goalTarget(player.team);
    const own = ownGoal(player.team);
    const ballDist = dist(player.x, player.y, ball.x, ball.y);

    if (player.controlled) {
      steer(player, player.x + input.x * 60, player.y + input.y * 60, PLAYER.maxSpeed, dt);
      return;
    }

    if (player.role === 'GK') {
      // A keeper who catches the ball distributes it up the pitch instead of holding it.
      if (ball.owner === player) {
        const outlet = players.find((p) => p.team === player.team && p.role === 'DF');
        if (outlet) pass(player, { x: outlet.x, y: outlet.y });
        return;
      }
      // Guard the mouth from the goal line itself, so a carrier cannot walk the ball in
      // past the keeper: track the ball's height, step out when it comes close.
      const guardX = own.x + (player.team === 'home' ? 14 : -14);
      const goalDist = dist(ball.x, ball.y, own.x, own.y);
      if (ball.owner === null && Math.hypot(ball.vx, ball.vy) < 420 && goalDist < 240) {
        // A slow loose ball near the goal is the keeper's to collect.
        steer(player, ball.x, ball.y, PLAYER.keeperSpeed, dt);
        return;
      }
      if (ball.owner && ball.owner.team !== player.team && goalDist < 300) {
        // An opposing carrier bearing down on the goal: rush out to cut the angle instead
        // of waiting on the line for a point-blank shot.
        const rushX = own.x + (player.team === 'home' ? 80 : -80);
        steer(player, rushX, ball.y, PLAYER.keeperSpeed, dt);
        return;
      }
      const reach = clamp(ball.y, GOAL_TOP - 30, GOAL_BOTTOM + 30);
      const close = goalDist < 380;
      // Against a fast shot the keeper cannot reposition at full speed: a well-placed
      // shot to the corner beats the dive, a central one does not.
      const shotComing = ball.owner === null && Math.hypot(ball.vx, ball.vy) > 500 && goalDist < 420;
      steer(player, guardX, close ? ball.y : reach, shotComing ? 300 : PLAYER.keeperSpeed, dt);
      return;
    }

    if (ball.owner === player) {
      // Dribble at the goal; shoot in range, or slip a pass when crowded.
      const goalDist = dist(player.x, player.y, target.x, target.y);
      const crowded = players.some((o) => o.team !== player.team && dist(o.x, o.y, player.x, player.y) < 70);
      if (goalDist < SHOOT.aiRange && random() < dt * 2.2) shoot(player);
      else if (crowded && random() < dt * 1.6) pass(player, null);
      else steer(player, target.x, target.y + (random() - 0.5) * 40, PLAYER.maxSpeed * 0.95, dt);
      return;
    }

    const chasing = ball.owner === null || ball.owner.team !== player.team;
    // The closest AI outfield player presses the ball. The human's player is not counted
    // here: if the human stands off, a teammate still covers instead of everybody waiting.
    const nearestToBall = players
      .filter((p) => p.team === player.team && p.role !== 'GK' && !p.controlled)
      .every((p) => p === player || dist(p.x, p.y, ball.x, ball.y) >= ballDist);
    if (chasing && nearestToBall) {
      // The closest outfield player presses the ball.
      steer(player, ball.x, ball.y, PLAYER.maxSpeed * 0.97, dt);
    } else {
      // Everyone else holds a shifted formation spot: home base pulled towards the ball.
      const pull = 0.35;
      const tx = player.homeX + (ball.x - player.homeX) * pull * 0.5;
      const ty = player.homeY + (ball.y - player.homeY) * pull;
      steer(player, tx, ty, PLAYER.maxSpeed * 0.7, dt);
    }
  }

  /** A loose ball bounces off players — a keeper in the way can save a shot. */
  function collideBallWithPlayers() {
    if (ball.owner) return;
    for (const p of players) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius + BALL.radius;
      if (d < 0.01 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      ball.x = p.x + nx * min;
      ball.y = p.y + ny * min;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        // A keeper's block parries the ball back up the pitch instead of dropping it at
        // their feet for an instant rebound; outfield blocks are softer. A keeper who
        // kills the ball's pace catches it outright, and the attack is over.
        const restitution = p.role === 'GK' ? 0.55 : 0.55;
        ball.vx -= (1 + restitution) * vn * nx;
        ball.vy -= (1 + restitution) * vn * ny;
        ball.vx *= 0.9;
        ball.vy *= 0.9;
        if (p.role === 'GK' && Math.hypot(ball.vx, ball.vy) < 380) {
          ball.owner = p;
          p.shield = PLAYER.shield;
          ball.vx = 0;
          ball.vy = 0;
        }
      }
    }
  }

  function stepBall(dt) {
    if (ball.owner) {
      const o = ball.owner;
      // The ball stays at the carrier's feet, inside the pitch: a dribble cannot score by
      // itself, and a defender collecting a ball on their own goal line cannot turn it into
      // an own goal. Only a shot, a pass or a loose ball can cross the line.
      const ahead = 8;
      ball.x = clamp(o.x + o.facing * ahead, PITCH.x + BALL.radius, PITCH.x + PITCH.width - BALL.radius);
      ball.y = clamp(o.y + (Math.abs(o.vy) > 20 ? Math.sign(o.vy) * 4 : 0), PITCH.y + BALL.radius, PITCH.y + PITCH.height - BALL.radius);
      ball.vx = o.vx;
      ball.vy = o.vy;
      return 0;
    }
    const retain = Math.exp(-BALL.friction * dt);
    ball.vx *= retain;
    ball.vy *= retain;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    collideBallWithPlayers();

    // Top and bottom touchlines bounce.
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = -ball.vy * BALL.bounce;
    } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -ball.vy * BALL.bounce;
    }

    // Goal lines: inside the mouth is a goal, outside it the wall bounces.
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    if (ball.x < PITCH.x + BALL.radius) {
      if (inMouth) return goalScored('away');
      ball.x = PITCH.x + BALL.radius;
      ball.vx = -ball.vx * BALL.bounce;
    } else if (ball.x > PITCH.x + PITCH.width - BALL.radius) {
      if (inMouth) return goalScored('home');
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -ball.vx * BALL.bounce;
    }
    return 0;
  }

  function goalScored(teamKey) {
    if (teamKey === 'home') state.scoreHome += 1;
    else state.scoreAway += 1;
    state.scorer = lastKicker ? lastKicker.name : (teamKey === 'home' ? 'Mara' : 'Liv');
    state.scorerTeam = teamKey;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_SECONDS;
    state.kickoffTeam = teamKey === 'home' ? 'away' : 'home';
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  /** A loose ball is picked up by the first player close enough; a tackle frees an owned ball,
   *  but only as a chance each step, so a carrier under pressure still gets a touch to shoot or
   *  pass instead of losing it the instant a defender arrives. */
  function stepPossession(dt) {
    if (pickupDelay > 0) pickupDelay -= dt;
    if (ball.owner) {
      const owner = ball.owner;
      if (owner.shield > 0) return;
      for (const p of players) {
        if (p.team === owner.team || p.role === 'GK') continue;
        if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 2 && random() < 0.008) {
          // Pop the ball towards the tackler so their team can win it.
          const dx = p.x - owner.x;
          const dy = p.y - owner.y;
          const len = Math.hypot(dx, dy) || 1;
          ball.owner = null;
          ball.vx = (dx / len) * 280;
          ball.vy = (dy / len) * 280;
          pickupDelay = 0.35;
          return;
        }
      }
      return;
    }
    if (pickupDelay > 0) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) return;
    for (const p of players) {
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 3) {
        ball.owner = p;
        p.shield = PLAYER.shield;
        ball.vx = 0;
        ball.vy = 0;
        return;
      }
    }
  }

  /**
   * One fixed step. `input` is {x, y, shoot, pass, passPoint}: the human's move and one-shot
   * actions for the controlled player. Returns EVENT_* flags for the caller.
   */
  function step(dt, input) {
    let events = 0;
    if (state.phase === PHASE_FULLTIME) return events;

    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_KICKOFF;
      }
      return events;
    }

    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        setPositions(state.kickoffTeam);
        state.phase = PHASE_KICKOFF;
        state.phaseTimer = KICKOFF_SECONDS;
        state.scorer = null;
        state.scorerTeam = null;
        updateControlled();
      }
      return events;
    }

    // PHASE_PLAY
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = PHASE_FULLTIME;
      ball.owner = null;
      return EVENT_FULLTIME;
    }

    const controlled = players.find((p) => p.controlled);
    if (controlled && ball.owner === controlled) {
      if (input.shoot) events |= shoot(controlled);
      else if (input.pass) events |= pass(controlled, input.passPoint);
    }

    for (const p of players) aiMove(p, input, dt);
    for (const p of players) movePlayer(p, dt);
    separatePlayers();
    events |= stepBall(dt);
    if (state.phase === PHASE_PLAY) stepPossession(dt);
    if (state.phase === PHASE_PLAY) updateControlled();
    return events;
  }

  reset();
  updateControlled();
  return { state, reset, step, shoot, pass };
}
