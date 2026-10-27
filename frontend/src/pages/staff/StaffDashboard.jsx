import React, { useState, useEffect } from 'react';
import {
  dailyRecordService,
  foodItemService,
  forecastService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  ClipboardList,
  UploadCloud,
  TrendingUp,
  PlusCircle,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Utensils,
  DollarSign,
  AlertTriangle,
  Lightbulb,
  Edit,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Search,
  X,
  Save,
  Check,
  Eye,
  EyeOff,
  Clock,
  Sparkles
} from 'lucide-react';

const StaffDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('entry'); // 'entry' | 'summary' | 'recommendations' | 'import' | 'menu'

  // Food Items State
  const [foodItems, setFoodItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Food Waste Record Entry Form State
  const [recordDate, setRecordDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedFoodItem, setSelectedFoodItem] = useState('');
  const [quantityPrepared, setQuantityPrepared] = useState('');
  const [leftoverQuantity, setLeftoverQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submittingRecord, setSubmittingRecord] = useState(false);

  // Daily & Weekly Summary State
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [historyView, setHistoryView] = useState('daily'); // 'daily' | 'weekly'
  const [weeklyRecords, setWeeklyRecords] = useState([]);
  const [weeklyLoading, setWeeklyLoading] = useState(false);

  // Recommendations State
  const [recommendations, setRecommendations] = useState([]);
  const [recDate, setRecDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [recLoading, setRecLoading] = useState(false);

  // CSV Import State
  const [csvFile, setCsvFile] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);

  // New Food Item Form State
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Lunch');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('plate');
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemIsAvailable, setNewItemIsAvailable] = useState(true);
  const [menuMsg, setMenuMsg] = useState('');
  const [creatingItem, setCreatingItem] = useState(false);

  // Menu Search & Filter
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilterCat, setMenuFilterCat] = useState('All');

  // Edit Food Item Modal State
  const [editFoodModalItem, setEditFoodModalItem] = useState(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemCategory, setEditItemCategory] = useState('Lunch');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemUnit, setEditItemUnit] = useState('plate');
  const [editItemDescription, setEditItemDescription] = useState('');
  const [editItemIsAvailable, setEditItemIsAvailable] = useState(true);
  const [editItemError, setEditItemError] = useState('');
  const [savingEditItem, setSavingEditItem] = useState(false);

  // Edit Food Waste Record Modal State
  const [editRecordModalItem, setEditRecordModalItem] = useState(null);
  const [editRecordPrep, setEditRecordPrep] = useState('');
  const [editRecordLeftover, setEditRecordLeftover] = useState('');
  const [editRecordNotes, setEditRecordNotes] = useState('');
  const [editRecordError, setEditRecordError] = useState('');
  const [savingEditRecord, setSavingEditRecord] = useState(false);

  // Categories list
  const categoryOptions = ['Breakfast', 'Lunch', 'Snacks', 'Beverages', 'Dessert', 'Other'];

  // Fetch food items
  const loadFoodItems = async () => {
    try {
      setLoadingItems(true);
      const res = await foodItemService.getAll();
      if (res.success && res.data) {
        setFoodItems(res.data);
        if (res.data.length > 0 && !selectedFoodItem) {
          setSelectedFoodItem(res.data[0]._id);
        }
      }
    } catch (err) {
      console.error('Failed to load menu items:', err);
    } finally {
      setLoadingItems(false);
    }
  };

  // Fetch daily summary
  const loadDailySummary = async (date) => {
    try {
      setSummaryLoading(true);
      const res = await dailyRecordService.getSummary(date);
      if (res.success) {
        setSummaryData(res);
      }
    } catch (err) {
      console.error('Failed to load daily summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  };

  // Fetch recommendations
  const loadRecommendations = async (date) => {
    try {
      setRecLoading(true);
      const res = await forecastService.getRecommendations(date);
      if (res.success && res.recommendations) {
        setRecommendations(res.recommendations);
      }
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      setRecLoading(false);
    }
  };

  useEffect(() => {
    loadFoodItems();
    loadDailySummary(recordDate);
    loadRecommendations(recDate);
  }, []);

  // Fetch weekly records history (past 7 days)
  const loadWeeklyRecords = async () => {
    try {
      setWeeklyLoading(true);
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 7);
      const res = await dailyRecordService.getAll({
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0]
      });
      if (res.success && res.data) {
        setWeeklyRecords(res.data);
      }
    } catch (err) {
      console.error('Failed to load weekly history:', err);
    } finally {
      setWeeklyLoading(false);
    }
  };

  // Rule-based waste suggestion helper (20% threshold)
  const getWasteRuleSuggestion = (wastePct, prep) => {
    if (prep === 0) return 'Great! No leftover food recorded.';
    const waste = parseFloat(wastePct) || 0;
    if (waste >= 20) {
      return 'High food waste. Consider preparing fewer portions next time.';
    } else if (waste > 0) {
      return 'Some food is left over. Review the quantity prepared.';
    } else {
      return 'Great! No leftover food recorded.';
    }
  };

  // Live calculations for simplified food waste optimization
  const prepNum = quantityPrepared === '' ? NaN : parseInt(quantityPrepared, 10);
  const leftoverNum = leftoverQuantity === '' ? NaN : parseInt(leftoverQuantity, 10);
  const hasValidInputs = !isNaN(prepNum) && prepNum >= 0 && !isNaN(leftoverNum) && leftoverNum >= 0;
  const isLeftoverExceeding = hasValidInputs && leftoverNum > prepNum;
  const calculatedSold = hasValidInputs && !isLeftoverExceeding ? prepNum - leftoverNum : 0;
  const calculatedWastePct = hasValidInputs && prepNum > 0 && !isLeftoverExceeding
    ? ((leftoverNum / prepNum) * 100).toFixed(1)
    : '0.0';
  const liveSuggestion = hasValidInputs && !isLeftoverExceeding
    ? getWasteRuleSuggestion(calculatedWastePct, prepNum)
    : '';

  // Handle Daily Record Submission
  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedFoodItem) {
      setFormError('Please select a food item.');
      return;
    }

    if (isNaN(prepNum) || prepNum < 0) {
      setFormError('Prepared quantity must be a non-negative integer.');
      return;
    }

    if (isNaN(leftoverNum) || leftoverNum < 0) {
      setFormError('Leftover quantity must be a non-negative integer.');
      return;
    }

    if (leftoverNum > prepNum) {
      setFormError(`Leftover quantity (${leftoverNum}) cannot exceed prepared quantity (${prepNum}).`);
      return;
    }

    try {
      setSubmittingRecord(true);
      const payload = {
        date: recordDate,
        foodItem: selectedFoodItem,
        quantityPrepared: prepNum,
        leftoverQuantity: leftoverNum,
        notes
      };

      const res = await dailyRecordService.create(payload);
      if (res.success) {
        setFormSuccess(`Food waste record saved successfully! Waste: ${calculatedWastePct}% — "${liveSuggestion}"`);
        setQuantityPrepared('');
        setLeftoverQuantity('');
        setNotes('');
        loadDailySummary(recordDate);
        if (historyView === 'weekly') {
          loadWeeklyRecords();
        }
      }
    } catch (err) {
      setFormError(err.message || 'Failed to create record. Duplicate entry or constraint violation.');
    } finally {
      setSubmittingRecord(false);
    }
  };

  // Handle CSV Import
  const handleCsvUpload = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setImportError('Please choose a .csv file to upload.');
      return;
    }

    try {
      setImporting(true);
      setImportError('');
      setImportResult(null);

      const res = await dailyRecordService.importCSV(csvFile);
      setImportResult(res);
      setCsvFile(null);
      loadDailySummary(recordDate);
    } catch (err) {
      setImportError(err.message || 'CSV import failed.');
      if (err.data) setImportResult(err.data);
    } finally {
      setImporting(false);
    }
  };

  // Handle New Menu Item Creation
  const handleCreateMenuItem = async (e) => {
    e.preventDefault();
    setMenuMsg('');

    if (!newItemName || !newItemPrice) {
      setMenuMsg('Item name and price are required.');
      return;
    }

    try {
      setCreatingItem(true);
      const res = await foodItemService.create({
        name: newItemName,
        category: newItemCategory,
        price: parseFloat(newItemPrice),
        portionUnit: newItemUnit || 'plate',
        description: newItemDescription,
        isAvailable: newItemIsAvailable
      });
      if (res.success) {
        setMenuMsg(`"${res.data.name}" added to canteen menu successfully!`);
        setNewItemName('');
        setNewItemPrice('');
        setNewItemDescription('');
        setNewItemUnit('plate');
        setNewItemIsAvailable(true);
        loadFoodItems();
      }
    } catch (err) {
      setMenuMsg(err.message || 'Failed to add food item.');
    } finally {
      setCreatingItem(false);
    }
  };

  // Open Edit Food Item Modal
  const openEditItemModal = (item) => {
    setEditFoodModalItem(item);
    setEditItemName(item.name);
    setEditItemCategory(item.category);
    setEditItemPrice(item.price.toString());
    setEditItemUnit(item.portionUnit || 'plate');
    setEditItemDescription(item.description || '');
    setEditItemIsAvailable(item.isAvailable);
    setEditItemError('');
  };

  // Save Food Item Edits
  const handleSaveEditItem = async (e) => {
    e.preventDefault();
    setEditItemError('');

    if (!editItemName || !editItemPrice) {
      setEditItemError('Item name and price are required.');
      return;
    }

    try {
      setSavingEditItem(true);
      const res = await foodItemService.update(editFoodModalItem._id, {
        name: editItemName,
        category: editItemCategory,
        price: parseFloat(editItemPrice),
        portionUnit: editItemUnit,
        description: editItemDescription,
        isAvailable: editItemIsAvailable
      });

      if (res.success) {
        setMenuMsg(`Food item "${res.data.name}" updated successfully!`);
        setEditFoodModalItem(null);
        loadFoodItems();
      }
    } catch (err) {
      setEditItemError(err.message || 'Failed to update food item.');
    } finally {
      setSavingEditItem(false);
    }
  };

  // Toggle Food Item Availability
  const handleToggleAvailability = async (item) => {
    try {
      const updatedStatus = !item.isAvailable;
      const res = await foodItemService.update(item._id, {
        isAvailable: updatedStatus
      });
      if (res.success) {
        setMenuMsg(`"${item.name}" availability updated: ${updatedStatus ? 'Available' : 'Unavailable'}.`);
        loadFoodItems();
      }
    } catch (err) {
      alert(err.message || 'Failed to update availability.');
    }
  };

  // Delete Food Item
  const handleDeleteFoodItem = async (item) => {
    if (!window.confirm(`Are you sure you want to remove "${item.name}" from the canteen menu?`)) {
      return;
    }
    try {
      const res = await foodItemService.delete(item._id);
      setMenuMsg(res.message || `"${item.name}" deleted successfully.`);
      loadFoodItems();
    } catch (err) {
      alert(err.message || 'Failed to delete food item.');
    }
  };

  // Open Edit Food Waste Record Modal
  const openEditRecordModal = (record) => {
    setEditRecordModalItem(record);
    setEditRecordPrep(record.quantityPrepared !== undefined ? record.quantityPrepared.toString() : '0');
    setEditRecordLeftover(record.leftoverQuantity !== undefined ? record.leftoverQuantity.toString() : '0');
    setEditRecordNotes(record.notes || '');
    setEditRecordError('');
  };

  // Save Food Waste Record Edits
  const handleSaveEditRecord = async (e) => {
    e.preventDefault();
    setEditRecordError('');

    const prep = parseInt(editRecordPrep, 10);
    const leftovers = parseInt(editRecordLeftover, 10);

    if (isNaN(prep) || prep < 0) {
      setEditRecordError('Prepared quantity must be a non-negative number.');
      return;
    }

    if (isNaN(leftovers) || leftovers < 0) {
      setEditRecordError('Leftover quantity must be a non-negative number.');
      return;
    }

    if (leftovers > prep) {
      setEditRecordError(`Leftover quantity (${leftovers}) cannot exceed prepared quantity (${prep}).`);
      return;
    }

    try {
      setSavingEditRecord(true);
      const res = await dailyRecordService.update(editRecordModalItem._id, {
        quantityPrepared: prep,
        leftoverQuantity: leftovers,
        notes: editRecordNotes
      });

      if (res.success) {
        setEditRecordModalItem(null);
        loadDailySummary(recordDate);
        if (historyView === 'weekly') {
          loadWeeklyRecords();
        }
      }
    } catch (err) {
      setEditRecordError(err.message || 'Failed to update daily record.');
    } finally {
      setSavingEditRecord(false);
    }
  };

  // Delete Daily Record
  const handleDeleteRecord = async (record) => {
    if (!window.confirm(`Are you sure you want to delete the daily record for "${record.foodItem?.name}" on ${recordDate}?`)) {
      return;
    }
    try {
      await dailyRecordService.delete(record._id);
      loadDailySummary(recordDate);
    } catch (err) {
      alert(err.message || 'Failed to delete daily record (Admin privileges required).');
    }
  };

  // Filtered Menu Items
  const filteredFoodItems = foodItems.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(menuSearch.toLowerCase()));
    const matchesCat = menuFilterCat === 'All' || item.category === menuFilterCat;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
          <span className="badge badge-staff">Canteen Staff Operations</span>
          <span className="badge badge-student">Signed in: {user?.name}</span>
          {user?.role === 'admin' && (
            <span className="badge badge-admin">Admin Privileges Active</span>
          )}
        </div>
        <h1 style={{ fontSize: '2rem' }}>Kitchen & Daily Operations Dashboard</h1>
        <p style={{ color: 'var(--text-muted)' }}>
          Log daily food preparation and end-of-day leftovers, track waste percentages with rule-based suggestions, review historical records, and manage canteen menu items.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === 'entry' ? 'active' : ''}`}
          onClick={() => setActiveTab('entry')}
        >
          <ClipboardList size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Food Waste Entry
        </button>
        <button
          className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`}
          onClick={() => setActiveTab('summary')}
        >
          <Calendar size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Waste Summary & History
        </button>
        <button
          className={`tab-btn ${activeTab === 'menu' ? 'active' : ''}`}
          onClick={() => setActiveTab('menu')}
        >
          <Utensils size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Manage Menu Items ({foodItems.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'recommendations' ? 'active' : ''}`}
          onClick={() => setActiveTab('recommendations')}
        >
          <TrendingUp size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Preparation Recommendations
        </button>
        <button
          className={`tab-btn ${activeTab === 'import' ? 'active' : ''}`}
          onClick={() => setActiveTab('import')}
        >
          <UploadCloud size={16} style={{ display: 'inline', marginRight: '6px' }} />
          CSV Data Import
        </button>
      </div>

      {/* TAB 1: Food Waste Entry */}
      {activeTab === 'entry' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 600px) 1fr', gap: '2rem' }}>
          <div className="card">
            <h2 style={{ fontSize: '1.3rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={20} color="var(--color-primary)" />
              <span>Log Daily Food Preparation & Waste</span>
            </h2>

            {formError && (
              <div className="alert alert-error">
                <AlertCircle size={18} />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="alert alert-success">
                <CheckCircle2 size={18} />
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleRecordSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Service Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={recordDate}
                    onChange={(e) => {
                      setRecordDate(e.target.value);
                      loadDailySummary(e.target.value);
                    }}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Food Item</label>
                  <select
                    className="form-select"
                    value={selectedFoodItem}
                    onChange={(e) => setSelectedFoodItem(e.target.value)}
                    required
                  >
                    {foodItems.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name} ({item.category}) {!item.isAvailable ? '- [Inactive]' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Quantity Prepared *</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    placeholder="e.g. 100"
                    value={quantityPrepared}
                    onChange={(e) => setQuantityPrepared(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    Total portions cooked/prepped today
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label">Leftover Quantity (at end of day) *</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    placeholder="e.g. 15"
                    value={leftoverQuantity}
                    onChange={(e) => setLeftoverQuantity(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    Portions left unconsumed
                  </span>
                </div>
              </div>

              {/* Real-time Food Waste Calculations & Rule-Based Suggestion */}
              {hasValidInputs && (
                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1.25rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '0.4rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Food Sold / Consumed:</span>
                    <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      {calculatedSold} portion(s) (Prepared − Leftover)
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '0.4rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Waste Percentage:</span>
                    <span style={{ fontWeight: 800, color: parseFloat(calculatedWastePct) >= 20 ? 'var(--color-accent-rose)' : parseFloat(calculatedWastePct) > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)' }}>
                      {calculatedWastePct}%
                    </span>
                  </div>

                  {isLeftoverExceeding ? (
                    <div className="alert alert-error" style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem' }}>
                      <AlertCircle size={16} />
                      <span>Leftover quantity cannot exceed prepared quantity ({prepNum}).</span>
                    </div>
                  ) : (
                    <div
                      style={{
                        marginTop: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        background: parseFloat(calculatedWastePct) >= 20 ? 'rgba(239, 68, 68, 0.12)' : parseFloat(calculatedWastePct) > 0 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                        border: `1px solid ${parseFloat(calculatedWastePct) >= 20 ? 'rgba(239, 68, 68, 0.3)' : parseFloat(calculatedWastePct) > 0 ? 'rgba(245, 158, 11, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                        color: parseFloat(calculatedWastePct) >= 20 ? 'var(--color-accent-rose)' : parseFloat(calculatedWastePct) > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)'
                      }}
                    >
                      {parseFloat(calculatedWastePct) >= 20 ? (
                        <AlertTriangle size={18} />
                      ) : parseFloat(calculatedWastePct) > 0 ? (
                        <Lightbulb size={18} />
                      ) : (
                        <CheckCircle2 size={18} />
                      )}
                      <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                        {liveSuggestion}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Notes / Remarks (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Rainy morning, special sports day"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '0.5rem' }}
                disabled={submittingRecord}
              >
                {submittingRecord ? 'Saving Record...' : 'Submit Food Waste Record'}
              </button>
            </form>
          </div>

          {/* Guidelines & Live Daily Overview */}
          <div>
            <div className="card" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Lightbulb size={18} color="var(--color-primary)" />
                <span>Food Waste Optimization Guidelines</span>
              </h3>
              <ul style={{ paddingLeft: '1.25rem', color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: '1.8' }}>
                <li><strong>Quantity Prepared:</strong> Total portions cooked and made ready for dining.</li>
                <li><strong>Leftover Quantity:</strong> Portions unconsumed at the end of the day.</li>
                <li><strong>Food Sold / Consumed:</strong> Automatically calculated as <em>Prepared − Leftover</em>.</li>
                <li><strong>Waste Percentage:</strong> Calculated as <em>(Leftover ÷ Prepared) × 100</em>.</li>
                <li><strong>Rule-Based Recommendations:</strong>
                  <ul style={{ marginTop: '0.25rem', paddingLeft: '1rem' }}>
                    <li><strong>≥ 20% waste:</strong> High food waste. Consider preparing fewer portions next time.</li>
                    <li><strong>&gt; 0% and &lt; 20% waste:</strong> Some food is left over. Review the quantity prepared.</li>
                    <li><strong>0% waste:</strong> Great! No leftover food recorded.</li>
                  </ul>
                </li>
              </ul>
            </div>

            {summaryData?.summary && (
              <div className="card">
                <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Calendar size={18} color="var(--color-primary)" />
                  <span>Canteen Daily Totals: {recordDate}</span>
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Prepared</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{summaryData.summary.totalPrepared}</div>
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)' }}>Sold / Consumed</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                      {summaryData.summary.totalSold}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-accent-amber)' }}>Leftovers</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--color-accent-amber)' }}>
                      {summaryData.summary.totalLeftovers}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-accent-rose)' }}>Waste %</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: summaryData.summary.wastePercentage >= 20 ? 'var(--color-accent-rose)' : 'var(--color-accent-emerald)' }}>
                      {summaryData.summary.wastePercentage !== undefined ? `${summaryData.summary.wastePercentage}%` : `${summaryData.summary.leftoverPercentage}%`}
                    </div>
                  </div>
                </div>

                {summaryData.summary.suggestion && (
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    <strong>Daily Guidance:</strong> {summaryData.summary.suggestion}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Food Waste Summary & Records History */}
      {activeTab === 'summary' && (
        <div>
          <div className="card" style={{ marginBottom: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Calendar size={20} color="var(--color-primary)" />
              <span style={{ fontWeight: 600 }}>Filter History:</span>
              <div style={{ display: 'inline-flex', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${historyView === 'daily' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ borderRadius: 0 }}
                  onClick={() => setHistoryView('daily')}
                >
                  Selected Date View
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${historyView === 'weekly' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ borderRadius: 0 }}
                  onClick={() => {
                    setHistoryView('weekly');
                    if (weeklyRecords.length === 0) loadWeeklyRecords();
                  }}
                >
                  Past 7 Days (Weekly History)
                </button>
              </div>
            </div>

            {historyView === 'daily' ? (
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="date"
                  className="form-input"
                  style={{ width: 'auto' }}
                  value={recordDate}
                  onChange={(e) => {
                    setRecordDate(e.target.value);
                    loadDailySummary(e.target.value);
                  }}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadDailySummary(recordDate)}
                >
                  Refresh
                </button>
              </div>
            ) : (
              <button
                className="btn btn-secondary btn-sm"
                onClick={loadWeeklyRecords}
              >
                Refresh Weekly
              </button>
            )}
          </div>

          {(historyView === 'daily' ? summaryLoading : weeklyLoading) ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
              Loading food waste records...
            </div>
          ) : (historyView === 'daily' ? !summaryData?.records || summaryData.records.length === 0 : weeklyRecords.length === 0) ? (
            <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
              <AlertCircle size={36} color="var(--text-dim)" style={{ margin: '0 auto 1rem' }} />
              <h3>No Records Found for {historyView === 'daily' ? recordDate : 'the past 7 days'}</h3>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                Use the "Food Waste Entry" tab to log prepared and leftover quantities.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    {historyView === 'weekly' && <th>Date</th>}
                    <th>Food Item</th>
                    <th>Category</th>
                    <th>Prepared</th>
                    <th>Leftover</th>
                    <th>Sold / Consumed</th>
                    <th>Waste %</th>
                    <th>Optimization Suggestion</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(historyView === 'daily' ? summaryData.records : weeklyRecords).map((r) => {
                    const prep = r.quantityPrepared || 0;
                    const leftover = r.leftoverQuantity !== undefined ? r.leftoverQuantity : (prep - (r.quantitySold || 0));
                    const sold = r.quantitySold !== undefined ? r.quantitySold : (prep - leftover);
                    const wastePct = r.wastePercentage !== undefined
                      ? r.wastePercentage
                      : (prep > 0 ? parseFloat(((leftover / prep) * 100).toFixed(1)) : 0);
                    const suggestion = r.suggestion || getWasteRuleSuggestion(wastePct, prep);

                    return (
                      <tr key={r._id}>
                        {historyView === 'weekly' && (
                          <td style={{ fontSize: '0.85rem' }}>
                            {new Date(r.date).toISOString().split('T')[0]}
                          </td>
                        )}
                        <td style={{ fontWeight: 600 }}>{r.foodItem?.name || 'Unknown'}</td>
                        <td>
                          <span className="badge badge-faculty">{r.foodItem?.category}</span>
                        </td>
                        <td>{prep}</td>
                        <td style={{ color: 'var(--color-accent-amber)', fontWeight: 600 }}>{leftover}</td>
                        <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{sold}</td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              background: wastePct >= 20 ? 'rgba(239, 68, 68, 0.15)' : wastePct > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                              color: wastePct >= 20 ? 'var(--color-accent-rose)' : wastePct > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)',
                              fontWeight: 700
                            }}
                          >
                            {wastePct}%
                          </span>
                        </td>
                        <td style={{ fontSize: '0.85rem', color: 'var(--text-main)', maxWidth: '260px' }}>
                          {suggestion}
                        </td>
                        <td style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '150px' }}>
                          {r.notes || '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditRecordModal(r)}
                              title="Edit Record"
                              style={{ padding: '0.3rem 0.5rem' }}
                            >
                              <Edit size={14} />
                              <span>Edit</span>
                            </button>
                            {user?.role === 'admin' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleDeleteRecord(r)}
                                title="Delete Record"
                                style={{ padding: '0.3rem 0.5rem', color: 'var(--color-accent-rose)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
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
      )}

      {/* TAB 3: Preparation Recommendations */}
      {activeTab === 'recommendations' && (
        <div>
          <div className="card" style={{ marginBottom: '2rem', display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Calendar size={20} color="var(--color-primary)" />
            <span style={{ fontWeight: 600 }}>Target Recommendation Date:</span>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={recDate}
              onChange={(e) => {
                setRecDate(e.target.value);
                loadRecommendations(e.target.value);
              }}
            />
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => loadRecommendations(recDate)}
            >
              Refresh Recommendations
            </button>
          </div>

          {recLoading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
              Calculating preparation recommendations from machine learning forecasts...
            </div>
          ) : recommendations.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
              <TrendingUp size={36} color="var(--text-dim)" style={{ margin: '0 auto 1rem' }} />
              <h3>No Forecasts Generated for {recDate}</h3>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                Ask your Administrator to trigger the next-month demand forecast from the Admin Analytics tab, or select a date within the active forecast horizon.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.5rem' }}>
              {recommendations.map((rec) => (
                <div key={rec.foodItemId} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontSize: '1.2rem' }}>{rec.foodItemName}</h3>
                    <span className="badge badge-faculty">{rec.category}</span>
                  </div>

                  <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Predicted Demand:</span>
                      <span style={{ fontWeight: 700 }}>{rec.predictedDemand} {rec.portionUnit}s</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem' }}>
                      <span style={{ color: 'var(--text-main)', fontWeight: 600, fontSize: '0.95rem' }}>Suggested Preparation:</span>
                      <span style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--color-primary)' }}>
                        {rec.recommendedPreparation} {rec.portionUnit}s
                      </span>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.6' }}>
                    <strong>Basis:</strong> {rec.recommendationReason}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CSV Data Import */}
      {activeTab === 'import' && (
        <div style={{ maxWidth: '750px' }}>
          <div className="card">
            <h2 style={{ fontSize: '1.3rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <UploadCloud size={22} color="var(--color-primary)" />
              <span>Bulk Historical Canteen Data Import</span>
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Upload CSV spreadsheets containing canteen logs. The system validates dates, verifies numeric constraints, detects duplicate records, and rejects entries where sold portions exceed prepared portions.
            </p>

            {importError && (
              <div className="alert alert-error">
                <AlertCircle size={18} />
                <span>{importError}</span>
              </div>
            )}

            <form onSubmit={handleCsvUpload}>
              <div style={{ border: '2px dashed var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '2rem', textAlign: 'center', marginBottom: '1.5rem', background: 'var(--bg-input)' }}>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  id="csvFileInput"
                  style={{ display: 'none' }}
                  onChange={(e) => setCsvFile(e.target.files[0] || null)}
                />
                <label htmlFor="csvFileInput" style={{ cursor: 'pointer', display: 'inline-block' }}>
                  <UploadCloud size={40} color="var(--color-primary)" style={{ margin: '0 auto 0.75rem' }} />
                  <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                    {csvFile ? csvFile.name : 'Click to select CSV file'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                    Format: Date,FoodItem,QuantityPrepared,QuantitySold,LeftoverQuantity,DiscardedQuantity,...
                  </div>
                </label>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={!csvFile || importing}
              >
                {importing ? 'Validating and Importing...' : 'Upload & Process CSV'}
              </button>
            </form>

            {/* Import Results Summary */}
            {importResult && (
              <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1.5rem' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem' }}>Import Execution Summary</h3>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Rows</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{importResult.summary?.totalRows || 0}</div>
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)' }}>Inserted</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                      {importResult.summary?.successfulRows || 0}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-accent-rose)' }}>Rejected</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                      {importResult.summary?.failedRows || 0}
                    </div>
                  </div>
                </div>

                {importResult.errors && importResult.errors.length > 0 && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', color: 'var(--color-accent-rose)', marginBottom: '0.5rem' }}>
                      Row Rejection Details ({importResult.errors.length})
                    </h4>
                    <div className="table-responsive" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Row</th>
                            <th>Item</th>
                            <th>Reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importResult.errors.map((err, idx) => (
                            <tr key={idx}>
                              <td>Line {err.row}</td>
                              <td>{err.foodItem}</td>
                              <td style={{ color: '#fca5a5' }}>{err.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Manage Menu Items (Complete Create, Edit, Toggle Availability, Delete) */}
      {activeTab === 'menu' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 420px) 1fr', gap: '2rem' }}>
          {/* Add New Food Item Form */}
          <div className="card">
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PlusCircle size={20} color="var(--color-primary)" />
              <span>Create New Food Item</span>
            </h2>

            {menuMsg && (
              <div className="alert alert-info">
                <span>{menuMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateMenuItem}>
              <div className="form-group">
                <label className="form-label">Food Item Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Masala Dosa, Paneer Roll"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Category *</label>
                <select
                  className="form-select"
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value)}
                >
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="form-input"
                    placeholder="e.g. 60"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Portion Unit</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="plate / cup / bowl"
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Description / Ingredients (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Crisp rice crepe served with coconut chutney & sambar"
                  value={newItemDescription}
                  onChange={(e) => setNewItemDescription(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={newItemIsAvailable}
                    onChange={(e) => setNewItemIsAvailable(e.target.checked)}
                  />
                  <span>Mark as currently available on student/faculty menu</span>
                </label>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={creatingItem}
              >
                {creatingItem ? 'Adding to Menu...' : 'Add Food Item to Menu'}
              </button>
            </form>
          </div>

          {/* Current Food Items Table with Edit, Toggle, and Delete */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem' }}>Active Canteen Menu Items ({foodItems.length})</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Click "Toggle" to mark 86'd / unavailable in real time, or "Edit" to modify pricing & details.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ width: '180px', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
                  placeholder="Filter items..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                />

                <select
                  className="form-select"
                  style={{ width: 'auto', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
                  value={menuFilterCat}
                  onChange={(e) => setMenuFilterCat(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item & Description</th>
                    <th>Category</th>
                    <th>Price / Unit</th>
                    <th>Availability</th>
                    <th>Management Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFoodItems.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                        No food items match the search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredFoodItems.map((item) => (
                      <tr key={item._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.description && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', maxWidth: '220px' }}>
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-faculty">{item.category}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>
                          ₹{item.price} <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', fontWeight: 400 }}>/{item.portionUnit}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleToggleAvailability(item)}
                            className={`badge ${item.isAvailable ? 'badge-student' : 'badge-staff'}`}
                            style={{ cursor: 'pointer', border: 'none' }}
                            title="Click to toggle availability"
                          >
                            {item.isAvailable ? '✓ Available' : '✕ Unavailable'}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditItemModal(item)}
                              title="Edit Item Details & Price"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                            >
                              <Edit size={14} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleDeleteFoodItem(item)}
                              title="Delete Item"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', color: 'var(--color-accent-rose)' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* EDIT FOOD ITEM MODAL */}
      {editFoodModalItem && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.25rem' }}>Edit Food Item: {editFoodModalItem.name}</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditFoodModalItem(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditItem}>
              <div className="modal-body">
                {editItemError && (
                  <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                    <AlertCircle size={16} />
                    <span>{editItemError}</span>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Food Item Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editItemName}
                    onChange={(e) => setEditItemName(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Category *</label>
                    <select
                      className="form-select"
                      value={editItemCategory}
                      onChange={(e) => setEditItemCategory(e.target.value)}
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Portion Unit</label>
                    <input
                      type="text"
                      className="form-input"
                      value={editItemUnit}
                      onChange={(e) => setEditItemUnit(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="form-input"
                    value={editItemPrice}
                    onChange={(e) => setEditItemPrice(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description / Ingredients</label>
                  <textarea
                    className="form-input"
                    rows="3"
                    value={editItemDescription}
                    onChange={(e) => setEditItemDescription(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={editItemIsAvailable}
                      onChange={(e) => setEditItemIsAvailable(e.target.checked)}
                    />
                    <span>Available on active canteen menu</span>
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditFoodModalItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingEditItem}
                >
                  {savingEditItem ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT DAILY RECORD MODAL */}
      {editRecordModalItem && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.25rem' }}>
                Edit Record: {editRecordModalItem.foodItem?.name} ({recordDate})
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditRecordModalItem(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditRecord}>
              <div className="modal-body">
                {editRecordError && (
                  <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                    <AlertCircle size={16} />
                    <span>{editRecordError}</span>
                  </div>
                )}

                {(() => {
                  const p = parseInt(editRecordPrep, 10);
                  const l = parseInt(editRecordLeftover, 10);
                  const valid = !isNaN(p) && p >= 0 && !isNaN(l) && l >= 0;
                  const exceeding = valid && l > p;
                  const sold = valid && !exceeding ? p - l : 0;
                  const wastePct = valid && p > 0 && !exceeding ? ((l / p) * 100).toFixed(1) : '0.0';
                  const sugg = valid && !exceeding ? getWasteRuleSuggestion(wastePct, p) : '';

                  return (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className="form-group">
                          <label className="form-label">Prepared Portions *</label>
                          <input
                            type="number"
                            min="0"
                            className="form-input"
                            value={editRecordPrep}
                            onChange={(e) => setEditRecordPrep(e.target.value)}
                            required
                          />
                        </div>

                        <div className="form-group">
                          <label className="form-label">Leftover Portions *</label>
                          <input
                            type="number"
                            min="0"
                            className="form-input"
                            value={editRecordLeftover}
                            onChange={(e) => setEditRecordLeftover(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      {valid && (
                        <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--border-subtle)', fontSize: '0.85rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                            <span style={{ color: 'var(--text-muted)' }}>Food Sold / Consumed:</span>
                            <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{sold} portion(s)</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                            <span style={{ color: 'var(--text-muted)' }}>Waste Percentage:</span>
                            <span style={{ fontWeight: 800, color: parseFloat(wastePct) >= 20 ? 'var(--color-accent-rose)' : parseFloat(wastePct) > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)' }}>
                              {wastePct}%
                            </span>
                          </div>
                          {exceeding ? (
                            <div style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>
                              Leftover portions cannot exceed prepared portions.
                            </div>
                          ) : (
                            <div style={{ color: parseFloat(wastePct) >= 20 ? 'var(--color-accent-rose)' : parseFloat(wastePct) > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)', fontWeight: 600 }}>
                              {sugg}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className="form-group">
                  <label className="form-label">Notes / Remarks</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editRecordNotes}
                    onChange={(e) => setEditRecordNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditRecordModalItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingEditRecord}
                >
                  {savingEditRecord ? 'Updating...' : 'Update Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffDashboard;
