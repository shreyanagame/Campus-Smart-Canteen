import React, { useState, useEffect, useMemo } from 'react';
import {
  dailyRecordService,
  foodItemService,
  forecastService,
  orderService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../../components/NotificationBell';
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
  Sparkles,
  Receipt,
  RefreshCw
} from 'lucide-react';

const StaffDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('entry'); // 'entry' | 'summary' | 'recommendations' | 'import' | 'menu'

  // Food Items State
  const [foodItems, setFoodItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Food Waste Record Entry Form State (Only 3 Quantity Fields: Prepared, Sold, Discarded)
  const [recordDate, setRecordDate] = useState(new Date().toISOString().split('T')[0]);
  const [servingPeriod, setServingPeriod] = useState('Lunch');
  const [selectedFoodItem, setSelectedFoodItem] = useState('');
  const [quantityPrepared, setQuantityPrepared] = useState('');
  const [quantitySold, setQuantitySold] = useState('');
  const [discardedQuantity, setDiscardedQuantity] = useState('0');
  const [disposalReason, setDisposalReason] = useState('');
  const [recordStatus, setRecordStatus] = useState('draft');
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
  const [newItemCategory, setNewItemCategory] = useState('Breakfast');
  const [newItemServingPeriod, setNewItemServingPeriod] = useState('Breakfast');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('plate');
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemIsAvailable, setNewItemIsAvailable] = useState(true);
  const [menuMsg, setMenuMsg] = useState('');
  const [menuError, setMenuError] = useState('');
  const [creatingItem, setCreatingItem] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);
  const [togglingItemId, setTogglingItemId] = useState(null);

  // Menu Search & Filter
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilterCat, setMenuFilterCat] = useState('All');
  const [menuFilterAvailability, setMenuFilterAvailability] = useState('All');

  // Edit Food Item Modal State
  const [editFoodModalItem, setEditFoodModalItem] = useState(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemCategory, setEditItemCategory] = useState('Breakfast');
  const [editItemServingPeriod, setEditItemServingPeriod] = useState('Breakfast');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemUnit, setEditItemUnit] = useState('plate');
  const [editItemDescription, setEditItemDescription] = useState('');
  const [editItemIsAvailable, setEditItemIsAvailable] = useState(true);
  const [editItemError, setEditItemError] = useState('');
  const [savingEditItem, setSavingEditItem] = useState(false);

  // Edit Food Waste Record Modal State
  const [editRecordModalItem, setEditRecordModalItem] = useState(null);
  const [editRecordPeriod, setEditRecordPeriod] = useState('Lunch');
  const [editRecordPrep, setEditRecordPrep] = useState('');
  const [editRecordSold, setEditRecordSold] = useState('');
  const [editRecordDiscarded, setEditRecordDiscarded] = useState('0');
  const [editRecordReason, setEditRecordReason] = useState('');
  const [editRecordStatus, setEditRecordStatus] = useState('draft');
  const [editRecordNotes, setEditRecordNotes] = useState('');
  const [editRecordError, setEditRecordError] = useState('');
  const [savingEditRecord, setSavingEditRecord] = useState(false);

  // Order Management & History State
  const [staffOrders, setStaffOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [orderActionSuccess, setOrderActionSuccess] = useState('');

  // Categories and Serving Periods list
  const categoryOptions = ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Beverages', 'Dessert', 'Other'];
  const servingPeriodOptions = ['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'All-Day'];

  // Available food items for ordering & daily logging
  const availableFoodItems = useMemo(() => {
    return foodItems.filter((item) => item.isAvailable);
  }, [foodItems]);

  // Sync selected food item when available items or serving period changes
  useEffect(() => {
    if (availableFoodItems.length > 0) {
      const exists = availableFoodItems.some((item) => item._id === selectedFoodItem);
      if (!exists) {
        const matchingItem = availableFoodItems.find(
          (item) => item.servingPeriod === servingPeriod || item.category === servingPeriod
        );
        setSelectedFoodItem(matchingItem ? matchingItem._id : availableFoodItems[0]._id);
      }
    } else {
      setSelectedFoodItem('');
    }
  }, [availableFoodItems, servingPeriod]);

  // Fetch food items
  const loadFoodItems = async () => {
    try {
      setLoadingItems(true);
      const res = await foodItemService.getAll();
      if (res.success && res.data) {
        setFoodItems(res.data);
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

  // Fetch Student & Faculty Orders for Order Management & History
  const loadStaffOrders = async () => {
    try {
      setLoadingOrders(true);
      setOrdersError('');
      const res = await orderService.getAll();
      if (res.success && Array.isArray(res.orders)) {
        setStaffOrders(res.orders);
      }
    } catch (err) {
      setOrdersError(err.message || 'Failed to load orders from database.');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    loadFoodItems();
    loadDailySummary(recordDate);
    loadRecommendations(recDate);
    loadStaffOrders();
  }, []);

  useEffect(() => {
    if (activeTab === 'orders') {
      loadStaffOrders();
    }
  }, [activeTab]);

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

  // Rule-based waste suggestion helper prioritizing actual discarded waste
  const getWasteRuleSuggestion = (wasteRate) => {
    const rate = parseFloat(wasteRate) || 0;
    if (rate >= 20) {
      return 'High food waste. Consider preparing fewer portions next time.';
    }
    if (rate > 0) {
      return 'Some food was discarded. Review portion sizes and kitchen handling.';
    }
    return 'Great! No food discarded.';
  };

  // Automatically calculate Quantity Discarded = Quantity Prepared − Quantity Sold
  // Update discarded quantity immediately when either value changes, without requiring manual entry
  useEffect(() => {
    const p = parseInt(quantityPrepared, 10);
    const s = parseInt(quantitySold, 10);
    if (!isNaN(p) && !isNaN(s) && p >= 0 && s >= 0 && s <= p) {
      setDiscardedQuantity(String(p - s));
    } else if (!isNaN(p) && !isNaN(s) && s > p) {
      setDiscardedQuantity('0');
    } else if (quantityPrepared === '' || quantitySold === '') {
      setDiscardedQuantity('');
    }
  }, [quantityPrepared, quantitySold]);

  useEffect(() => {
    if (editRecordModalItem) {
      const p = parseInt(editRecordPrep, 10);
      const s = parseInt(editRecordSold, 10);
      if (!isNaN(p) && !isNaN(s) && p >= 0 && s >= 0 && s <= p) {
        setEditRecordDiscarded(String(p - s));
      } else if (!isNaN(p) && !isNaN(s) && s > p) {
        setEditRecordDiscarded('0');
      }
    }
  }, [editRecordPrep, editRecordSold, editRecordModalItem]);

  // Live calculations for simplified food waste optimization
  const prepNum = quantityPrepared === '' ? NaN : parseInt(quantityPrepared, 10);
  const soldNum = quantitySold === '' ? NaN : parseInt(quantitySold, 10);

  const hasValidInputs = !isNaN(prepNum) && !isNaN(soldNum);
  const isNegativePrep = !isNaN(prepNum) && prepNum < 0;
  const isNegativeSold = !isNaN(soldNum) && soldNum < 0;
  const isSoldExceeding = hasValidInputs && !isNegativePrep && !isNegativeSold && soldNum > prepNum;

  // Quantity Discarded = Quantity Prepared - Quantity Sold (auto-calculated)
  const autoDiscarded = hasValidInputs && !isNegativePrep && !isNegativeSold && !isSoldExceeding
    ? Math.max(0, prepNum - soldNum)
    : 0;
  const discardedNum = autoDiscarded;

  // Discard Rate = (Discarded / Prepared) * 100, handling zero prepared quantity safely
  const calculatedFoodWastePct = hasValidInputs && prepNum > 0 && !isSoldExceeding && !isNegativePrep && !isNegativeSold
    ? ((discardedNum / prepNum) * 100).toFixed(2)
    : '0.00';
  const liveSuggestion = hasValidInputs && !isSoldExceeding && !isNegativePrep && !isNegativeSold && prepNum >= 0
    ? getWasteRuleSuggestion(calculatedFoodWastePct)
    : '';

  // Dynamic aggregation for Food-Item-Wise Summary for the selected date
  const foodItemWiseSummary = useMemo(() => {
    if (!summaryData?.records || summaryData.records.length === 0) {
      return [];
    }

    const itemMap = new Map();

    summaryData.records.forEach((record) => {
      const foodItemObj = record.foodItem;
      const itemId = (foodItemObj && typeof foodItemObj === 'object' && foodItemObj._id)
        ? String(foodItemObj._id)
        : (foodItemObj ? String(foodItemObj) : `item-${record._id}`);

      const itemName = (foodItemObj && typeof foodItemObj === 'object' && foodItemObj.name)
        ? foodItemObj.name
        : 'Unknown Food Item';

      const prep = Number(record.quantityPrepared) || 0;
      const sold = Number(record.quantitySold) || 0;

      if (!itemMap.has(itemId)) {
        itemMap.set(itemId, {
          id: itemId,
          name: itemName,
          prepared: 0,
          sold: 0
        });
      }

      const current = itemMap.get(itemId);
      current.prepared += prep;
      current.sold += sold;
    });

    return Array.from(itemMap.values()).map((item) => {
      const discarded = Math.max(0, item.prepared - item.sold);
      const discardRateVal = item.prepared > 0
        ? Number(((discarded / item.prepared) * 100).toFixed(2))
        : 0;

      return {
        ...item,
        discarded,
        discardRate: `${discardRateVal}%`
      };
    });
  }, [summaryData]);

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

    if (isNaN(soldNum) || soldNum < 0) {
      setFormError('Sold quantity must be a non-negative integer.');
      return;
    }

    if (soldNum > prepNum) {
      setFormError(`Sold quantity (${soldNum}) cannot exceed prepared quantity (${prepNum}).`);
      return;
    }

    const calculatedDiscarded = Math.max(0, prepNum - soldNum);

    try {
      setSubmittingRecord(true);
      const payload = {
        date: recordDate,
        foodItem: selectedFoodItem,
        servingPeriod,
        quantityPrepared: prepNum,
        quantitySold: soldNum,
        discardedQuantity: calculatedDiscarded,
        disposalReason,
        status: recordStatus,
        notes
      };

      const res = await dailyRecordService.create(payload);
      if (res.success) {
        setFormSuccess(`Food record saved successfully! Food Waste: ${calculatedFoodWastePct}% — Status: ${recordStatus === 'finalized' ? 'Finalized' : 'Draft'}`);
        setQuantityPrepared('');
        setQuantitySold('');
        setDiscardedQuantity('0');
        setDisposalReason('');
        setRecordStatus('draft');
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

  // Handle New Menu Item Creation (Manual Food Item Entry)
  const handleCreateMenuItem = async (e) => {
    e.preventDefault();
    setMenuMsg('');
    setMenuError('');

    const trimmedName = newItemName.trim();
    if (!trimmedName) {
      setMenuError('Food item name is required.');
      return;
    }

    if (newItemPrice === '' || isNaN(parseFloat(newItemPrice)) || parseFloat(newItemPrice) < 0) {
      setMenuError('Please provide a valid non-negative price.');
      return;
    }

    try {
      setCreatingItem(true);
      const res = await foodItemService.create({
        name: trimmedName,
        category: newItemCategory,
        servingPeriod: newItemServingPeriod,
        price: parseFloat(newItemPrice),
        portionUnit: newItemUnit.trim() || 'plate',
        description: newItemDescription.trim(),
        isAvailable: newItemIsAvailable
      });
      if (res.success && res.data) {
        setMenuMsg(`"${res.data.name}" added to canteen menu successfully (${res.data.isAvailable ? 'Available' : 'Unavailable'})!`);
        setNewItemName('');
        setNewItemPrice('');
        setNewItemDescription('');
        setNewItemUnit('plate');
        setNewItemCategory('Breakfast');
        setNewItemServingPeriod('Breakfast');
        setNewItemIsAvailable(true);

        if (res.data.isAvailable) {
          setSelectedFoodItem(res.data._id);
        }
        await loadFoodItems();
      }
    } catch (err) {
      setMenuError(err.message || 'Failed to add food item. Please check inputs.');
    } finally {
      setCreatingItem(false);
    }
  };

  // Open Edit Food Item Modal
  const openEditItemModal = (item) => {
    setEditFoodModalItem(item);
    setEditItemName(item.name || '');
    setEditItemCategory(item.category || 'Lunch');
    setEditItemServingPeriod(item.servingPeriod || item.category || 'Lunch');
    setEditItemPrice(item.price !== undefined ? item.price.toString() : '');
    setEditItemUnit(item.portionUnit || 'plate');
    setEditItemDescription(item.description || '');
    setEditItemIsAvailable(item.isAvailable !== false);
    setEditItemError('');
  };

  // Save Food Item Edits
  const handleSaveEditItem = async (e) => {
    e.preventDefault();
    setEditItemError('');

    const trimmedName = editItemName.trim();
    if (!trimmedName) {
      setEditItemError('Food item name is required.');
      return;
    }

    if (editItemPrice === '' || isNaN(parseFloat(editItemPrice)) || parseFloat(editItemPrice) < 0) {
      setEditItemError('Please provide a valid non-negative price.');
      return;
    }

    try {
      setSavingEditItem(true);
      const res = await foodItemService.update(editFoodModalItem._id, {
        name: trimmedName,
        category: editItemCategory,
        servingPeriod: editItemServingPeriod,
        price: parseFloat(editItemPrice),
        portionUnit: editItemUnit.trim() || 'plate',
        description: editItemDescription.trim(),
        isAvailable: editItemIsAvailable
      });

      if (res.success && res.data) {
        setMenuMsg(`Food item "${res.data.name}" updated successfully!`);
        setEditFoodModalItem(null);
        await loadFoodItems();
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
      setTogglingItemId(item._id);
      setMenuMsg('');
      setMenuError('');
      const updatedStatus = !item.isAvailable;
      const res = await foodItemService.update(item._id, {
        isAvailable: updatedStatus
      });
      if (res.success && res.data) {
        setMenuMsg(`"${item.name}" availability updated: ${updatedStatus ? 'Available' : 'Unavailable'}.`);
        await loadFoodItems();
      }
    } catch (err) {
      setMenuError(err.message || 'Failed to update availability.');
    } finally {
      setTogglingItemId(null);
    }
  };

  // Delete Food Item (with confirmation and soft-deletion/deactivation check)
  const handleDeleteFoodItem = async (item) => {
    if (!item || !item._id) return;
    if (!window.confirm(`Are you sure you want to delete "${item.name}" from the canteen menu?\n\nNote: If this item has existing orders or daily food records, it will be safely deactivated to preserve historical data.`)) {
      return;
    }
    try {
      setDeletingItemId(item._id);
      setMenuMsg('');
      setMenuError('');
      const res = await foodItemService.delete(item._id);
      setMenuMsg(res.message || `"${item.name}" deleted successfully.`);
      await loadFoodItems();
    } catch (err) {
      setMenuError(err.message || 'Failed to delete food item.');
    } finally {
      setDeletingItemId(null);
    }
  };

  // Open Edit Food Waste Record Modal
  const openEditRecordModal = (record) => {
    setEditRecordModalItem(record);
    setEditRecordPeriod(record.servingPeriod || 'Lunch');
    setEditRecordPrep(record.quantityPrepared !== undefined ? record.quantityPrepared.toString() : '0');
    const calculatedSold = record.quantitySold !== undefined
      ? record.quantitySold
      : Math.max(0, (record.quantityPrepared || 0) - (record.leftoverQuantity || 0));
    setEditRecordSold(calculatedSold.toString());
    setEditRecordDiscarded((record.discardedQuantity || 0).toString());
    setEditRecordReason(record.disposalReason || '');
    setEditRecordStatus(record.status || 'draft');
    setEditRecordNotes(record.notes || '');
    setEditRecordError('');
  };

  // Save Food Waste Record Edits (Only 3 Quantity Fields)
  const handleSaveEditRecord = async (e) => {
    e.preventDefault();
    setEditRecordError('');

    const prep = parseInt(editRecordPrep, 10);
    const sold = parseInt(editRecordSold, 10);
    const discarded = parseInt(editRecordDiscarded, 10) || 0;

    if (isNaN(prep) || prep < 0) {
      setEditRecordError('Prepared quantity must be a non-negative integer.');
      return;
    }

    if (isNaN(sold) || sold < 0) {
      setEditRecordError('Sold quantity must be a non-negative integer.');
      return;
    }

    if (sold > prep) {
      setEditRecordError(`Sold quantity (${sold}) cannot exceed prepared quantity (${prep}).`);
      return;
    }

    const calculatedDiscarded = Math.max(0, prep - sold);

    try {
      setSavingEditRecord(true);
      const res = await dailyRecordService.update(editRecordModalItem._id, {
        servingPeriod: editRecordPeriod,
        quantityPrepared: prep,
        quantitySold: sold,
        discardedQuantity: calculatedDiscarded,
        disposalReason: editRecordReason,
        status: editRecordStatus,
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

  // Quick Finalize Record
  const handleQuickFinalize = async (record) => {
    try {
      const res = await dailyRecordService.update(record._id, {
        status: 'finalized'
      });
      if (res.success) {
        loadDailySummary(recordDate);
        if (historyView === 'weekly') {
          loadWeeklyRecords();
        }
      }
    } catch (err) {
      alert(err.message || 'Failed to finalize record.');
    }
  };

  // Delete Daily Record
  const handleDeleteRecord = async (record) => {
    if (!record || !record._id) return;
    const itemDate = record.date ? new Date(record.date).toISOString().split('T')[0] : recordDate;
    const itemName = record.foodItem?.name || 'this item';

    if (!window.confirm(`Are you sure you want to delete the daily food record for "${itemName}" on ${itemDate}? This action cannot be undone.`)) {
      return;
    }

    // Keep previous state for safe rollback if deletion fails
    const prevSummaryData = summaryData;
    const prevWeeklyRecords = weeklyRecords;

    // Immediately remove from summaryData so it disappears from the Staff Dashboard immediately
    if (summaryData?.records) {
      const remainingRecords = summaryData.records.filter((r) => r._id !== record._id);
      let newTotalPrep = 0;
      let newTotalSold = 0;
      let newTotalDiscarded = 0;
      remainingRecords.forEach((r) => {
        newTotalPrep += r.quantityPrepared || 0;
        newTotalSold += r.quantitySold || 0;
        newTotalDiscarded += r.discardedQuantity || 0;
      });
      const newDiscardRate = newTotalPrep > 0
        ? parseFloat(((newTotalDiscarded / newTotalPrep) * 100).toFixed(2))
        : 0;

      setSummaryData({
        ...summaryData,
        itemsCount: remainingRecords.length,
        records: remainingRecords,
        summary: {
          ...summaryData.summary,
          totalPrepared: newTotalPrep,
          totalSold: newTotalSold,
          totalDiscarded: newTotalDiscarded,
          discardedWastePercentage: newDiscardRate,
          wastePercentage: newDiscardRate
        }
      });
    }

    // Immediately remove from weeklyRecords as well
    setWeeklyRecords((prev) => prev.filter((r) => r._id !== record._id));

    try {
      const res = await dailyRecordService.delete(record._id);
      if (res && res.success === false) {
        throw new Error(res.message || 'Failed to delete record.');
      }
      // Re-fetch authoritative calculations from backend to ensure complete DB sync
      await loadDailySummary(recordDate);
      if (historyView === 'weekly' || itemDate !== recordDate) {
        await loadWeeklyRecords();
      }
    } catch (err) {
      // Rollback on failure
      setSummaryData(prevSummaryData);
      setWeeklyRecords(prevWeeklyRecords);
      alert(err.message || 'Failed to delete daily record. Please try again.');
    }
  };

  // Filtered Menu Items
  const filteredFoodItems = foodItems.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(menuSearch.toLowerCase()));
    const matchesCat = menuFilterCat === 'All' || item.category === menuFilterCat;
    const matchesAvail = menuFilterAvailability === 'All' ||
      (menuFilterAvailability === 'Available' && item.isAvailable) ||
      (menuFilterAvailability === 'Unavailable' && !item.isAvailable);
    return matchesSearch && matchesCat && matchesAvail;
  });

  // Update Order Status (Pending -> Confirmed -> Completed)
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      setUpdatingOrderId(orderId);
      setOrdersError('');
      setOrderActionSuccess('');
      const res = await orderService.updateStatus(orderId, newStatus);
      if (res.success && res.order) {
        setStaffOrders((prev) =>
          prev.map((o) => (o._id === orderId ? res.order : o))
        );
        setOrderActionSuccess(`Order ${res.order.couponCode || orderId} status updated to ${newStatus}.`);
      }
    } catch (err) {
      setOrdersError(err.message || 'Failed to update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Filtered Orders for Staff Order Management & History
  const filteredStaffOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return staffOrders;
    return staffOrders.filter((o) => o.status === orderStatusFilter);
  }, [staffOrders, orderStatusFilter]);

  const orderStatusCounts = useMemo(() => {
    const counts = { all: staffOrders.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    staffOrders.forEach((o) => {
      if (counts[o.status] !== undefined) {
        counts[o.status] += 1;
      }
    });
    return counts;
  }, [staffOrders]);

  const getOrderStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <span className="badge badge-staff">Pending</span>;
      case 'confirmed':
        return <span className="badge badge-faculty" style={{ background: 'rgba(16, 185, 129, 0.18)', color: '#34d399' }}>Confirmed</span>;
      case 'completed':
        return <span className="badge badge-student">Completed</span>;
      case 'cancelled':
        return <span className="badge badge-staff" style={{ background: 'rgba(244, 63, 94, 0.2)', color: '#fca5a5' }}>Cancelled</span>;
      default:
        return <span className="badge badge-demo">{status}</span>;
    }
  };

  return (
    <div className="page-container">
      {/* Compact Welcome Banner */}
      <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
            <span className="badge badge-staff">Canteen Staff Operations</span>
            <span className="badge badge-student">Signed in: {user?.name}</span>
            {user?.role === 'admin' && (
              <span className="badge badge-admin">Admin Privileges Active</span>
            )}
          </div>
          <h1 style={{ fontSize: '1.65rem', lineHeight: 1.25, marginBottom: '0.25rem' }}>Welcome to Staff Panel</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.45 }}>
            Manage food items, update availability, record daily preparation and monitor canteen operations.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <NotificationBell />
        </div>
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
          Food Item Management ({foodItems.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          <Receipt size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Order Management & History ({staffOrders.length})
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
        <div className="staff-split-grid">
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
              <div className="staff-form-row-3">
                <div className="form-group">
                  <label className="form-label">Service Date *</label>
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
                  <label className="form-label">Serving Period *</label>
                  <select
                    className="form-select"
                    value={servingPeriod}
                    onChange={(e) => setServingPeriod(e.target.value)}
                    required
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Snacks">Snacks</option>
                    <option value="Dinner">Dinner</option>
                    <option value="All-Day">All-Day</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Food Item *</label>
                  {loadingItems ? (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>
                      Loading available food items...
                    </div>
                  ) : availableFoodItems.length === 0 ? (
                    <div>
                      <select className="form-select" disabled value="">
                        <option value="">No available food items found</option>
                      </select>
                      <div style={{ marginTop: '0.4rem', fontSize: '0.78rem', color: 'var(--color-accent-amber)', lineHeight: '1.4' }}>
                        ⚠️ No food items are currently marked Available.{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('menu')}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--color-primary)',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                            padding: 0,
                            fontWeight: 600,
                            fontSize: 'inherit'
                          }}
                        >
                          Go to Food Item Management
                        </button>{' '}
                        to add food items or mark items as Available.
                      </div>
                    </div>
                  ) : (
                    <select
                      className="form-select"
                      value={selectedFoodItem}
                      onChange={(e) => setSelectedFoodItem(e.target.value)}
                      required
                    >
                      <option value="" disabled>-- Select Food Item --</option>
                      {availableFoodItems.map((item) => (
                        <option key={item._id} value={item._id}>
                          {item.name} (₹{item.price} • {item.category}{item.servingPeriod ? ` • ${item.servingPeriod}` : ''})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="staff-form-row-3" style={{ marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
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
                    Total portions prepared
                  </span>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    Quantity Sold *
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    placeholder="e.g. 85"
                    value={quantitySold}
                    onChange={(e) => setQuantitySold(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    Portions sold / served
                  </span>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>
                    Quantity Discarded *
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    placeholder="Auto-calculated (Prepared − Sold)"
                    value={discardedQuantity}
                    readOnly
                    style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', cursor: 'not-allowed' }}
                    required
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    Auto-calculated: Prepared − Sold
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Disposal Reason (if discarded)</label>
                  <select
                    className="form-select"
                    value={disposalReason}
                    onChange={(e) => setDisposalReason(e.target.value)}
                  >
                    <option value="">None / Not Discarded</option>
                    <option value="Over-prepared Batch">Over-prepared Batch</option>
                    <option value="End of Day Spoilage">End of Day Spoilage</option>
                    <option value="Cooking / Temperature Issue">Cooking / Temperature Issue</option>
                    <option value="Customer Plate Return">Customer Plate Return</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Record Status</label>
                  <select
                    className="form-select"
                    value={recordStatus}
                    onChange={(e) => setRecordStatus(e.target.value)}
                  >
                    <option value="draft">Draft (In Progress)</option>
                    <option value="finalized">Finalized (Session Closed)</option>
                  </select>
                </div>
              </div>

              {/* Real-time Food Waste Calculations (Food Waste % = Discarded / Prepared * 100) */}
              {hasValidInputs && (
                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1.25rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div style={{ fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Sold: </span>
                      <strong style={{ color: 'var(--color-primary)' }}>{isNaN(soldNum) ? 0 : soldNum} portion(s)</strong>
                    </div>
                    <div style={{ fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Food Waste %: </span>
                      <strong style={{ color: parseFloat(calculatedFoodWastePct) >= 20 ? 'var(--color-accent-rose)' : 'var(--text-main)' }}>
                        {discardedNum} ({calculatedFoodWastePct}%)
                      </strong>
                    </div>
                  </div>

                  {isNegativePrep || isNegativeSold ? (
                    <div className="alert alert-error" style={{ marginTop: '0.5rem', padding: '0.5rem 0.75rem' }}>
                      <AlertCircle size={16} />
                      <span>Quantities cannot be negative.</span>
                    </div>
                  ) : isSoldExceeding ? (
                    <div className="alert alert-error" style={{ marginTop: '0.5rem', padding: '0.5rem 0.75rem' }}>
                      <AlertCircle size={16} />
                      <span>Sold quantity ({soldNum}) cannot exceed prepared quantity ({prepNum}).</span>
                    </div>
                  ) : liveSuggestion && (
                    <div
                      style={{
                        marginTop: '0.5rem',
                        padding: '0.5rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        background: parseFloat(calculatedFoodWastePct) >= 20 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                        border: `1px solid ${parseFloat(calculatedFoodWastePct) >= 20 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                        color: parseFloat(calculatedFoodWastePct) >= 20 ? 'var(--color-accent-rose)' : 'var(--color-accent-emerald)',
                        fontSize: '0.85rem'
                      }}
                    >
                      <Lightbulb size={16} />
                      <span><strong>Guidance:</strong> {liveSuggestion}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Notes / Remarks (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Rainy morning, special sports day, event rush"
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
                {submittingRecord ? 'Saving Record...' : `Submit Food Waste Record (${recordStatus === 'finalized' ? 'Finalized' : 'Draft'})`}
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
                <li><strong>Quantity Prepared:</strong> Total portions cooked and made ready for service.</li>
                <li><strong>Quantity Sold:</strong> Meals served or pre-ordered during the serving period.</li>
                <li><strong>Quantity Discarded:</strong> Food discarded as waste. Used to calculate <strong>Food Waste %</strong>. All unsold portions (Prepared − Sold) are discarded.</li>
                <li><strong>Rule-Based Recommendations:</strong>
                  <ul style={{ marginTop: '0.25rem', paddingLeft: '1rem' }}>
                    <li><strong>≥ 20% discarded:</strong> High food waste. Reduce preparation for the next comparable session.</li>
                    <li><strong>&gt; 0% discarded:</strong> Some food was discarded. Review portion sizes and kitchen handling.</li>
                    <li><strong>0% discarded:</strong> Great! No food discarded.</li>
                  </ul>
                </li>
              </ul>
            </div>

            {summaryData?.summary && (() => {
              const dailyPrep = summaryData.summary.totalPrepared || 0;
              const dailySold = summaryData.summary.totalSold || 0;
              const dailyDiscarded = Math.max(0, dailyPrep - dailySold);
              const dailyDiscardRate = dailyPrep > 0
                ? ((dailyDiscarded / dailyPrep) * 100).toFixed(2)
                : 0;
              const discardRateFormatted = parseFloat(dailyDiscardRate) === 0 ? 0 : dailyDiscardRate;
              const dailySuggestion = getWasteRuleSuggestion(dailyDiscardRate);

              return (
                <>
                  <div className="card">
                    <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Calendar size={18} color="var(--color-primary)" />
                      <span>Canteen Daily Totals: {recordDate}</span>
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Prepared</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{summaryData.summary.totalPrepared}</div>
                      </div>
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)' }}>Sold / Consumed</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                          {summaryData.summary.totalSold}
                        </div>
                      </div>
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-accent-rose)' }}>Actual Discarded</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--color-accent-rose)' }}>
                          {dailyDiscarded}
                          <span style={{ fontSize: '0.8rem', marginLeft: '4px', opacity: 0.85 }}>
                            ({discardRateFormatted}%)
                          </span>
                        </div>
                      </div>
                    </div>

                    {dailySuggestion && (
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        <strong>Daily Guidance:</strong> {dailySuggestion}
                      </div>
                    )}
                  </div>

                  {/* Food-Item-Wise Summary */}
                  <div className="card" style={{ marginTop: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Utensils size={18} color="var(--color-primary)" />
                        <span>Food-Item-Wise Summary: {recordDate}</span>
                      </h3>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {foodItemWiseSummary.length} {foodItemWiseSummary.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    {foodItemWiseSummary.length === 0 ? (
                      <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        No food waste entries recorded for this date yet.
                      </div>
                    ) : (
                      <div className="table-responsive">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Food Item</th>
                              <th style={{ textAlign: 'right' }}>Quantity Prepared</th>
                              <th style={{ textAlign: 'right' }}>Quantity Sold / Consumed</th>
                              <th style={{ textAlign: 'right' }}>Quantity Discarded</th>
                              <th style={{ textAlign: 'right' }}>Discard Rate (%)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {foodItemWiseSummary.map((item) => (
                              <tr key={item.id}>
                                <td style={{ fontWeight: 600 }}>{item.name}</td>
                                <td style={{ textAlign: 'right' }}>{item.prepared}</td>
                                <td style={{ textAlign: 'right', color: 'var(--color-primary)', fontWeight: 600 }}>
                                  {item.sold}
                                </td>
                                <td style={{ textAlign: 'right', color: item.discarded > 0 ? 'var(--color-accent-rose)' : 'inherit', fontWeight: 600 }}>
                                  {item.discarded}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <span
                                    className="badge"
                                    style={{
                                      background: parseFloat(item.discardRate) >= 20 ? 'rgba(239, 68, 68, 0.15)' : parseFloat(item.discardRate) > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.12)',
                                      color: parseFloat(item.discardRate) >= 20 ? 'var(--color-accent-rose)' : parseFloat(item.discardRate) > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)',
                                      fontWeight: 700
                                    }}
                                  >
                                    {item.discardRate}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Logged Daily Entries with Individual Delete & Edit Actions */}
                  {summaryData.records && summaryData.records.length > 0 && (
                    <div className="card" style={{ marginTop: '1.5rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <ClipboardList size={18} color="var(--color-primary)" />
                          <span>Logged Entries: {recordDate}</span>
                        </h3>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {summaryData.records.length} {summaryData.records.length === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <div className="table-responsive">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Session</th>
                              <th>Food Item</th>
                              <th style={{ textAlign: 'right' }}>Prepared</th>
                              <th style={{ textAlign: 'right' }}>Sold</th>
                              <th style={{ textAlign: 'right' }}>Discarded</th>
                              <th>Status</th>
                              <th style={{ textAlign: 'center' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {summaryData.records.map((r) => {
                              const prep = r.quantityPrepared || 0;
                              const sold = r.quantitySold !== undefined ? r.quantitySold : Math.max(0, prep - (r.leftoverQuantity || 0));
                              const discarded = r.discardedQuantity || 0;
                              const isFinal = r.status === 'finalized';

                              return (
                                <tr key={r._id}>
                                  <td>
                                    <span className="badge badge-staff" style={{ fontSize: '0.75rem' }}>
                                      {r.servingPeriod || 'Lunch'}
                                    </span>
                                  </td>
                                  <td style={{ fontWeight: 600 }}>{r.foodItem?.name || 'Unknown'}</td>
                                  <td style={{ textAlign: 'right' }}>{prep}</td>
                                  <td style={{ textAlign: 'right', color: 'var(--color-primary)', fontWeight: 600 }}>{sold}</td>
                                  <td style={{ textAlign: 'right', color: discarded > 0 ? 'var(--color-accent-rose)' : 'inherit', fontWeight: 600 }}>
                                    {discarded}
                                  </td>
                                  <td>
                                    <span
                                      className="badge"
                                      style={{
                                        background: isFinal ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                        color: isFinal ? 'var(--color-accent-emerald)' : 'var(--color-accent-amber)',
                                        fontWeight: 700,
                                        fontSize: '0.75rem'
                                      }}
                                    >
                                      {isFinal ? 'Finalized' : 'Draft'}
                                    </span>
                                  </td>
                                  <td style={{ textAlign: 'center' }}>
                                    <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                      <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={() => openEditRecordModal(r)}
                                        title="Edit Entry"
                                        style={{ padding: '0.3rem 0.5rem' }}
                                      >
                                        <Edit size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={() => handleDeleteRecord(r)}
                                        title="Delete Entry"
                                        style={{ padding: '0.3rem 0.5rem', color: 'var(--color-accent-rose)' }}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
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
                Use the "Food Waste Entry" tab to log prepared and sold quantities.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    {historyView === 'weekly' && <th>Date</th>}
                    <th>Session</th>
                    <th>Food Item</th>
                    <th>Status</th>
                    <th>Prepared</th>
                    <th>Sold</th>
                    <th>Discarded</th>
                    <th>Food Waste %</th>
                    <th>Disposal Reason</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(historyView === 'daily' ? summaryData.records : weeklyRecords).map((r) => {
                    const prep = r.quantityPrepared || 0;
                    const sold = r.quantitySold !== undefined ? r.quantitySold : Math.max(0, prep - (r.leftoverQuantity || 0));
                    const leftover = prep - sold;
                    const discarded = r.discardedQuantity || 0;
                    const discardedWastePct = prep > 0 ? parseFloat(((discarded / prep) * 100).toFixed(1)) : 0;
                    const isFinal = r.status === 'finalized';

                    return (
                      <tr key={r._id}>
                        {historyView === 'weekly' && (
                          <td style={{ fontSize: '0.85rem' }}>
                            {new Date(r.date).toISOString().split('T')[0]}
                          </td>
                        )}
                        <td>
                          <span className="badge badge-staff" style={{ fontSize: '0.75rem' }}>
                            {r.servingPeriod || 'Lunch'}
                          </span>
                        </td>
                        <td style={{ fontWeight: 600 }}>
                          <div>{r.foodItem?.name || 'Unknown'}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.foodItem?.category}</div>
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              background: isFinal ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                              color: isFinal ? 'var(--color-accent-emerald)' : 'var(--color-accent-amber)',
                              fontWeight: 700,
                              fontSize: '0.75rem'
                            }}
                          >
                            {isFinal ? 'Finalized' : 'Draft'}
                          </span>
                        </td>
                        <td>{prep}</td>
                        <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{sold}</td>
                        <td style={{ color: discarded > 0 ? 'var(--color-accent-rose)' : 'var(--text-dim)', fontWeight: 600 }}>
                          {discarded}
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              background: discardedWastePct >= 20 ? 'rgba(239, 68, 68, 0.15)' : discardedWastePct > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.12)',
                              color: discardedWastePct >= 20 ? 'var(--color-accent-rose)' : discardedWastePct > 0 ? 'var(--color-accent-amber)' : 'var(--color-accent-emerald)',
                              fontWeight: 700
                            }}
                          >
                            {discardedWastePct}%
                          </span>
                        </td>
                        <td style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '140px' }}>
                          {r.disposalReason || '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                            {!isFinal && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleQuickFinalize(r)}
                                title="Finalize Serving Period Record"
                                style={{ padding: '0.3rem 0.5rem', color: 'var(--color-accent-emerald)' }}
                              >
                                <Check size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditRecordModal(r)}
                              title="Edit Record"
                              style={{ padding: '0.3rem 0.5rem' }}
                            >
                              <Edit size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleDeleteRecord(r)}
                              title="Delete Record"
                              style={{ padding: '0.3rem 0.5rem', color: 'var(--color-accent-rose)' }}
                            >
                              <Trash2 size={14} />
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

      {/* TAB 5: Food Item Management (Manual Food Item Entry, Edit, Delete, Availability Toggle) */}
      {activeTab === 'menu' && (
        <div className="staff-menu-split">
          {/* Add New Food Item Form */}
          <div className="card">
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PlusCircle size={20} color="var(--color-primary)" />
              <span>Add Food Item</span>
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Manually type any food item name to add it to the canteen menu. Staff are not restricted to predefined food items.
            </p>

            {menuMsg && (
              <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
                <CheckCircle2 size={18} />
                <span>{menuMsg}</span>
              </div>
            )}

            {menuError && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                <AlertCircle size={18} />
                <span>{menuError}</span>
              </div>
            )}

            <form onSubmit={handleCreateMenuItem}>
              <div className="form-group">
                <label className="form-label">Food Item Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Poha, Idli Sambar, Paneer Roll, Rajma Rice"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                  Type any new food item name manually
                </span>
              </div>

              <div className="staff-form-row-2">
                <div className="form-group">
                  <label className="form-label">Category *</label>
                  <select
                    className="form-select"
                    value={newItemCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewItemCategory(val);
                      if (['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(val)) {
                        setNewItemServingPeriod(val);
                      }
                    }}
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Serving Period *</label>
                  <select
                    className="form-select"
                    value={newItemServingPeriod}
                    onChange={(e) => setNewItemServingPeriod(e.target.value)}
                  >
                    {servingPeriodOptions.map((period) => (
                      <option key={period} value={period}>{period}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="staff-form-row-2">
                <div className="form-group">
                  <label className="form-label">Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className="form-input"
                    placeholder="e.g. 30"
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
                  placeholder="e.g. Steamed flattened rice with onions, spices & peanuts"
                  value={newItemDescription}
                  onChange={(e) => setNewItemDescription(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Availability Status *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.35rem' }}>
                  <button
                    type="button"
                    onClick={() => setNewItemIsAvailable(true)}
                    className={`btn btn-sm ${newItemIsAvailable ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      borderColor: newItemIsAvailable ? 'var(--color-primary)' : 'var(--border-subtle)'
                    }}
                  >
                    <CheckCircle2 size={15} />
                    <span>Available</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewItemIsAvailable(false)}
                    className={`btn btn-sm ${!newItemIsAvailable ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      borderColor: !newItemIsAvailable ? 'var(--color-accent-rose)' : 'var(--border-subtle)',
                      color: !newItemIsAvailable ? '#fca5a5' : 'inherit'
                    }}
                  >
                    <X size={15} />
                    <span>Unavailable</span>
                  </button>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.35rem', display: 'block' }}>
                  {newItemIsAvailable
                    ? '✓ Available: visible in Student/Faculty ordering menus and Daily Food Entry.'
                    : '✕ Unavailable: hidden from ordering menus and Daily Food Entry.'}
                </span>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                disabled={creatingItem}
              >
                {creatingItem ? (
                  <span>Saving Food Item...</span>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Save Food Item to Menu</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Current Food Items Table */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Utensils size={18} color="var(--color-primary)" />
                  <span>Food Item Catalog ({foodItems.length})</span>
                </h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Manage item pricing, serving period, details, and real-time availability.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ width: '160px', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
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

                <select
                  className="form-select"
                  style={{ width: 'auto', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
                  value={menuFilterAvailability}
                  onChange={(e) => setMenuFilterAvailability(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Available">Available</option>
                  <option value="Unavailable">Unavailable</option>
                </select>
              </div>
            </div>

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Food Name</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Serving Period</th>
                    <th>Availability</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFoodItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                        No food items match the search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredFoodItems.map((item) => (
                      <tr key={item._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.description && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', maxWidth: '240px' }}>
                              {item.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-faculty">{item.category}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>
                          ₹{item.price} <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', fontWeight: 400 }}>/{item.portionUnit || 'plate'}</span>
                        </td>
                        <td>
                          <span className="badge badge-staff" style={{ fontSize: '0.78rem' }}>
                            {item.servingPeriod || item.category || 'Lunch'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleToggleAvailability(item)}
                            disabled={togglingItemId === item._id}
                            className={`badge ${item.isAvailable ? 'badge-student' : 'badge-staff'}`}
                            style={{
                              cursor: 'pointer',
                              border: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.35rem 0.65rem',
                              transition: 'all 0.15s ease'
                            }}
                            title={item.isAvailable ? 'Click to mark Unavailable' : 'Click to mark Available'}
                          >
                            {item.isAvailable ? (
                              <>
                                <CheckCircle2 size={13} />
                                <span>Available</span>
                              </>
                            ) : (
                              <>
                                <X size={13} />
                                <span>Unavailable</span>
                              </>
                            )}
                          </button>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditItemModal(item)}
                              title="Edit Food Item"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                            >
                              <Edit size={14} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleDeleteFoodItem(item)}
                              disabled={deletingItemId === item._id}
                              title="Delete Food Item"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', color: 'var(--color-accent-rose)' }}
                            >
                              <Trash2 size={14} />
                              <span>{deletingItemId === item._id ? 'Deleting...' : 'Delete'}</span>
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

      {/* TAB 6: Order Management & History */}
      {activeTab === 'orders' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                <Receipt size={20} color="var(--color-primary)" />
                <span>Order Management & History</span>
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                View Student and Faculty pre-orders and advance order fulfillment status (Pending → Confirmed → Completed).
              </p>
            </div>

            <button
              id="refresh-staff-orders-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={loadStaffOrders}
              disabled={loadingOrders}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <RefreshCw size={14} className={loadingOrders ? 'animate-spin' : ''} />
              <span>{loadingOrders ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>

          {/* Status Filters */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            {[
              { key: 'all', label: `All Orders (${orderStatusCounts.all})` },
              { key: 'pending', label: `Pending (${orderStatusCounts.pending})` },
              { key: 'confirmed', label: `Confirmed (${orderStatusCounts.confirmed})` },
              { key: 'completed', label: `Completed (${orderStatusCounts.completed})` },
              { key: 'cancelled', label: `Cancelled (${orderStatusCounts.cancelled})` }
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                className={`btn btn-sm ${orderStatusFilter === f.key ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOrderStatusFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {ordersError && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
              <AlertCircle size={18} />
              <span>{ordersError}</span>
            </div>
          )}

          {orderActionSuccess && (
            <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
              <CheckCircle2 size={18} />
              <span>{orderActionSuccess}</span>
            </div>
          )}

          {loadingOrders && staffOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
              Loading student and faculty orders...
            </div>
          ) : filteredStaffOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)', background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)' }}>
              <Receipt size={36} style={{ color: 'var(--text-dim)', margin: '0 auto 0.75rem' }} />
              <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)', marginBottom: '0.3rem' }}>
                No Orders Found
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                {orderStatusFilter === 'all'
                  ? 'No orders have been placed by students or faculty yet.'
                  : `No orders with status "${orderStatusFilter}".`}
              </div>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Student / Faculty</th>
                    <th>Email</th>
                    <th>Food Item</th>
                    <th>Quantity</th>
                    <th>Total Amount</th>
                    <th>Order Date & Time</th>
                    <th>Order Status</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaffOrders.map((order) => (
                    <tr key={order._id}>
                      <td>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-main)', fontWeight: 600 }}>
                          {order._id}
                        </div>
                        {order.couponCode && (
                          <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--color-accent-cyan)' }}>
                            {order.couponCode}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{order.user?.name || 'Unknown User'}</div>
                        <span
                          className={`badge ${order.user?.role === 'faculty' ? 'badge-faculty' : 'badge-student'}`}
                          style={{ fontSize: '0.65rem', padding: '0.1rem 0.45rem', marginTop: '0.2rem' }}
                        >
                          {order.user?.role === 'faculty' ? 'Faculty' : 'Student'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        {order.user?.email || '—'}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {order.foodItem?.name || 'Unknown Item'}
                      </td>
                      <td>
                        {order.quantity} {order.foodItem?.portionUnit || 'portion'}(s)
                      </td>
                      <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                        ₹{order.totalAmount}
                      </td>
                      <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        <div>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</div>
                        {order.pickupDate && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-dim)' }}>
                            Pickup: {new Date(order.pickupDate).toISOString().split('T')[0]}
                          </div>
                        )}
                      </td>
                      <td>{getOrderStatusBadge(order.status)}</td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {order.status === 'pending' ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                            disabled={updatingOrderId === order._id}
                            onClick={() => handleUpdateOrderStatus(order._id, 'confirmed')}
                          >
                            {updatingOrderId === order._id ? 'Updating...' : 'Confirm Order'}
                          </button>
                        ) : order.status === 'confirmed' ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                            disabled={updatingOrderId === order._id}
                            onClick={() => handleUpdateOrderStatus(order._id, 'completed')}
                          >
                            {updatingOrderId === order._id ? 'Updating...' : 'Mark Completed'}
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
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditItemCategory(val);
                        if (['Breakfast', 'Lunch', 'Snacks', 'Dinner'].includes(val)) {
                          setEditItemServingPeriod(val);
                        }
                      }}
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Serving Period *</label>
                    <select
                      className="form-select"
                      value={editItemServingPeriod}
                      onChange={(e) => setEditItemServingPeriod(e.target.value)}
                    >
                      {servingPeriodOptions.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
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
                  <label className="form-label">Description / Ingredients</label>
                  <textarea
                    className="form-input"
                    rows="3"
                    value={editItemDescription}
                    onChange={(e) => setEditItemDescription(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Availability Status *</label>
                  <select
                    className="form-select"
                    value={editItemIsAvailable ? 'true' : 'false'}
                    onChange={(e) => setEditItemIsAvailable(e.target.value === 'true')}
                  >
                    <option value="true">Available (Visible in ordering menu & Daily Food Entry)</option>
                    <option value="false">Unavailable (Hidden from ordering menu & Daily Food Entry)</option>
                  </select>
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

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Serving Period *</label>
                    <select
                      className="form-select"
                      value={editRecordPeriod}
                      onChange={(e) => setEditRecordPeriod(e.target.value)}
                    >
                      <option value="Breakfast">Breakfast</option>
                      <option value="Lunch">Lunch</option>
                      <option value="Snacks">Snacks</option>
                      <option value="Dinner">Dinner</option>
                      <option value="All-Day">All-Day</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Record Status *</label>
                    <select
                      className="form-select"
                      value={editRecordStatus}
                      onChange={(e) => setEditRecordStatus(e.target.value)}
                    >
                      <option value="draft">Draft (In Progress)</option>
                      <option value="finalized">Finalized (Session Closed)</option>
                    </select>
                  </div>
                </div>

                <div className="staff-form-row-3" style={{ marginBottom: '1rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Quantity Prepared *</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={editRecordPrep}
                      onChange={(e) => setEditRecordPrep(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Quantity Sold *</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={editRecordSold}
                      onChange={(e) => setEditRecordSold(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>Quantity Discarded *</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={editRecordDiscarded}
                      readOnly
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', cursor: 'not-allowed' }}
                      required
                    />
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                      Auto-calculated: Prepared − Sold
                    </span>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Disposal Reason</label>
                  <select
                    className="form-select"
                    value={editRecordReason}
                    onChange={(e) => setEditRecordReason(e.target.value)}
                  >
                    <option value="">None / Not Discarded</option>
                    <option value="Over-prepared Batch">Over-prepared Batch</option>
                    <option value="End of Day Spoilage">End of Day Spoilage</option>
                    <option value="Cooking / Temperature Issue">Cooking / Temperature Issue</option>
                    <option value="Customer Plate Return">Customer Plate Return</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {(() => {
                  const p = parseInt(editRecordPrep, 10);
                  const s = parseInt(editRecordSold, 10);
                  const d = parseInt(editRecordDiscarded, 10) || 0;
                  const valid = !isNaN(p) && p >= 0 && !isNaN(s) && s >= 0 && !isNaN(d) && d >= 0;
                  const soldExceeded = valid && s > p;
                  const discExceededPrep = valid && d > p;
                  const l = valid && !soldExceeded ? p - s : 0;
                  const discExceededLeftover = valid && !soldExceeded && d > l;
                  const dRate = valid && p > 0 && !soldExceeded && !discExceededPrep ? ((d / p) * 100).toFixed(1) : '0.0';

                  return (
                    valid && (
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--border-subtle)', fontSize: '0.85rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', marginBottom: '0.4rem' }}>
                          <div><span style={{ color: 'var(--text-muted)' }}>Sold:</span> <strong>{s}</strong></div>
                          <div><span style={{ color: 'var(--text-muted)' }}>Food Waste %:</span> <strong style={{ color: parseFloat(dRate) >= 20 ? 'var(--color-accent-rose)' : 'var(--text-main)' }}>{d} ({dRate}%)</strong></div>
                        </div>
                        {p < 0 || s < 0 ? (
                          <div style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>
                            Quantities cannot be negative.
                          </div>
                        ) : soldExceeded ? (
                          <div style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>
                            Sold quantity cannot exceed prepared quantity ({p}).
                          </div>
                        ) : null}
                      </div>
                    )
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
