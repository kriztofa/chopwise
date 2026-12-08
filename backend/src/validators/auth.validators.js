const { z } = require('zod');
const { normalizeNgPhone } = require('../utils/phone');

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(255);
const password = z.string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters') // bcrypt limit
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
const phone = z.string().trim().transform((v, ctx) => {
  const n = normalizeNgPhone(v);
  if (!n) { ctx.addIssue({ code: 'custom', message: 'Enter a valid Nigerian phone number' }); return z.NEVER; }
  return n;
});
const name = (label) => z.string().trim().min(1, `${label} is required`).max(80);

const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

const person = { email, password, phone, firstName: name('First name'), lastName: name('Last name') };

exports.registerCustomer = z.object(person);

exports.registerVendor = z.object({
  ...person,
  restaurant: z.object({
    name: z.string().trim().min(2, 'Restaurant name is required').max(120),
    description: z.string().trim().max(1000).optional(),
    phone,
    street: z.string().trim().min(3, 'Street address is required').max(255),
    area: z.string().trim().min(2, 'Area is required').max(120),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    latitude: lat,
    longitude: lng,
    cuisineTags: z.array(z.string().trim().min(1).max(30)).max(8).default([]),
  }),
});

exports.registerRider = z.object({
  ...person,
  vehicleType: z.enum(['BICYCLE', 'MOTORCYCLE', 'CAR']),
  plateNumber: z.string().trim().toUpperCase().max(20).optional(),
}).refine((d) => d.vehicleType === 'BICYCLE' || !!d.plateNumber, { message: 'Plate number is required for motorcycles and cars', path: ['plateNumber'] });

exports.login = z.object({ email, password: z.string().min(1, 'Password is required').max(200) });

exports.updateProfile = z.object({
  firstName: name('First name').optional(),
  lastName: name('Last name').optional(),
  phone: phone.optional(),
  avatarUrl: z.string().url().max(500).nullable().optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });

exports.changePassword = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: password,
}).refine((d) => d.currentPassword !== d.newPassword, { message: 'New password must be different', path: ['newPassword'] });

const addressBody = {
  label: z.string().trim().min(1).max(40),
  street: z.string().trim().min(3, 'Street address is required').max(255),
  area: z.string().trim().min(2, 'Area is required').max(120),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  latitude: lat,
  longitude: lng,
  instructions: z.string().trim().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
};
exports.createAddress = z.object(addressBody);
exports.updateAddress = z.object(addressBody).partial().refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update' });
exports.idParam = z.object({ id: z.string().uuid('Invalid id') });
exports.notificationsQuery = z.object({
  unread: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

exports.forgotPassword = z.object({ email });
exports.resetPassword = z.object({ token: z.string().trim().min(20).max(200), password });
