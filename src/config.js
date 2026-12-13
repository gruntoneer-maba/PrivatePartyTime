// Copyright (c) 2026 CyberCorvus Limited. All rights reserved.
//
// Business defaults. Customers' phones use these values, so edit them here
// before you publish the booking page. The bar's own device can override
// them in Settings > Business details.

export const BUSINESS = {
  name: 'Private Party Time',
  email: 'bookings@privatepartytime.ie',
  phone: '+353 87 000 0000',
  // WhatsApp number in international format, digits only.
  whatsapp: '353870000000',
  // Where the booking page is published. Booking and menu QR codes point here.
  publicUrl: 'https://gruntoneer-maba.github.io/PrivatePartyTime/',
  currency: 'EUR',
  depositPercent: 25,
};

export const APP = {
  // Filled in at build time (CI passes VERSION_NAME and VERSION_CODE).
  version: __APP_VERSION__,
  build: __APP_BUILD__,
  supportEmail: 'support@cybercorvus.ie',
  privacyUrl: '#/privacy',
};

// Prices are in BUSINESS.currency. The bar can change them in Settings > Prices.
export const PACKAGES = [
  { id: 'prosecco', base: 250, perGuest: 7, includedHours: 2, extraHour: 60, minGuests: 10, maxGuests: 150 },
  { id: 'house', base: 350, perGuest: 5, includedHours: 4, extraHour: 70, minGuests: 20, maxGuests: 200 },
  { id: 'cocktail', base: 550, perGuest: 9, includedHours: 4, extraHour: 90, minGuests: 20, maxGuests: 200 },
  { id: 'masterclass', base: 120, perGuest: 40, includedHours: 2, extraHour: 80, minGuests: 6, maxGuests: 24 },
];

export const ADDONS = [
  { id: 'glass', perGuest: 2, flat: 0 },
  { id: 'mocktail', perGuest: 0, flat: 120 },
  { id: 'signature', perGuest: 0, flat: 60 },
  { id: 'ice', perGuest: 0, flat: 50 },
];

export const EVENT_TYPES = ['birthday', 'wedding', 'engagement', 'corporate', 'garden', 'christening', 'other'];

export const STATUSES = ['enquiry', 'confirmed', 'completed', 'cancelled'];

// Cocktails the bar can put on a guest menu. Names stay the same in every
// language; descriptions are translated in the i18n files.
export const COCKTAILS = [
  'espresso-martini', 'mojito', 'negroni', 'aperol-spritz', 'old-fashioned', 'pornstar',
  'margarita', 'whiskey-sour', 'french-75', 'cosmopolitan', 'dark-n-stormy', 'virgin-mojito',
  'nojito-berry', 'hugo-spritz',
];
export const COCKTAIL_NAMES = {
  'espresso-martini': 'Espresso Martini', mojito: 'Mojito', negroni: 'Negroni',
  'aperol-spritz': 'Aperol Spritz', 'old-fashioned': 'Old Fashioned', pornstar: 'Passion Fruit Martini',
  margarita: 'Margarita', 'whiskey-sour': 'Whiskey Sour', 'french-75': 'French 75',
  cosmopolitan: 'Cosmopolitan', 'dark-n-stormy': "Dark 'n' Stormy", 'virgin-mojito': 'Virgin Mojito',
  'nojito-berry': 'Berry Nojito', 'hugo-spritz': 'Hugo Spritz',
};
