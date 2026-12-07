// Express 5 forwards rejected promises to the error handler natively; this
// wrapper is kept for explicitness and Express 4 compatibility.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
