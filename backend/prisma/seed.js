/* eslint-disable no-console */
// Development seed: realistic Lagos & Abuja data for every role.
// Safe to re-run: it wipes and recreates all rows (never run against production).
require('../src/config/env');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { quote } = require('../src/services/pricing.service');

const prisma = new PrismaClient();
const DEV_PASSWORD = 'Password123!';
const N = (naira) => naira * 100; // naira -> kobo

// Deterministic PRNG so every seed produces the same data.
let s = 42;
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
const img = (id, w = 800) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const slugify = (t) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const orderCode = () => 'CW-' + Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');

const CATEGORIES = [
  ['Rice Dishes', '1512058564366-18510be2db19'],
  ['Swallow & Soups', '1585937421612-70a008356fbe'],
  ['Grills & Suya', '1555939594-58d7cb561ad1'],
  ['Shawarma & Wraps', '1529006557810-274b9b2fc783'],
  ['Pizza', '1565299624946-b28f40a0ae38'],
  ['Burgers', '1568901346375-23c9450c58cd'],
  ['Chicken', '1626082927389-6cd097cdc6ec'],
  ['Seafood', '1559847844-5315695dadae'],
  ['Healthy Bowls', '1546069901-ba9599a7e63c'],
  ['Pastries & Snacks', '1601050690597-df0568f70950'],
  ['Desserts', '1551024601-bec78aea704b'],
  ['Drinks', '1497534446932-c925b458314e'],
];

// [name, price ₦, category, menu section, description]
const RESTAURANTS = [
  {
    name: 'Ofada Junction', area: 'Lekki Phase 1', city: 'Lagos', state: 'Lagos', lat: 6.4474, lng: 3.4723,
    street: '14 Admiralty Way', tags: ['Nigerian', 'Rice', 'Local'], cover: '1604908176997-125f25cc6f3d', prep: 25, rating: 4.7,
    desc: 'Proper ofada rice with ayamase, slow-cooked stews and Saturday specials from a family kitchen.',
    menu: [
      ['Ofada Rice & Ayamase', 4500, 'Rice Dishes', 'Mains', 'Unpolished local rice with green pepper sauce, assorted meat and boiled egg.'],
      ['Smoky Party Jollof', 3800, 'Rice Dishes', 'Mains', 'Firewood-style jollof with fried plantain and a quarter chicken.'],
      ['Native Fried Rice', 3900, 'Rice Dishes', 'Mains', 'Fried rice with liver, prawns and mixed vegetables.'],
      ['Beans & Dodo', 2500, 'Rice Dishes', 'Mains', 'Honey beans porridge with sweet fried plantain.'],
      ['Assorted Meat (extra)', 1500, 'Rice Dishes', 'Sides', 'Shaki, ponmo and beef.'],
      ['Moin Moin', 900, 'Pastries & Snacks', 'Sides', 'Steamed bean pudding with egg and fish.'],
      ['Zobo (50cl)', 800, 'Drinks', 'Drinks', 'Chilled hibiscus drink with ginger and pineapple.'],
    ],
  },
  {
    name: 'The Suya Lab', area: 'Wuse 2', city: 'Abuja', state: 'FCT', lat: 9.0765, lng: 7.4795,
    street: '22 Aminu Kano Crescent', tags: ['Grills', 'Suya', 'Late night'], cover: '1544025162-d76694265947', prep: 20, rating: 4.8,
    hours: { opensAt: '12:00', closesAt: '03:00' }, // crosses midnight
    desc: 'Charcoal-grilled suya, kilishi and peppered meats spiced with our own yaji blend.',
    menu: [
      ['Beef Suya (Large)', 4000, 'Grills & Suya', 'Grills', 'Thin-sliced beef, yaji spice, onions, tomatoes and cabbage.'],
      ['Chicken Suya', 3500, 'Grills & Suya', 'Grills', 'Boneless thigh skewers with extra yaji.'],
      ['Ram Suya', 5000, 'Grills & Suya', 'Grills', 'Tender ram cuts on the grill.'],
      ['Grilled Croaker Fish', 8500, 'Seafood', 'Grills', 'Whole croaker with pepper sauce and chips.'],
      ['Kilishi Pack', 3000, 'Pastries & Snacks', 'Sides', 'Sun-dried spiced beef, 150g.'],
      ['Chapman', 1500, 'Drinks', 'Drinks', 'House chapman with cucumber and lemon.'],
    ],
  },
  {
    name: 'Crust & Co. Pizzeria', area: 'Victoria Island', city: 'Lagos', state: 'Lagos', lat: 6.4281, lng: 3.4219,
    street: '5 Adeola Odeku Street', tags: ['Pizza', 'Italian'], cover: '1513104890138-7c749659a591', prep: 30, rating: 4.5,
    desc: 'Hand-stretched sourdough pizzas from a stone oven, plus pastas and sides.',
    menu: [
      ['Margherita (12")', 7500, 'Pizza', 'Pizzas', 'San Marzano tomato, fior di latte, basil.'],
      ['Suya Pepperoni (12")', 9500, 'Pizza', 'Pizzas', 'Pepperoni, suya-spiced beef, red onion and chilli honey.'],
      ['BBQ Chicken (12")', 9000, 'Pizza', 'Pizzas', 'Smoky BBQ base, grilled chicken, sweetcorn.'],
      ['Creamy Prawn Pasta', 8000, 'Seafood', 'Pasta', 'Linguine with prawns in garlic cream.'],
      ['Garlic Knots', 2500, 'Pastries & Snacks', 'Sides', 'Six knots with herb butter.'],
      ['Tiramisu', 3500, 'Desserts', 'Desserts', 'Classic espresso-soaked layers.'],
      ['Sparkling Lemonade', 1800, 'Drinks', 'Drinks', 'Freshly squeezed, lightly sparkling.'],
    ],
  },
  {
    name: 'Stack House Burgers', area: 'Ikeja GRA', city: 'Lagos', state: 'Lagos', lat: 6.5833, lng: 3.3583,
    street: '9 Isaac John Street', tags: ['Burgers', 'American', 'Fries'], cover: '1550547660-d9450f859349', prep: 20, rating: 4.4,
    desc: 'Double-smashed beef patties, crispy chicken sandwiches and loaded fries.',
    menu: [
      ['Classic Double Stack', 6500, 'Burgers', 'Burgers', 'Two smashed patties, cheddar, pickles, house sauce.'],
      ['Spicy Chicken Burger', 5500, 'Burgers', 'Burgers', 'Crispy thigh, chilli mayo, slaw.'],
      ['Mushroom Swiss Burger', 6800, 'Burgers', 'Burgers', 'Beef, sautéed mushrooms and Swiss cheese.'],
      ['Loaded Fries', 3000, 'Pastries & Snacks', 'Sides', 'Fries, cheese sauce, beef bits, jalapeño.'],
      ['Chicken Wings (6)', 4000, 'Chicken', 'Sides', 'Tossed in honey-pepper glaze.'],
      ['Vanilla Milkshake', 2800, 'Desserts', 'Shakes', 'Thick, real vanilla.'],
    ],
  },
  {
    name: 'Bowl Theory', area: 'Ikoyi', city: 'Lagos', state: 'Lagos', lat: 6.4549, lng: 3.4342,
    street: '3 Awolowo Road', tags: ['Healthy', 'Salads', 'Vegan options'], cover: '1546069901-ba9599a7e63c', prep: 15, rating: 4.6,
    desc: 'Grain bowls, salads and cold-pressed juices built around fresh local produce.',
    menu: [
      ['Grilled Chicken Power Bowl', 5800, 'Healthy Bowls', 'Bowls', 'Brown rice, grilled chicken, avocado, greens, tahini.'],
      ['Vegan Buddha Bowl', 5200, 'Healthy Bowls', 'Bowls', 'Quinoa, roasted sweet potato, chickpeas, kale.'],
      ['Salmon Poke Bowl', 8500, 'Seafood', 'Bowls', 'Salmon, sushi rice, edamame, mango, sesame.'],
      ['Caesar Salad', 4500, 'Healthy Bowls', 'Salads', 'Romaine, parmesan, croutons, chicken.'],
      ['Green Detox Juice', 2500, 'Drinks', 'Juices', 'Cucumber, apple, spinach, ginger.'],
      ['Fruit Parfait', 2200, 'Desserts', 'Desserts', 'Greek yoghurt, granola, seasonal fruit.'],
    ],
  },
  {
    name: 'Calabar Pot', area: 'Garki', city: 'Abuja', state: 'FCT', lat: 9.0333, lng: 7.4892,
    street: '41 Ahmadu Bello Way', tags: ['Nigerian', 'Soups', 'Swallow'], cover: '1547592180-85f173990554', prep: 25, rating: 4.6,
    desc: 'Edikang ikong, afang and seafood okra made the Cross River way.',
    menu: [
      ['Edikang Ikong & Pounded Yam', 6000, 'Swallow & Soups', 'Soups', 'Ugu and waterleaf soup with assorted meat and periwinkle.'],
      ['Afang Soup & Garri', 5500, 'Swallow & Soups', 'Soups', 'Afang leaves, crayfish and stockfish.'],
      ['Seafood Okra & Semo', 7500, 'Seafood', 'Soups', 'Okra with prawns, crab and fresh fish.'],
      ['Egusi Soup & Amala', 5000, 'Swallow & Soups', 'Soups', 'Melon seed soup with goat meat.'],
      ['Extra Pounded Yam', 1000, 'Swallow & Soups', 'Sides', 'One wrap.'],
      ['Palm Wine (fresh)', 1500, 'Drinks', 'Drinks', 'Chilled, 50cl.'],
    ],
  },
  {
    name: 'Wrap District', area: 'Yaba', city: 'Lagos', state: 'Lagos', lat: 6.5095, lng: 3.3711,
    street: '18 Herbert Macaulay Way', tags: ['Shawarma', 'Wraps', 'Quick bites', '24 hours'], cover: '1529006557810-274b9b2fc783', prep: 15, rating: 4.3,
    hours: { opensAt: '00:00', closesAt: '00:00' }, // open 24 hours
    desc: 'Generous shawarmas, loaded wraps and crispy fries for the campus crowd.',
    menu: [
      ['Chicken Shawarma (Double Sausage)', 3500, 'Shawarma & Wraps', 'Shawarma', 'Grilled chicken, two sausages, creamy sauce.'],
      ['Beef Shawarma', 3800, 'Shawarma & Wraps', 'Shawarma', 'Spiced beef, cabbage, ketchup and cream.'],
      ['Suya Wrap', 3600, 'Shawarma & Wraps', 'Wraps', 'Suya beef, onions and yaji in a toasted wrap.'],
      ['Falafel Wrap', 3200, 'Shawarma & Wraps', 'Wraps', 'Falafel, hummus, pickled veg.'],
      ['Spicy Fries', 1500, 'Pastries & Snacks', 'Sides', 'Fries with pepper seasoning.'],
      ['Chilled Coke (50cl)', 500, 'Drinks', 'Drinks', 'Ice cold.'],
    ],
  },
  {
    name: 'Sweet Tooth Bakery', area: 'Surulere', city: 'Lagos', state: 'Lagos', lat: 6.5005, lng: 3.3581,
    street: '27 Adeniran Ogunsanya Street', tags: ['Bakery', 'Desserts', 'Pastries'], cover: '1551024601-bec78aea704b', prep: 10, rating: 4.5,
    desc: 'Meat pies, cakes, doughnuts and small chops baked fresh every morning.',
    menu: [
      ['Meat Pie', 900, 'Pastries & Snacks', 'Pastries', 'Flaky pastry, minced beef and potato.'],
      ['Small Chops Platter', 6500, 'Pastries & Snacks', 'Platters', 'Puff-puff, samosa, spring rolls, gizdodo and chicken.'],
      ['Red Velvet Slice', 2500, 'Desserts', 'Cakes', 'Cream cheese frosting.'],
      ['Glazed Doughnuts (6)', 3000, 'Desserts', 'Doughnuts', 'Classic glazed, boxed.'],
      ['Chocolate Fudge Cake (8")', 18000, 'Desserts', 'Cakes', 'Whole cake, 24 hours notice not needed.'],
      ['Iced Coffee', 2200, 'Drinks', 'Drinks', 'Cold brew with milk.'],
    ],
  },
  {
    // Pending approval: exercises the admin approval flow
    name: 'Golden Wings', area: 'Ajah', city: 'Lagos', state: 'Lagos', lat: 6.4698, lng: 3.5852,
    street: '2 Addo Road', tags: ['Chicken', 'Fast food'], cover: '1562967914-608f82629710', prep: 20, rating: 0, status: 'PENDING',
    desc: 'Crispy fried chicken buckets and spicy wings.',
    menu: [
      ['3-Piece Chicken Meal', 4200, 'Chicken', 'Meals', 'Three pieces, fries and a drink.'],
      ['Hot Wings (10)', 5500, 'Chicken', 'Wings', 'Extra spicy.'],
    ],
  },
];

const CUSTOMERS = [
  ['Adaeze', 'Okafor', 'ada@chopwise.test', '+2348031110001', [['Home', '12 Fola Osibo Road', 'Lekki Phase 1', 'Lagos', 'Lagos', 6.4421, 3.4776]]],
  ['Tunde', 'Bakare', 'tunde@chopwise.test', '+2348031110002', [['Home', '7 Ogunlana Drive', 'Surulere', 'Lagos', 'Lagos', 6.4939, 3.3546], ['Work', '1 Adeola Hopewell Street', 'Victoria Island', 'Lagos', 'Lagos', 6.4300, 3.4170]]],
  ['Halima', 'Sani', 'halima@chopwise.test', '+2348031110003', [['Home', '5 Gana Street', 'Maitama', 'Abuja', 'FCT', 9.0880, 7.4960]]],
  ['Chinedu', 'Eze', 'chinedu@chopwise.test', '+2348031110004', [['Home', '33 Allen Avenue', 'Ikeja', 'Lagos', 'Lagos', 6.6018, 3.3515]]],
  ['Funmi', 'Adeyemi', 'funmi@chopwise.test', '+2348031110005', [['Home', '10 Bourdillon Road', 'Ikoyi', 'Lagos', 'Lagos', 6.4590, 3.4300]]],
  ['Emeka', 'Nwosu', 'emeka@chopwise.test', '+2348031110006', [['Home', '4 Sokode Crescent', 'Wuse 2', 'Abuja', 'FCT', 9.0800, 7.4700]]],
];

const RIDERS = [
  ['Musa', 'Ibrahim', 'musa.rider@chopwise.test', '+2348051110001', 'MOTORCYCLE', 'LAG-234-KJ', 6.4500, 3.4500, true],
  ['Kelechi', 'Obi', 'kelechi.rider@chopwise.test', '+2348051110002', 'MOTORCYCLE', 'LAG-871-AB', 6.5000, 3.3700, true],
  ['Yusuf', 'Bello', 'yusuf.rider@chopwise.test', '+2348051110003', 'MOTORCYCLE', 'ABJ-552-FC', 9.0700, 7.4800, true],
  ['Grace', 'Etim', 'grace.rider@chopwise.test', '+2348051110004', 'BICYCLE', null, 6.4300, 3.4200, false],
  ['Sola', 'Ade', 'sola.rider@chopwise.test', '+2348051110005', 'CAR', 'LAG-019-XY', null, null, false, 'PENDING'],
];

async function wipe() {
  // Child tables first.
  const tables = [
    'delivery_locations', 'delivery_offers', 'deliveries', 'transactions', 'refunds', 'payments',
    'promotion_redemptions', 'reviews', 'complaints', 'order_status_history', 'order_items', 'orders',
    'cart_items', 'carts', 'promotions', 'products', 'menu_sections', 'opening_hours', 'restaurants',
    'categories', 'addresses', 'customers', 'riders', 'notifications', 'refresh_tokens', 'users', 'fee_configs',
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');
  console.log('Seeding Chopwise development data...');
  await wipe();
  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);

  const cfg = await prisma.feeConfig.create({
    data: {
      baseDeliveryFee: N(800), includedKm: 2, perKmFee: N(150), minDeliveryFee: N(800), maxDeliveryFee: N(3500),
      maxDeliveryKm: 15, serviceFeeBps: 500, serviceFeeCap: N(800), commissionBps: 1500, riderShareBps: 8000,
    },
  });

  await prisma.user.create({
    data: { email: 'admin@chopwise.test', phone: '+2348000000001', passwordHash, firstName: 'Platform', lastName: 'Admin', role: 'ADMIN' },
  });

  const categories = {};
  for (const [i, [name, photo]] of CATEGORIES.entries()) {
    categories[name] = await prisma.category.create({ data: { name, slug: slugify(name), imageUrl: img(photo, 400), sortOrder: i } });
  }

  // Restaurants, owners, hours, menus
  const restaurants = [];
  for (const [i, r] of RESTAURANTS.entries()) {
    const ownerFirst = ['Bola', 'Ibrahim', 'Chiara', 'Dayo', 'Nkem', 'Ekaette', 'Seyi', 'Toyin', 'Ifeanyi'][i];
    const owner = await prisma.user.create({
      data: {
        email: `${slugify(r.name)}@chopwise.test`, phone: `+23480411100${String(i + 1).padStart(2, '0')}`,
        passwordHash, firstName: ownerFirst, lastName: 'Vendor', role: 'VENDOR',
      },
    });
    const status = r.status || 'APPROVED';
    const restaurant = await prisma.restaurant.create({
      data: {
        ownerId: owner.id, name: r.name, slug: slugify(r.name), description: r.desc, phone: owner.phone, email: owner.email,
        coverUrl: img(r.cover, 1200), logoUrl: img(r.cover, 200), street: r.street, area: r.area, city: r.city, state: r.state,
        latitude: r.lat, longitude: r.lng, cuisineTags: r.tags, status, avgPrepMinutes: r.prep,
        minOrderAmount: N(1500), approvedAt: status === 'APPROVED' ? new Date() : null,
        openingHours: {
          create: Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, ...(r.hours ?? { opensAt: d === 0 ? '12:00' : '09:00', closesAt: '22:00' }) })),
        },
      },
    });
    const sections = {};
    for (const [si, sec] of [...new Set(r.menu.map((m) => m[3]))].entries()) {
      sections[sec] = await prisma.menuSection.create({ data: { restaurantId: restaurant.id, name: sec, sortOrder: si } });
    }
    const products = [];
    for (const [name, price, cat, sec, description] of r.menu) {
      products.push(await prisma.product.create({
        data: {
          restaurantId: restaurant.id, menuSectionId: sections[sec].id, categoryId: categories[cat].id,
          name, description, price: N(price), imageUrl: categories[cat].imageUrl.replace('w=400', 'w=600'),
          isAvailable: !(name.includes('Fudge') || name.includes('Palm Wine')), // a couple sold out
        },
      }));
    }
    restaurants.push({ ...restaurant, products, owner, seed: r });
  }

  // Customers + addresses
  const customers = [];
  for (const [firstName, lastName, email, phone, addrs] of CUSTOMERS) {
    const user = await prisma.user.create({ data: { email, phone, passwordHash, firstName, lastName, role: 'CUSTOMER' } });
    const customer = await prisma.customer.create({
      data: {
        userId: user.id,
        addresses: {
          create: addrs.map(([label, street, area, city, state, latitude, longitude], idx) => ({
            label, street, area, city, state, latitude, longitude, isDefault: idx === 0,
          })),
        },
      },
      include: { addresses: true },
    });
    customers.push({ ...customer, user });
  }

  // Riders
  const riders = [];
  for (const [firstName, lastName, email, phone, vehicleType, plateNumber, lat, lng, online, status = 'APPROVED'] of RIDERS) {
    const user = await prisma.user.create({ data: { email, phone, passwordHash, firstName, lastName, role: 'RIDER' } });
    riders.push(await prisma.rider.create({
      data: {
        userId: user.id, vehicleType, plateNumber, status, isOnline: online && status === 'APPROVED',
        currentLat: lat, currentLng: lng, lastSeenAt: online ? new Date() : null,
      },
      include: { user: true },
    }));
  }

  // Promotions
  const now = Date.now();
  const day = 86400000;
  const promos = {
    WELCOME10: await prisma.promotion.create({ data: { code: 'WELCOME10', description: '10% off your order (max ₦2,000)', discountType: 'PERCENTAGE', value: 1000, maxDiscount: N(2000), minOrderAmount: N(3000), perUserLimit: 1, startsAt: new Date(now - 60 * day), endsAt: new Date(now + 120 * day) } }),
    FREEDELIVERY: await prisma.promotion.create({ data: { code: 'FREEDELIVERY', description: 'Free delivery on orders over ₦5,000', discountType: 'FREE_DELIVERY', value: 0, minOrderAmount: N(5000), perUserLimit: 3, usageLimit: 1000, startsAt: new Date(now - 30 * day), endsAt: new Date(now + 60 * day) } }),
    CHOP500: await prisma.promotion.create({ data: { code: 'CHOP500', description: '₦500 off any order', discountType: 'FIXED', value: N(500), minOrderAmount: N(2000), perUserLimit: 5, startsAt: new Date(now - 10 * day), endsAt: new Date(now + 30 * day) } }),
    DETTYDEC: await prisma.promotion.create({ data: { code: 'DETTYDEC', description: 'Expired December promo', discountType: 'PERCENTAGE', value: 1500, maxDiscount: N(3000), startsAt: new Date(now - 400 * day), endsAt: new Date(now - 340 * day), isActive: false } }),
  };

  // Historical orders (past 45 days) so dashboards and reports have data.
  // These use the TEST payment provider and are clearly development records.
  const approved = restaurants.filter((r) => r.status === 'APPROVED');
  let orderCount = 0;
  for (let k = 0; k < 90; k++) {
    const restaurant = pick(approved);
    const sameCity = customers.filter((c) => c.addresses[0].city === restaurant.city);
    const customer = pick(sameCity);
    const address = customer.addresses[0];
    const available = restaurant.products.filter((p) => p.isAvailable);
    const chosen = [...new Set(Array.from({ length: int(1, 3) }, () => pick(available)))];
    const items = chosen.map((p) => ({ product: p, unitPrice: p.price, quantity: int(1, 3) }));
    const promoRoll = rand();
    const promotion = promoRoll < 0.1 ? promos.CHOP500 : promoRoll < 0.15 ? promos.FREEDELIVERY : null;
    const q = quote({ items, cfg, restaurant, dropoff: address, promotion });
    const usedPromotion = q.discount > 0 ? promotion : null;

    const placedAt = new Date(now - int(1, 45) * day - int(0, 12) * 3600000);
    const minutes = (m) => new Date(placedAt.getTime() + m * 60000);
    const cancelled = rand() < 0.07;
    const cityRiders = riders.filter((r) => r.status === 'APPROVED' && Math.abs(Number(r.currentLat ?? 0) - Number(restaurant.latitude)) < 1);
    const rider = pick(cityRiders);
    const code = orderCode();
    const fullName = `${customer.user.firstName} ${customer.user.lastName}`;

    const order = await prisma.order.create({
      data: {
        code, customerId: customer.id, restaurantId: restaurant.id, promotionId: usedPromotion?.id,
        status: cancelled ? 'CANCELLED' : 'DELIVERED', paymentStatus: cancelled ? 'REFUNDED' : 'SUCCESS', paymentMethod: rand() < 0.75 ? 'CARD' : 'BANK_TRANSFER',
        deliveryContactName: fullName, deliveryContactPhone: customer.user.phone,
        deliveryAddress: `${address.street}, ${address.area}, ${address.city}`, deliveryLatitude: address.latitude, deliveryLongitude: address.longitude,
        restaurantName: restaurant.name,
        subtotal: q.subtotal, deliveryFee: q.deliveryFee, serviceFee: q.serviceFee, discount: q.discount, total: q.total,
        commissionAmount: q.commissionAmount, vendorEarning: q.vendorEarning, distanceKm: q.distanceKm,
        specialInstructions: rand() < 0.3 ? pick(['Please no onions.', 'Extra pepper abeg.', 'Call when you get to the gate.', 'Pack the sauce separately.']) : null,
        placedAt, paidAt: minutes(1),
        acceptedAt: cancelled ? null : minutes(3), readyAt: cancelled ? null : minutes(3 + restaurant.avgPrepMinutes),
        pickedUpAt: cancelled ? null : minutes(8 + restaurant.avgPrepMinutes), deliveredAt: cancelled ? null : minutes(28 + restaurant.avgPrepMinutes),
        cancelledAt: cancelled ? minutes(6) : null, cancelReason: cancelled ? 'Restaurant could not fulfil order' : null, cancelledBy: cancelled ? 'VENDOR' : null,
        items: { create: items.map((i) => ({ productId: i.product.id, productName: i.product.name, unitPrice: i.unitPrice, quantity: i.quantity, lineTotal: i.unitPrice * i.quantity })) },
      },
    });

    const timeline = cancelled
      ? [['PENDING_PAYMENT', 0, 'CUSTOMER'], ['PAID', 1, 'SYSTEM'], ['CANCELLED', 6, 'VENDOR']]
      : [['PENDING_PAYMENT', 0, 'CUSTOMER'], ['PAID', 1, 'SYSTEM'], ['ACCEPTED', 3, 'VENDOR'], ['PREPARING', 4, 'VENDOR'],
        ['READY_FOR_PICKUP', 3 + restaurant.avgPrepMinutes, 'VENDOR'], ['RIDER_ASSIGNED', 4 + restaurant.avgPrepMinutes, 'RIDER'],
        ['PICKED_UP', 8 + restaurant.avgPrepMinutes, 'RIDER'], ['OUT_FOR_DELIVERY', 9 + restaurant.avgPrepMinutes, 'RIDER'], ['DELIVERED', 28 + restaurant.avgPrepMinutes, 'RIDER']];
    await prisma.orderStatusHistory.createMany({
      data: timeline.map(([status, m, actorType]) => ({ orderId: order.id, status, actorType, createdAt: minutes(m) })),
    });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id, reference: `CWTEST-${code}-${k}`, provider: 'TEST', method: order.paymentMethod, amount: q.total,
        status: cancelled ? 'REFUNDED' : 'SUCCESS', channel: order.paymentMethod === 'CARD' ? 'card' : 'bank_transfer',
        gatewayResponse: 'Approved (test mode)', paidAt: minutes(1), verifiedAt: minutes(1), createdAt: placedAt,
      },
    });
    const tx = [{ type: 'CUSTOMER_PAYMENT', direction: 'CREDIT', amount: q.total, userId: customer.userId, description: `Payment for ${code}` }];

    if (cancelled) {
      await prisma.refund.create({ data: { paymentId: payment.id, amount: q.total, reason: 'Order cancelled by restaurant', status: 'PROCESSED', processedAt: minutes(10) } });
      tx.push({ type: 'CUSTOMER_REFUND', direction: 'DEBIT', amount: q.total, userId: customer.userId, description: `Refund for ${code}` });
      await prisma.delivery.create({
        data: {
          orderId: order.id, status: 'CANCELLED', pickupAddress: `${restaurant.street}, ${restaurant.area}`, pickupLat: restaurant.latitude, pickupLng: restaurant.longitude,
          dropoffAddress: order.deliveryAddress, dropoffLat: address.latitude, dropoffLng: address.longitude, distanceKm: q.distanceKm,
          fee: q.deliveryFee, riderEarning: 0, confirmationCode: String(int(1000, 9999)),
        },
      });
    } else {
      await prisma.delivery.create({
        data: {
          orderId: order.id, riderId: rider.id, status: 'DELIVERED',
          pickupAddress: `${restaurant.street}, ${restaurant.area}`, pickupLat: restaurant.latitude, pickupLng: restaurant.longitude,
          dropoffAddress: order.deliveryAddress, dropoffLat: address.latitude, dropoffLng: address.longitude, distanceKm: q.distanceKm,
          fee: q.deliveryFee, riderEarning: q.riderEarning, confirmationCode: String(int(1000, 9999)),
          assignedAt: minutes(4 + restaurant.avgPrepMinutes), pickedUpAt: order.pickedUpAt, deliveredAt: order.deliveredAt,
        },
      });
      if (q.commissionAmount > 0) tx.push({ type: 'PLATFORM_COMMISSION', direction: 'CREDIT', amount: q.commissionAmount, restaurantId: restaurant.id, description: `Commission on ${code}` });
      tx.push({ type: 'VENDOR_EARNING', direction: 'CREDIT', amount: q.vendorEarning, userId: restaurant.ownerId, restaurantId: restaurant.id, description: `Earning for ${code}` });
      if (q.riderEarning > 0) tx.push({ type: 'RIDER_EARNING', direction: 'CREDIT', amount: q.riderEarning, userId: rider.userId, description: `Delivery ${code}` });

      if (rand() < 0.6) {
        await prisma.review.create({
          data: {
            orderId: order.id, customerId: customer.id, restaurantId: restaurant.id, riderId: rider.id,
            restaurantRating: pick([5, 5, 5, 4, 4, 3]), riderRating: pick([5, 5, 4, 4, 3]),
            comment: pick([null, 'Food was hot and tasty!', 'Rider was very polite.', 'Portion could be bigger.', 'Fast delivery, will order again.', 'Spot on as always.']),
            createdAt: minutes(60),
          },
        });
      }
    }
    await prisma.transaction.createMany({ data: tx.map((t) => ({ ...t, orderId: order.id, paymentId: payment.id, createdAt: minutes(t.type === 'CUSTOMER_PAYMENT' ? 1 : 30) })) });

    if (usedPromotion) {
      await prisma.promotionRedemption.create({ data: { promotionId: usedPromotion.id, customerId: customer.id, orderId: order.id, amount: q.discount, createdAt: placedAt } });
      await prisma.promotion.update({ where: { id: usedPromotion.id }, data: { usedCount: { increment: 1 } } });
    }
    orderCount++;
  }

  // Recompute ratings from real reviews
  await prisma.$executeRaw`
    UPDATE restaurants r SET rating_avg = COALESCE(s.avg, 0), rating_count = COALESCE(s.cnt, 0)
    FROM (SELECT restaurant_id, ROUND(AVG(restaurant_rating)::numeric, 2) avg, COUNT(*) cnt FROM reviews GROUP BY restaurant_id) s
    WHERE r.id = s.restaurant_id`;
  await prisma.$executeRaw`
    UPDATE riders d SET rating_avg = COALESCE(s.avg, 0), rating_count = COALESCE(s.cnt, 0)
    FROM (SELECT rider_id, ROUND(AVG(rider_rating)::numeric, 2) avg, COUNT(*) cnt FROM reviews WHERE rider_rating IS NOT NULL GROUP BY rider_id) s
    WHERE d.id = s.rider_id`;

  // A couple of notifications and an open complaint for the admin queue
  const ada = customers[0];
  await prisma.notification.create({ data: { userId: ada.userId, type: 'PROMOTION', title: 'Welcome to Chopwise', body: 'Use WELCOME10 for 10% off your first order.' } });
  const someOrder = await prisma.order.findFirst({ where: { customerId: ada.id, status: 'DELIVERED' } });
  if (someOrder) {
    await prisma.complaint.create({ data: { orderId: someOrder.id, raisedById: ada.userId, subject: 'Missing drink', description: 'My order arrived without the drink I paid for.' } });
  }

  // Ada's cart, to exercise the cart UI
  const ofada = restaurants[0];
  await prisma.cart.create({
    data: { customerId: ada.id, restaurantId: ofada.id, items: { create: [{ productId: ofada.products[0].id, quantity: 1 }, { productId: ofada.products[6].id, quantity: 2 }] } },
  });

  const counts = await Promise.all([prisma.user.count(), prisma.restaurant.count(), prisma.product.count(), prisma.order.count(), prisma.review.count(), prisma.transaction.count()]);
  console.log(`Done: ${counts[0]} users, ${counts[1]} restaurants, ${counts[2]} products, ${orderCount} orders, ${counts[4]} reviews, ${counts[5]} ledger rows.`);
  console.log(`All seeded accounts use the password: ${DEV_PASSWORD}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
