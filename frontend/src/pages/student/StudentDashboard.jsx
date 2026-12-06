import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { foodItemService, orderService } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import breakfastImg from '../../assets/food/breakfast.jpg';
import lunchImg from '../../assets/food/lunch.jpg';
import snacksImg from '../../assets/food/snacks.jpg';
import beveragesImg from '../../assets/food/beverages.jpg';
import dessertImg from '../../assets/food/dessert.jpg';
import idliSambarImg from '../../assets/food/idli-sambar.jpg';
import misalPavImg from '../../assets/food/misal-pav.jpg';
import pohaImg from '../../assets/food/poha.jpg';
import chineseBhelImg from '../../assets/food/chinese-bhel.jpg';
import {
  Utensils,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  QrCode,
  Tag,
  AlertCircle,
  Receipt,
  ArrowRight,
  ClipboardList,
  ShieldCheck,
  Calendar,
  XCircle,
  RefreshCw
} from 'lucide-react';

const CATEGORY_IMAGE_MAP = {
  Breakfast: breakfastImg,
  Lunch: lunchImg,
  Dinner: lunchImg,
  Snacks: snacksImg,
  Beverages: beveragesImg,
  Dessert: dessertImg
};

const resolveFoodImage = (item) => {
  if (item?.imageUrl) return item.imageUrl;
  if (item?.image) return item.image;

  const lowerName = (item?.name || '').toLowerCase();

  // Dish-specific exact matches so distinct items never reuse the same image
  if (/\bidli\b/.test(lowerName)) {
    return idliSambarImg;
  }
  if (/\bmisal\b/.test(lowerName)) {
    return misalPavImg;
  }
  if (/\bpoha\b/.test(lowerName)) {
    return pohaImg;
  }
  if (/\bchinese\s*bhel\b/.test(lowerName)) {
    return chineseBhelImg;
  }
  if (/\bthali\b/.test(lowerName)) {
    return lunchImg;
  }

  // General dish & category matches for any additional menu items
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

  return CATEGORY_IMAGE_MAP[item?.category] || null;
};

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

const StaffFoodCardMedia = ({ item }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = resolveFoodImage(item);

  if (!src || imgFailed) {
    return (
      <div
        style={{
          height: '170px',
          width: '100%',
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(19, 29, 51, 0.95) 60%, rgba(30, 44, 76, 1) 100%)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.45rem',
          color: 'var(--color-primary)',
          flexShrink: 0
        }}
      >
        <Utensils size={30} />
        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.03em' }}>
          {item.category || 'Canteen Dish'}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{
        height: '170px',
        width: '100%',
        overflow: 'hidden',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-elevated)',
        flexShrink: 0
      }}
    >
      <img
        src={src}
        alt={item.name}
        loading="lazy"
        onError={() => setImgFailed(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block'
        }}
      />
    </div>
  );
};

const StudentDashboard = () => {
  const { user } = useAuth();
  const [foodItems, setFoodItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Persistent Pre-orders State
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [activeBookingModal, setActiveBookingModal] = useState(null);
  const [bookingQty, setBookingQty] = useState(1);
  const [bookingPickupDate, setBookingPickupDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSuccessMsg, setBookingSuccessMsg] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);

  const isStaffView = user?.role === 'staff';
  const showPreOrdersSection = !isStaffView;

  const categories = isStaffView
    ? ['All', 'Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Beverages', 'Dessert']
    : ['All', 'Breakfast', 'Lunch', 'Snacks', 'Beverages', 'Dessert'];

  // Fetch canteen menu items (Staff views all items with availability status; Student/Faculty see available items)
  const fetchMenu = async () => {
    try {
      setLoading(true);
      setError('');
      const params = isStaffView ? {} : { isAvailable: 'true' };
      const res = await foodItemService.getAll(params);
      if (res.success && Array.isArray(res.data)) {
        setFoodItems(res.data);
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

  const availableItemsCount = foodItems.filter((item) => item.isAvailable !== false).length;

  const filteredItems = foodItems.filter((item) => {
    const isAvailable = isStaffView ? true : item.isAvailable !== false;
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return isAvailable && matchesCategory && matchesSearch;
  });

  const handleOpenBooking = (item) => {
    if (isStaffView) return;
    setActiveBookingModal(item);
    setBookingQty(1);
    setBookingPickupDate(new Date().toISOString().split('T')[0]);
    setBookingNotes('');
    setBookingSuccessMsg('');
  };

  // Submit Pre-Order to Backend API
  const handleConfirmBooking = async () => {
    if (!activeBookingModal) return;

    try {
      setSubmittingOrder(true);
      setError('');

      const res = await orderService.create({
        foodItemId: activeBookingModal._id,
        quantity: bookingQty,
        pickupDate: bookingPickupDate,
        notes: bookingNotes
      });

      if (res.success && res.order) {
        setBookingSuccessMsg(`Pre-order confirmed! Coupon Code: ${res.order.couponCode}`);
        // Refresh persistent orders list from DB
        fetchOrders();
        setTimeout(() => {
          setActiveBookingModal(null);
          setBookingSuccessMsg('');
          setBookingNotes('');
        }, 2200);
      }
    } catch (err) {
      setError(err.message || 'Failed to submit meal pre-order. Please try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Cancel an existing pre-order
  const handleCancelOrder = async (orderId) => {
    if (!window.confirm('Are you sure you want to cancel this meal pre-order? Cancelled portions will be removed from kitchen demand.')) {
      return;
    }

    try {
      setCancellingOrderId(orderId);
      const res = await orderService.cancel(orderId);
      if (res.success) {
        // Refresh orders list from backend
        fetchOrders();
      }
    } catch (err) {
      alert(err.message || 'Failed to cancel pre-order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const getRoleBadge = () => {
    if (user?.role === 'faculty') return <span className="badge badge-faculty">Faculty Dining Portal</span>;
    if (user?.role === 'staff') return <span className="badge badge-staff">Staff Menu Preview</span>;
    if (user?.role === 'admin') return <span className="badge badge-admin">Admin Menu Preview</span>;
    return <span className="badge badge-student">Student Dining Portal</span>;
  };

  const getOrderStatusBadge = (status) => {
    switch (status) {
      case 'completed':
        return <span className="badge badge-student">Collected</span>;
      case 'cancelled':
        return <span className="badge badge-staff" style={{ background: 'rgba(244, 63, 94, 0.2)', color: '#fca5a5' }}>Cancelled</span>;
      default:
        return <span className="badge badge-faculty" style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#34d399' }}>Confirmed</span>;
    }
  };

  return (
    <div className="page-container">
      {isStaffView ? (
        /* Compact Staff Welcome Banner */
        <div
          className="card"
          style={{
            marginBottom: '1.25rem',
            background: 'var(--bg-elevated)',
            borderLeft: '4px solid var(--color-accent-amber)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
            padding: '1rem 1.35rem'
          }}
        >
          <div style={{ flex: '1 1 360px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
              {getRoleBadge()}
              <span className="badge badge-demo">Canteen Menu</span>
            </div>
            <h1 style={{ fontSize: '1.55rem', marginBottom: '0.2rem', lineHeight: 1.25 }}>Welcome to Staff Panel</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.45 }}>
              Manage food items, update availability, record daily preparation and monitor canteen operations.
            </p>
          </div>
          <Link
            to="/staff"
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}
          >
            <ClipboardList size={15} />
            <span>Staff Dashboard</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Admin Quick Switcher Banner */}
          {user?.role === 'admin' && (
            <div className="card" style={{ marginBottom: '1.5rem', background: 'var(--bg-elevated)', borderLeft: '4px solid var(--color-accent-amber)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', padding: '1rem 1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <ClipboardList size={22} color="var(--color-accent-amber)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                    You are signed in as Administrator.
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Need to create food items, log daily portions, or inspect real food waste analytics?
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link to="/staff" className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <ClipboardList size={14} />
                  <span>Staff Dashboard</span>
                </Link>
                <Link to="/admin" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <ShieldCheck size={14} />
                  <span>Admin Analytics</span>
                </Link>
              </div>
            </div>
          )}

          {/* Header Banner */}
          <div style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
              {getRoleBadge()}
              <span className="badge badge-student">[ACTIVE MEAL PRE-ORDERING SYSTEM]</span>
            </div>
            <h1 style={{ fontSize: '2rem' }}>Today's Fresh Canteen Menu</h1>
            <p style={{ color: 'var(--text-muted)' }}>
              Explore freshly prepared canteen meals, prices, and reserve orders in advance to help kitchen staff avoid food wastage.
            </p>
          </div>
        </>
      )}

      {/* Search and Category Filter Bar */}
      <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: isStaffView ? '1.5rem' : '2rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1', minWidth: '220px' }}>
          <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '2.5rem' }}
            placeholder="Search food by name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {categories.map((cat) => (
            <button
              key={cat}
              className={`btn btn-sm ${selectedCategory === cat ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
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
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
            Today&apos;s Menu
          </h2>
          <span className="badge badge-student" style={{ textTransform: 'none', letterSpacing: '0.01em' }}>
            {availableItemsCount} Available {availableItemsCount === 1 ? 'Item' : 'Items'}
          </span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" style={{ marginBottom: '2rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Menu Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
          Loading live canteen menu...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Utensils size={40} style={{ color: 'var(--text-dim)', margin: '0 auto 1rem' }} />
          <h3>No Food Items Found</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.5rem' }}>
            {searchQuery ? 'Try adjusting your search criteria.' : 'The canteen staff has not added items for this category yet.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '1.5rem', marginBottom: isStaffView ? '2rem' : '3rem', alignItems: 'stretch' }}>
          {filteredItems.map((item) => (
            isStaffView ? (
              <div
                key={item._id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  padding: 0,
                  overflow: 'hidden'
                }}
              >
                <StaffFoodCardMedia item={item} />

                <div
                  style={{
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    justifyContent: 'space-between',
                    gap: '1rem'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-faculty">{item.category}</span>
                      <span className={`badge ${item.isAvailable ? 'badge-student' : 'badge-staff'}`}>
                        {item.isAvailable ? 'Available' : 'Out of Stock'}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.35, marginBottom: '0.5rem', color: 'var(--text-main)' }}>
                      {item.name}
                    </h3>
                    <p
                      style={{
                        color: 'var(--text-muted)',
                        fontSize: '0.86rem',
                        lineHeight: 1.55,
                        margin: 0
                      }}
                    >
                      {getStaffFoodDescription(item)}
                    </p>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: '0.85rem',
                      marginTop: 'auto'
                    }}
                  >
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', textTransform: 'capitalize' }}>
                      Per {item.portionUnit || 'plate'}
                    </span>
                    <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-primary)', textAlign: 'right' }}>
                      ₹{item.price}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div key={item._id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <span className="badge badge-faculty">{item.category}</span>
                    <span className={`badge ${item.isAvailable ? 'badge-student' : 'badge-staff'}`}>
                      {item.isAvailable ? 'Available' : 'Out of Stock'}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.2rem', marginBottom: '0.4rem' }}>{item.name}</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem', minHeight: '40px' }}>
                    {item.description || 'Freshly prepared at the campus kitchen.'}
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', textTransform: 'capitalize' }}>
                      Per {item.portionUnit || 'plate'}
                    </span>
                    <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                      ₹{item.price}
                    </span>
                  </div>

                  <button
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%' }}
                    disabled={!item.isAvailable}
                    onClick={() => handleOpenBooking(item)}
                  >
                    {item.isAvailable ? 'Pre-Book Portion' : 'Currently Unavailable'}
                  </button>
                </div>
              </div>
            )
          ))}
        </div>
      )}

      {/* Persistent Pre-Orders Section (Hidden for Staff; visible for Student/Faculty) */}
      {showPreOrdersSection && (
      <div style={{ marginTop: '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Receipt size={22} color="var(--color-primary)" />
            <span>My Confirmed Pre-Orders ({orders.length})</span>
          </h2>
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchOrders}
            disabled={ordersLoading}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <RefreshCw size={14} className={ordersLoading ? 'animate-spin' : ''} />
            <span>Refresh Orders</span>
          </button>
        </div>

        {ordersLoading && orders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
            Loading your pre-orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
            <Receipt size={36} style={{ color: 'var(--text-dim)', margin: '0 auto 0.75rem' }} />
            <h3>No Pre-Orders Yet</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.5rem' }}>
              Select any available canteen item above and pre-book your meal. Your orders will be saved securely to your account.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Digital Coupon Code</th>
                  <th>Food Item</th>
                  <th>Quantity</th>
                  <th>Total Amount</th>
                  <th>Pickup Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-accent-cyan)', fontSize: '0.95rem' }}>
                        {o.couponCode}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{o.foodItem?.name || 'Unknown Item'}</td>
                    <td>{o.quantity} {o.foodItem?.portionUnit || 'portion'}(s)</td>
                    <td style={{ fontWeight: 700 }}>₹{o.totalAmount}</td>
                    <td>{new Date(o.pickupDate).toISOString().split('T')[0]}</td>
                    <td>{getOrderStatusBadge(o.status)}</td>
                    <td>
                      {o.status === 'confirmed' ? (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', color: 'var(--color-accent-rose)' }}
                          onClick={() => handleCancelOrder(o._id)}
                          disabled={cancellingOrderId === o._id}
                        >
                          {cancellingOrderId === o._id ? 'Cancelling...' : 'Cancel Order'}
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Pre-Booking Modal */}
      {activeBookingModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Pre-Book {activeBookingModal.name}</h3>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveBookingModal(null)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              {bookingSuccessMsg ? (
                <div className="alert alert-success">
                  <CheckCircle2 size={18} />
                  <span>{bookingSuccessMsg}</span>
                </div>
              ) : (
                <>
                  <div className="alert alert-info">
                    <span>
                      <strong>Pre-Order Confirmation:</strong> Your order is stored in the canteen database to reserve kitchen portions and reduce food waste.
                    </span>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Portion Quantity</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setBookingQty((q) => Math.max(1, q - 1))}
                      >
                        -
                      </button>
                      <span style={{ fontSize: '1.2rem', fontWeight: 700, minWidth: '40px', textAlign: 'center' }}>
                        {bookingQty}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setBookingQty((q) => Math.min(10, q + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Pickup Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={bookingPickupDate}
                      onChange={(e) => setBookingPickupDate(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Special Dietary Notes (Optional)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Extra spicy, no onions, gluten free"
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                    />
                  </div>

                  <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)', marginTop: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Price per {activeBookingModal.portionUnit}:</span>
                      <span>₹{activeBookingModal.price}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem' }}>
                      <span>Total Amount:</span>
                      <span style={{ color: 'var(--color-primary)' }}>₹{activeBookingModal.price * bookingQty}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {!bookingSuccessMsg && (
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveBookingModal(null)}
                  disabled={submittingOrder}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConfirmBooking}
                  disabled={submittingOrder}
                >
                  {submittingOrder ? 'Submitting Order...' : 'Confirm Pre-Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDashboard;
