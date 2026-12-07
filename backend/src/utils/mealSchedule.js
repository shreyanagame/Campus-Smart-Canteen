const IST_TIMEZONE = 'Asia/Kolkata';

const MEAL_ORDER_SCHEDULE = Object.freeze({
  Breakfast: Object.freeze({
    mealPeriod: 'Breakfast',
    deadlineHour: 7,
    deadlineMinute: 30,
    deadlineLabel: '7:30 AM',
    pickupWindow: '8:00 AM onwards'
  }),
  Lunch: Object.freeze({
    mealPeriod: 'Lunch',
    deadlineHour: 12,
    deadlineMinute: 0,
    deadlineLabel: '12:00 PM',
    pickupWindow: '1:15 PM onwards'
  }),
  Snacks: Object.freeze({
    mealPeriod: 'Snacks',
    deadlineHour: 15,
    deadlineMinute: 30,
    deadlineLabel: '3:30 PM',
    pickupWindow: '4:00 PM onwards'
  })
});

const SUPPORTED_ORDER_MEAL_PERIODS = Object.freeze(['Breakfast', 'Lunch', 'Snacks']);

const istPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

const formatTime12Hour = (hour, minute) => {
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const paddedMin = String(minute).padStart(2, '0');
  return `${displayHour}:${paddedMin} ${period}`;
};

/**
 * Extract date and wall-clock time components in Asia/Kolkata (IST).
 */
const getISTDateTimeParts = (now = new Date()) => {
  const parts = istPartsFormatter.formatToParts(now);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const hour = Number(map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);

  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute,
    second,
    totalSeconds: hour * 3600 + minute * 60 + second,
    timeLabel: formatTime12Hour(hour, minute)
  };
};

/**
 * Resolve the canonical meal period for ordering from a FoodItem document/object.
 * Dinner is explicitly excluded from ordering & pickup schedules.
 */
const resolveOrderMealPeriod = (foodItem) => {
  if (!foodItem) return 'Lunch';

  const serving = typeof foodItem.servingPeriod === 'string' ? foodItem.servingPeriod.trim() : '';
  const category = typeof foodItem.category === 'string' ? foodItem.category.trim() : '';

  if (serving === 'Dinner' || (!serving && category === 'Dinner')) {
    return 'Dinner';
  }
  if (SUPPORTED_ORDER_MEAL_PERIODS.includes(serving)) {
    return serving;
  }
  if (SUPPORTED_ORDER_MEAL_PERIODS.includes(category)) {
    return category;
  }
  if (category === 'Dinner') {
    return 'Dinner';
  }

  return 'Snacks';
};

/**
 * Validate whether ordering is currently open for a given meal period in Asia/Kolkata.
 * Ordering closes AT and AFTER the exact deadline (>= deadlineSeconds).
 */
const getMealPeriodOrderStatus = (mealPeriod, now = new Date()) => {
  const schedule = MEAL_ORDER_SCHEDULE[mealPeriod];

  if (!schedule) {
    return {
      allowed: false,
      isClosed: true,
      isRemovedFromSchedule: true,
      mealPeriod,
      deadlineLabel: null,
      pickupWindow: null,
      message: `${mealPeriod || 'This meal'} is not part of the canteen ordering schedule. Only Breakfast, Lunch, and Snacks can be ordered.`
    };
  }

  const ist = getISTDateTimeParts(now);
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
    currentISTDate: ist.dateStr,
    message: isClosed
      ? `${schedule.mealPeriod} ordering closed at ${schedule.deadlineLabel} IST. Pickup Window for confirmed ${schedule.mealPeriod} orders is ${schedule.pickupWindow}.`
      : `${schedule.mealPeriod} ordering is open until ${schedule.deadlineLabel} IST (Pickup Window: ${schedule.pickupWindow}).`
  };
};

/**
 * Derive a fallback pickup window from an order's populated FoodItem if a legacy order
 * was stored before pickupWindow persistence was introduced.
 */
const getPickupWindowForOrder = (order) => {
  if (order?.pickupWindow && String(order.pickupWindow).trim()) {
    return String(order.pickupWindow).trim();
  }
  const mealPeriod = resolveOrderMealPeriod(order?.foodItem);
  return MEAL_ORDER_SCHEDULE[mealPeriod]?.pickupWindow || '—';
};

module.exports = {
  IST_TIMEZONE,
  MEAL_ORDER_SCHEDULE,
  SUPPORTED_ORDER_MEAL_PERIODS,
  getISTDateTimeParts,
  resolveOrderMealPeriod,
  getMealPeriodOrderStatus,
  getPickupWindowForOrder
};
