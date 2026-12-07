// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (chase the ball,
// shoot when in range, pass when crowded), so the frame is what a short game really looks like
// and the same seed always gives the same frame. The goal scene keeps playing until a goal goes
// in; the end scene plays the whole two minutes to the final whistle.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 1;
const PLAY_SECONDS = 22;
const SCENE_LIMIT_SECONDS = 240;

const HOME_GOAL = { x: 1210, y: 366 };

/** Steer the controlled Striker like a hurried player: chase the ball, dribble at the goal
 *  with it, and shoot when in range. */
function autopilotInput(world) {
  const state = world.state;
  const controlled = state.players.find((p) => p.controlled);
  if (!controlled) return { x: 0, y: 0, shoot: false, pass: false, passPoint: null };
  const ball = state.ball;
  const hasBall = ball.owner === controlled;
  if (hasBall) {
    const goalDist = Math.hypot(HOME_GOAL.x - controlled.x, HOME_GOAL.y - controlled.y);
    return {
      x: (HOME_GOAL.x - controlled.x) / goalDist,
      y: (HOME_GOAL.y - controlled.y) / goalDist,
      shoot: goalDist < 320,
      pass: false,
      passPoint: null,
    };
  }
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, shoot: false, pass: false, passPoint: null };
}

/** Run the world forward until `stop` says so, or the step budget runs out. */
function runFor(world, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (stop && stop(events)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and return
 * the screen to draw over it and the win count to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    runFor(world, START_SECONDS, null);
    return { screen: SCREEN_TITLE, wins: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, null);
    return { screen: SCREEN_PLAY, wins: 0 };
  }
  if (name === 'goal') {
    // Play until somebody scores; the frame freezes in the celebration.
    runFor(world, SCENE_LIMIT_SECONDS, (events) => (events & EVENT_GOAL) !== 0);
    if (world.state.phase !== PHASE_GOAL) {
      // A goalless game after two and a half minutes is possible; stage the moment directly
      // through the world's own kick: the home forward shoots from close range.
      const forward = world.state.players.find((p) => p.team === 'home' && p.role === 'FW');
      world.state.ball.owner = forward;
      world.state.ball.x = forward.x;
      world.state.ball.y = forward.y;
      world.shoot(forward);
      runFor(world, 2, (events) => (events & EVENT_GOAL) !== 0);
    }
    return { screen: SCREEN_PLAY, wins: 0 };
  }
  // end: the whole match, to the final whistle.
  runFor(world, SCENE_LIMIT_SECONDS, (events) => (events & EVENT_FULLTIME) !== 0);
  return { screen: world.state.phase === PHASE_FULLTIME ? SCREEN_OVER : SCREEN_PLAY, wins: world.state.scoreHome > world.state.scoreAway ? 1 : 0 };
}
