// Keyboard and mouse intent. Keys walk; a click on explored floor pathfinds
// there; right-click (or C) leaves a chalk mark to remember a junction by.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      hooks.onKey(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      hooks.onClick(x, y, e.button === 2);
    });
  }
  intent() {
    const k = this.keys;
    return {
      dx: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
      dy: (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0),
      sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
    };
  }
}
