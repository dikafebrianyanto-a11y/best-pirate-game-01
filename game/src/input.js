// Input: keyboard and mouse, reduced to one helm object per frame.
// Keys are read as held state; presses that act once (sails, dock, pause) are
// exposed as edge flags the game loop consumes and clears each step.

export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    // Edge flags: set on keydown, read once by the loop, then cleared.
    pressed: new Set(),
    canvas,
  };
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    input.pressed.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouseDown = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

/**
 * Read the current helm: steering, sail steps, aim in logical field pixels,
 * fire, and dock. `scale` converts canvas pixels to field pixels.
 */
export function readHelm(input, scale, offsetX, offsetY) {
  const keys = input.keys;
  const pressed = input.pressed;
  const helm = {
    left: keys.has('ArrowLeft') || keys.has('KeyA'),
    right: keys.has('ArrowRight') || keys.has('KeyD'),
    sailUp: pressed.has('ArrowUp') || pressed.has('KeyW'),
    sailDown: pressed.has('ArrowDown') || pressed.has('KeyS'),
    aimX: (input.mouseX - offsetX) / scale,
    aimY: (input.mouseY - offsetY) / scale,
    fire: keys.has('Space') || input.mouseDown,
    dock: pressed.has('KeyE'),
    pause: pressed.has('KeyP') || pressed.has('Escape'),
    mute: pressed.has('KeyM'),
    restart: pressed.has('KeyR'),
    anyKey: pressed.size > 0,
  };
  input.pressed.clear();
  return helm;
}

/** Was a key pressed this frame? Consumed by menus, not by the helm. */
export function wasPressed(input, code) {
  return input.pressed.has(code);
}

export function clearPressed(input) {
  input.pressed.clear();
}
