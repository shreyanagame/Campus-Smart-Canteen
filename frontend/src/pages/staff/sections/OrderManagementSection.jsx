import React from 'react';
import {
  Receipt,
  RefreshCw,
  Search,
  X,
  Eye,
  PlusCircle,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Clock
} from 'lucide-react';
import { getOrderPickupWindow } from '../../../utils/foodUtils';

const ORDER_STATUS_META = {
  pending: { label: 'Pending', badge: 'stf-badge--yellow' },
  confirmed: { label: 'Confirmed', badge: 'stf-badge--orange' },
  preparing: { label: 'Preparing', badge: 'stf-badge--orange' },
  ready: { label: 'Ready', badge: 'stf-badge--green' },
  completed: { label: 'Completed', badge: 'stf-badge--green' },
  cancelled: { label: 'Cancelled', badge: 'stf-badge--red' }
};

const PAYMENT_STATUS_META = {
  paid: { label: 'Paid', badge: 'stf-badge--green' },
  refunded: { label: 'Refunded', badge: 'stf-badge--red' },
  pending: { label: 'Pending', badge: 'stf-badge--yellow' }
};

const OrderManagementSection = ({
  staffOrders,
  filteredStaffOrders,
  orderStatusCounts,
  loadingOrders,
  ordersError,
  orderActionSuccess,
  orderStatusFilter,
  setOrderStatusFilter,
  orderTypeFilter,
  setOrderTypeFilter,
  orderDateFilter,
  setOrderDateFilter,
  orderSearchQuery,
  setOrderSearchQuery,
  updatingOrderId,
  loadStaffOrders,
  setViewOrderModalItem,
  openUpdateStatusModal,
  getNextAllowedOrderStatus,
  formatOrderDateTime,
  onOpenWalkinModal
}) => {
  const prebookCount = staffOrders.filter((o) => o.orderType !== 'walkin').length;
  const walkinCount = staffOrders.filter((o) => o.orderType === 'walkin').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary Strip */}
      <div className="stf-stats-grid">
        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--orange">
            <Receipt size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{orderStatusCounts.all}</div>
            <div className="stf-stat-label">Total Orders</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--yellow">
            <Clock size={20} />
          </div>
          <div>
            <div className="stf-stat-value">
              {(orderStatusCounts.pending || 0) +
                (orderStatusCounts.confirmed || 0) +
                (orderStatusCounts.preparing || 0) +
                (orderStatusCounts.ready || 0)}
            </div>
            <div className="stf-stat-label">Active Queue</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{orderStatusCounts.completed || 0}</div>
            <div className="stf-stat-label">Completed Orders</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--red">
            <AlertCircle size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{orderStatusCounts.cancelled || 0}</div>
            <div className="stf-stat-label">Cancelled Orders</div>
          </div>
        </div>
      </div>

      <div className="stf-card">
        <div className="stf-card-header">
          <div>
            <h2 className="stf-card-title">
              <Receipt size={20} />
              <span>Order Management &amp; History</span>
            </h2>
            <p className="stf-card-sub">
              Manage Student/Faculty pre-booked reservations and counter walk-in orders across every
              kitchen stage.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="stf-btn stf-btn-primary stf-btn-sm"
              onClick={onOpenWalkinModal}
            >
              <PlusCircle size={14} />
              <span>Record Walk-In Order</span>
            </button>
            <button
              id="refresh-staff-orders-btn"
              type="button"
              className="stf-btn stf-btn-secondary stf-btn-sm"
              onClick={loadStaffOrders}
              disabled={loadingOrders}
            >
              <RefreshCw size={14} className={loadingOrders ? 'stf-spin' : ''} />
              <span>{loadingOrders ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Order Type Separation: All vs Pre-Booked vs Walk-In */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '0.9rem'
          }}
        >
          <div className="stf-pill-group" role="group" aria-label="Order channel filter">
            <button
              type="button"
              className={`stf-pill ${orderTypeFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setOrderTypeFilter('all')}
            >
              All Channels ({staffOrders.length})
            </button>
            <button
              type="button"
              className={`stf-pill ${orderTypeFilter === 'prebook' ? 'is-active' : ''}`}
              onClick={() => setOrderTypeFilter('prebook')}
            >
              Pre-Booked / Reserved ({prebookCount})
            </button>
            <button
              type="button"
              className={`stf-pill ${orderTypeFilter === 'walkin' ? 'is-active' : ''}`}
              onClick={() => setOrderTypeFilter('walkin')}
            >
              Walk-In Counter ({walkinCount})
            </button>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="stf-pill-group" style={{ marginBottom: '1rem' }} role="group" aria-label="Order status filter">
          {[
            { key: 'all', label: `All (${orderStatusCounts.all})` },
            { key: 'pending', label: `Pending (${orderStatusCounts.pending || 0})` },
            { key: 'confirmed', label: `Confirmed (${orderStatusCounts.confirmed || 0})` },
            { key: 'preparing', label: `Preparing (${orderStatusCounts.preparing || 0})` },
            { key: 'ready', label: `Ready (${orderStatusCounts.ready || 0})` },
            { key: 'completed', label: `Completed (${orderStatusCounts.completed || 0})` },
            { key: 'cancelled', label: `Cancelled (${orderStatusCounts.cancelled || 0})` }
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              className={`stf-pill ${orderStatusFilter === f.key ? 'is-active' : ''}`}
              onClick={() => setOrderStatusFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Search & Date Filters */}
        <div className="stf-toolbar">
          <div className="stf-search-wrap">
            <Search size={16} className="stf-search-icon" />
            <input
              id="staff-order-search-input"
              type="text"
              className="stf-input stf-search-input"
              placeholder="Search by Order ID, Coupon, Student/Customer name, or Food Item..."
              value={orderSearchQuery}
              onChange={(e) => setOrderSearchQuery(e.target.value)}
            />
            {orderSearchQuery && (
              <button
                type="button"
                aria-label="Clear order search"
                className="stf-search-clear"
                onClick={() => setOrderSearchQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Calendar size={16} color="var(--stf-orange-dark)" />
            <input
              type="date"
              className="stf-input"
              style={{ width: 'auto' }}
              value={orderDateFilter}
              onChange={(e) => setOrderDateFilter(e.target.value)}
              aria-label="Filter orders by date"
            />
            {orderDateFilter && (
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setOrderDateFilter('')}
              >
                All Dates
              </button>
            )}
          </div>
        </div>

        {ordersError && (
          <div className="stf-alert stf-alert--error">
            <AlertCircle size={17} />
            <span>{ordersError}</span>
          </div>
        )}

        {orderActionSuccess && (
          <div className="stf-alert stf-alert--success">
            <CheckCircle2 size={17} />
            <span>{orderActionSuccess}</span>
          </div>
        )}

        {loadingOrders && staffOrders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--stf-text-muted)' }}>
            Loading orders from database...
          </div>
        ) : filteredStaffOrders.length === 0 ? (
          <div className="stf-empty">
            <div className="stf-empty-icon">
              <Receipt size={22} />
            </div>
            <h3>No Orders Found</h3>
            <p>
              {orderSearchQuery.trim()
                ? `No orders match "${orderSearchQuery.trim()}".`
                : 'No orders match the selected channel, status, or date filter.'}
            </p>
          </div>
        ) : (
          <div className="stf-table-wrap">
            <table className="stf-table">
              <thead>
                <tr>
                  <th>Order ID / Coupon</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Food Item</th>
                  <th>Qty</th>
                  <th>Total</th>
                  <th>Order Date &amp; Time</th>
                  <th>Payment</th>
                  <th>Order Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaffOrders.map((order) => {
                  const nextStatus = getNextAllowedOrderStatus(order.status);
                  const isWalkin = order.orderType === 'walkin';
                  const customerLabel = isWalkin
                    ? order.customerName || 'Walk-in Customer'
                    : order.user?.name || 'Unknown User';
                  const statusMeta = ORDER_STATUS_META[order.status] || {
                    label: order.status,
                    badge: 'stf-badge--neutral'
                  };
                  const paymentMeta =
                    PAYMENT_STATUS_META[order.paymentStatus || 'pending'] ||
                    PAYMENT_STATUS_META.pending;

                  return (
                    <tr key={order._id}>
                      <td>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', fontWeight: 700 }}>
                          {order._id}
                        </div>
                        {order.couponCode && (
                          <div style={{ fontFamily: 'monospace', fontSize: '0.76rem', color: 'var(--stf-orange-deep)', fontWeight: 700 }}>
                            {order.couponCode}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{customerLabel}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>
                          {isWalkin
                            ? 'Counter Walk-In'
                            : order.user?.role === 'faculty'
                            ? 'Faculty'
                            : 'Student'}
                        </div>
                      </td>
                      <td>
                        <span className={`stf-badge ${isWalkin ? 'stf-badge--neutral' : 'stf-badge--orange'}`}>
                          {isWalkin ? 'Walk-In' : 'Pre-Booked'}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{order.foodItem?.name || 'Unknown Item'}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>
                          {getOrderPickupWindow(order)}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {order.quantity} {order.foodItem?.portionUnit || 'portion'}(s)
                      </td>
                      <td style={{ fontWeight: 800, color: 'var(--stf-orange-dark)' }}>
                        ₹{order.totalAmount}
                      </td>
                      <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {formatOrderDateTime(order.createdAt)}
                      </td>
                      <td>
                        <span className={`stf-badge ${paymentMeta.badge}`}>
                          {paymentMeta.label}
                        </span>
                      </td>
                      <td>
                        <span className={`stf-badge ${statusMeta.badge}`}>{statusMeta.label}</span>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="stf-btn stf-btn-secondary stf-btn-sm"
                            onClick={() => setViewOrderModalItem(order)}
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            className="stf-btn stf-btn-primary stf-btn-sm"
                            disabled={!nextStatus || updatingOrderId === order._id}
                            title={
                              nextStatus
                                ? 'Update order or payment status'
                                : `Order is ${order.status} and finalized`
                            }
                            onClick={() => openUpdateStatusModal(order)}
                          >
                            <RefreshCw size={12} />
                            <span>
                              {updatingOrderId === order._id ? 'Updating...' : 'Update Status'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderManagementSection;
