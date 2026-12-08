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
  resolveFoodImage,
  getFoodAvailabilityMeta,
  readAndCompressFoodImage,
  MEAL_PERIOD_OPTIONS,
  PORTION_UNIT_SUGGESTIONS,
  getOrderPickupWindow
} from '../../utils/foodUtils';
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
  RefreshCw,
  Image as ImageIcon
} from 'lucide-react';

const StaffDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('menu'); // 'menu' | 'orders' | 'entry' | 'summary' | 'recommendations' | 'import'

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
  const [newItemServingPeriod, setNewItemServingPeriod] = useState('Breakfast');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('Plate');
  const [newItemPortions, setNewItemPortions] = useState('');
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemImage, setNewItemImage] = useState('');
  const [newItemImageUploading, setNewItemImageUploading] = useState(false);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [menuMsg, setMenuMsg] = useState('');
  const [menuError, setMenuError] = useState('');
  const [creatingItem, setCreatingItem] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);

  // Menu Search & Filter
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilterPeriod, setMenuFilterPeriod] = useState('All');
  const [menuFilterAvailability, setMenuFilterAvailability] = useState('All');

  // Edit Food Item Modal State
  const [editFoodModalItem, setEditFoodModalItem] = useState(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemServingPeriod, setEditItemServingPeriod] = useState('Breakfast');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemUnit, setEditItemUnit] = useState('Plate');
  const [editItemPortions, setEditItemPortions] = useState('');
  const [editItemDescription, setEditItemDescription] = useState('');
  const [editItemImage, setEditItemImage] = useState('');
  const [editItemImageUploading, setEditItemImageUploading] = useState(false);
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
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [orderActionSuccess, setOrderActionSuccess] = useState('');
  const [viewOrderModalItem, setViewOrderModalItem] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [selectedNextStatus, setSelectedNextStatus] = useState('');

  // Meal Periods list
  const servingPeriodOptions = MEAL_PERIOD_OPTIONS;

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
        if (typeof res.lowStockThreshold === 'number') {
          setLowStockThreshold(res.lowStockThreshold);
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
    } else if (activeTab === 'menu') {
      loadFoodItems();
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

  const formatServiceDateDDMMYYYY = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '—';
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return formatOrderDateOnly(dateStr);
  };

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

  // Live whole-number validation and contextual guidance for Food Waste Entry
  const isWholeNumberInput = (val) => /^\d+$/.test(String(val ?? '').trim());
  const prepIsWhole = quantityPrepared !== '' && isWholeNumberInput(quantityPrepared);
  const soldIsWhole = quantitySold !== '' && isWholeNumberInput(quantitySold);
  const discardedIsWhole = discardedQuantity === '' || isWholeNumberInput(discardedQuantity);

  const prepNum = prepIsWhole ? parseInt(quantityPrepared, 10) : NaN;
  const soldNum = soldIsWhole ? parseInt(quantitySold, 10) : NaN;
  const discardedNum = discardedQuantity === ''
    ? 0
    : (discardedIsWhole ? parseInt(discardedQuantity, 10) : NaN);

  const isInvalidPrep = quantityPrepared !== '' && (!prepIsWhole || prepNum <= 0);
  const isInvalidSold = quantitySold !== '' && (!soldIsWhole || soldNum < 0);
  const isInvalidDiscarded = discardedQuantity !== '' && (!discardedIsWhole || discardedNum < 0);
  const hasValidPrepAndSold = prepIsWhole && soldIsWhole && prepNum > 0 && soldNum >= 0;
  const isSoldExceeding = hasValidPrepAndSold && soldNum > prepNum;
  const maxAllowedDiscarded = hasValidPrepAndSold && !isSoldExceeding ? Math.max(0, prepNum - soldNum) : null;
  const isDiscardedExceeding =
    maxAllowedDiscarded !== null && !isInvalidDiscarded && !isNaN(discardedNum) && discardedNum > maxAllowedDiscarded;

  const hasQuantityValidationError =
    isInvalidPrep || isInvalidSold || isInvalidDiscarded || isSoldExceeding || isDiscardedExceeding;

  const discardedGuidance = (() => {
    if (hasQuantityValidationError || isNaN(discardedNum) || discardedNum <= 0) return '';
    if (hasValidPrepAndSold && prepNum > 0 && discardedNum / prepNum >= 0.2) {
      return 'Significant food waste recorded for this batch. Consider reducing prepared portions or adjusting batch timing for the next service.';
    }
    return 'Actual discarded portions will be logged for this item. Review serving demand and portion control to minimize future leftovers.';
  })();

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

    if (!recordDate) {
      setFormError('Please select a valid Service Date.');
      return;
    }

    if (!['Breakfast', 'Lunch', 'Snacks'].includes(servingPeriod)) {
      setFormError('Serving Period must be Breakfast, Lunch, or Snacks.');
      return;
    }

    if (!selectedFoodItem) {
      setFormError('Please select a food item.');
      return;
    }

    if (quantityPrepared === '' || !prepIsWhole || isNaN(prepNum) || prepNum <= 0) {
      setFormError('Prepared quantity must be a positive whole number (at least 1).');
      return;
    }

    if (quantitySold === '' || !soldIsWhole || isNaN(soldNum) || soldNum < 0) {
      setFormError('Sold quantity must be a non-negative whole number.');
      return;
    }

    if (soldNum > prepNum) {
      setFormError(`Sold quantity (${soldNum}) cannot exceed prepared quantity (${prepNum}).`);
      return;
    }

    if (discardedQuantity !== '' && (!discardedIsWhole || isNaN(discardedNum) || discardedNum < 0)) {
      setFormError('Actual discarded quantity must be a non-negative whole number.');
      return;
    }

    const actualDiscarded = isNaN(discardedNum) ? 0 : discardedNum;
    const maxUnsold = prepNum - soldNum;
    if (actualDiscarded > maxUnsold) {
      setFormError(`Actual discarded quantity (${actualDiscarded}) cannot exceed unsold portions (${maxUnsold}).`);
      return;
    }

    try {
      setSubmittingRecord(true);
      const payload = {
        date: recordDate,
        foodItem: selectedFoodItem,
        servingPeriod,
        quantityPrepared: prepNum,
        quantitySold: soldNum,
        discardedQuantity: actualDiscarded,
        disposalReason,
        status: recordStatus,
        notes
      };

      const res = await dailyRecordService.create(payload);
      if (res.success) {
        const savedItem = availableFoodItems.find((i) => i._id === selectedFoodItem);
        const statusLabel = recordStatus === 'finalized' ? 'Submitted' : 'Draft';
        setFormSuccess(
          `Food waste record saved (${statusLabel}) for ${savedItem?.name || 'selected item'} on ${formatServiceDateDDMMYYYY(recordDate)} — Prepared: ${prepNum}, Sold: ${soldNum}, Discarded: ${actualDiscarded}.`
        );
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
      setFormError(err.message || 'Failed to save food waste record. Please verify inputs and try again.');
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

  // Handle Image Selection for Add / Edit Food Item
  const handleImageFileSelect = async (e, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (isEdit) {
        setEditItemImageUploading(true);
        setEditItemError('');
      } else {
        setNewItemImageUploading(true);
        setMenuError('');
      }
      const dataUrl = await readAndCompressFoodImage(file);
      if (isEdit) {
        setEditItemImage(dataUrl);
      } else {
        setNewItemImage(dataUrl);
      }
    } catch (err) {
      if (isEdit) {
        setEditItemError(err.message || 'Invalid image selected.');
      } else {
        setMenuError(err.message || 'Invalid image selected.');
      }
    } finally {
      if (isEdit) {
        setEditItemImageUploading(false);
      } else {
        setNewItemImageUploading(false);
      }
      e.target.value = '';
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

    const trimmedUnit = newItemUnit.trim();
    if (!trimmedUnit) {
      setMenuError('Portion unit is required.');
      return;
    }

    const portionsNum = Number(newItemPortions);
    if (newItemPortions === '' || !Number.isInteger(portionsNum) || portionsNum < 0) {
      setMenuError('Available portions must be a non-negative whole number.');
      return;
    }

    try {
      setCreatingItem(true);
      const res = await foodItemService.create({
        name: trimmedName,
        servingPeriod: newItemServingPeriod,
        price: parseFloat(newItemPrice),
        portionUnit: trimmedUnit,
        availablePortions: portionsNum,
        description: newItemDescription.trim(),
        image: newItemImage.trim()
      });
      if (res.success && res.data) {
        const statusMeta = getFoodAvailabilityMeta(res.data, lowStockThreshold);
        setMenuMsg(`"${res.data.name}" added to menu successfully (${statusMeta.status} — ${portionsNum} portions).`);
        setNewItemName('');
        setNewItemPrice('');
        setNewItemPortions('');
        setNewItemDescription('');
        setNewItemUnit('Plate');
        setNewItemServingPeriod('Breakfast');
        setNewItemImage('');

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
    const resolvedPeriod = servingPeriodOptions.includes(item.servingPeriod)
      ? item.servingPeriod
      : (servingPeriodOptions.includes(item.category) ? item.category : 'Lunch');
    setEditItemServingPeriod(resolvedPeriod);
    setEditItemPrice(item.price !== undefined ? item.price.toString() : '');
    setEditItemUnit(item.portionUnit || 'Plate');
    setEditItemPortions(
      typeof item.availablePortions === 'number'
        ? item.availablePortions.toString()
        : (item.isAvailable ? '20' : '0')
    );
    setEditItemDescription(item.description || '');
    setEditItemImage(item.image || '');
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

    const trimmedUnit = editItemUnit.trim();
    if (!trimmedUnit) {
      setEditItemError('Portion unit is required.');
      return;
    }

    const portionsNum = Number(editItemPortions);
    if (editItemPortions === '' || !Number.isInteger(portionsNum) || portionsNum < 0) {
      setEditItemError('Available portions must be a non-negative whole number.');
      return;
    }

    try {
      setSavingEditItem(true);
      const res = await foodItemService.update(editFoodModalItem._id, {
        name: trimmedName,
        servingPeriod: editItemServingPeriod,
        price: parseFloat(editItemPrice),
        portionUnit: trimmedUnit,
        availablePortions: portionsNum,
        description: editItemDescription.trim(),
        image: editItemImage.trim()
      });

      if (res.success && res.data) {
        const statusMeta = getFoodAvailabilityMeta(res.data, lowStockThreshold);
        setMenuMsg(`Food item "${res.data.name}" updated (${statusMeta.status} — ${portionsNum} portions).`);
        setEditFoodModalItem(null);
        await loadFoodItems();
      }
    } catch (err) {
      setEditItemError(err.message || 'Failed to update food item.');
    } finally {
      setSavingEditItem(false);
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
    const matchesSearch = item.name.toLowerCase().includes(menuSearch.toLowerCase());
    const itemPeriod = item.servingPeriod || item.category || 'Lunch';
    const matchesPeriod = menuFilterPeriod === 'All' || itemPeriod === menuFilterPeriod;
    const availabilityStatus = getFoodAvailabilityMeta(item, lowStockThreshold).status;
    const matchesAvail =
      menuFilterAvailability === 'All' || availabilityStatus === menuFilterAvailability;
    return matchesSearch && matchesPeriod && matchesAvail;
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
        setViewOrderModalItem((prev) => (prev && prev._id === orderId ? res.order : prev));
        setOrderActionSuccess(`Order ${res.order.couponCode || orderId} status updated to ${newStatus}.`);
        loadFoodItems();
        return true;
      }
      return false;
    } catch (err) {
      setOrdersError(err.message || 'Failed to update order status.');
      return false;
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const getNextAllowedOrderStatus = (currentStatus) => {
    if (currentStatus === 'pending') return 'confirmed';
    if (currentStatus === 'confirmed') return 'completed';
    return null;
  };

  const openUpdateStatusModal = (order) => {
    const nextStatus = getNextAllowedOrderStatus(order?.status);
    if (!nextStatus) return;
    setOrdersError('');
    setStatusModalOrder(order);
    setSelectedNextStatus(nextStatus);
  };

  const handleConfirmStatusUpdate = async (e) => {
    e.preventDefault();
    if (!statusModalOrder || !selectedNextStatus) return;
    const updated = await handleUpdateOrderStatus(statusModalOrder._id, selectedNextStatus);
    if (updated) {
      setStatusModalOrder(null);
      setSelectedNextStatus('');
    }
  };

  const getOrderISTParts = (dateInput) => {
    if (!dateInput) return null;
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return null;

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h12'
    }).formatToParts(d);

    const map = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = part.value;
      }
    }
    return map;
  };

  const formatOrderDateOnly = (dateInput) => {
    const map = getOrderISTParts(dateInput);
    if (!map) return '—';
    return `${map.day}/${map.month}/${map.year}`;
  };

  const formatOrderDateTime = (dateInput) => {
    const map = getOrderISTParts(dateInput);
    if (!map) return '—';
    const dayPeriod = (map.dayPeriod || '').toUpperCase();
    return `${map.day}/${map.month}/${map.year}, ${map.hour}:${map.minute} ${dayPeriod}`;
  };

  // Filtered Orders for Staff Order Management & History
  const filteredStaffOrders = useMemo(() => {
    const query = orderSearchQuery.trim().toLowerCase();
    return staffOrders.filter((o) => {
      const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      const orderIdStr = (o._id || '').toLowerCase();
      const couponStr = (o.couponCode || '').toLowerCase();
      const customerName = (o.user?.name || '').toLowerCase();
      const foodName = (o.foodItem?.name || '').toLowerCase();

      return (
        orderIdStr.includes(query) ||
        couponStr.includes(query) ||
        customerName.includes(query) ||
        foodName.includes(query)
      );
    });
  }, [staffOrders, orderStatusFilter, orderSearchQuery]);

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
          <div className="card" style={{ padding: '1.5rem' }}>
            <div style={{ marginBottom: '1.35rem' }}>
              <h2 style={{ fontSize: '1.3rem', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <ClipboardList size={20} color="var(--color-primary)" />
                <span>Log Daily Food Preparation &amp; Waste</span>
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0, lineHeight: 1.45 }}>
                Record prepared, sold, and actual discarded portions for each meal service.
              </p>
            </div>

            {formError && (
              <div className="alert alert-error" style={{ marginBottom: '1.15rem' }}>
                <AlertCircle size={18} />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="alert alert-success" style={{ marginBottom: '1.15rem' }}>
                <CheckCircle2 size={18} />
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleRecordSubmit} noValidate>
              <div className="staff-form-row-2" style={{ marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                    <label className="form-label" htmlFor="waste-service-date" style={{ marginBottom: 0 }}>
                      Service Date *
                    </label>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--color-primary)' }}>
                      {formatServiceDateDDMMYYYY(recordDate)}
                    </span>
                  </div>
                  <input
                    id="waste-service-date"
                    type="date"
                    className="form-input"
                    style={{ minHeight: '42px' }}
                    value={recordDate}
                    onChange={(e) => {
                      setRecordDate(e.target.value);
                      loadDailySummary(e.target.value);
                    }}
                    required
                  />
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '0.3rem' }}>
                    Displayed format: DD/MM/YYYY
                  </span>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-serving-period" style={{ marginBottom: '0.4rem' }}>
                    Serving Period *
                  </label>
                  <select
                    id="waste-serving-period"
                    className="form-select"
                    style={{ minHeight: '42px' }}
                    value={servingPeriod}
                    onChange={(e) => setServingPeriod(e.target.value)}
                    required
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Snacks">Snacks</option>
                  </select>
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '0.3rem' }}>
                    Meal session (Breakfast, Lunch, or Snacks)
                  </span>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.1rem' }}>
                <label className="form-label" htmlFor="waste-food-item" style={{ marginBottom: '0.4rem' }}>
                  Food Item *
                </label>
                {loadingItems ? (
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>
                    Loading available food items...
                  </div>
                ) : availableFoodItems.length === 0 ? (
                  <div>
                    <select id="waste-food-item" className="form-select" style={{ minHeight: '42px' }} disabled value="">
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
                    id="waste-food-item"
                    className="form-select"
                    style={{ minHeight: '42px' }}
                    value={selectedFoodItem}
                    onChange={(e) => setSelectedFoodItem(e.target.value)}
                    required
                  >
                    <option value="" disabled>-- Select Food Item --</option>
                    {availableFoodItems.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name} — ₹{item.price}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="staff-form-row-3" style={{ marginBottom: '1.1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-qty-prepared" style={{ marginBottom: '0.4rem' }}>
                    Prepared Qty *
                  </label>
                  <input
                    id="waste-qty-prepared"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    className="form-input"
                    style={{ minHeight: '42px' }}
                    placeholder="e.g. 50"
                    value={quantityPrepared}
                    onChange={(e) => setQuantityPrepared(e.target.value)}
                    required
                  />
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '0.3rem' }}>
                    Positive whole number
                  </span>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-qty-sold" style={{ color: 'var(--color-primary)', fontWeight: 600, marginBottom: '0.4rem' }}>
                    Sold Qty *
                  </label>
                  <input
                    id="waste-qty-sold"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    className="form-input"
                    style={{ minHeight: '42px' }}
                    placeholder="e.g. 42"
                    value={quantitySold}
                    onChange={(e) => setQuantitySold(e.target.value)}
                    required
                  />
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '0.3rem' }}>
                    0 up to prepared qty
                  </span>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-qty-discarded" style={{ color: 'var(--color-accent-rose)', fontWeight: 600, marginBottom: '0.4rem' }}>
                    Actual Discarded *
                  </label>
                  <input
                    id="waste-qty-discarded"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    className="form-input"
                    style={{ minHeight: '42px' }}
                    placeholder="e.g. 0"
                    value={discardedQuantity}
                    onChange={(e) => setDiscardedQuantity(e.target.value)}
                    required
                  />
                  <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '0.3rem' }}>
                    Actual portions thrown away
                  </span>
                </div>
              </div>

              <div className="staff-form-row-2" style={{ marginBottom: '1.1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-disposal-reason" style={{ marginBottom: '0.4rem' }}>
                    Disposal Reason
                  </label>
                  <select
                    id="waste-disposal-reason"
                    className="form-select"
                    style={{ minHeight: '42px' }}
                    value={disposalReason}
                    onChange={(e) => setDisposalReason(e.target.value)}
                  >
                    <option value="">None / Not Discarded</option>
                    <option value="Overcooked">Overcooked</option>
                    <option value="Spoiled">Spoiled</option>
                    <option value="Expired">Expired</option>
                    <option value="Unsold">Unsold</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="waste-record-status" style={{ marginBottom: '0.4rem' }}>
                    Record Status
                  </label>
                  <select
                    id="waste-record-status"
                    className="form-select"
                    style={{ minHeight: '42px' }}
                    value={recordStatus}
                    onChange={(e) => setRecordStatus(e.target.value)}
                  >
                    <option value="draft">Draft</option>
                    <option value="finalized">Submitted</option>
                  </select>
                </div>
              </div>

              {/* Inline Numeric Validation & Contextual Guidance for Discarded Quantity */}
              {isInvalidPrep ? (
                <div className="alert alert-error" style={{ marginBottom: '1.1rem', padding: '0.65rem 0.85rem' }}>
                  <AlertCircle size={16} />
                  <span>Prepared quantity must be a positive whole number (at least 1).</span>
                </div>
              ) : isInvalidSold ? (
                <div className="alert alert-error" style={{ marginBottom: '1.1rem', padding: '0.65rem 0.85rem' }}>
                  <AlertCircle size={16} />
                  <span>Sold quantity must be a non-negative whole number.</span>
                </div>
              ) : isSoldExceeding ? (
                <div className="alert alert-error" style={{ marginBottom: '1.1rem', padding: '0.65rem 0.85rem' }}>
                  <AlertCircle size={16} />
                  <span>Sold quantity ({soldNum}) cannot exceed prepared quantity ({prepNum}).</span>
                </div>
              ) : isInvalidDiscarded ? (
                <div className="alert alert-error" style={{ marginBottom: '1.1rem', padding: '0.65rem 0.85rem' }}>
                  <AlertCircle size={16} />
                  <span>Actual discarded quantity must be a non-negative whole number.</span>
                </div>
              ) : isDiscardedExceeding ? (
                <div className="alert alert-error" style={{ marginBottom: '1.1rem', padding: '0.65rem 0.85rem' }}>
                  <AlertCircle size={16} />
                  <span>Actual discarded quantity ({discardedNum}) cannot exceed remaining unsold portions ({maxAllowedDiscarded}).</span>
                </div>
              ) : discardedGuidance && (
                <div
                  style={{
                    marginBottom: '1.1rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.6rem',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.28)',
                    color: 'var(--color-accent-emerald)',
                    fontSize: '0.84rem',
                    lineHeight: 1.45
                  }}
                >
                  <Lightbulb size={16} style={{ marginTop: '0.12rem', flexShrink: 0 }} />
                  <div>
                    <div><strong>Guidance ({discardedNum} discarded):</strong> {discardedGuidance}</div>
                    {!disposalReason && (
                      <div style={{ marginTop: '0.25rem', color: 'var(--text-muted)', fontSize: '0.79rem' }}>
                        Tip: Choose a Disposal Reason above to categorize why these portions were discarded.
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label" htmlFor="waste-notes" style={{ marginBottom: '0.4rem' }}>
                  Notes / Remarks (Optional)
                </label>
                <input
                  id="waste-notes"
                  type="text"
                  className="form-input"
                  style={{ minHeight: '42px' }}
                  placeholder="e.g. Rainy morning, special event, late batch"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                id="save-food-waste-btn"
                type="submit"
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: '0.78rem 1.15rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  fontWeight: 600
                }}
                disabled={submittingRecord || hasQuantityValidationError}
              >
                <Save size={16} />
                <span>
                  {submittingRecord
                    ? 'Saving Food Waste Record...'
                    : `Save Food Waste Record (${recordStatus === 'finalized' ? 'Submitted' : 'Draft'})`}
                </span>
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

      {/* TAB 5: Food Item Management (Manual Food Item Entry, Edit, Delete, Smart Availability) */}
      {activeTab === 'menu' && (
        <div className="staff-menu-split">
          {/* Add New Food Item Form */}
          <div className="card" style={{ padding: '1.5rem' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PlusCircle size={20} color="var(--color-primary)" />
              <span>Add Food Item</span>
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', lineHeight: 1.45, marginBottom: '1.25rem' }}>
              Add a canteen dish with available portions. Availability updates automatically based on stock.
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
                <label className="form-label" htmlFor="new-food-name">Food Name *</label>
                <input
                  id="new-food-name"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Poha, Idli Sambar, Misal Pav, Thali"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  required
                />
              </div>

              <div className="staff-form-row-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="new-food-period">Meal Period *</label>
                  <select
                    id="new-food-period"
                    className="form-select"
                    value={newItemServingPeriod}
                    onChange={(e) => setNewItemServingPeriod(e.target.value)}
                    required
                  >
                    {servingPeriodOptions.map((period) => (
                      <option key={period} value={period}>{period}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="new-food-price">Price (₹) *</label>
                  <input
                    id="new-food-price"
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
              </div>

              <div className="staff-form-row-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="new-food-unit">Portion Unit *</label>
                  <input
                    id="new-food-unit"
                    type="text"
                    list="portion-unit-suggestions"
                    className="form-input"
                    placeholder="Plate, Bowl, Piece, Glass"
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

                <div className="form-group">
                  <label className="form-label" htmlFor="new-food-portions">Available Portions *</label>
                  <input
                    id="new-food-portions"
                    type="number"
                    min="0"
                    step="1"
                    className="form-input"
                    placeholder="e.g. 30"
                    value={newItemPortions}
                    onChange={(e) => setNewItemPortions(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Live Smart Availability Status Preview */}
              {newItemPortions !== '' && !Number.isNaN(Number(newItemPortions)) && Number(newItemPortions) >= 0 && (() => {
                const previewMeta = getFoodAvailabilityMeta(
                  { availablePortions: parseInt(newItemPortions, 10), isAvailable: parseInt(newItemPortions, 10) > 0 },
                  lowStockThreshold
                );
                return (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.6rem 0.85rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      marginBottom: '1rem',
                      fontSize: '0.82rem'
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)' }}>Auto Availability Status:</span>
                    <span className={`badge ${previewMeta.badgeClass}`} style={previewMeta.badgeStyle}>
                      {previewMeta.status}
                    </span>
                  </div>
                );
              })()}

              <div className="form-group">
                <label className="form-label" htmlFor="new-food-desc">Description (Optional)</label>
                <input
                  id="new-food-desc"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Steamed flattened rice with onions, spices & peanuts"
                  value={newItemDescription}
                  onChange={(e) => setNewItemDescription(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.35rem' }}>
                <label className="form-label" htmlFor="new-food-image-url">Food Image (Optional)</label>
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
                    className="btn btn-secondary btn-sm"
                    style={{ cursor: 'pointer', flexShrink: 0 }}
                  >
                    <ImageIcon size={14} />
                    <span>{newItemImageUploading ? 'Processing...' : 'Upload Image'}</span>
                  </label>
                  {newItemImage && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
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
                  className="form-input"
                  placeholder="Or paste image URL (https://...)"
                  value={newItemImage.startsWith('data:') ? '' : newItemImage}
                  onChange={(e) => setNewItemImage(e.target.value)}
                />
                {newItemImage && (
                  <div
                    style={{
                      marginTop: '0.65rem',
                      borderRadius: 'var(--radius-md)',
                      overflow: 'hidden',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-elevated)',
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
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.75rem 1rem' }}
                disabled={creatingItem || newItemImageUploading}
              >
                {creatingItem ? (
                  <span>Saving Food Item...</span>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Save Food Item</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Current Food Items Catalog Table */}
          <div className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <Utensils size={18} color="var(--color-primary)" />
                  <span>Food Item Catalog ({foodItems.length})</span>
                </h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                  Smart availability: 0 = Sold Out, 1–{lowStockThreshold} = Low Stock, &gt;{lowStockThreshold} = Available.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ width: '180px', padding: '0.45rem 0.75rem', fontSize: '0.85rem' }}
                  placeholder="Search food name..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                />

                <select
                  className="form-select"
                  style={{ width: 'auto', padding: '0.45rem 0.75rem', fontSize: '0.85rem' }}
                  value={menuFilterPeriod}
                  onChange={(e) => setMenuFilterPeriod(e.target.value)}
                >
                  <option value="All">All Meal Periods</option>
                  {servingPeriodOptions.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>

                <select
                  className="form-select"
                  style={{ width: 'auto', padding: '0.45rem 0.75rem', fontSize: '0.85rem' }}
                  value={menuFilterAvailability}
                  onChange={(e) => setMenuFilterAvailability(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Available">Available</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Sold Out">Sold Out</option>
                </select>
              </div>
            </div>

            <div className="table-responsive">
              <table className="data-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ width: '76px', padding: '0.85rem 0.9rem' }}>Food Image</th>
                    <th style={{ minWidth: '190px', padding: '0.85rem 0.9rem' }}>Food Name</th>
                    <th style={{ width: '125px', padding: '0.85rem 0.9rem' }}>Meal Period</th>
                    <th style={{ width: '115px', padding: '0.85rem 0.9rem' }}>Price</th>
                    <th style={{ width: '150px', textAlign: 'center', padding: '0.85rem 0.9rem' }}>Available Portions</th>
                    <th style={{ width: '150px', padding: '0.85rem 0.9rem' }}>Availability Status</th>
                    <th style={{ width: '175px', textAlign: 'center', padding: '0.85rem 0.9rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFoodItems.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                        No food items match the search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredFoodItems.map((item) => {
                      const imgSrc = resolveFoodImage(item);
                      const availMeta = getFoodAvailabilityMeta(item, lowStockThreshold);
                      const mealPeriod = item.servingPeriod || item.category || 'Lunch';

                      return (
                        <tr key={item._id}>
                          <td style={{ verticalAlign: 'middle', padding: '0.85rem 0.9rem' }}>
                            <div
                              style={{
                                width: '44px',
                                height: '44px',
                                borderRadius: 'var(--radius-sm)',
                                overflow: 'hidden',
                                background: 'var(--bg-elevated)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--color-primary)'
                              }}
                            >
                              {imgSrc ? (
                                <img
                                  src={imgSrc}
                                  alt={item.name}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                />
                              ) : (
                                <Utensils size={16} />
                              )}
                            </div>
                          </td>
                          <td style={{ verticalAlign: 'middle', padding: '0.85rem 0.9rem' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{item.name}</div>
                            {item.description && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', maxWidth: '250px', marginTop: '0.15rem', lineHeight: 1.4 }}>
                                {item.description}
                              </div>
                            )}
                          </td>
                          <td style={{ verticalAlign: 'middle', whiteSpace: 'nowrap', padding: '0.85rem 0.9rem' }}>
                            <span className="badge badge-faculty">{mealPeriod}</span>
                          </td>
                          <td style={{ verticalAlign: 'middle', whiteSpace: 'nowrap', padding: '0.85rem 0.9rem' }}>
                            <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                              ₹{item.price}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', textTransform: 'capitalize' }}>
                              per {item.portionUnit || 'Plate'}
                            </div>
                          </td>
                          <td style={{ verticalAlign: 'middle', textAlign: 'center', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', padding: '0.85rem 0.9rem' }}>
                            {typeof item.availablePortions === 'number' ? item.availablePortions : '—'}
                          </td>
                          <td style={{ verticalAlign: 'middle', whiteSpace: 'nowrap', padding: '0.85rem 0.9rem' }}>
                            <span className={`badge ${availMeta.badgeClass}`} style={availMeta.badgeStyle}>
                              {availMeta.status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap', padding: '0.85rem 0.9rem' }}>
                            <div style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'center' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEditItemModal(item)}
                                title="Edit Food Item"
                                style={{ padding: '0.38rem 0.7rem', fontSize: '0.8rem' }}
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDeleteFoodItem(item)}
                                disabled={deletingItemId === item._id}
                                title="Delete Food Item"
                                style={{ padding: '0.38rem 0.7rem', fontSize: '0.8rem' }}
                              >
                                <Trash2 size={14} />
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
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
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

          {/* Dynamic Order Search Bar */}
          <div style={{ position: 'relative', marginBottom: '1.25rem', maxWidth: '460px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '0.85rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-dim)',
                pointerEvents: 'none'
              }}
            />
            <input
              id="staff-order-search-input"
              type="text"
              className="form-input"
              style={{ paddingLeft: '2.35rem', paddingRight: orderSearchQuery ? '2.25rem' : undefined }}
              placeholder="Search by Order ID, Student/Faculty name, or Food Item..."
              value={orderSearchQuery}
              onChange={(e) => setOrderSearchQuery(e.target.value)}
            />
            {orderSearchQuery && (
              <button
                type="button"
                aria-label="Clear order search"
                onClick={() => setOrderSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '0.65rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0.2rem'
                }}
              >
                <X size={15} />
              </button>
            )}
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
                {orderSearchQuery.trim()
                  ? `No orders match "${orderSearchQuery.trim()}".`
                  : orderStatusFilter === 'all'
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
                    <th>Pickup Window</th>
                    <th>Order Status</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaffOrders.map((order) => {
                    const nextStatus = getNextAllowedOrderStatus(order.status);
                    return (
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
                          <div>{formatOrderDateOnly(order.createdAt)}</div>
                        </td>
                        <td style={{ fontSize: '0.84rem', whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--color-primary)' }}>
                          {getOrderPickupWindow(order)}
                        </td>
                        <td>{getOrderStatusBadge(order.status)}</td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '0.45rem', alignItems: 'center', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.32rem 0.65rem', fontSize: '0.78rem' }}
                              onClick={() => setViewOrderModalItem(order)}
                            >
                              <Eye size={14} />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{
                                padding: '0.32rem 0.65rem',
                                fontSize: '0.78rem',
                                ...(nextStatus
                                  ? {}
                                  : { opacity: 0.45, cursor: 'not-allowed' })
                              }}
                              disabled={!nextStatus || updatingOrderId === order._id}
                              title={
                                nextStatus
                                  ? `Update status (${order.status} → ${nextStatus})`
                                  : `Order is ${order.status} and cannot be modified`
                              }
                              onClick={() => openUpdateStatusModal(order)}
                            >
                              <RefreshCw size={13} />
                              <span>{updatingOrderId === order._id ? 'Updating...' : 'Update Status'}</span>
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

      {/* VIEW ORDER DETAILS MODAL */}
      {viewOrderModalItem && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Receipt size={18} color="var(--color-primary)" />
                <span>Order Details</span>
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setViewOrderModalItem(null)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', fontSize: '0.88rem' }}>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Order ID</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600, wordBreak: 'break-all' }}>{viewOrderModalItem._id}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Coupon Code</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-accent-cyan)' }}>
                    {viewOrderModalItem.couponCode || '—'}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Student / Faculty</div>
                  <div style={{ fontWeight: 600 }}>
                    {viewOrderModalItem.user?.name || 'Unknown User'}{' '}
                    <span className={`badge ${viewOrderModalItem.user?.role === 'faculty' ? 'badge-faculty' : 'badge-student'}`} style={{ fontSize: '0.65rem', marginLeft: '0.25rem' }}>
                      {viewOrderModalItem.user?.role === 'faculty' ? 'Faculty' : 'Student'}
                    </span>
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Email</div>
                  <div style={{ color: 'var(--text-muted)', wordBreak: 'break-all' }}>{viewOrderModalItem.user?.email || '—'}</div>
                </div>
                {viewOrderModalItem.user?.department && (
                  <div>
                    <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Department</div>
                    <div>{viewOrderModalItem.user.department}</div>
                  </div>
                )}
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Order Status</div>
                  <div style={{ marginTop: '0.15rem' }}>{getOrderStatusBadge(viewOrderModalItem.status)}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Food Item</div>
                  <div style={{ fontWeight: 600 }}>{viewOrderModalItem.foodItem?.name || 'Unknown Item'}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Quantity</div>
                  <div>
                    {viewOrderModalItem.quantity} {viewOrderModalItem.foodItem?.portionUnit || 'portion'}(s)
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Unit Price</div>
                  <div>₹{viewOrderModalItem.unitPrice}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Total Amount</div>
                  <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>₹{viewOrderModalItem.totalAmount}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Order Date &amp; Time</div>
                  <div>{formatOrderDateTime(viewOrderModalItem.createdAt)}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }}>Pickup Window</div>
                  <div style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{getOrderPickupWindow(viewOrderModalItem)}</div>
                </div>
              </div>

              <div style={{ marginTop: '1rem', padding: '0.75rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: '0.85rem' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem', marginBottom: '0.2rem' }}>Notes</div>
                <div>{viewOrderModalItem.notes && viewOrderModalItem.notes.trim() ? viewOrderModalItem.notes : 'No special notes provided.'}</div>
              </div>
            </div>

            <div className="modal-footer">
              {getNextAllowedOrderStatus(viewOrderModalItem.status) && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const target = viewOrderModalItem;
                    setViewOrderModalItem(null);
                    openUpdateStatusModal(target);
                  }}
                >
                  Update Status
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setViewOrderModalItem(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UPDATE ORDER STATUS MODAL */}
      {statusModalOrder && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.2rem' }}>Update Order Status</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setStatusModalOrder(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmStatusUpdate}>
              <div className="modal-body">
                <div style={{ background: 'var(--bg-elevated)', padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '1rem', fontSize: '0.86rem' }}>
                  <div style={{ marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Order:</span>{' '}
                    <strong style={{ fontFamily: 'monospace' }}>{statusModalOrder.couponCode || statusModalOrder._id}</strong>
                  </div>
                  <div style={{ marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Customer:</span>{' '}
                    <strong>{statusModalOrder.user?.name || 'Unknown User'}</strong>
                  </div>
                  <div style={{ marginBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Item:</span>{' '}
                    <strong>{statusModalOrder.foodItem?.name || 'Unknown Item'}</strong> × {statusModalOrder.quantity}
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>Order Date &amp; Time:</span>{' '}
                    <strong>{formatOrderDateTime(statusModalOrder.createdAt)}</strong>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Current Status</label>
                  <div>{getOrderStatusBadge(statusModalOrder.status)}</div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="staff-next-order-status">Next Status (Workflow: Pending → Confirmed → Completed)</label>
                  <select
                    id="staff-next-order-status"
                    className="form-select"
                    value={selectedNextStatus}
                    onChange={(e) => setSelectedNextStatus(e.target.value)}
                    required
                  >
                    {statusModalOrder.status === 'pending' && (
                      <option value="confirmed">Confirmed</option>
                    )}
                    {statusModalOrder.status === 'confirmed' && (
                      <option value="completed">Completed</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStatusModalOrder(null)}
                  disabled={updatingOrderId === statusModalOrder._id}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={updatingOrderId === statusModalOrder._id}
                >
                  {updatingOrderId === statusModalOrder._id
                    ? 'Updating...'
                    : selectedNextStatus === 'confirmed'
                      ? 'Confirm Order'
                      : 'Mark Completed'}
                </button>
              </div>
            </form>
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
                  <label className="form-label" htmlFor="edit-food-name">Food Name *</label>
                  <input
                    id="edit-food-name"
                    type="text"
                    className="form-input"
                    value={editItemName}
                    onChange={(e) => setEditItemName(e.target.value)}
                    required
                  />
                </div>

                <div className="staff-form-row-2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="edit-food-period">Meal Period *</label>
                    <select
                      id="edit-food-period"
                      className="form-select"
                      value={editItemServingPeriod}
                      onChange={(e) => setEditItemServingPeriod(e.target.value)}
                      required
                    >
                      {servingPeriodOptions.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="edit-food-price">Price (₹) *</label>
                    <input
                      id="edit-food-price"
                      type="number"
                      min="0"
                      step="0.5"
                      className="form-input"
                      value={editItemPrice}
                      onChange={(e) => setEditItemPrice(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="staff-form-row-2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="edit-food-unit">Portion Unit *</label>
                    <input
                      id="edit-food-unit"
                      type="text"
                      list="portion-unit-suggestions"
                      className="form-input"
                      value={editItemUnit}
                      onChange={(e) => setEditItemUnit(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="edit-food-portions">Available Portions *</label>
                    <input
                      id="edit-food-portions"
                      type="number"
                      min="0"
                      step="1"
                      className="form-input"
                      value={editItemPortions}
                      onChange={(e) => setEditItemPortions(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {editItemPortions !== '' && !Number.isNaN(Number(editItemPortions)) && Number(editItemPortions) >= 0 && (() => {
                  const previewMeta = getFoodAvailabilityMeta(
                    { availablePortions: parseInt(editItemPortions, 10), isAvailable: parseInt(editItemPortions, 10) > 0 },
                    lowStockThreshold
                  );
                  return (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        marginBottom: '1rem',
                        fontSize: '0.82rem'
                      }}
                    >
                      <span style={{ color: 'var(--text-muted)' }}>Auto Availability Status:</span>
                      <span className={`badge ${previewMeta.badgeClass}`} style={previewMeta.badgeStyle}>
                        {previewMeta.status}
                      </span>
                    </div>
                  );
                })()}

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-food-desc">Description (Optional)</label>
                  <textarea
                    id="edit-food-desc"
                    className="form-input"
                    rows="2"
                    value={editItemDescription}
                    onChange={(e) => setEditItemDescription(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="edit-food-image-url">Food Image (Optional)</label>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <input
                      id="edit-food-image-file"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => handleImageFileSelect(e, true)}
                    />
                    <label
                      htmlFor="edit-food-image-file"
                      className="btn btn-secondary btn-sm"
                      style={{ cursor: 'pointer', flexShrink: 0 }}
                    >
                      <ImageIcon size={14} />
                      <span>{editItemImageUploading ? 'Processing...' : 'Upload Image'}</span>
                    </label>
                    {editItemImage && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setEditItemImage('')}
                      >
                        <X size={14} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-food-image-url"
                    type="text"
                    className="form-input"
                    placeholder="Or paste image URL (https://...)"
                    value={editItemImage.startsWith('data:') ? '' : editItemImage}
                    onChange={(e) => setEditItemImage(e.target.value)}
                  />
                  {editItemImage && (
                    <div
                      style={{
                        marginTop: '0.65rem',
                        borderRadius: 'var(--radius-md)',
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-elevated)',
                        height: '130px',
                        width: '100%'
                      }}
                    >
                      <img
                        src={editItemImage}
                        alt="Food preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                  )}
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
