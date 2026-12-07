const { PrismaClient } = require('@prisma/client');
const env = require('../config/env');

// Single shared client. Prisma uses parameterised queries, which protects
// against SQL injection; never build SQL with string concatenation.
const prisma = global.__prisma || new PrismaClient({ log: env.isProd ? ['error'] : ['warn', 'error'] });
if (!env.isProd) global.__prisma = prisma;

module.exports = prisma;
