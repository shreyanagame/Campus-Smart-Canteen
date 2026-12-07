import breakfastImg from '../assets/food/breakfast.jpg';
import lunchImg from '../assets/food/lunch.jpg';
import snacksImg from '../assets/food/snacks.jpg';
import beveragesImg from '../assets/food/beverages.jpg';
import dessertImg from '../assets/food/dessert.jpg';
import idliSambarImg from '../assets/food/idli-sambar.jpg';
import misalPavImg from '../assets/food/misal-pav.jpg';
import pohaImg from '../assets/food/poha.jpg';
import chineseBhelImg from '../assets/food/chinese-bhel.jpg';

export const MEAL_PERIOD_OPTIONS = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'];

export const PORTION_UNIT_SUGGESTIONS = ['Plate', 'Bowl', 'Piece', 'Glass', 'Cup', 'Combo'];

const CATEGORY_IMAGE_MAP = {
  Breakfast: breakfastImg,
  Lunch: lunchImg,
  Dinner: lunchImg,
  Snacks: snacksImg,
  Beverages: beveragesImg,
  Dessert: dessertImg
};

/**
 * Resolve the best food image for a given menu item.
 * Prioritizes custom uploaded/entered image, then exact dish match, then category fallback.
 */
export const resolveFoodImage = (item) => {
  if (item?.image && item.image.trim()) return item.image.trim();
  if (item?.imageUrl && item.imageUrl.trim()) return item.imageUrl.trim();

  const lowerName = (item?.name || '').toLowerCase();

  if (/\bidli\b/.test(lowerName)) return idliSambarImg;
  if (/\bmisal\b/.test(lowerName)) return misalPavImg;
  if (/\bpoha\b/.test(lowerName)) return pohaImg;
  if (/\bchinese\s*bhel\b/.test(lowerName)) return chineseBhelImg;
  if (/\bthali\b/.test(lowerName)) return lunchImg;

  if (/\b(chai|tea|coffee|espresso|latte|cappuccino|juice|shake|milkshake|smoothie|lassi|buttermilk|chaas|drink|soda|cola|lemonade|nimbu|mojito|milk)\b/.test(lowerName)) {
    return beveragesImg;
  }
  if (/\b(gulab|jamun|halwa|kheer|cake|pastry|ice\s*cream|brownie|sweet|rasgulla|rasmalai|jalebi|ladoo|barfi|payasam|pudding|dessert|custard)\b/.test(lowerName)) {
    return dessertImg;
  }
  if (/\b(vada\s*pav|pav\s*bhaji|samosa|sandwich|pakora|kachori|burger|pizza|fries|french\s*fries|roll|kathi|puff|patty|cutlet|bhel|chaat|panipuri|momos|nuggets|dhokla|maggi|noodles|pasta)\b/.test(lowerName)) {
    return snacksImg;
  }
  if (/\b(dosa|upma|vada|medu|paratha|uttapam|omelette|pancake|oats|oatmeal|cornflakes|puri|toast|breakfast)\b/.test(lowerName)) {
    return breakfastImg;
  }
  if (/\b(biryani|pulao|paneer|dal|rice|curry|roti|chapati|naan|chole|rajma|khichdi|korma|masala|sabzi|palak|bhindi|kadai|manchurian|fried\s*rice|lunch|dinner|meal|combo)\b/.test(lowerName)) {
    return lunchImg;
  }

  const period = item?.servingPeriod || item?.category;
  return CATEGORY_IMAGE_MAP[period] || CATEGORY_IMAGE_MAP[item?.category] || null;
};

/**
 * Compute smart availability status and badge metadata from Available Portions.
 * - 0 portions (or isAvailable === false) => Sold Out
 * - 1..lowStockThreshold => Low Stock
 * - > lowStockThreshold (or untracked legacy available item) => Available
 */
export const getFoodAvailabilityMeta = (item, lowStockThreshold = 5) => {
  const hasNumericPortions =
    typeof item?.availablePortions === 'number' && !Number.isNaN(item.availablePortions);

  if (!item?.isAvailable || (hasNumericPortions && item.availablePortions <= 0)) {
    return {
      status: 'Sold Out',
      isOrderable: false,
      badgeClass: 'badge-staff',
      badgeStyle: {
        background: 'rgba(244, 63, 94, 0.2)',
        color: '#fda4af',
        border: '1px solid rgba(244, 63, 94, 0.35)'
      }
    };
  }

  if (hasNumericPortions && item.availablePortions <= lowStockThreshold) {
    return {
      status: 'Low Stock',
      isOrderable: true,
      badgeClass: 'badge-staff',
      badgeStyle: {
        background: 'rgba(245, 158, 11, 0.18)',
        color: '#fbbf24',
        border: '1px solid rgba(245, 158, 11, 0.35)'
      }
    };
  }

  return {
    status: 'Available',
    isOrderable: true,
    badgeClass: 'badge-student',
    badgeStyle: undefined
  };
};

/**
 * Read a local image file in the browser and resize/compress to a compact JPEG/PNG Data URL
 * for clean preview & MongoDB persistence without external file-storage dependencies.
 */
export const readAndCompressFoodImage = (file, maxDimension = 640) => {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No image file selected.'));
      return;
    }
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WEBP, GIF).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image file size must be under 5MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
};

export const ORDER_MEAL_SCHEDULE = {
  Breakfast: {
    mealPeriod: 'Breakfast',
    deadlineHour: 7,
    deadlineMinute: 30,
    deadlineLabel: '7:30 AM',
    pickupWindow: '8:00 AM onwards'
  },
  Lunch: {
    mealPeriod: 'Lunch',
    deadlineHour: 12,
    deadlineMinute: 0,
    deadlineLabel: '12:00 PM',
    pickupWindow: '1:15 PM onwards'
  },
  Snacks: {
    mealPeriod: 'Snacks',
    deadlineHour: 15,
    deadlineMinute: 30,
    deadlineLabel: '3:30 PM',
    pickupWindow: '4:00 PM onwards'
  }
};

export const ORDERABLE_MEAL_PERIODS = ['Breakfast', 'Lunch', 'Snacks'];

const istTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

export const getISTTimeParts = (now = new Date()) => {
  const parts = istTimeFormatter.formatToParts(now);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  const hour = Number(map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const paddedMin = String(minute).padStart(2, '0');

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
    second,
    totalSeconds: hour * 3600 + minute * 60 + second,
    timeLabel: `${displayHour}:${paddedMin} ${period}`
  };
};

export const resolveOrderMealPeriod = (foodItem) => {
  if (!foodItem) return 'Lunch';
  const serving = typeof foodItem.servingPeriod === 'string' ? foodItem.servingPeriod.trim() : '';
  const category = typeof foodItem.category === 'string' ? foodItem.category.trim() : '';

  if (serving === 'Dinner' || (!serving && category === 'Dinner')) {
    return 'Dinner';
  }
  if (ORDERABLE_MEAL_PERIODS.includes(serving)) {
    return serving;
  }
  if (ORDERABLE_MEAL_PERIODS.includes(category)) {
    return category;
  }
  if (category === 'Dinner') {
    return 'Dinner';
  }
  return 'Snacks';
};

export const getMealOrderingStatus = (mealPeriod, now = new Date()) => {
  const schedule = ORDER_MEAL_SCHEDULE[mealPeriod];
  if (!schedule) {
    return {
      allowed: false,
      isClosed: true,
      isRemovedFromSchedule: true,
      mealPeriod,
      deadlineLabel: null,
      pickupWindow: null,
      message: `${mealPeriod || 'This meal'} is not available in the canteen ordering schedule.`
    };
  }

  const ist = getISTTimeParts(now);
  const deadlineSeconds = schedule.deadlineHour * 3600 + schedule.deadlineMinute * 60;
  const isClosed = ist.totalSeconds >= deadlineSeconds;

  return {
    allowed: !isClosed,
    isClosed,
    isRemovedFromSchedule: false,
    mealPeriod: schedule.mealPeriod,
    deadlineLabel: schedule.deadlineLabel,
    pickupWindow: schedule.pickupWindow,
    currentISTTime: ist.timeLabel,
    message: isClosed
      ? `${schedule.mealPeriod} ordering closed at ${schedule.deadlineLabel} IST.`
      : `Order until ${schedule.deadlineLabel} IST`
  };
};

export const getOrderPickupWindow = (order) => {
  if (order?.pickupWindow && String(order.pickupWindow).trim()) {
    return String(order.pickupWindow).trim();
  }
  const period = resolveOrderMealPeriod(order?.foodItem);
  return ORDER_MEAL_SCHEDULE[period]?.pickupWindow || '—';
};
