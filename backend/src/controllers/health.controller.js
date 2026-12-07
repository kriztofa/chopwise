const healthService = require('../services/health.service');
exports.health = async (_req, res) => {
  const result = await healthService.check();
  res.status(result.status === 'ok' ? 200 : 503).json(result);
};
