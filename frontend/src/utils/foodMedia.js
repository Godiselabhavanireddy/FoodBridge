export const FOOD_IMAGE_RULES = [
  {
    keywords: ['chicken', 'biryani', 'mutton', 'pulao', 'fried rice', 'handi'],
    image: '/images/biryani.jpg',
    label: 'Biryani & Spiced Rice',
  },
  {
    keywords: ['rice', 'meal', 'cooked food', 'thali', 'dal', 'curry'],
    image: '/images/vegetable-rice.jpg',
    label: 'Vegetable Rice & Meals',
  },
  {
    keywords: ['fruit', 'apple', 'banana', 'mango', 'orange', 'grapes', 'melon'],
    image: '/images/fruits.jpg',
    label: 'Fresh Fruits',
  },
  {
    keywords: ['vegetable', 'carrot', 'potato', 'spinach', 'greens', 'tomato'],
    image: '/images/vegetables.svg',
    label: 'Farm Vegetables',
  },
  {
    keywords: ['bread', 'cake', 'bakery', 'biscuit', 'bun', 'croissant', 'pastry'],
    image: '/images/bakery.jpg',
    label: 'Artisan Bakery',
  },
  {
    keywords: ['sweet', 'dessert', 'laddu', 'laddoo', 'gulab jamun', 'halwa', 'barfi'],
    image: '/images/sweets.jpg',
    label: 'Festive Sweets',
  },
  {
    keywords: ['salad', 'sprouts', 'bowl'],
    image: '/images/salad.svg',
    label: 'Fresh Salad',
  },
  {
    keywords: ['milk', 'juice', 'drink', 'beverage', 'lassi', 'water'],
    image: '/images/drinks.svg',
    label: 'Beverages',
  },
  {
    keywords: ['grocer', 'packaged', 'grain', 'dry', 'flour', 'canned'],
    image: '/images/groceries.svg',
    label: 'Packaged & Groceries',
  },
];

export const DEFAULT_FOOD_IMAGE = '/images/food-meals.jpg';

export function getFoodImage(donation) {
  if (donation?.imageUrl && String(donation.imageUrl).trim()) {
    return donation.imageUrl;
  }
  const foodName = String(donation?.foodName || '').toLowerCase();
  const category = String(donation?.category || '').toLowerCase();
  const combined = `${foodName} ${category}`;

  const matched = FOOD_IMAGE_RULES.find((rule) =>
    rule.keywords.some((kw) => combined.includes(kw))
  );
  return matched ? matched.image : DEFAULT_FOOD_IMAGE;
}

export const LOCATION_HUBS = [
  {
    name: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    locality: 'Indiranagar 100ft Rd',
    latitude: 12.9784,
    longitude: 77.6408,
  },
  {
    name: 'Koramangala, Bengaluru',
    city: 'Bengaluru',
    locality: 'Koramangala 4th Block',
    latitude: 12.9352,
    longitude: 77.6245,
  },
  {
    name: 'Jayanagar, Bengaluru',
    city: 'Bengaluru',
    locality: 'Jayanagar 4th Block',
    latitude: 12.9299,
    longitude: 77.5824,
  },
  {
    name: 'Bandra West, Mumbai',
    city: 'Mumbai',
    locality: 'Bandra West',
    latitude: 19.0596,
    longitude: 72.8295,
  },
  {
    name: 'Connaught Place, Delhi',
    city: 'New Delhi',
    locality: 'Connaught Place',
    latitude: 28.6315,
    longitude: 77.2167,
  },
  {
    name: 'Banjara Hills, Hyderabad',
    city: 'Hyderabad',
    locality: 'Banjara Hills',
    latitude: 17.4156,
    longitude: 78.4347,
  },
];

export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    lat1 == null ||
    lon1 == null ||
    lat2 == null ||
    lon2 == null ||
    Number.isNaN(Number(lat1)) ||
    Number.isNaN(Number(lon1)) ||
    Number.isNaN(Number(lat2)) ||
    Number.isNaN(Number(lon2))
  ) {
    return null;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function buildDirectionsUrl(donation) {
  if (donation?.latitude != null && donation?.longitude != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${donation.latitude},${donation.longitude}`;
  }
  const query = encodeURIComponent(
    [donation?.pickupAddress, donation?.locality, donation?.city]
      .filter(Boolean)
      .join(', ')
  );
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function formatRelativeTime(isoDate) {
  if (!isoDate) return '';
  const diffSec = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 0) return 'Just now';
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
