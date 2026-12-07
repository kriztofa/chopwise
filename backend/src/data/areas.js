// Supported delivery areas with approximate centre coordinates. Used to place
// addresses on the map when the user does not share GPS. Extend as you launch.
module.exports = [
  { city: 'Lagos', state: 'Lagos', areas: [
    ['Lekki Phase 1', 6.4474, 3.4723], ['Victoria Island', 6.4281, 3.4219], ['Ikoyi', 6.4549, 3.4342], ['Ajah', 6.4698, 3.5852],
    ['Yaba', 6.5095, 3.3711], ['Surulere', 6.5005, 3.3581], ['Ikeja', 6.6018, 3.3515], ['Ikeja GRA', 6.5833, 3.3583],
    ['Maryland', 6.5710, 3.3670], ['Gbagada', 6.5550, 3.3890], ['Magodo', 6.6200, 3.3840], ['Ogudu', 6.5760, 3.3950],
    ['Festac Town', 6.4660, 3.2830], ['Oshodi', 6.5560, 3.3430], ['Chevron', 6.4410, 3.5300], ['Sangotedo', 6.4690, 3.6290],
  ] },
  { city: 'Abuja', state: 'FCT', areas: [
    ['Wuse 2', 9.0765, 7.4795], ['Wuse', 9.0700, 7.4700], ['Maitama', 9.0880, 7.4960], ['Garki', 9.0333, 7.4892],
    ['Asokoro', 9.0400, 7.5250], ['Jabi', 9.0650, 7.4250], ['Utako', 9.0700, 7.4400], ['Gwarinpa', 9.1050, 7.4000],
    ['Lokogoma', 8.9900, 7.4600], ['Life Camp', 9.0800, 7.4000], ['Kubwa', 9.1500, 7.3300], ['Lugbe', 8.9800, 7.3800],
  ] },
].map((c) => ({ ...c, areas: c.areas.map(([name, latitude, longitude]) => ({ name, latitude, longitude })) }));
