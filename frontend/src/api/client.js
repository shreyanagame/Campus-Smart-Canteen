import { API_ENDPOINTS } from './config';

// Helper to get stored auth token
export const getAuthToken = () => {
  return localStorage.getItem('canteen_token') || null;
};

// Generic fetch wrapper with token injection and error handling
export const apiRequest = async (url, options = {}) => {
  const token = getAuthToken();
  const headers = {
    ...options.headers
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // If not FormData, set Content-Type to application/json
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
};

// API Services
export const authService = {
  login: (credentials) =>
    apiRequest(API_ENDPOINTS.LOGIN, {
      method: 'POST',
      body: JSON.stringify(credentials)
    }),
  register: (userData) =>
    apiRequest(API_ENDPOINTS.REGISTER, {
      method: 'POST',
      body: JSON.stringify(userData)
    }),
  getMe: () => apiRequest(API_ENDPOINTS.ME, { method: 'GET' }),
  updateProfile: (profileData) =>
    apiRequest(API_ENDPOINTS.PROFILE, {
      method: 'PUT',
      body: JSON.stringify(profileData)
    })
};

export const foodItemService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.FOOD_ITEMS}?${query}` : API_ENDPOINTS.FOOD_ITEMS;
    return apiRequest(url, { method: 'GET' });
  },
  create: (itemData) =>
    apiRequest(API_ENDPOINTS.FOOD_ITEMS, {
      method: 'POST',
      body: JSON.stringify(itemData)
    }),
  update: (id, itemData) =>
    apiRequest(`${API_ENDPOINTS.FOOD_ITEMS}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(itemData)
    }),
  delete: (id) =>
    apiRequest(`${API_ENDPOINTS.FOOD_ITEMS}/${id}`, {
      method: 'DELETE'
    })
};

export const dailyRecordService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.DAILY_RECORDS}?${query}` : API_ENDPOINTS.DAILY_RECORDS;
    return apiRequest(url, { method: 'GET' });
  },
  getSummary: (date) => {
    const url = date ? `${API_ENDPOINTS.DAILY_SUMMARY}?date=${date}` : API_ENDPOINTS.DAILY_SUMMARY;
    return apiRequest(url, { method: 'GET' });
  },
  create: (recordData) =>
    apiRequest(API_ENDPOINTS.DAILY_RECORDS, {
      method: 'POST',
      body: JSON.stringify(recordData)
    }),
  update: (id, recordData) =>
    apiRequest(`${API_ENDPOINTS.DAILY_RECORDS}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(recordData)
    }),
  delete: (id) =>
    apiRequest(`${API_ENDPOINTS.DAILY_RECORDS}/${id}`, {
      method: 'DELETE'
    }),
  importCSV: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest(API_ENDPOINTS.IMPORT_CSV, {
      method: 'POST',
      body: formData
    });
  }
};

export const analyticsService = {
  getOverview: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_OVERVIEW}?${query}` : API_ENDPOINTS.ANALYTICS_OVERVIEW;
    return apiRequest(url, { method: 'GET' });
  },
  getItemWise: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_ITEM_WISE}?${query}` : API_ENDPOINTS.ANALYTICS_ITEM_WISE;
    return apiRequest(url, { method: 'GET' });
  },
  getTrends: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_TRENDS}?${query}` : API_ENDPOINTS.ANALYTICS_TRENDS;
    return apiRequest(url, { method: 'GET' });
  },
  getMostWasted: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_MOST_WASTED}?${query}` : API_ENDPOINTS.ANALYTICS_MOST_WASTED;
    return apiRequest(url, { method: 'GET' });
  },
  getWeeklyScorecard: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_WEEKLY_SCORECARD}?${query}` : API_ENDPOINTS.ANALYTICS_WEEKLY_SCORECARD;
    return apiRequest(url, { method: 'GET' });
  },
  getItemAccountability: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ANALYTICS_ITEM_ACCOUNTABILITY}?${query}` : API_ENDPOINTS.ANALYTICS_ITEM_ACCOUNTABILITY;
    return apiRequest(url, { method: 'GET' });
  }
};

export const wasteActionService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.WASTE_ACTIONS}?${query}` : API_ENDPOINTS.WASTE_ACTIONS;
    return apiRequest(url, { method: 'GET' });
  },
  getById: (id) => apiRequest(`${API_ENDPOINTS.WASTE_ACTIONS}/${id}`, { method: 'GET' }),
  create: (actionData) =>
    apiRequest(API_ENDPOINTS.WASTE_ACTIONS, {
      method: 'POST',
      body: JSON.stringify(actionData)
    }),
  update: (id, actionData) =>
    apiRequest(`${API_ENDPOINTS.WASTE_ACTIONS}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(actionData)
    }),
  delete: (id) =>
    apiRequest(`${API_ENDPOINTS.WASTE_ACTIONS}/${id}`, {
      method: 'DELETE'
    })
};

export const forecastService = {
  generate: (safetyMargin = 5.0) =>
    apiRequest(API_ENDPOINTS.FORECASTS_GENERATE, {
      method: 'POST',
      body: JSON.stringify({ safetyMargin })
    }),
  getForecasts: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.FORECASTS}?${query}` : API_ENDPOINTS.FORECASTS;
    return apiRequest(url, { method: 'GET' });
  },
  getSummary: () => apiRequest(API_ENDPOINTS.FORECASTS_SUMMARY, { method: 'GET' }),
  getRecommendations: (date) => {
    const url = date ? `${API_ENDPOINTS.RECOMMENDATIONS}?date=${date}` : API_ENDPOINTS.RECOMMENDATIONS;
    return apiRequest(url, { method: 'GET' });
  }
};

export const userService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.USERS}?${query}` : API_ENDPOINTS.USERS;
    return apiRequest(url, { method: 'GET' });
  },
  create: (userData) =>
    apiRequest(API_ENDPOINTS.USERS, {
      method: 'POST',
      body: JSON.stringify(userData)
    }),
  updateRole: (id, role) =>
    apiRequest(`${API_ENDPOINTS.USERS}/${id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role })
    }),
  updateStatus: (id, status) =>
    apiRequest(`${API_ENDPOINTS.USERS}/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    })
};

export const orderService = {
  create: (orderData) =>
    apiRequest(API_ENDPOINTS.ORDERS, {
      method: 'POST',
      body: JSON.stringify(orderData)
    }),
  createWalkin: (orderData) =>
    apiRequest(`${API_ENDPOINTS.ORDERS}/walkin`, {
      method: 'POST',
      body: JSON.stringify(orderData)
    }),
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.ORDERS}?${query}` : API_ENDPOINTS.ORDERS;
    return apiRequest(url, { method: 'GET' });
  },
  getMyOrders: () => apiRequest(API_ENDPOINTS.MY_ORDERS, { method: 'GET' }),
  getOrderById: (id) => apiRequest(`${API_ENDPOINTS.ORDERS}/${id}`, { method: 'GET' }),
  updateStatus: (id, status, paymentStatus) =>
    apiRequest(`${API_ENDPOINTS.ORDERS}/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(
        paymentStatus ? { status, paymentStatus } : { status }
      )
    }),
  cancel: (id) =>
    apiRequest(`${API_ENDPOINTS.ORDERS}/${id}/cancel`, {
      method: 'PUT'
    }),
  getSummary: (date) => {
    const url = date ? `${API_ENDPOINTS.ORDERS_SUMMARY}?date=${date}` : API_ENDPOINTS.ORDERS_SUMMARY;
    return apiRequest(url, { method: 'GET' });
  }
};

export const notificationService = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const url = query ? `${API_ENDPOINTS.NOTIFICATIONS}?${query}` : API_ENDPOINTS.NOTIFICATIONS;
    return apiRequest(url, { method: 'GET' });
  },
  getUnreadCount: () => apiRequest(`${API_ENDPOINTS.NOTIFICATIONS}/unread-count`, { method: 'GET' }),
  markAsRead: (id) =>
    apiRequest(`${API_ENDPOINTS.NOTIFICATIONS}/${id}/read`, {
      method: 'PUT'
    }),
  markAllAsRead: () =>
    apiRequest(`${API_ENDPOINTS.NOTIFICATIONS}/read-all`, {
      method: 'PUT'
    }),
  delete: (id) =>
    apiRequest(`${API_ENDPOINTS.NOTIFICATIONS}/${id}`, {
      method: 'DELETE'
    })
};
