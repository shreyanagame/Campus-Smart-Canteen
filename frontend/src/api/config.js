/**
 * Frontend API Configuration
 * 
 * In development, Vite automatically proxies '/api' to 'http://localhost:5000'.
 * For cloud or custom deployments, specify VITE_API_URL in a .env file (e.g. VITE_API_URL=https://your-canteen-api.com).
 */
export const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export const API_ENDPOINTS = {
  // Authentication
  LOGIN: `${API_BASE_URL}/api/auth/login`,
  REGISTER: `${API_BASE_URL}/api/auth/register`,
  ME: `${API_BASE_URL}/api/auth/me`,
  PROFILE: `${API_BASE_URL}/api/auth/profile`,

  // Food Items
  FOOD_ITEMS: `${API_BASE_URL}/api/food-items`,

  // Daily Records
  DAILY_RECORDS: `${API_BASE_URL}/api/daily-records`,
  DAILY_SUMMARY: `${API_BASE_URL}/api/daily-records/summary/daily`,
  IMPORT_CSV: `${API_BASE_URL}/api/daily-records/import-csv`,

  // Analytics
  ANALYTICS_OVERVIEW: `${API_BASE_URL}/api/analytics/overview`,
  ANALYTICS_ITEM_WISE: `${API_BASE_URL}/api/analytics/item-wise`,
  ANALYTICS_TRENDS: `${API_BASE_URL}/api/analytics/trends`,
  ANALYTICS_MOST_WASTED: `${API_BASE_URL}/api/analytics/most-wasted`,
  ANALYTICS_WEEKLY_SCORECARD: `${API_BASE_URL}/api/analytics/weekly-scorecard`,
  ANALYTICS_ITEM_ACCOUNTABILITY: `${API_BASE_URL}/api/analytics/item-accountability`,

  // Waste Reduction Actions & Accountability
  WASTE_ACTIONS: `${API_BASE_URL}/api/waste-actions`,

  // Forecasts & Recommendations
  FORECASTS: `${API_BASE_URL}/api/forecasts`,
  FORECASTS_GENERATE: `${API_BASE_URL}/api/forecasts/generate`,
  FORECASTS_SUMMARY: `${API_BASE_URL}/api/forecasts/summary`,
  RECOMMENDATIONS: `${API_BASE_URL}/api/recommendations`,

  // User Management (Admin)
  USERS: `${API_BASE_URL}/api/users`,

  // Pre-Orders
  ORDERS: `${API_BASE_URL}/api/orders`,
  MY_ORDERS: `${API_BASE_URL}/api/orders/my-orders`,
  ORDERS_SUMMARY: `${API_BASE_URL}/api/orders/summary`,

  // Notifications
  NOTIFICATIONS: `${API_BASE_URL}/api/notifications`
};
