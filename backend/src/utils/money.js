// All amounts are integers in kobo. 1 NGN = 100 kobo.
const toKobo = (naira) => Math.round(Number(naira) * 100);
const toNaira = (kobo) => kobo / 100;
const applyBps = (amount, bps) => Math.round((amount * bps) / 10000);
module.exports = { toKobo, toNaira, applyBps };
