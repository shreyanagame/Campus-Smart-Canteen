import React from 'react';
import {
  Utensils,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  PlusCircle,
  Search,
  Edit,
  Trash2,
  Save,
  Image as ImageIcon,
  X,
  Users
} from 'lucide-react';
import {
  resolveFoodImage,
  getFoodAvailabilityMeta,
  MEAL_PERIOD_OPTIONS,
  PORTION_UNIT_SUGGESTIONS
} from '../../../utils/foodUtils';

const AUDIENCE_LABELS = {
  all: 'All Users',
  student: 'Students Only',
  faculty: 'Faculty Only'
};

const getStockBadgeClass = (status) => {
  if (status === 'Sold Out') return 'stf-badge--red';
  if (status === 'Low Stock') return 'stf-badge--yellow';
  return 'stf-badge--green';
};

const FoodManagementSection = ({
  foodItems,
  filteredFoodItems,
  lowStockThreshold,
  menuMsg,
  menuError,
  creatingItem,
  deletingItemId,
  newItemName,
  setNewItemName,
  newItemServingPeriod,
  setNewItemServingPeriod,
  newItemPrice,
  setNewItemPrice,
  newItemUnit,
  setNewItemUnit,
  newItemPortions,
  setNewItemPortions,
  newItemAvailableFor,
  setNewItemAvailableFor,
  newItemIsAvailable,
  setNewItemIsAvailable,
  newItemDescription,
  setNewItemDescription,
  newItemImage,
  setNewItemImage,
  newItemImageUploading,
  handleImageFileSelect,
  handleCreateMenuItem,
  menuSearch,
  setMenuSearch,
  menuFilterPeriod,
  setMenuFilterPeriod,
  menuFilterAvailability,
  setMenuFilterAvailability,
  menuFilterAudience,
  setMenuFilterAudience,
  openEditItemModal,
  handleDeleteFoodItem
}) => {
  const totalCount = foodItems.length;
  const availableCount = foodItems.filter(
    (i) => getFoodAvailabilityMeta(i, lowStockThreshold).status === 'Available'
  ).length;
  const lowStockCount = foodItems.filter(
    (i) => getFoodAvailabilityMeta(i, lowStockThreshold).status === 'Low Stock'
  ).length;
  const soldOutCount = foodItems.filter(
    (i) => getFoodAvailabilityMeta(i, lowStockThreshold).status === 'Sold Out'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Quick Statistics Cards */}
      <div className="stf-stats-grid">
        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--orange">
            <Utensils size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{totalCount}</div>
            <div className="stf-stat-label">Total Food Items</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{availableCount}</div>
            <div className="stf-stat-label">Available Items</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--yellow">
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{lowStockCount}</div>
            <div className="stf-stat-label">Low-Stock Items</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--red">
            <XCircle size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{soldOutCount}</div>
            <div className="stf-stat-label">Sold-Out Items</div>
          </div>
        </div>
      </div>

      <div className="stf-split-menu">
        {/* Add New Food Item Card */}
        <div className="stf-card">
          <div className="stf-card-header" style={{ marginBottom: '0.95rem' }}>
            <div>
              <h2 className="stf-card-title">
                <PlusCircle size={20} />
                <span>Add New Food Item</span>
              </h2>
              <p className="stf-card-sub">
                Create menu dishes with portions, target users, and smart stock status.
              </p>
            </div>
          </div>

          {menuMsg && (
            <div className="stf-alert stf-alert--success">
              <CheckCircle2 size={17} />
              <span>{menuMsg}</span>
            </div>
          )}

          {menuError && (
            <div className="stf-alert stf-alert--error">
              <XCircle size={17} />
              <span>{menuError}</span>
            </div>
          )}

          <form onSubmit={handleCreateMenuItem}>
            <div className="stf-form-group">
              <label className="stf-label" htmlFor="new-food-name">
                Food Name *
              </label>
              <input
                id="new-food-name"
                type="text"
                className="stf-input"
                placeholder="e.g. Poha, Idli Sambar, Misal Pav, Veg Thali"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                required
              />
            </div>

            <div className="stf-grid-2">
              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-period">
                  Meal Period *
                </label>
                <select
                  id="new-food-period"
                  className="stf-select"
                  value={newItemServingPeriod}
                  onChange={(e) => setNewItemServingPeriod(e.target.value)}
                  required
                >
                  {MEAL_PERIOD_OPTIONS.map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </div>

              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-price">
                  Price per Plate (₹) *
                </label>
                <input
                  id="new-food-price"
                  type="number"
                  min="0"
                  step="0.5"
                  className="stf-input"
                  placeholder="e.g. 40"
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="stf-grid-2">
              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-unit">
                  Portion Unit *
                </label>
                <input
                  id="new-food-unit"
                  type="text"
                  list="portion-unit-suggestions"
                  className="stf-input"
                  placeholder="Plate, Bowl, Piece"
                  value={newItemUnit}
                  onChange={(e) => setNewItemUnit(e.target.value)}
                  required
                />
                <datalist id="portion-unit-suggestions">
                  {PORTION_UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>

              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-portions">
                  Available Portions *
                </label>
                <input
                  id="new-food-portions"
                  type="number"
                  min="0"
                  step="1"
                  className="stf-input"
                  placeholder="e.g. 30"
                  value={newItemPortions}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewItemPortions(val);
                    if (val !== '' && Number(val) === 0) {
                      setNewItemIsAvailable(false);
                    } else if (val !== '' && Number(val) > 0) {
                      setNewItemIsAvailable(true);
                    }
                  }}
                  required
                />
              </div>
            </div>

            <div className="stf-grid-2">
              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-audience">
                  Available For *
                </label>
                <select
                  id="new-food-audience"
                  className="stf-select"
                  value={newItemAvailableFor}
                  onChange={(e) => setNewItemAvailableFor(e.target.value)}
                >
                  <option value="all">All Users (Student &amp; Faculty)</option>
                  <option value="student">Students Only</option>
                  <option value="faculty">Faculty Only</option>
                </select>
              </div>

              <div className="stf-form-group">
                <label className="stf-label" htmlFor="new-food-availability">
                  Availability Status
                </label>
                <select
                  id="new-food-availability"
                  className="stf-select"
                  value={newItemIsAvailable ? 'true' : 'false'}
                  onChange={(e) => setNewItemIsAvailable(e.target.value === 'true')}
                >
                  <option value="true">Available for Ordering</option>
                  <option value="false">Sold Out / Hidden</option>
                </select>
              </div>
            </div>

            {newItemPortions !== '' &&
              !Number.isNaN(Number(newItemPortions)) &&
              Number(newItemPortions) >= 0 && (() => {
                const previewMeta = getFoodAvailabilityMeta(
                  {
                    availablePortions: parseInt(newItemPortions, 10),
                    isAvailable: newItemIsAvailable && parseInt(newItemPortions, 10) > 0
                  },
                  lowStockThreshold
                );
                return (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.6rem 0.85rem',
                      borderRadius: '12px',
                      background: 'var(--stf-surface-cream)',
                      border: '1px solid #efe3d4',
                      marginBottom: '1rem',
                      fontSize: '0.82rem'
                    }}
                  >
                    <span style={{ color: 'var(--stf-text-muted)', fontWeight: 600 }}>
                      Computed Stock Status:
                    </span>
                    <span className={`stf-badge ${getStockBadgeClass(previewMeta.status)}`}>
                      {previewMeta.status}
                    </span>
                  </div>
                );
              })()}

            <div className="stf-form-group">
              <label className="stf-label" htmlFor="new-food-desc">
                Description (Optional)
              </label>
              <input
                id="new-food-desc"
                type="text"
                className="stf-input"
                placeholder="e.g. Steamed flattened rice with spices & peanuts"
                value={newItemDescription}
                onChange={(e) => setNewItemDescription(e.target.value)}
              />
            </div>

            <div className="stf-form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="stf-label" htmlFor="new-food-image-url">
                Food Image (Optional)
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                <input
                  id="new-food-image-file"
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleImageFileSelect(e, false)}
                />
                <label
                  htmlFor="new-food-image-file"
                  className="stf-btn stf-btn-secondary stf-btn-sm"
                  style={{ cursor: 'pointer' }}
                >
                  <ImageIcon size={14} />
                  <span>{newItemImageUploading ? 'Processing...' : 'Upload Image'}</span>
                </label>
                {newItemImage && (
                  <button
                    type="button"
                    className="stf-btn stf-btn-danger stf-btn-sm"
                    onClick={() => setNewItemImage('')}
                  >
                    <X size={14} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <input
                id="new-food-image-url"
                type="text"
                className="stf-input"
                placeholder="Or paste image URL (https://...)"
                value={newItemImage.startsWith('data:') ? '' : newItemImage}
                onChange={(e) => setNewItemImage(e.target.value)}
              />
              {newItemImage && (
                <div
                  style={{
                    marginTop: '0.6rem',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    border: '1px solid #efe3d4',
                    height: '130px',
                    width: '100%'
                  }}
                >
                  <img
                    src={newItemImage}
                    alt="Food preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              className="stf-btn stf-btn-primary"
              style={{ width: '100%' }}
              disabled={creatingItem || newItemImageUploading}
            >
              <Save size={16} />
              <span>{creatingItem ? 'Saving Food Item...' : 'Save Food Item'}</span>
            </button>
          </form>
        </div>

        {/* Food Item Catalog */}
        <div className="stf-card">
          <div className="stf-card-header">
            <div>
              <h2 className="stf-card-title">
                <Utensils size={19} />
                <span>Food Item Catalog ({filteredFoodItems.length})</span>
              </h2>
              <p className="stf-card-sub">
                Stock thresholds: 0 = Sold Out, 1–{lowStockThreshold} = Low Stock, &gt;
                {lowStockThreshold} = Available.
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="stf-toolbar">
            <div className="stf-search-wrap">
              <Search size={16} className="stf-search-icon" />
              <input
                type="text"
                className="stf-input stf-search-input"
                placeholder="Search food name..."
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
              />
              {menuSearch && (
                <button
                  type="button"
                  className="stf-search-clear"
                  onClick={() => setMenuSearch('')}
                  aria-label="Clear food search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              className="stf-select"
              style={{ width: 'auto', minWidth: '140px' }}
              value={menuFilterPeriod}
              onChange={(e) => setMenuFilterPeriod(e.target.value)}
            >
              <option value="All">All Meal Periods</option>
              {MEAL_PERIOD_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              className="stf-select"
              style={{ width: 'auto', minWidth: '130px' }}
              value={menuFilterAvailability}
              onChange={(e) => setMenuFilterAvailability(e.target.value)}
            >
              <option value="All">All Stock</option>
              <option value="Available">Available</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Sold Out">Sold Out</option>
            </select>

            <select
              className="stf-select"
              style={{ width: 'auto', minWidth: '140px' }}
              value={menuFilterAudience}
              onChange={(e) => setMenuFilterAudience(e.target.value)}
            >
              <option value="All">All Audiences</option>
              <option value="all">All Users</option>
              <option value="student">Students Only</option>
              <option value="faculty">Faculty Only</option>
            </select>
          </div>

          <div className="stf-table-wrap">
            <table className="stf-table">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Food Item</th>
                  <th>Meal Period</th>
                  <th>Audience</th>
                  <th>Price</th>
                  <th style={{ textAlign: 'center' }}>Portions</th>
                  <th>Stock Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFoodItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--stf-text-muted)' }}>
                      No food items match your search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredFoodItems.map((item) => {
                    const imgSrc = resolveFoodImage(item);
                    const availMeta = getFoodAvailabilityMeta(item, lowStockThreshold);
                    const mealPeriod = item.servingPeriod || item.category || 'Lunch';
                    const audience = item.availableFor || 'all';

                    return (
                      <tr key={item._id}>
                        <td>
                          <div className="stf-thumb">
                            {imgSrc ? (
                              <img src={imgSrc} alt={item.name} />
                            ) : (
                              <Utensils size={16} />
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{item.name}</div>
                          {item.description && (
                            <div
                              style={{
                                fontSize: '0.76rem',
                                color: 'var(--stf-text-muted)',
                                maxWidth: '220px',
                                marginTop: '0.15rem'
                              }}
                            >
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="stf-badge stf-badge--orange">{mealPeriod}</span>
                        </td>
                        <td>
                          <span className="stf-badge stf-badge--neutral">
                            <Users size={11} />
                            <span>{AUDIENCE_LABELS[audience] || 'All Users'}</span>
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 800, color: 'var(--stf-orange-dark)' }}>
                            ₹{item.price}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-dim)', textTransform: 'capitalize' }}>
                            per {item.portionUnit || 'plate'}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 800 }}>
                          {typeof item.availablePortions === 'number' ? item.availablePortions : '—'}
                        </td>
                        <td>
                          <span className={`stf-badge ${getStockBadgeClass(availMeta.status)}`}>
                            {availMeta.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '0.45rem' }}>
                            <button
                              type="button"
                              className="stf-btn stf-btn-secondary stf-btn-sm"
                              onClick={() => openEditItemModal(item)}
                              title="Edit Food Item"
                            >
                              <Edit size={13} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="stf-btn stf-btn-danger stf-btn-sm"
                              onClick={() => handleDeleteFoodItem(item)}
                              disabled={deletingItemId === item._id}
                              title="Delete Food Item"
                            >
                              <Trash2 size={13} />
                              <span>{deletingItemId === item._id ? 'Deleting...' : 'Delete'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FoodManagementSection;
