import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { foodItemService, orderService } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  resolveFoodImage,
  getFoodAvailabilityMeta,
  ORDER_MEAL_SCHEDULE,
  ORDERABLE_MEAL_PERIODS,
  getISTTimeParts,
  resolveOrderMealPeriod,
  getMealOrderingStatus,
  getOrderPickupWindow
} from '../../utils/foodUtils';
import {
  Utensils,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Receipt,
  ClipboardList,
  ShieldCheck,
  RefreshCw,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Copy,
  Check,
  X,
  Sunrise,
  Sun,
  Coffee,
  Moon
} from 'lucide-react';
import '../../styles/StudentDashboard.css';

const CATEGORY_DESCRIPTION_FALLBACKS = {
  Breakfast: 'Freshly prepared campus breakfast dish served hot and ready for morning service.',
  Lunch: 'Wholesome midday meal prepared fresh at the campus kitchen for balanced nutrition.',
  Dinner: 'Freshly cooked evening meal prepared with quality ingredients at the campus kitchen.',
  Snacks: 'Light, freshly prepared canteen snack ideal for quick breaks between classes.',
  Beverages: 'Refreshing canteen beverage freshly prepared and served at the ideal temperature.',
  Dessert: 'Classic sweet treat freshly prepared at the campus kitchen to complement your meal.'
};

const getStaffFoodDescription = (item) => {
  const raw = (item?.description || '').trim();
  const isComplete = raw.length >= 24 && !/^(with|and|in|on|for|of)\b/i.test(raw);
  if (isComplete) {
    return raw;
  }

  const lowerName = (item?.name || '').toLowerCase();
  if (/\bidli\b/.test(lowerName)) {
    return 'Soft steamed rice cakes served hot with flavorful lentil sambar and fresh coconut chutney.';
  }
  if (/\bmisal\b/.test(lowerName)) {
    return 'Spicy sprouted lentil curry topped with crunchy farsan, onions, and toasted buttered pav.';
  }
  if (/\bpoha\b/.test(lowerName)) {
    return 'Steamed flattened rice cooked with mustard seeds, turmeric, onions, and topped with crispy sev.';
  }
  if (/\bchinese\s*bhel\b/.test(lowerName)) {
    return 'Crispy golden fried noodles tossed with shredded cabbage, bell peppers, and tangy schezwan sauce.';
  }
  if (/\bthali\b/.test(lowerName)) {
    return 'Complete Indian meal platter featuring seasonal vegetable curry, dal, steamed rice, rotis, and salad.';
  }

  return (
    CATEGORY_DESCRIPTION_FALLBACKS[item?.category] ||
    'Freshly prepared dish served from the campus canteen kitchen.'
  );
};

const getMealPeriodIcon = (period) => {
  switch (period) {
    case 'Breakfast':
      return <Sunrise size={18} />;
    case 'Lunch':
      return <Sun size={18} />;
    case 'Dinner':
      return <Moon size={18} />;
    default:
      return <Coffee size={18} />;
  }
};

const getAvailabilityPillClass = (status) => {
  if (status === 'Sold Out') return 'sd-media-pill--soldout';
  if (status === 'Low Stock') return 'sd-media-pill--low';
  return 'sd-media-pill--available';
};

const FoodCardMedia = ({ item, mealPeriod, availStatus }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = resolveFoodImage(item);

  return (
    <div className="sd-food-media">
      {!src || imgFailed ? (
        <div className="sd-food-fallback">
          <Utensils size={30} />
          <span>{item.category || 'Canteen Dish'}</span>
        </div>
      ) : (
        <img
          src={src}
          alt={item.name}
          loading="lazy"
          className="sd-food-img"
          onError={() => setImgFailed(true)}
        />
      )}

      <div className="sd-food-media-top">
        <span className="sd-media-pill sd-media-pill--period">{mealPeriod}</span>
        <span className={`sd-media-pill ${getAvailabilityPillClass(availStatus)}`}>
          {availStatus}
        </span>
      </div>
    </div>
  );
};

const StudentDashboard = () => {
  const { user } = useAuth();
  const [foodItems, setFoodItems] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Persistent Pre-orders State
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [activeBookingModal, setActiveBookingModal] = useState(null);
  const [bookingQty, setBookingQty] = useState(1);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSuccessMsg, setBookingSuccessMsg] = useState('');
  const [bookingModalError, setBookingModalError] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  // Pre-Order Tray (Cart) State — submits through existing orderService.create API
  const [cartItems, setCartItems] = useState([]);
  const [cartSubmitting, setCartSubmitting] = useState(false);
  const [cartError, setCartError] = useState('');
  const [cartSuccess, setCartSuccess] = useState('');
  const [copiedCouponId, setCopiedCouponId] = useState(null);

  const isStaffView = user?.role === 'staff';
  const showPreOrdersSection = !isStaffView;

  const categories = isStaffView
    ? ['All', 'Breakfast', 'Lunch', 'Snacks', 'Dinner']
    : ['All', 'Breakfast', 'Lunch', 'Snacks'];

  // Fetch canteen menu items (Staff views all items; Student/Faculty see available + quantity-depleted Sold Out items)
  const fetchMenu = async () => {
    try {
      setLoading(true);
      setError('');
      const params = isStaffView ? {} : { includeSoldOut: 'true' };
      const res = await foodItemService.getAll(params);
      if (res.success && Array.isArray(res.data)) {
        setFoodItems(res.data);
        if (typeof res.lowStockThreshold === 'number') {
          setLowStockThreshold(res.lowStockThreshold);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch canteen menu');
    } finally {
      setLoading(false);
    }
  };

  // Fetch student's persistent pre-orders from MongoDB
  const fetchOrders = async () => {
    try {
      setOrdersLoading(true);
      const res = await orderService.getMyOrders();
      if (res.success && Array.isArray(res.orders)) {
        setOrders(res.orders);
      }
    } catch (err) {
      console.error('Failed to fetch user pre-orders:', err.message);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    fetchMenu();
    if (showPreOrdersSection) {
      fetchOrders();
    }
  }, [isStaffView, showPreOrdersSection]);

  useEffect(() => {
    if (isStaffView) return undefined;
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 10000);
    return () => clearInterval(timer);
  }, [isStaffView]);

  // Keep cart items synchronized with latest live menu item data & portion limits
  useEffect(() => {
    if (foodItems.length === 0) return;
    setCartItems((prev) =>
      prev
        .map((entry) => {
          const latest = foodItems.find((f) => f._id === entry.item._id);
          if (!latest) return null;
          const availMeta = getFoodAvailabilityMeta(latest, lowStockThreshold);
          if (!availMeta.isOrderable) return null;
          const maxAllowed =
            typeof latest.availablePortions === 'number' ? latest.availablePortions : 10;
          return {
            ...entry,
            item: latest,
            quantity: Math.min(entry.quantity, Math.max(1, maxAllowed))
          };
        })
        .filter(Boolean)
    );
  }, [foodItems, lowStockThreshold]);

  const istClock = getISTTimeParts(currentTime);

  const baseVisibleItems = useMemo(() => {
    return foodItems.filter((item) => {
      const isVisible = isStaffView
        ? true
        : item.isAvailable !== false || item.availablePortions === 0;
      const isOrderScheduleExcluded = !isStaffView && resolveOrderMealPeriod(item) === 'Dinner';
      return isVisible && !isOrderScheduleExcluded;
    });
  }, [foodItems, isStaffView]);

  const availableItemsCount = useMemo(
    () =>
      baseVisibleItems.filter((item) => getFoodAvailabilityMeta(item, lowStockThreshold).isOrderable)
        .length,
    [baseVisibleItems, lowStockThreshold]
  );

  const activeConfirmedCount = useMemo(
    () => orders.filter((o) => o.status === 'confirmed').length,
    [orders]
  );

  const categoryCounts = useMemo(() => {
    const counts = { All: baseVisibleItems.length };
    categories.forEach((cat) => {
      if (cat === 'All') return;
      counts[cat] = baseVisibleItems.filter((item) => {
        const mealPeriod = item.servingPeriod || item.category;
        return mealPeriod === cat || item.category === cat;
      }).length;
    });
    return counts;
  }, [baseVisibleItems, categories]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return baseVisibleItems.filter((item) => {
      const mealPeriod = item.servingPeriod || item.category;
      const matchesCategory =
        selectedCategory === 'All' || mealPeriod === selectedCategory || item.category === selectedCategory;
      const matchesSearch = !query || item.name.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [baseVisibleItems, selectedCategory, searchQuery]);

  const mealSections = useMemo(() => {
    const orderedPeriods = isStaffView
      ? ['Breakfast', 'Lunch', 'Snacks', 'Dinner']
      : ORDERABLE_MEAL_PERIODS;

    const grouped = new Map();
    orderedPeriods.forEach((p) => grouped.set(p, []));

    filteredItems.forEach((item) => {
      const period = resolveOrderMealPeriod(item);
      if (!grouped.has(period)) {
        grouped.set(period, []);
      }
      grouped.get(period).push(item);
    });

    return Array.from(grouped.entries())
      .filter(([, items]) => items.length > 0)
      .map(([period, items]) => ({ period, items }));
  }, [filteredItems, isStaffView]);

  const handleOpenBooking = (item) => {
    if (isStaffView) return;
    const availMeta = getFoodAvailabilityMeta(item, lowStockThreshold);
    if (!availMeta.isOrderable) return;
    const scheduleStatus = getMealOrderingStatus(resolveOrderMealPeriod(item), new Date());
    if (!scheduleStatus.allowed) {
      setError(scheduleStatus.message);
      return;
    }
    setActiveBookingModal(item);
    setBookingQty(1);
    setBookingNotes('');
    setBookingSuccessMsg('');
    setBookingModalError('');
  };

  // Submit Pre-Order to Backend API
  const handleConfirmBooking = async () => {
    if (!activeBookingModal) return;

    const scheduleStatus = getMealOrderingStatus(resolveOrderMealPeriod(activeBookingModal), new Date());
    if (!scheduleStatus.allowed) {
      setBookingModalError(scheduleStatus.message);
      setCurrentTime(new Date());
      return;
    }

    const hasTrackedPortions = typeof activeBookingModal.availablePortions === 'number';
    if (hasTrackedPortions && bookingQty > activeBookingModal.availablePortions) {
      setBookingModalError(
        `Only ${activeBookingModal.availablePortions} portion(s) available for "${activeBookingModal.name}".`
      );
      return;
    }

    try {
      setSubmittingOrder(true);
      setError('');
      setBookingModalError('');

      const res = await orderService.create({
        foodItemId: activeBookingModal._id,
        quantity: bookingQty,
        notes: bookingNotes
      });

      if (res.success && res.order) {
        const assignedWindow = res.order.pickupWindow || scheduleStatus.pickupWindow;
        setBookingSuccessMsg(
          `Pre-order confirmed! Coupon Code: ${res.order.couponCode} • Pickup Window: ${assignedWindow}`
        );
        // Refresh persistent orders list and remaining available portions from DB
        fetchOrders();
        fetchMenu();
        setTimeout(() => {
          setActiveBookingModal(null);
          setBookingSuccessMsg('');
          setBookingNotes('');
        }, 2800);
      }
    } catch (err) {
      setBookingModalError(err.message || 'Failed to submit meal pre-order. Please try again.');
      setCurrentTime(new Date());
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Pre-Order Tray (Cart) Actions
  const handleAddToCart = (item) => {
    if (isStaffView) return;
    const availMeta = getFoodAvailabilityMeta(item, lowStockThreshold);
    if (!availMeta.isOrderable) return;

    const scheduleStatus = getMealOrderingStatus(resolveOrderMealPeriod(item), new Date());
    if (!scheduleStatus.allowed) {
      setError(scheduleStatus.message);
      return;
    }

    setCartError('');
    setCartSuccess('');
    const maxAllowed = typeof item.availablePortions === 'number' ? item.availablePortions : 10;

    setCartItems((prev) => {
      const existing = prev.find((entry) => entry.item._id === item._id);
      if (existing) {
        if (existing.quantity >= maxAllowed) {
          setCartError(`Maximum available portions (${maxAllowed}) reached for "${item.name}".`);
          return prev;
        }
        return prev.map((entry) =>
          entry.item._id === item._id
            ? { ...entry, item, quantity: entry.quantity + 1 }
            : entry
        );
      }
      return [...prev, { item, quantity: 1, notes: '' }];
    });
  };

  const handleUpdateCartQty = (itemId, delta) => {
    setCartError('');
    setCartItems((prev) =>
      prev.map((entry) => {
        if (entry.item._id !== itemId) return entry;
        const maxAllowed =
          typeof entry.item.availablePortions === 'number' ? entry.item.availablePortions : 10;
        const nextQty = Math.min(maxAllowed, Math.max(1, entry.quantity + delta));
        return { ...entry, quantity: nextQty };
      })
    );
  };

  const handleUpdateCartNote = (itemId, notes) => {
    setCartItems((prev) =>
      prev.map((entry) => (entry.item._id === itemId ? { ...entry, notes } : entry))
    );
  };

  const handleRemoveFromCart = (itemId) => {
    setCartError('');
    setCartItems((prev) => prev.filter((entry) => entry.item._id !== itemId));
  };

  const handleCheckoutCart = async () => {
    if (cartItems.length === 0 || cartSubmitting) return;

    setCartSubmitting(true);
    setCartError('');
    setCartSuccess('');
    setError('');

    const succeededIds = new Set();
    const createdCoupons = [];
    const failures = [];

    for (const entry of cartItems) {
      const scheduleStatus = getMealOrderingStatus(resolveOrderMealPeriod(entry.item), new Date());
      if (!scheduleStatus.allowed) {
        failures.push(`${entry.item.name}: ${scheduleStatus.message}`);
        continue;
      }

      if (
        typeof entry.item.availablePortions === 'number' &&
        entry.quantity > entry.item.availablePortions
      ) {
        failures.push(
          `${entry.item.name}: Only ${entry.item.availablePortions} portion(s) available.`
        );
        continue;
      }

      try {
        const res = await orderService.create({
          foodItemId: entry.item._id,
          quantity: entry.quantity,
          notes: entry.notes
        });
        if (res.success && res.order) {
          succeededIds.add(entry.item._id);
          createdCoupons.push(res.order.couponCode);
        }
      } catch (err) {
        failures.push(`${entry.item.name}: ${err.message || 'Order failed'}`);
      }
    }

    if (succeededIds.size > 0) {
      setCartItems((prev) => prev.filter((entry) => !succeededIds.has(entry.item._id)));
      setCartSuccess(
        `${succeededIds.size} pre-order(s) confirmed! Coupon${
          createdCoupons.length > 1 ? 's' : ''
        }: ${createdCoupons.join(', ')}`
      );
      fetchOrders();
      fetchMenu();
    }

    if (failures.length > 0) {
      setCartError(failures.join(' • '));
      setCurrentTime(new Date());
    }

    setCartSubmitting(false);
  };

  // Cancel an existing pre-order
  const handleCancelOrder = async (orderId) => {
    if (
      !window.confirm(
        'Are you sure you want to cancel this meal pre-order? Cancelled portions will be removed from kitchen demand.'
      )
    ) {
      return;
    }

    try {
      setCancellingOrderId(orderId);
      const res = await orderService.cancel(orderId);
      if (res.success) {
        // Refresh orders list and restored portion stock from backend
        fetchOrders();
        fetchMenu();
      }
    } catch (err) {
      alert(err.message || 'Failed to cancel pre-order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleCopyCoupon = async (orderId, code) => {
    if (!code || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCouponId(orderId);
      setTimeout(() => setCopiedCouponId(null), 1800);
    } catch {
      // Ignore clipboard errors gracefully
    }
  };

  const getRoleBadge = () => {
    if (user?.role === 'faculty') {
      return <span className="sd-badge sd-badge--faculty">Faculty Dining Portal</span>;
    }
    if (user?.role === 'staff') {
      return <span className="sd-badge sd-badge--staff">Staff Menu Preview</span>;
    }
    if (user?.role === 'admin') {
      return <span className="sd-badge sd-badge--admin">Admin Menu Preview</span>;
    }
    return <span className="sd-badge sd-badge--student">Student Dining Portal</span>;
  };

  const getOrderStatusBadge = (status) => {
    switch (status) {
      case 'completed':
        return <span className="sd-badge sd-badge--student">Collected</span>;
      case 'cancelled':
        return <span className="sd-badge sd-badge--closed">Cancelled</span>;
      default:
        return <span className="sd-badge sd-badge--gold">Confirmed</span>;
    }
  };

  const cartTotalQty = cartItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartTotalAmount = cartItems.reduce(
    (sum, entry) => sum + entry.item.price * entry.quantity,
    0
  );

  return (
    <div className="sd-page">
      <div className="sd-container">
        {isStaffView ? (
          /* Compact Staff Welcome Banner */
          <div className="sd-banner">
            <div style={{ flex: '1 1 360px', minWidth: 0 }}>
              <div className="sd-hero-badges" style={{ marginBottom: '0.4rem' }}>
                {getRoleBadge()}
                <span className="sd-badge sd-badge--orange">Canteen Menu</span>
              </div>
              <h1 style={{ fontSize: '1.55rem', marginBottom: '0.2rem', lineHeight: 1.25 }}>
                Welcome to Staff Panel
              </h1>
              <p className="sd-banner-sub">
                Manage food items, update availability, record daily preparation and monitor canteen operations.
              </p>
            </div>
            <Link to="/staff" className="sd-btn sd-btn-primary sd-btn-sm">
              <ClipboardList size={15} />
              <span>Staff Dashboard</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Admin Quick Switcher Banner */}
            {user?.role === 'admin' && (
              <div className="sd-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <ClipboardList size={22} color="#ea580c" />
                  <div>
                    <div className="sd-banner-title">You are signed in as Administrator.</div>
                    <div className="sd-banner-sub">
                      Need to create food items, log daily portions, or inspect real food waste analytics?
                    </div>
                  </div>
                </div>
                <div className="sd-banner-actions">
                  <Link to="/staff" className="sd-btn sd-btn-secondary sd-btn-sm">
                    <ClipboardList size={14} />
                    <span>Staff Dashboard</span>
                  </Link>
                  <Link to="/admin" className="sd-btn sd-btn-primary sd-btn-sm">
                    <ShieldCheck size={14} />
                    <span>Admin Analytics</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Header Hero Banner */}
            <section className="sd-hero" aria-label="Menu overview">
              <div className="sd-hero-grid">
                <div className="sd-hero-copy">
                  <div className="sd-hero-badges">
                    {getRoleBadge()}
                    <span className="sd-badge sd-badge--orange">Active Meal Pre-Ordering</span>
                  </div>
                  <h1 className="sd-hero-title">
                    Today&apos;s Fresh{' '}
                    <span className="sd-hero-title-accent">Canteen Menu</span>
                  </h1>
                  <p className="sd-hero-desc">
                    Explore freshly prepared campus meals, check live portion availability, and reserve
                    orders before meal deadlines to help kitchen staff minimize food waste.
                  </p>
                </div>

                <div className="sd-hero-meta">
                  <div className="sd-clock-pill">
                    <Clock size={15} />
                    <span>
                      IST Time: <strong>{istClock.timeLabel}</strong>
                    </span>
                  </div>
                  <div className="sd-hero-stats">
                    <div className="sd-mini-stat">
                      <span className="sd-mini-stat-value">{availableItemsCount}</span>
                      <span className="sd-mini-stat-label">Available Dishes</span>
                    </div>
                    <div className="sd-mini-stat">
                      <span className="sd-mini-stat-value">{activeConfirmedCount}</span>
                      <span className="sd-mini-stat-label">Active Pre-Orders</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Meal Ordering Schedule & Pickup Windows (Asia/Kolkata) */}
            <section className="sd-schedule-card" aria-label="Meal ordering schedule">
              <div className="sd-schedule-header">
                <div className="sd-schedule-title">
                  <Clock size={17} />
                  <span>Meal Ordering Schedule &amp; Pickup Windows</span>
                </div>
                <span className="sd-schedule-note">
                  Pre-book before each meal deadline (IST) to lock in your pickup slot
                </span>
              </div>

              <div className="sd-schedule-grid">
                {ORDERABLE_MEAL_PERIODS.map((period) => {
                  const status = getMealOrderingStatus(period, currentTime);
                  const info = ORDER_MEAL_SCHEDULE[period];
                  return (
                    <div
                      key={period}
                      className={`sd-schedule-item ${status.allowed ? 'is-open' : 'is-closed'}`}
                    >
                      <div className="sd-schedule-item-top">
                        <span className="sd-schedule-period">{period}</span>
                        <span
                          className={`sd-badge ${
                            status.allowed ? 'sd-badge--student' : 'sd-badge--closed'
                          }`}
                        >
                          {status.allowed
                            ? `Open until ${info.deadlineLabel}`
                            : `Closed at ${info.deadlineLabel}`}
                        </span>
                      </div>
                      <div className="sd-schedule-pickup">
                        <strong>Pickup Window:</strong> {info.pickupWindow}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* Search and Category Filter Toolbar */}
        <div className="sd-toolbar">
          <div className="sd-search-wrap">
            <Search size={17} className="sd-search-icon" />
            <input
              type="text"
              className="sd-input"
              placeholder="Search dishes by name (e.g., Idli, Poha, Thali)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search food items"
            />
            {searchQuery && (
              <button
                type="button"
                className="sd-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="sd-filter-chips" role="group" aria-label="Filter by meal period">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`sd-chip ${selectedCategory === cat ? 'is-active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                <span>{cat}</span>
                <span className="sd-chip-count">{categoryCounts[cat] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>

        {isStaffView && !loading && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              marginBottom: '1.1rem'
            }}
          >
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Today&apos;s Menu</h2>
            <span className="sd-badge sd-badge--student">
              {availableItemsCount} Available {availableItemsCount === 1 ? 'Item' : 'Items'}
            </span>
          </div>
        )}

        {error && (
          <div className="sd-alert sd-alert--error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Main Workspace: Menu + Sticky Pre-Order Tray */}
        <div className={`sd-workspace ${isStaffView ? 'sd-workspace--full' : ''}`}>
          <div className="sd-menu-column">
            {loading ? (
              <div className="sd-state-card">
                <div className="sd-state-icon">
                  <RefreshCw size={24} className="sd-spin" />
                </div>
                <h3>Loading Live Canteen Menu...</h3>
                <p>Fetching today&apos;s freshly prepared items and portion availability.</p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="sd-state-card">
                <div className="sd-state-icon">
                  <Utensils size={26} />
                </div>
                <h3>No Food Items Found</h3>
                <p>
                  {searchQuery
                    ? 'Try adjusting your search criteria or clearing the search box.'
                    : 'The canteen staff has not added items for this meal period yet.'}
                </p>
              </div>
            ) : (
              mealSections.map(({ period, items }) => {
                const sectionSchedule = !isStaffView
                  ? getMealOrderingStatus(period, currentTime)
                  : null;

                return (
                  <section key={period} className="sd-meal-section" aria-label={`${period} menu`}>
                    <div className="sd-section-header">
                      <div className="sd-section-title-group">
                        <div className="sd-section-icon">{getMealPeriodIcon(period)}</div>
                        <h2 className="sd-section-title">{period}</h2>
                        <span className="sd-badge sd-badge--orange">
                          {items.length} {items.length === 1 ? 'Dish' : 'Dishes'}
                        </span>
                      </div>

                      {sectionSchedule && (
                        <div className="sd-section-meta">
                          {sectionSchedule.pickupWindow && (
                            <span>
                              Pickup: <strong>{sectionSchedule.pickupWindow}</strong>
                            </span>
                          )}
                          <span
                            className={`sd-badge ${
                              sectionSchedule.allowed ? 'sd-badge--student' : 'sd-badge--closed'
                            }`}
                          >
                            {sectionSchedule.allowed
                              ? `Open until ${sectionSchedule.deadlineLabel}`
                              : `Closed at ${sectionSchedule.deadlineLabel}`}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="sd-food-grid">
                      {items.map((item) => {
                        const availMeta = getFoodAvailabilityMeta(item, lowStockThreshold);
                        const mealPeriod = item.servingPeriod || item.category || period;
                        const hasTrackedPortions = typeof item.availablePortions === 'number';

                        if (isStaffView) {
                          return (
                            <article
                              key={item._id}
                              className={`sd-food-card ${
                                !availMeta.isOrderable ? 'is-unavailable' : ''
                              }`}
                            >
                              <FoodCardMedia
                                item={item}
                                mealPeriod={mealPeriod}
                                availStatus={availMeta.status}
                              />

                              <div className="sd-food-body">
                                <div>
                                  <h3 className="sd-food-name">{item.name}</h3>
                                  <p className="sd-food-desc">{getStaffFoodDescription(item)}</p>
                                </div>

                                <div className="sd-food-price-row">
                                  <div>
                                    <span className="sd-food-unit">
                                      Per {item.portionUnit || 'plate'}
                                    </span>
                                    {hasTrackedPortions && (
                                      <span
                                        className={`sd-food-portions ${
                                          item.availablePortions === 0
                                            ? 'is-empty'
                                            : item.availablePortions <= lowStockThreshold
                                            ? 'is-low'
                                            : ''
                                        }`}
                                      >
                                        {item.availablePortions} left
                                      </span>
                                    )}
                                  </div>
                                  <span className="sd-food-price">₹{item.price}</span>
                                </div>
                              </div>
                            </article>
                          );
                        }

                        const orderMealPeriod = resolveOrderMealPeriod(item);
                        const scheduleStatus = getMealOrderingStatus(orderMealPeriod, currentTime);
                        const canOrder = availMeta.isOrderable && scheduleStatus.allowed;
                        const inCartEntry = cartItems.find((c) => c.item._id === item._id);

                        return (
                          <article
                            key={item._id}
                            className={`sd-food-card ${!canOrder ? 'is-unavailable' : ''}`}
                          >
                            <FoodCardMedia
                              item={item}
                              mealPeriod={mealPeriod}
                              availStatus={availMeta.status}
                            />

                            <div className="sd-food-body">
                              <div>
                                <h3 className="sd-food-name">{item.name}</h3>
                                <p className="sd-food-desc">
                                  {item.description || 'Freshly prepared at the campus kitchen.'}
                                </p>
                              </div>

                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <div className="sd-food-price-row">
                                  <div>
                                    <span className="sd-food-unit">
                                      Per {item.portionUnit || 'plate'}
                                    </span>
                                    {hasTrackedPortions && (
                                      <span
                                        className={`sd-food-portions ${
                                          item.availablePortions === 0
                                            ? 'is-empty'
                                            : item.availablePortions <= lowStockThreshold
                                            ? 'is-low'
                                            : ''
                                        }`}
                                      >
                                        {item.availablePortions === 0
                                          ? '0 portions remaining'
                                          : `${item.availablePortions} portion(s) left`}
                                      </span>
                                    )}
                                  </div>
                                  <span className="sd-food-price">₹{item.price}</span>
                                </div>

                                <div
                                  className={`sd-food-window-box ${
                                    !scheduleStatus.allowed ? 'is-closed' : ''
                                  }`}
                                >
                                  <div>
                                    <strong>Pickup:</strong> {scheduleStatus.pickupWindow || '—'}
                                  </div>
                                  <div>
                                    {scheduleStatus.allowed
                                      ? `Order until ${scheduleStatus.deadlineLabel} IST`
                                      : `${scheduleStatus.mealPeriod} ordering closed at ${scheduleStatus.deadlineLabel} IST`}
                                  </div>
                                </div>

                                <div className="sd-food-actions">
                                  <button
                                    type="button"
                                    className="sd-btn sd-btn-primary sd-btn-sm"
                                    disabled={!canOrder}
                                    onClick={() => handleOpenBooking(item)}
                                  >
                                    {!availMeta.isOrderable
                                      ? 'Sold Out'
                                      : scheduleStatus.allowed
                                      ? 'Pre-Book Portion'
                                      : 'Ordering Closed'}
                                  </button>

                                  {canOrder && (
                                    <button
                                      type="button"
                                      className="sd-btn sd-btn-soft sd-btn-sm"
                                      onClick={() => handleAddToCart(item)}
                                      title="Add to Pre-Order Tray"
                                    >
                                      <Plus size={14} />
                                      <span>
                                        {inCartEntry ? `Tray (${inCartEntry.quantity})` : 'Add'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </div>

          {/* Right Sidebar: Pre-Order Tray (Cart) & Quick Orders Link (Student / Faculty / Admin) */}
          {showPreOrdersSection && (
            <aside className="sd-sidebar" aria-label="Pre-order tray and order summary">
              <div className="sd-card">
                <div className="sd-cart-header">
                  <h2 className="sd-cart-title">
                    <ShoppingBag size={19} />
                    <span>Pre-Order Tray</span>
                  </h2>
                  {cartTotalQty > 0 && (
                    <span className="sd-badge sd-badge--orange">
                      {cartTotalQty} {cartTotalQty === 1 ? 'Item' : 'Items'}
                    </span>
                  )}
                </div>

                {cartSuccess && (
                  <div className="sd-alert sd-alert--success">
                    <CheckCircle2 size={17} />
                    <span>{cartSuccess}</span>
                  </div>
                )}

                {cartError && (
                  <div className="sd-alert sd-alert--error">
                    <AlertCircle size={17} />
                    <span>{cartError}</span>
                  </div>
                )}

                {cartItems.length === 0 ? (
                  <div className="sd-cart-empty">
                    <div className="sd-cart-empty-icon">
                      <ShoppingBag size={20} />
                    </div>
                    <p>
                      Your tray is empty. Click <strong>+ Add</strong> to build a multi-item order,
                      or click <strong>Pre-Book Portion</strong> for instant single-dish booking.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="sd-cart-list">
                      {cartItems.map(({ item, quantity, notes }) => {
                        const scheduleStatus = getMealOrderingStatus(
                          resolveOrderMealPeriod(item),
                          currentTime
                        );
                        const maxAllowed =
                          typeof item.availablePortions === 'number' ? item.availablePortions : 10;

                        return (
                          <div key={item._id} className="sd-cart-item">
                            <div className="sd-cart-item-top">
                              <span className="sd-cart-item-name">{item.name}</span>
                              <button
                                type="button"
                                className="sd-icon-btn"
                                onClick={() => handleRemoveFromCart(item._id)}
                                aria-label={`Remove ${item.name} from tray`}
                                title="Remove item"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>

                            <div className="sd-cart-item-window">
                              Pickup: <strong>{scheduleStatus.pickupWindow || '—'}</strong> •{' '}
                              {scheduleStatus.allowed
                                ? `Until ${scheduleStatus.deadlineLabel}`
                                : 'Closed'}
                            </div>

                            <div className="sd-cart-item-controls">
                              <div className="sd-stepper">
                                <button
                                  type="button"
                                  className="sd-stepper-btn"
                                  disabled={quantity <= 1}
                                  onClick={() => handleUpdateCartQty(item._id, -1)}
                                  aria-label="Decrease quantity"
                                >
                                  <Minus size={13} />
                                </button>
                                <span className="sd-stepper-val">{quantity}</span>
                                <button
                                  type="button"
                                  className="sd-stepper-btn"
                                  disabled={quantity >= maxAllowed}
                                  onClick={() => handleUpdateCartQty(item._id, 1)}
                                  aria-label="Increase quantity"
                                >
                                  <Plus size={13} />
                                </button>
                              </div>

                              <span className="sd-cart-item-price">
                                ₹{item.price * quantity}
                              </span>
                            </div>

                            <input
                              type="text"
                              className="sd-cart-note-input"
                              placeholder="Optional dietary note..."
                              value={notes}
                              onChange={(e) => handleUpdateCartNote(item._id, e.target.value)}
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="sd-cart-summary">
                      <div className="sd-cart-total-row">
                        <span className="sd-cart-total-label">
                          Total ({cartTotalQty} {cartTotalQty === 1 ? 'portion' : 'portions'})
                        </span>
                        <span className="sd-cart-total-val">₹{cartTotalAmount}</span>
                      </div>

                      <button
                        type="button"
                        className="sd-btn sd-btn-primary"
                        style={{ width: '100%' }}
                        disabled={cartSubmitting}
                        onClick={handleCheckoutCart}
                      >
                        {cartSubmitting ? 'Placing Pre-Orders...' : 'Confirm All Pre-Orders'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Quick Anchor Card to Confirmed Pre-Orders */}
              <div className="sd-quick-orders-card">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>My Pre-Orders</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--sd-text-muted)' }}>
                    {activeConfirmedCount} active • {orders.length} total
                  </div>
                </div>
                <a href="#my-orders" className="sd-btn sd-btn-soft sd-btn-sm">
                  <Receipt size={14} />
                  <span>View Orders</span>
                </a>
              </div>
            </aside>
          )}
        </div>

        {/* Persistent Pre-Orders Section (Hidden for Staff; visible for Student/Faculty/Admin) */}
        {showPreOrdersSection && (
          <section id="my-orders" className="sd-orders-section" aria-label="My confirmed pre-orders">
            <div className="sd-orders-header">
              <h2 className="sd-orders-title">
                <Receipt size={22} />
                <span>My Confirmed Pre-Orders ({orders.length})</span>
              </h2>
              <button
                type="button"
                className="sd-btn sd-btn-secondary sd-btn-sm"
                onClick={fetchOrders}
                disabled={ordersLoading}
              >
                <RefreshCw size={14} className={ordersLoading ? 'sd-spin' : ''} />
                <span>Refresh Orders</span>
              </button>
            </div>

            {ordersLoading && orders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--sd-text-muted)' }}>
                Loading your pre-orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="sd-cart-empty" style={{ padding: '2.25rem 1rem' }}>
                <div className="sd-cart-empty-icon">
                  <Receipt size={22} />
                </div>
                <h3 style={{ fontSize: '1.08rem', marginBottom: '0.35rem' }}>No Pre-Orders Yet</h3>
                <p>
                  Select any available canteen item above and pre-book your meal. Your digital coupon
                  codes and pickup windows will appear here.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="sd-table-wrap">
                  <table className="sd-table">
                    <thead>
                      <tr>
                        <th>Digital Coupon Code</th>
                        <th>Food Item</th>
                        <th>Quantity</th>
                        <th>Total Amount</th>
                        <th>Pickup Window</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o._id}>
                          <td>
                            <span className="sd-coupon-chip">
                              <span>{o.couponCode}</span>
                              <button
                                type="button"
                                className="sd-copy-btn"
                                onClick={() => handleCopyCoupon(o._id, o.couponCode)}
                                title="Copy coupon code"
                                aria-label={`Copy coupon ${o.couponCode}`}
                              >
                                {copiedCouponId === o._id ? (
                                  <Check size={14} />
                                ) : (
                                  <Copy size={14} />
                                )}
                              </button>
                            </span>
                          </td>
                          <td style={{ fontWeight: 700 }}>{o.foodItem?.name || 'Unknown Item'}</td>
                          <td>
                            {o.quantity} {o.foodItem?.portionUnit || 'portion'}(s)
                          </td>
                          <td style={{ fontWeight: 800, color: 'var(--sd-orange-dark)' }}>
                            ₹{o.totalAmount}
                          </td>
                          <td>
                            <span className="sd-pickup-pill">
                              <Clock size={14} />
                              <span>{getOrderPickupWindow(o)}</span>
                            </span>
                          </td>
                          <td>{getOrderStatusBadge(o.status)}</td>
                          <td>
                            {o.status === 'confirmed' ? (
                              <button
                                type="button"
                                className="sd-btn sd-btn-danger-outline sd-btn-sm"
                                onClick={() => handleCancelOrder(o._id)}
                                disabled={cancellingOrderId === o._id}
                              >
                                {cancellingOrderId === o._id ? 'Cancelling...' : 'Cancel Order'}
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.82rem', color: 'var(--sd-text-dim)' }}>
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Order Cards */}
                <div className="sd-order-cards">
                  {orders.map((o) => (
                    <div key={o._id} className="sd-order-card">
                      <div className="sd-order-card-top">
                        <span className="sd-coupon-chip">
                          <span>{o.couponCode}</span>
                          <button
                            type="button"
                            className="sd-copy-btn"
                            onClick={() => handleCopyCoupon(o._id, o.couponCode)}
                            aria-label={`Copy coupon ${o.couponCode}`}
                          >
                            {copiedCouponId === o._id ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </span>
                        {getOrderStatusBadge(o.status)}
                      </div>

                      <div className="sd-order-card-body">
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                            {o.foodItem?.name || 'Unknown Item'}
                          </div>
                          <div style={{ fontSize: '0.82rem', color: 'var(--sd-text-muted)' }}>
                            {o.quantity} {o.foodItem?.portionUnit || 'portion'}(s)
                          </div>
                        </div>
                        <div
                          style={{
                            fontWeight: 800,
                            fontSize: '1.1rem',
                            color: 'var(--sd-orange-dark)'
                          }}
                        >
                          ₹{o.totalAmount}
                        </div>
                      </div>

                      <div className="sd-order-card-footer">
                        <span className="sd-pickup-pill">
                          <Clock size={14} />
                          <span>{getOrderPickupWindow(o)}</span>
                        </span>

                        {o.status === 'confirmed' && (
                          <button
                            type="button"
                            className="sd-btn sd-btn-danger-outline sd-btn-sm"
                            onClick={() => handleCancelOrder(o._id)}
                            disabled={cancellingOrderId === o._id}
                          >
                            {cancellingOrderId === o._id ? 'Cancelling...' : 'Cancel Order'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {/* Pre-Booking Modal */}
      {activeBookingModal &&
        (() => {
          const modalSchedule = getMealOrderingStatus(
            resolveOrderMealPeriod(activeBookingModal),
            currentTime
          );
          const modalImg = resolveFoodImage(activeBookingModal);

          return (
            <div className="sd-modal-backdrop" role="dialog" aria-modal="true">
              <div className="sd-modal">
                <div className="sd-modal-header">
                  <h3>Pre-Book {activeBookingModal.name}</h3>
                  <button
                    type="button"
                    className="sd-btn sd-btn-secondary sd-btn-sm"
                    onClick={() => setActiveBookingModal(null)}
                    aria-label="Close modal"
                  >
                    ✕
                  </button>
                </div>

                <div className="sd-modal-body">
                  {bookingSuccessMsg ? (
                    <div className="sd-alert sd-alert--success">
                      <CheckCircle2 size={18} />
                      <span>{bookingSuccessMsg}</span>
                    </div>
                  ) : (
                    <>
                      <div className="sd-modal-dish">
                        <div className="sd-modal-dish-thumb">
                          {modalImg ? (
                            <img src={modalImg} alt={activeBookingModal.name} />
                          ) : (
                            <Utensils size={24} />
                          )}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#2d1810' }}>
                            {activeBookingModal.name}
                          </div>
                          <div style={{ fontSize: '0.82rem', color: '#7c5d4a' }}>
                            ₹{activeBookingModal.price} per{' '}
                            {activeBookingModal.portionUnit || 'plate'}
                          </div>
                        </div>
                      </div>

                      {bookingModalError && (
                        <div className="sd-alert sd-alert--error">
                          <AlertCircle size={18} />
                          <span>{bookingModalError}</span>
                        </div>
                      )}

                      {!modalSchedule.allowed ? (
                        <div className="sd-alert sd-alert--error">
                          <AlertCircle size={18} />
                          <span>{modalSchedule.message}</span>
                        </div>
                      ) : (
                        <div className="sd-alert sd-alert--info">
                          <span>
                            <strong>Pre-Order Confirmation:</strong> Your order is stored in the
                            canteen database to reserve kitchen portions and reduce food waste.
                          </span>
                        </div>
                      )}

                      <div style={{ marginBottom: '1.1rem' }}>
                        <label className="sd-modal-label">Portion Quantity</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
                          <div className="sd-stepper" style={{ padding: '0.3rem' }}>
                            <button
                              type="button"
                              className="sd-stepper-btn"
                              onClick={() => setBookingQty((q) => Math.max(1, q - 1))}
                              aria-label="Decrease portion quantity"
                            >
                              <Minus size={14} />
                            </button>
                            <span className="sd-stepper-val" style={{ minWidth: '34px', fontSize: '1rem' }}>
                              {bookingQty}
                            </span>
                            <button
                              type="button"
                              className="sd-stepper-btn"
                              disabled={
                                typeof activeBookingModal.availablePortions === 'number'
                                  ? bookingQty >= activeBookingModal.availablePortions
                                  : bookingQty >= 10
                              }
                              onClick={() => {
                                const maxAllowed =
                                  typeof activeBookingModal.availablePortions === 'number'
                                    ? activeBookingModal.availablePortions
                                    : 10;
                                setBookingQty((q) => Math.min(maxAllowed, q + 1));
                              }}
                              aria-label="Increase portion quantity"
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          {typeof activeBookingModal.availablePortions === 'number' && (
                            <span style={{ fontSize: '0.82rem', color: '#7c5d4a', fontWeight: 600 }}>
                              ({activeBookingModal.availablePortions} available)
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ marginBottom: '1.1rem' }}>
                        <label className="sd-modal-label">Pickup Window</label>
                        <div className="sd-modal-window-box">
                          <span>{modalSchedule.pickupWindow || '—'}</span>
                          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#7c5d4a' }}>
                            {modalSchedule.mealPeriod} •{' '}
                            {modalSchedule.allowed
                              ? `Order until ${modalSchedule.deadlineLabel} IST`
                              : `Closed at ${modalSchedule.deadlineLabel} IST`}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="sd-modal-label" htmlFor="sd-booking-notes">
                          Special Dietary Notes (Optional)
                        </label>
                        <input
                          id="sd-booking-notes"
                          type="text"
                          className="sd-input sd-input--plain"
                          placeholder="e.g. Extra spicy, no onions, gluten free"
                          value={bookingNotes}
                          onChange={(e) => setBookingNotes(e.target.value)}
                        />
                      </div>

                      <div className="sd-modal-summary">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: '0.5rem',
                            fontSize: '0.88rem',
                            color: '#5c3d2e'
                          }}
                        >
                          <span>Price per {activeBookingModal.portionUnit || 'plate'}:</span>
                          <span>₹{activeBookingModal.price}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 800,
                            fontSize: '1.12rem',
                            borderTop: '1px solid #eadfd3',
                            paddingTop: '0.55rem',
                            color: '#2d1810'
                          }}
                        >
                          <span>Total Amount:</span>
                          <span style={{ color: '#ea580c' }}>
                            ₹{activeBookingModal.price * bookingQty}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {!bookingSuccessMsg && (
                  <div className="sd-modal-footer">
                    <button
                      type="button"
                      className="sd-btn sd-btn-secondary"
                      onClick={() => setActiveBookingModal(null)}
                      disabled={submittingOrder}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="sd-btn sd-btn-primary"
                      onClick={handleConfirmBooking}
                      disabled={submittingOrder || !modalSchedule.allowed}
                    >
                      {submittingOrder
                        ? 'Submitting Order...'
                        : modalSchedule.allowed
                        ? 'Confirm Pre-Order'
                        : 'Ordering Closed'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </div>
  );
};

export default StudentDashboard;
