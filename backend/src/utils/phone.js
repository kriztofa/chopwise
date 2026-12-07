// Normalise Nigerian phone numbers to E.164 (+234XXXXXXXXXX).
// Accepts 08031234567, 8031234567, 2348031234567, +234 803 123 4567.
function normalizeNgPhone(input) {
  if (!input) return null;
  const digits = String(input).replace(/[^\d]/g, '');
  let local;
  if (digits.startsWith('234') && digits.length === 13) local = digits.slice(3);
  else if (digits.startsWith('0') && digits.length === 11) local = digits.slice(1);
  else if (digits.length === 10) local = digits;
  else return null;
  if (!/^[789][01]\d{8}$/.test(local)) return null;
  return `+234${local}`;
}
module.exports = { normalizeNgPhone };
