const env = require('../config/env');

// The provider in use is decided once, from PAYMENT_MODE. Test mode is refused in production (config/env.js).
const provider = env.PAYMENT_MODE === 'paystack' ? require('./paystack.provider') : require('./test.provider');

module.exports = { provider, paystack: require('./paystack.provider'), isTestMode: env.PAYMENT_MODE === 'test' };
