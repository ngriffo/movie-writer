const ws = MW.workspace;
const initial = ws.state();
const textBefore = JSON.stringify(MW.serialize());
function check(value, message) { if (!value) throw Error(message); }
function drag(selector, dx, dy, destinationX) {
  const element = document.querySelector(selector);
  const rect = element.getBoundingClientRect();
  check(rect.width && rect.height, selector + ' has no hit area');
  const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  function send(target, name, clientX, clientY) {
    target.dispatchEvent(new PointerEvent(name, {bubbles:true, pointerId:1, isPrimary:true, button:0, clientX, clientY}));
  }
  send(element, 'pointerdown', x, y);
  send(window, 'pointermove', destinationX ?? x + dx, y + dy);
  send(window, 'pointerup', destinationX ?? x + dx, y + dy);
}
try {
  ws.reset();
  for (const [paperColor, expected] of [['white','rgb(255, 255, 255)'],['ivory','rgb(246, 243, 233)']]) {
    ws.set({deskColor:'black',paperColor});
    await new Promise(resolve => setTimeout(resolve, 500));
    check(getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)', 'Black desk');
    check(getComputedStyle(document.querySelector('.titlepage')).backgroundColor === expected, 'Paper color');
  }
  drag('.workspace-resize', 80, 0);
  check(ws.state().width === 352, 'Left edge drag');
  ws.set({side:'right'});
  drag('.workspace-resize', 40, 0);
  check(ws.state().width === 312, 'Right edge drag');
  ws.arrange(true);
  drag('.rail .workspace-grip', -170, 80);
  check(ws.state().side === 'float', 'Undock navigator');
  drag('.rail .workspace-grip', 0, 0, 10);
  check(ws.state().side === 'left', 'Dock navigator');
  for (const [selector, id] of [['.floating-tools','tools'],['.dock','dock']]) {
    drag(selector + ' .workspace-grip', -80, -70);
    check(ws.state().positions[id], 'Move ' + id);
  }
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  check(!ws.state().arranging, 'Exit Arrange');
  check(JSON.stringify(MW.serialize()) === textBefore, 'Workspace changed screenplay');
  return 'Resize both sides, float, dock, move tools and element bar, Escape and screenplay preservation passed';
} finally { ws.restore(initial); }
