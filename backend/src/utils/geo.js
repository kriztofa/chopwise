// Great-circle distance in km (Haversine). Used for delivery fee estimates and
// rider matching. Road distance from a routing API can replace this later.
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const rad = (d) => (Number(d) * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
module.exports = { haversineKm };
