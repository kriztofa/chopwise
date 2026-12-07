// Thin wrapper so services can emit without caring whether a socket server runs (tests, scripts).
function emit(rooms, event, payload) {
  try {
    const { getIO } = require('../sockets');
    let target = getIO();
    for (const room of [].concat(rooms).filter(Boolean)) target = target.to(room);
    target.emit(event, payload);
  } catch { /* no socket server */ }
}
module.exports = { emit };
