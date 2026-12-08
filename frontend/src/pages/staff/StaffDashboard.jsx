import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import {
  dailyRecordService,
  foodItemService,
  forecastService,
  orderService,
  analyticsService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../../components/NotificationBell';
import {
  getFoodAvailabilityMeta,
  readAndCompressFoodImage,
  MEAL_PERIOD_OPTIONS,
  PORTION_UNIT_SUGGESTIONS,
  getOrderPickupWindow
} from '../../utils/foodUtils';
import {
  Utensils,
  Receipt,
  ClipboardList,
  BarChart3,
  TrendingUp,
  Menu,
  X,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  UtensilsCrossed
} from 'lucide-react';
import FoodManagementSection from './sections/FoodManagementSection';
import OrderManagementSection from './sections/OrderManagementSection';
import WasteEntrySection from './sections/WasteEntrySection';
import WasteSummarySection from './sections/WasteSummarySection';
import RecommendationsSection from './sections/RecommendationsSection';
import '../../styles/StaffDashboard.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const NAV_SECTIONS = [
  { key: 'menu', label: 'Food Item Management', icon: Utensils },
  { key: 'orders', label: 'Order Management & History', icon: Receipt },
  { key: 'entry', label: 'Food Waste Entry', icon: ClipboardList },
  { key: 'summary', label: 'Waste Summary & History', icon: BarChart3 },
  { key: 'recommendations', label: 'Preparation Recommendations', icon: TrendingUp }
];

const getAllowedNextOrderStatuses = (currentStatus) => {
  switch (currentStatus) {
    case 'pending':
      return ['confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
    case 'confirmed':
      return ['preparing', 'ready', 'completed', 'cancelled'];
    case 'preparing':
      return ['ready', 'completed', 'cancelled'];
    case 'ready':
      return ['completed', 'cancelled'];
    default:
      return [];
  }
};

const getNextAllowedOrderStatus = (currentStatus) => {
  const options = getAllowedNextOrderStatuses(currentStatus);
  return options.length > 0 ? options[0] : null;
};

const formatISODateOffset = (daysOffset = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().split('T')[0];
};

const StaffDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('menu'); // 'menu' | 'orders' | 'entry' | 'summary' | 'recommendations'
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // ============================================================
  // 1. Food Item Management State
  // ============================================================
  const [foodItems, setFoodItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);

  const [newItemName, setNewItemName] = useState('');
  const [newItemServingPeriod, setNewItemServingPeriod] = useState('Breakfast');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('Plate');
  const [newItemPortions, setNewItemPortions] = useState('');
  const [newItemAvailableFor, setNewItemAvailableFor] = useState('all');
  const [newItemIsAvailable, setNewItemIsAvailable] = useState(true);
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemImage, setNewItemImage] = useState('');
  const [newItemImageUploading, setNewItemImageUploading] = useState(false);
  const [menuMsg, setMenuMsg] = useState('');
  const [menuError, setMenuError] = useState('');
  const [creatingItem, setCreatingItem] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState(null);

  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilterPeriod, setMenuFilterPeriod] = useState('All');
  const [menuFilterAvailability, setMenuFilterAvailability] = useState('All');
  const [menuFilterAudience, setMenuFilterAudience] = useState('All');

  // Edit Food Item Modal State
  const [editFoodModalItem, setEditFoodModalItem] = useState(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemServingPeriod, setEditItemServingPeriod] = useState('Breakfast');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemUnit, setEditItemUnit] = useState('Plate');
  const [editItemPortions, setEditItemPortions] = useState('');
  const [editItemAvailableFor, setEditItemAvailableFor] = useState('all');
  const [editItemIsAvailable, setEditItemIsAvailable] = useState(true);
  const [editItemDescription, setEditItemDescription] = useState('');
  const [editItemImage, setEditItemImage] = useState('');
  const [editItemImageUploading, setEditItemImageUploading] = useState(false);
  const [editItemError, setEditItemError] = useState('');
  const [savingEditItem, setSavingEditItem] = useState(false);

  // ============================================================
  // 2. Order Management & History State
  // ============================================================
  const [staffOrders, setStaffOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState('all');
  const [orderDateFilter, setOrderDateFilter] = useState('');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [orderActionSuccess, setOrderActionSuccess] = useState('');
  const [viewOrderModalItem, setViewOrderModalItem] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [selectedNextStatus, setSelectedNextStatus] = useState('');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState('pending');

  // Walk-In Order Modal State
  const [walkinModalOpen, setWalkinModalOpen] = useState(false);
  const [walkinFoodId, setWalkinFoodId] = useState('');
  const [walkinQty, setWalkinQty] = useState(1);
  const [walkinCustomerName, setWalkinCustomerName] = useState('');
  const [walkinPaymentStatus, setWalkinPaymentStatus] = useState('paid');
  const [walkinOrderStatus, setWalkinOrderStatus] = useState('completed');
  const [walkinNotes, setWalkinNotes] = useState('');
  const [walkinError, setWalkinError] = useState('');
  const [submittingWalkin, setSubmittingWalkin] = useState(false);

  // ============================================================
  // 3. Food Waste Entry & CSV Import State
  // ============================================================
  const [recordDate, setRecordDate] = useState(formatISODateOffset(0));
  const [servingPeriod, setServingPeriod] = useState('Lunch');
  const [selectedFoodItem, setSelectedFoodItem] = useState('');
  const [quantityPrepared, setQuantityPrepared] = useState('');
  const [quantitySold, setQuantitySold] = useState('');
  const [discardedQuantity, setDiscardedQuantity] = useState('');
  const [wasteManuallyEdited, setWasteManuallyEdited] = useState(false);
  const [disposalReason, setDisposalReason] = useState('');
  const [recordStatus, setRecordStatus] = useState('draft');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submittingRecord, setSubmittingRecord] = useState(false);

  const [csvFile, setCsvFile] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);

  // Edit Food Waste Record Modal State
  const [editRecordModalItem, setEditRecordModalItem] = useState(null);
  const [editRecordPeriod, setEditRecordPeriod] = useState('Lunch');
  const [editRecordPrep, setEditRecordPrep] = useState('');
  const [editRecordSold, setEditRecordSold] = useState('');
  const [editRecordDiscarded, setEditRecordDiscarded] = useState('0');
  const [editRecordManualWaste, setEditRecordManualWaste] = useState(false);
  const [editRecordReason, setEditRecordReason] = useState('');
  const [editRecordStatus, setEditRecordStatus] = useState('draft');
  const [editRecordNotes, setEditRecordNotes] = useState('');
  const [editRecordError, setEditRecordError] = useState('');
  const [savingEditRecord, setSavingEditRecord] = useState(false);

  // ============================================================
  // 4. Waste Summary & History Analytics State
  // ============================================================
  const [summaryData, setSummaryData] = useState(null);
  const [summaryPeriod, setSummaryPeriod] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [summaryStartDate, setSummaryStartDate] = useState(formatISODateOffset(-30));
  const [summaryEndDate, setSummaryEndDate] = useState(formatISODateOffset(0));
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [overviewData, setOverviewData] = useState(null);
  const [trendsData, setTrendsData] = useState([]);
  const [itemWiseData, setItemWiseData] = useState([]);
  const [historyRecords, setHistoryRecords] = useState([]);

  // ============================================================
  // 5. Preparation Recommendations State
  // ============================================================
  const [recommendations, setRecommendations] = useState([]);
  const [recTotals, setRecTotals] = useState(null);
  const [recDate, setRecDate] = useState(formatISODateOffset(1));
  const [recLoading, setRecLoading] = useState(false);
  const [generatingForecast, setGeneratingForecast] = useState(false);
  const [forecastMsg, setForecastMsg] = useState('');
  const [forecastError, setForecastError] = useState('');

  // Available food items for waste entry & walk-in counter
  const availableFoodItems = useMemo(
    () => foodItems.filter((item) => item.isAvailable),
    [foodItems]
  );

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
      if (!walkinFoodId || !availableFoodItems.some((item) => item._id === walkinFoodId)) {
        setWalkinFoodId(availableFoodItems[0]._id);
      }
    } else {
      setSelectedFoodItem('');
      setWalkinFoodId('');
    }
  }, [availableFoodItems, servingPeriod]);

  // ============================================================
  // Data Loaders
  // ============================================================
  const loadFoodItems = useCallback(async () => {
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
  }, []);

  const loadDailySummary = useCallback(async (date) => {
    try {
      const res = await dailyRecordService.getSummary(date);
      if (res.success) {
        setSummaryData(res);
      }
    } catch (err) {
      console.error('Failed to load daily summary:', err);
    }
  }, []);

  const loadWasteAnalytics = useCallback(async (interval = summaryPeriod, start = summaryStartDate, end = summaryEndDate) => {
    try {
      setSummaryLoading(true);
      const rangeParams = {};
      if (start) rangeParams.startDate = start;
      if (end) rangeParams.endDate = end;

      const [overviewRes, trendsRes, itemWiseRes, recordsRes] = await Promise.all([
        analyticsService.getOverview(rangeParams),
        analyticsService.getTrends({ ...rangeParams, interval }),
        analyticsService.getItemWise(rangeParams),
        dailyRecordService.getAll(rangeParams)
      ]);

      if (overviewRes.success) setOverviewData(overviewRes.summary);
      if (trendsRes.success) setTrendsData(trendsRes.data || []);
      if (itemWiseRes.success) setItemWiseData(itemWiseRes.data || []);
      if (recordsRes.success) setHistoryRecords(recordsRes.data || []);
    } catch (err) {
      console.error('Failed to load waste summary analytics:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [summaryPeriod, summaryStartDate, summaryEndDate]);

  const loadRecommendations = useCallback(async (date) => {
    try {
      setRecLoading(true);
      const res = await forecastService.getRecommendations(date);
      if (res.success) {
        setRecommendations(res.recommendations || []);
        setRecTotals(res.totals || null);
      }
    } catch (err) {
      console.error('Failed to load recommendations:', err);
    } finally {
      setRecLoading(false);
    }
  }, []);

  const loadStaffOrders = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadFoodItems();
    loadStaffOrders();
    loadDailySummary(recordDate);
    loadRecommendations(recDate);
  }, []);

  useEffect(() => {
    if (activeTab === 'orders') {
      loadStaffOrders();
    } else if (activeTab === 'menu') {
      loadFoodItems();
    } else if (activeTab === 'summary') {
      loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
    } else if (activeTab === 'recommendations') {
      loadRecommendations(recDate);
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'summary') {
      loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
    }
  }, [summaryPeriod]);

  // ============================================================
  // Waste Entry Auto-Calculation & Whole-Number Helpers
  // ============================================================
  const isWholeNumberInput = (val) => /^\d+$/.test(String(val ?? '').trim());

  const formatServiceDateDDMMYYYY = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '—';
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return dateStr;
  };

  const getWasteRuleSuggestion = (wasteRate) => {
    const rate = parseFloat(wasteRate) || 0;
    if (rate >= 20) {
      return 'High food waste. Consider preparing fewer portions next time.';
    }
    if (rate > 0) {
      return 'Some food was leftover/wasted. Review portion sizes and kitchen handling.';
    }
    return 'Great! Zero food waste recorded.';
  };

  useEffect(() => {
    const p = parseInt(quantityPrepared, 10);
    const s = parseInt(quantitySold, 10);
    if (!Number.isNaN(p) && !Number.isNaN(s) && p >= 0 && s >= 0 && s <= p) {
      if (!wasteManuallyEdited) {
        setDiscardedQuantity(String(p - s));
      } else {
        const currentW = parseInt(discardedQuantity, 10);
        if (!Number.isNaN(currentW) && currentW > p - s) {
          setDiscardedQuantity(String(p - s));
        }
      }
    } else if (quantityPrepared === '' || quantitySold === '') {
      if (!wasteManuallyEdited) {
        setDiscardedQuantity('');
      }
    }
  }, [quantityPrepared, quantitySold, wasteManuallyEdited]);

  useEffect(() => {
    if (editRecordModalItem && !editRecordManualWaste) {
      const p = parseInt(editRecordPrep, 10);
      const s = parseInt(editRecordSold, 10);
      if (!Number.isNaN(p) && !Number.isNaN(s) && p >= 0 && s >= 0 && s <= p) {
        setEditRecordDiscarded(String(p - s));
      }
    }
  }, [editRecordPrep, editRecordSold, editRecordModalItem, editRecordManualWaste]);

  const foodItemWiseSummary = useMemo(() => {
    if (!summaryData?.records || summaryData.records.length === 0) {
      return [];
    }

    const itemMap = new Map();
    summaryData.records.forEach((record) => {
      const foodItemObj = record.foodItem;
      const itemId =
        foodItemObj && typeof foodItemObj === 'object' && foodItemObj._id
          ? String(foodItemObj._id)
          : foodItemObj
          ? String(foodItemObj)
          : `item-${record._id}`;
      const itemName =
        foodItemObj && typeof foodItemObj === 'object' && foodItemObj.name
          ? foodItemObj.name
          : 'Unknown Food Item';

      const prep = Number(record.quantityPrepared) || 0;
      const sold = Number(record.quantitySold) || 0;
      const discarded = Number(record.discardedQuantity) || 0;

      if (!itemMap.has(itemId)) {
        itemMap.set(itemId, { id: itemId, name: itemName, prepared: 0, sold: 0, discarded: 0 });
      }
      const current = itemMap.get(itemId);
      current.prepared += prep;
      current.sold += sold;
      current.discarded += discarded;
    });

    return Array.from(itemMap.values()).map((item) => ({
      ...item,
      leftover: Math.max(0, item.prepared - item.sold)
    }));
  }, [summaryData]);

  // ============================================================
  // Handlers: Waste Entry & History
  // ============================================================
  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!recordDate) {
      setFormError('Please select a valid Service Date.');
      return;
    }

    const prepIsWhole = quantityPrepared !== '' && isWholeNumberInput(quantityPrepared);
    const soldIsWhole = quantitySold !== '' && isWholeNumberInput(quantitySold);
    const wastedIsWhole = discardedQuantity === '' || isWholeNumberInput(discardedQuantity);

    const prepNum = prepIsWhole ? parseInt(quantityPrepared, 10) : NaN;
    const soldNum = soldIsWhole ? parseInt(quantitySold, 10) : NaN;
    const wastedNum = discardedQuantity === '' ? 0 : (wastedIsWhole ? parseInt(discardedQuantity, 10) : NaN);

    if (!selectedFoodItem) {
      setFormError('Please select a food item.');
      return;
    }
    if (!prepIsWhole || Number.isNaN(prepNum) || prepNum <= 0) {
      setFormError('Prepared quantity must be a positive whole number (at least 1).');
      return;
    }
    if (!soldIsWhole || Number.isNaN(soldNum) || soldNum < 0) {
      setFormError('Sold quantity must be a non-negative whole number.');
      return;
    }
    if (soldNum > prepNum) {
      setFormError(`Sold quantity (${soldNum}) cannot exceed prepared quantity (${prepNum}).`);
      return;
    }

    const calculatedLeftover = Math.max(0, prepNum - soldNum);
    if (!wastedIsWhole || Number.isNaN(wastedNum) || wastedNum < 0) {
      setFormError('Wasted quantity must be a non-negative whole number.');
      return;
    }
    if (wastedNum > calculatedLeftover) {
      setFormError(
        `Wasted quantity (${wastedNum}) cannot exceed leftover quantity (${calculatedLeftover}).`
      );
      return;
    }

    const retainedNum = Math.max(0, calculatedLeftover - wastedNum);
    const wastePct = prepNum > 0 ? ((wastedNum / prepNum) * 100).toFixed(2) : '0.00';

    try {
      setSubmittingRecord(true);
      const res = await dailyRecordService.create({
        date: recordDate,
        foodItem: selectedFoodItem,
        servingPeriod,
        quantityPrepared: prepNum,
        quantitySold: soldNum,
        leftoverQuantity: calculatedLeftover,
        discardedQuantity: wastedNum,
        retainedQuantity: retainedNum,
        disposalReason,
        status: recordStatus,
        notes
      });

      if (res.success) {
        const savedItem = availableFoodItems.find((i) => i._id === selectedFoodItem);
        const statusLabel = recordStatus === 'finalized' ? 'Finalized' : 'Draft';
        setFormSuccess(
          `Waste record saved (${statusLabel}) for ${savedItem?.name || 'selected item'} on ${formatServiceDateDDMMYYYY(
            recordDate
          )} — Prepared: ${prepNum}, Sold: ${soldNum}, Leftover: ${calculatedLeftover}, Wasted: ${wastedNum} (${wastePct}%).`
        );
        setQuantityPrepared('');
        setQuantitySold('');
        setDiscardedQuantity('');
        setWasteManuallyEdited(false);
        setDisposalReason('');
        setRecordStatus('draft');
        setNotes('');
        loadDailySummary(recordDate);
        if (activeTab === 'summary') {
          loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
        }
      }
    } catch (err) {
      setFormError(err.message || 'Failed to save record. Duplicate entry or constraint violation.');
    } finally {
      setSubmittingRecord(false);
    }
  };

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

  const openEditRecordModal = (record) => {
    setEditRecordModalItem(record);
    setEditRecordPeriod(record.servingPeriod || 'Lunch');
    setEditRecordPrep(record.quantityPrepared !== undefined ? record.quantityPrepared.toString() : '0');
    const calculatedSold =
      record.quantitySold !== undefined
        ? record.quantitySold
        : Math.max(0, (record.quantityPrepared || 0) - (record.leftoverQuantity || 0));
    setEditRecordSold(calculatedSold.toString());
    setEditRecordDiscarded((record.discardedQuantity ?? 0).toString());
    setEditRecordManualWaste(true);
    setEditRecordReason(record.disposalReason || '');
    setEditRecordStatus(record.status || 'draft');
    setEditRecordNotes(record.notes || '');
    setEditRecordError('');
  };

  const handleSaveEditRecord = async (e) => {
    e.preventDefault();
    setEditRecordError('');

    const prep = parseInt(editRecordPrep, 10);
    const sold = parseInt(editRecordSold, 10);
    const wasted = parseInt(editRecordDiscarded, 10) || 0;

    if (Number.isNaN(prep) || prep < 0) {
      setEditRecordError('Prepared quantity must be a non-negative integer.');
      return;
    }
    if (Number.isNaN(sold) || sold < 0) {
      setEditRecordError('Sold quantity must be a non-negative integer.');
      return;
    }
    if (sold > prep) {
      setEditRecordError(`Sold quantity (${sold}) cannot exceed prepared quantity (${prep}).`);
      return;
    }

    const leftover = Math.max(0, prep - sold);
    if (wasted < 0 || wasted > leftover) {
      setEditRecordError(`Wasted quantity must be between 0 and leftover (${leftover}).`);
      return;
    }
    const retained = Math.max(0, leftover - wasted);

    try {
      setSavingEditRecord(true);
      const res = await dailyRecordService.update(editRecordModalItem._id, {
        servingPeriod: editRecordPeriod,
        quantityPrepared: prep,
        quantitySold: sold,
        leftoverQuantity: leftover,
        discardedQuantity: wasted,
        retainedQuantity: retained,
        disposalReason: editRecordReason,
        status: editRecordStatus,
        notes: editRecordNotes
      });

      if (res.success) {
        setEditRecordModalItem(null);
        loadDailySummary(recordDate);
        if (activeTab === 'summary') {
          loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
        }
      }
    } catch (err) {
      setEditRecordError(err.message || 'Failed to update daily record.');
    } finally {
      setSavingEditRecord(false);
    }
  };

  const handleQuickFinalize = async (record) => {
    try {
      const res = await dailyRecordService.update(record._id, { status: 'finalized' });
      if (res.success) {
        loadDailySummary(recordDate);
        if (activeTab === 'summary') {
          loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
        }
      }
    } catch (err) {
      alert(err.message || 'Failed to finalize record.');
    }
  };

  const handleDeleteRecord = async (record) => {
    if (!record || !record._id) return;
    const itemDate = record.date ? new Date(record.date).toISOString().split('T')[0] : recordDate;
    const itemName = record.foodItem?.name || 'this item';

    if (
      !window.confirm(
        `Are you sure you want to delete the daily food record for "${itemName}" on ${itemDate}? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      const res = await dailyRecordService.delete(record._id);
      if (res && res.success === false) {
        throw new Error(res.message || 'Failed to delete record.');
      }
      await loadDailySummary(recordDate);
      if (activeTab === 'summary') {
        await loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate);
      }
    } catch (err) {
      alert(err.message || 'Failed to delete daily record. Please try again.');
    }
  };

  const handleApplySummaryPreset = (preset) => {
    const today = formatISODateOffset(0);
    let start = '';
    let end = today;
    if (preset === 'today') {
      start = today;
    } else if (preset === '7d') {
      start = formatISODateOffset(-7);
    } else if (preset === '30d') {
      start = formatISODateOffset(-30);
    } else {
      start = '';
      end = '';
    }
    setSummaryStartDate(start);
    setSummaryEndDate(end);
    loadWasteAnalytics(summaryPeriod, start, end);
  };

  // ============================================================
  // Handlers: Food Item Management
  // ============================================================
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

  const handleCreateMenuItem = async (e) => {
    e.preventDefault();
    setMenuMsg('');
    setMenuError('');

    const trimmedName = newItemName.trim();
    if (!trimmedName) {
      setMenuError('Food item name is required.');
      return;
    }
    if (newItemPrice === '' || Number.isNaN(parseFloat(newItemPrice)) || parseFloat(newItemPrice) < 0) {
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
        isAvailable: portionsNum === 0 ? false : newItemIsAvailable,
        availableFor: newItemAvailableFor,
        description: newItemDescription.trim(),
        image: newItemImage.trim()
      });

      if (res.success && res.data) {
        const statusMeta = getFoodAvailabilityMeta(res.data, lowStockThreshold);
        setMenuMsg(
          `"${res.data.name}" added to menu (${statusMeta.status} — ${portionsNum} portions).`
        );
        setNewItemName('');
        setNewItemPrice('');
        setNewItemPortions('');
        setNewItemAvailableFor('all');
        setNewItemIsAvailable(true);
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

  const openEditItemModal = (item) => {
    setEditFoodModalItem(item);
    setEditItemName(item.name || '');
    const resolvedPeriod = MEAL_PERIOD_OPTIONS.includes(item.servingPeriod)
      ? item.servingPeriod
      : MEAL_PERIOD_OPTIONS.includes(item.category)
      ? item.category
      : 'Lunch';
    setEditItemServingPeriod(resolvedPeriod);
    setEditItemPrice(item.price !== undefined ? item.price.toString() : '');
    setEditItemUnit(item.portionUnit || 'Plate');
    setEditItemPortions(
      typeof item.availablePortions === 'number'
        ? item.availablePortions.toString()
        : item.isAvailable
        ? '20'
        : '0'
    );
    setEditItemAvailableFor(item.availableFor || 'all');
    setEditItemIsAvailable(item.isAvailable !== false);
    setEditItemDescription(item.description || '');
    setEditItemImage(item.image || '');
    setEditItemError('');
  };

  const handleSaveEditItem = async (e) => {
    e.preventDefault();
    setEditItemError('');

    const trimmedName = editItemName.trim();
    if (!trimmedName) {
      setEditItemError('Food item name is required.');
      return;
    }
    if (editItemPrice === '' || Number.isNaN(parseFloat(editItemPrice)) || parseFloat(editItemPrice) < 0) {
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
        isAvailable: portionsNum === 0 ? false : editItemIsAvailable,
        availableFor: editItemAvailableFor,
        description: editItemDescription.trim(),
        image: editItemImage.trim()
      });

      if (res.success && res.data) {
        const statusMeta = getFoodAvailabilityMeta(res.data, lowStockThreshold);
        setMenuMsg(
          `Food item "${res.data.name}" updated (${statusMeta.status} — ${portionsNum} portions).`
        );
        setEditFoodModalItem(null);
        await loadFoodItems();
      }
    } catch (err) {
      setEditItemError(err.message || 'Failed to update food item.');
    } finally {
      setSavingEditItem(false);
    }
  };

  const handleDeleteFoodItem = async (item) => {
    if (!item || !item._id) return;
    if (
      !window.confirm(
        `Are you sure you want to delete "${item.name}" from the canteen menu?\n\nNote: If this item has existing orders or daily food records, it will be safely deactivated to preserve historical data.`
      )
    ) {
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

  const filteredFoodItems = useMemo(() => {
    return foodItems.filter((item) => {
      const matchesSearch = item.name.toLowerCase().includes(menuSearch.toLowerCase());
      const itemPeriod = item.servingPeriod || item.category || 'Lunch';
      const matchesPeriod = menuFilterPeriod === 'All' || itemPeriod === menuFilterPeriod;
      const availabilityStatus = getFoodAvailabilityMeta(item, lowStockThreshold).status;
      const matchesAvail =
        menuFilterAvailability === 'All' || availabilityStatus === menuFilterAvailability;
      const audience = item.availableFor || 'all';
      const matchesAudience = menuFilterAudience === 'All' || audience === menuFilterAudience;
      return matchesSearch && matchesPeriod && matchesAvail && matchesAudience;
    });
  }, [
    foodItems,
    menuSearch,
    menuFilterPeriod,
    menuFilterAvailability,
    menuFilterAudience,
    lowStockThreshold
  ]);

  // ============================================================
  // Handlers: Order Management & Walk-In Recording
  // ============================================================
  const handleUpdateOrderStatus = async (orderId, newStatus, paymentStatus) => {
    try {
      setUpdatingOrderId(orderId);
      setOrdersError('');
      setOrderActionSuccess('');
      const res = await orderService.updateStatus(orderId, newStatus, paymentStatus);
      if (res.success && res.order) {
        setStaffOrders((prev) => prev.map((o) => (o._id === orderId ? res.order : o)));
        setViewOrderModalItem((prev) => (prev && prev._id === orderId ? res.order : prev));
        setOrderActionSuccess(
          `Order ${res.order.couponCode || orderId} updated to ${res.order.status} (Payment: ${
            res.order.paymentStatus || 'pending'
          }).`
        );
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

  const openUpdateStatusModal = (order) => {
    const nextStatus = getNextAllowedOrderStatus(order?.status);
    if (!nextStatus) return;
    setOrdersError('');
    setStatusModalOrder(order);
    setSelectedNextStatus(nextStatus);
    setSelectedPaymentStatus(order.paymentStatus || 'pending');
  };

  const handleConfirmStatusUpdate = async (e) => {
    e.preventDefault();
    if (!statusModalOrder || !selectedNextStatus) return;
    const updated = await handleUpdateOrderStatus(
      statusModalOrder._id,
      selectedNextStatus,
      selectedPaymentStatus
    );
    if (updated) {
      setStatusModalOrder(null);
      setSelectedNextStatus('');
    }
  };

  const handleCreateWalkinOrder = async (e) => {
    e.preventDefault();
    setWalkinError('');
    if (!walkinFoodId) {
      setWalkinError('Please select an available food item.');
      return;
    }
    const qtyNum = parseInt(walkinQty, 10);
    if (Number.isNaN(qtyNum) || qtyNum < 1) {
      setWalkinError('Quantity must be at least 1.');
      return;
    }

    try {
      setSubmittingWalkin(true);
      const res = await orderService.createWalkin({
        foodItemId: walkinFoodId,
        quantity: qtyNum,
        customerName: walkinCustomerName.trim() || 'Walk-in Customer',
        paymentStatus: walkinPaymentStatus,
        status: walkinOrderStatus,
        notes: walkinNotes.trim()
      });

      if (res.success && res.order) {
        setOrderActionSuccess(
          `Walk-in order ${res.order.couponCode} recorded (${res.order.foodItem?.name} × ${res.order.quantity}).`
        );
        setWalkinModalOpen(false);
        setWalkinQty(1);
        setWalkinCustomerName('');
        setWalkinNotes('');
        await Promise.all([loadStaffOrders(), loadFoodItems()]);
      }
    } catch (err) {
      setWalkinError(err.message || 'Failed to record walk-in order.');
    } finally {
      setSubmittingWalkin(false);
    }
  };

  const formatOrderDateTime = (dateInput) => {
    if (!dateInput) return '—';
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '—';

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
    const dayPeriod = (map.dayPeriod || '').toUpperCase();
    return `${map.day}/${map.month}/${map.year}, ${map.hour}:${map.minute} ${dayPeriod}`;
  };

  const filteredStaffOrders = useMemo(() => {
    const query = orderSearchQuery.trim().toLowerCase();
    return staffOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;

      if (orderTypeFilter === 'walkin' && o.orderType !== 'walkin') return false;
      if (orderTypeFilter === 'prebook' && o.orderType === 'walkin') return false;

      if (orderDateFilter) {
        const createdIso = o.createdAt ? new Date(o.createdAt).toISOString().split('T')[0] : '';
        const pickupIso = o.pickupDate ? new Date(o.pickupDate).toISOString().split('T')[0] : '';
        if (createdIso !== orderDateFilter && pickupIso !== orderDateFilter) {
          return false;
        }
      }

      if (!query) return true;
      const orderIdStr = (o._id || '').toLowerCase();
      const couponStr = (o.couponCode || '').toLowerCase();
      const customerName = ((o.orderType === 'walkin' ? o.customerName : o.user?.name) || '').toLowerCase();
      const foodName = (o.foodItem?.name || '').toLowerCase();

      return (
        orderIdStr.includes(query) ||
        couponStr.includes(query) ||
        customerName.includes(query) ||
        foodName.includes(query)
      );
    });
  }, [staffOrders, orderStatusFilter, orderTypeFilter, orderDateFilter, orderSearchQuery]);

  const orderStatusCounts = useMemo(() => {
    const counts = {
      all: staffOrders.length,
      pending: 0,
      confirmed: 0,
      preparing: 0,
      ready: 0,
      completed: 0,
      cancelled: 0
    };
    staffOrders.forEach((o) => {
      if (counts[o.status] !== undefined) {
        counts[o.status] += 1;
      }
    });
    return counts;
  }, [staffOrders]);

  // ============================================================
  // Handlers: Recommendations & ML Forecasts
  // ============================================================
  const handleGenerateForecasts = async () => {
    try {
      setGeneratingForecast(true);
      setForecastMsg('');
      setForecastError('');
      const res = await forecastService.generate(5.0);
      if (res.success) {
        setForecastMsg(res.message || 'Next-month demand forecasts generated successfully.');
        await loadRecommendations(recDate);
      }
    } catch (err) {
      setForecastError(err.message || 'Failed to generate ML forecasts.');
    } finally {
      setGeneratingForecast(false);
    }
  };

  const handleSelectSection = (tabKey) => {
    setActiveTab(tabKey);
    setMobileSidebarOpen(false);
  };

  const userInitial = (user?.name || 'S').trim().charAt(0).toUpperCase();

  return (
    <div className="stf-page">
      <div className="stf-shell">
        {/* Left Sidebar Navigation */}
        <aside className={`stf-sidebar ${mobileSidebarOpen ? 'is-open' : ''}`} aria-label="Staff navigation sidebar">
          <div className="stf-sidebar-brand">
            <div className="stf-sidebar-logo">
              <UtensilsCrossed size={20} />
            </div>
            <div>
              <div className="stf-sidebar-brand-name">Smart Canteen</div>
              <div className="stf-sidebar-brand-sub">Staff Operations</div>
            </div>
          </div>

          <div className="stf-sidebar-profile">
            <div className="stf-avatar">{userInitial}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.name || 'Canteen Staff'}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.email}
              </div>
            </div>
          </div>

          <nav className="stf-nav-list" aria-label="Staff dashboard sections">
            {NAV_SECTIONS.map(({ key, label, icon: Icon }) => {
              const count =
                key === 'menu'
                  ? foodItems.length
                  : key === 'orders'
                  ? staffOrders.length
                  : null;
              return (
                <button
                  key={key}
                  type="button"
                  className={`stf-nav-btn ${activeTab === key ? 'is-active' : ''}`}
                  onClick={() => handleSelectSection(key)}
                >
                  <span className="stf-nav-btn-left">
                    <Icon size={17} />
                    <span>{label}</span>
                  </span>
                  {count !== null && <span className="stf-nav-count">{count}</span>}
                </button>
              );
            })}
          </nav>

          <div className="stf-sidebar-note">
            <strong>Kitchen Rule:</strong> Low-stock alerts trigger at &le; {lowStockThreshold}{' '}
            remaining portion(s).
          </div>
        </aside>

        {/* Main Column */}
        <div className="stf-main">
          {/* Top Navigation Bar & Welcome Header */}
          <header className="stf-topbar">
            <div className="stf-topbar-row">
              <div style={{ flex: '1 1 380px', minWidth: 0 }}>
                <div className="stf-welcome-badges">
                  <span className="stf-badge stf-badge--orange">Canteen Staff Operations</span>
                  <span className="stf-badge stf-badge--green">Signed in: {user?.name}</span>
                  {user?.role === 'admin' && (
                    <span className="stf-badge stf-badge--yellow">Admin Privileges Active</span>
                  )}
                </div>
                <h1 className="stf-welcome-title">Welcome to Staff Panel</h1>
                <p className="stf-welcome-sub">
                  Manage food inventory, process orders, log waste records, analyze trends, and
                  plan kitchen preparation from one workspace.
                </p>
              </div>

              <div className="stf-topbar-right">
                <button
                  type="button"
                  className="stf-btn stf-btn-secondary stf-btn-sm stf-mobile-sidebar-toggle"
                  onClick={() => setMobileSidebarOpen((v) => !v)}
                >
                  {mobileSidebarOpen ? <X size={15} /> : <Menu size={15} />}
                  <span>Menu</span>
                </button>

                <div className="stf-profile-chip">
                  <div className="stf-avatar" style={{ width: '32px', height: '32px', fontSize: '0.82rem' }}>
                    {userInitial}
                  </div>
                  <div>
                    <div className="stf-profile-chip-name">{user?.name}</div>
                    <div className="stf-profile-chip-role">
                      {user?.role === 'admin' ? 'Administrator' : 'Canteen Staff'}
                    </div>
                  </div>
                </div>

                <NotificationBell variant="cream" />
              </div>
            </div>

            {/* Horizontal Navigation Tabs */}
            <div className="stf-tabs" role="tablist" aria-label="Staff sections">
              {NAV_SECTIONS.map(({ key, label, icon: Icon }) => {
                const count =
                  key === 'menu'
                    ? ` (${foodItems.length})`
                    : key === 'orders'
                    ? ` (${staffOrders.length})`
                    : '';
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === key}
                    className={`stf-tab-btn ${activeTab === key ? 'is-active' : ''}`}
                    onClick={() => handleSelectSection(key)}
                  >
                    <Icon size={15} />
                    <span>
                      {label}
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </header>

          {/* SECTION 1: Food Item Management */}
          {activeTab === 'menu' && (
            <FoodManagementSection
              foodItems={foodItems}
              filteredFoodItems={filteredFoodItems}
              lowStockThreshold={lowStockThreshold}
              menuMsg={menuMsg}
              menuError={menuError}
              creatingItem={creatingItem}
              deletingItemId={deletingItemId}
              newItemName={newItemName}
              setNewItemName={setNewItemName}
              newItemServingPeriod={newItemServingPeriod}
              setNewItemServingPeriod={setNewItemServingPeriod}
              newItemPrice={newItemPrice}
              setNewItemPrice={setNewItemPrice}
              newItemUnit={newItemUnit}
              setNewItemUnit={setNewItemUnit}
              newItemPortions={newItemPortions}
              setNewItemPortions={setNewItemPortions}
              newItemAvailableFor={newItemAvailableFor}
              setNewItemAvailableFor={setNewItemAvailableFor}
              newItemIsAvailable={newItemIsAvailable}
              setNewItemIsAvailable={setNewItemIsAvailable}
              newItemDescription={newItemDescription}
              setNewItemDescription={setNewItemDescription}
              newItemImage={newItemImage}
              setNewItemImage={setNewItemImage}
              newItemImageUploading={newItemImageUploading}
              handleImageFileSelect={handleImageFileSelect}
              handleCreateMenuItem={handleCreateMenuItem}
              menuSearch={menuSearch}
              setMenuSearch={setMenuSearch}
              menuFilterPeriod={menuFilterPeriod}
              setMenuFilterPeriod={setMenuFilterPeriod}
              menuFilterAvailability={menuFilterAvailability}
              setMenuFilterAvailability={setMenuFilterAvailability}
              menuFilterAudience={menuFilterAudience}
              setMenuFilterAudience={setMenuFilterAudience}
              openEditItemModal={openEditItemModal}
              handleDeleteFoodItem={handleDeleteFoodItem}
            />
          )}

          {/* SECTION 2: Order Management & History */}
          {activeTab === 'orders' && (
            <OrderManagementSection
              staffOrders={staffOrders}
              filteredStaffOrders={filteredStaffOrders}
              orderStatusCounts={orderStatusCounts}
              loadingOrders={loadingOrders}
              ordersError={ordersError}
              orderActionSuccess={orderActionSuccess}
              orderStatusFilter={orderStatusFilter}
              setOrderStatusFilter={setOrderStatusFilter}
              orderTypeFilter={orderTypeFilter}
              setOrderTypeFilter={setOrderTypeFilter}
              orderDateFilter={orderDateFilter}
              setOrderDateFilter={setOrderDateFilter}
              orderSearchQuery={orderSearchQuery}
              setOrderSearchQuery={setOrderSearchQuery}
              updatingOrderId={updatingOrderId}
              loadStaffOrders={loadStaffOrders}
              setViewOrderModalItem={setViewOrderModalItem}
              openUpdateStatusModal={openUpdateStatusModal}
              getNextAllowedOrderStatus={getNextAllowedOrderStatus}
              formatOrderDateTime={formatOrderDateTime}
              onOpenWalkinModal={() => {
                setWalkinError('');
                setWalkinModalOpen(true);
              }}
            />
          )}

          {/* SECTION 3: Food Waste Entry */}
          {activeTab === 'entry' && (
            <WasteEntrySection
              recordDate={recordDate}
              setRecordDate={setRecordDate}
              servingPeriod={servingPeriod}
              setServingPeriod={setServingPeriod}
              selectedFoodItem={selectedFoodItem}
              setSelectedFoodItem={setSelectedFoodItem}
              quantityPrepared={quantityPrepared}
              setQuantityPrepared={setQuantityPrepared}
              quantitySold={quantitySold}
              setQuantitySold={setQuantitySold}
              discardedQuantity={discardedQuantity}
              setDiscardedQuantity={setDiscardedQuantity}
              setWasteManuallyEdited={setWasteManuallyEdited}
              disposalReason={disposalReason}
              setDisposalReason={setDisposalReason}
              recordStatus={recordStatus}
              setRecordStatus={setRecordStatus}
              notes={notes}
              setNotes={setNotes}
              formError={formError}
              formSuccess={formSuccess}
              submittingRecord={submittingRecord}
              loadingItems={loadingItems}
              availableFoodItems={availableFoodItems}
              handleRecordSubmit={handleRecordSubmit}
              loadDailySummary={loadDailySummary}
              onGoToMenu={() => setActiveTab('menu')}
              summaryData={summaryData}
              foodItemWiseSummary={foodItemWiseSummary}
              openEditRecordModal={openEditRecordModal}
              handleDeleteRecord={handleDeleteRecord}
              getWasteRuleSuggestion={getWasteRuleSuggestion}
              csvFile={csvFile}
              setCsvFile={setCsvFile}
              importResult={importResult}
              importError={importError}
              importing={importing}
              handleCsvUpload={handleCsvUpload}
            />
          )}

          {/* SECTION 4: Waste Summary & History */}
          {activeTab === 'summary' && (
            <WasteSummarySection
              summaryPeriod={summaryPeriod}
              setSummaryPeriod={setSummaryPeriod}
              summaryStartDate={summaryStartDate}
              setSummaryStartDate={setSummaryStartDate}
              summaryEndDate={summaryEndDate}
              setSummaryEndDate={setSummaryEndDate}
              summaryLoading={summaryLoading}
              overviewData={overviewData}
              trendsData={trendsData}
              itemWiseData={itemWiseData}
              historyRecords={historyRecords}
              onRefreshAnalytics={() =>
                loadWasteAnalytics(summaryPeriod, summaryStartDate, summaryEndDate)
              }
              onApplyPreset={handleApplySummaryPreset}
              handleQuickFinalize={handleQuickFinalize}
              openEditRecordModal={openEditRecordModal}
              handleDeleteRecord={handleDeleteRecord}
            />
          )}

          {/* SECTION 5: Preparation Recommendations */}
          {activeTab === 'recommendations' && (
            <RecommendationsSection
              recDate={recDate}
              setRecDate={setRecDate}
              recommendations={recommendations}
              recTotals={recTotals}
              recLoading={recLoading}
              generatingForecast={generatingForecast}
              forecastMsg={forecastMsg}
              forecastError={forecastError}
              loadRecommendations={loadRecommendations}
              handleGenerateForecasts={handleGenerateForecasts}
            />
          )}
        </div>
      </div>

      {/* ============================================================
          MODALS (Cream & Orange Theme)
          ============================================================ */}

      {/* VIEW ORDER DETAILS MODAL */}
      {viewOrderModalItem && (
        <div className="stf-modal-backdrop" role="dialog" aria-modal="true">
          <div className="stf-modal">
            <div className="stf-modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Receipt size={18} color="#ea580c" />
                <span>Order Details</span>
              </h3>
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setViewOrderModalItem(null)}
              >
                ✕
              </button>
            </div>

            <div className="stf-modal-body">
              <div className="stf-grid-2" style={{ fontSize: '0.88rem' }}>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Order ID</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 700, wordBreak: 'break-all' }}>
                    {viewOrderModalItem._id}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Coupon / Receipt Code</div>
                  <div style={{ fontFamily: 'monospace', fontWeight: 800, color: '#c2410c' }}>
                    {viewOrderModalItem.couponCode || '—'}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Customer</div>
                  <div style={{ fontWeight: 700 }}>
                    {viewOrderModalItem.orderType === 'walkin'
                      ? viewOrderModalItem.customerName || 'Walk-in Customer'
                      : viewOrderModalItem.user?.name || 'Unknown User'}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Order Type</div>
                  <div>
                    <span className="stf-badge stf-badge--orange">
                      {viewOrderModalItem.orderType === 'walkin' ? 'Walk-In' : 'Pre-Booked'}
                    </span>
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Food Item</div>
                  <div style={{ fontWeight: 700 }}>{viewOrderModalItem.foodItem?.name || 'Unknown'}</div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Quantity &amp; Total</div>
                  <div style={{ fontWeight: 800, color: '#ea580c' }}>
                    {viewOrderModalItem.quantity} × ₹{viewOrderModalItem.unitPrice} = ₹
                    {viewOrderModalItem.totalAmount}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Order Status</div>
                  <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                    {viewOrderModalItem.status}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Payment Status</div>
                  <div style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                    {viewOrderModalItem.paymentStatus || 'pending'}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Order Date &amp; Time</div>
                  <div>{formatOrderDateTime(viewOrderModalItem.createdAt)}</div>
                </div>
                <div>
                  <div style={{ color: '#7c5d4a', fontSize: '0.74rem' }}>Pickup Window</div>
                  <div style={{ fontWeight: 700, color: '#c2410c' }}>
                    {getOrderPickupWindow(viewOrderModalItem)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: '1rem',
                  padding: '0.8rem',
                  borderRadius: '12px',
                  background: '#fcf8f2',
                  border: '1px solid #efe3d4',
                  fontSize: '0.85rem'
                }}
              >
                <div style={{ color: '#7c5d4a', fontSize: '0.74rem', marginBottom: '0.2rem' }}>
                  Notes
                </div>
                <div>
                  {viewOrderModalItem.notes && viewOrderModalItem.notes.trim()
                    ? viewOrderModalItem.notes
                    : 'No special notes provided.'}
                </div>
              </div>
            </div>

            <div className="stf-modal-footer">
              {getNextAllowedOrderStatus(viewOrderModalItem.status) && (
                <button
                  type="button"
                  className="stf-btn stf-btn-primary"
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
                className="stf-btn stf-btn-secondary"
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
        <div className="stf-modal-backdrop" role="dialog" aria-modal="true">
          <div className="stf-modal">
            <div className="stf-modal-header">
              <h3>Update Order &amp; Payment Status</h3>
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setStatusModalOrder(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmStatusUpdate}>
              <div className="stf-modal-body">
                <div
                  style={{
                    background: '#fcf8f2',
                    padding: '0.85rem 1rem',
                    borderRadius: '14px',
                    border: '1px solid #efe3d4',
                    marginBottom: '1rem',
                    fontSize: '0.86rem'
                  }}
                >
                  <div>
                    <span style={{ color: '#7c5d4a' }}>Order:</span>{' '}
                    <strong style={{ fontFamily: 'monospace' }}>
                      {statusModalOrder.couponCode || statusModalOrder._id}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#7c5d4a' }}>Customer:</span>{' '}
                    <strong>
                      {statusModalOrder.orderType === 'walkin'
                        ? statusModalOrder.customerName || 'Walk-in Customer'
                        : statusModalOrder.user?.name || 'Unknown User'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: '#7c5d4a' }}>Item:</span>{' '}
                    <strong>{statusModalOrder.foodItem?.name || 'Unknown'}</strong> &times;{' '}
                    {statusModalOrder.quantity} (₹{statusModalOrder.totalAmount})
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="staff-next-order-status">
                      Order Status *
                    </label>
                    <select
                      id="staff-next-order-status"
                      className="stf-select"
                      value={selectedNextStatus}
                      onChange={(e) => setSelectedNextStatus(e.target.value)}
                      required
                    >
                      {getAllowedNextOrderStatuses(statusModalOrder.status).map((st) => (
                        <option key={st} value={st} style={{ textTransform: 'capitalize' }}>
                          {st.charAt(0).toUpperCase() + st.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="staff-payment-status">
                      Payment Status
                    </label>
                    <select
                      id="staff-payment-status"
                      className="stf-select"
                      value={selectedPaymentStatus}
                      onChange={(e) => setSelectedPaymentStatus(e.target.value)}
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="stf-modal-footer">
                <button
                  type="button"
                  className="stf-btn stf-btn-secondary"
                  onClick={() => setStatusModalOrder(null)}
                  disabled={updatingOrderId === statusModalOrder._id}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stf-btn stf-btn-primary"
                  disabled={updatingOrderId === statusModalOrder._id}
                >
                  {updatingOrderId === statusModalOrder._id ? 'Updating...' : 'Save Order Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD WALK-IN ORDER MODAL */}
      {walkinModalOpen && (
        <div className="stf-modal-backdrop" role="dialog" aria-modal="true">
          <div className="stf-modal">
            <div className="stf-modal-header">
              <h3>Record Counter Walk-In Order</h3>
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setWalkinModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateWalkinOrder}>
              <div className="stf-modal-body">
                {walkinError && (
                  <div className="stf-alert stf-alert--error">
                    <AlertCircle size={16} />
                    <span>{walkinError}</span>
                  </div>
                )}

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="walkin-food-select">
                    Food Item *
                  </label>
                  <select
                    id="walkin-food-select"
                    className="stf-select"
                    value={walkinFoodId}
                    onChange={(e) => setWalkinFoodId(e.target.value)}
                    required
                  >
                    {availableFoodItems.length === 0 ? (
                      <option value="">No available food items</option>
                    ) : (
                      availableFoodItems.map((item) => (
                        <option key={item._id} value={item._id}>
                          {item.name} — ₹{item.price} (
                          {typeof item.availablePortions === 'number'
                            ? `${item.availablePortions} left`
                            : 'Available'}
                          )
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="walkin-qty">
                      Quantity *
                    </label>
                    <input
                      id="walkin-qty"
                      type="number"
                      min="1"
                      max="50"
                      className="stf-input"
                      value={walkinQty}
                      onChange={(e) => setWalkinQty(e.target.value)}
                      required
                    />
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="walkin-customer">
                      Customer Name (Optional)
                    </label>
                    <input
                      id="walkin-customer"
                      type="text"
                      className="stf-input"
                      placeholder="Walk-in Customer"
                      value={walkinCustomerName}
                      onChange={(e) => setWalkinCustomerName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="walkin-payment">
                      Payment Status
                    </label>
                    <select
                      id="walkin-payment"
                      className="stf-select"
                      value={walkinPaymentStatus}
                      onChange={(e) => setWalkinPaymentStatus(e.target.value)}
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="walkin-status">
                      Order Status
                    </label>
                    <select
                      id="walkin-status"
                      className="stf-select"
                      value={walkinOrderStatus}
                      onChange={(e) => setWalkinOrderStatus(e.target.value)}
                    >
                      <option value="completed">Completed</option>
                      <option value="preparing">Preparing</option>
                      <option value="ready">Ready</option>
                      <option value="confirmed">Confirmed</option>
                    </select>
                  </div>
                </div>

                <div className="stf-form-group" style={{ marginBottom: 0 }}>
                  <label className="stf-label" htmlFor="walkin-notes">
                    Notes (Optional)
                  </label>
                  <input
                    id="walkin-notes"
                    type="text"
                    className="stf-input"
                    placeholder="e.g. Parcel, extra chutney"
                    value={walkinNotes}
                    onChange={(e) => setWalkinNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="stf-modal-footer">
                <button
                  type="button"
                  className="stf-btn stf-btn-secondary"
                  onClick={() => setWalkinModalOpen(false)}
                  disabled={submittingWalkin}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stf-btn stf-btn-primary"
                  disabled={submittingWalkin || availableFoodItems.length === 0}
                >
                  {submittingWalkin ? 'Recording...' : 'Record Walk-In Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT FOOD ITEM MODAL */}
      {editFoodModalItem && (
        <div className="stf-modal-backdrop" role="dialog" aria-modal="true">
          <div className="stf-modal">
            <div className="stf-modal-header">
              <h3>Edit Food Item: {editFoodModalItem.name}</h3>
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setEditFoodModalItem(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditItem}>
              <div className="stf-modal-body">
                {editItemError && (
                  <div className="stf-alert stf-alert--error">
                    <AlertCircle size={16} />
                    <span>{editItemError}</span>
                  </div>
                )}

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="edit-food-name">
                    Food Name *
                  </label>
                  <input
                    id="edit-food-name"
                    type="text"
                    className="stf-input"
                    value={editItemName}
                    onChange={(e) => setEditItemName(e.target.value)}
                    required
                  />
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-period">
                      Meal Period *
                    </label>
                    <select
                      id="edit-food-period"
                      className="stf-select"
                      value={editItemServingPeriod}
                      onChange={(e) => setEditItemServingPeriod(e.target.value)}
                      required
                    >
                      {MEAL_PERIOD_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-price">
                      Price (₹) *
                    </label>
                    <input
                      id="edit-food-price"
                      type="number"
                      min="0"
                      step="0.5"
                      className="stf-input"
                      value={editItemPrice}
                      onChange={(e) => setEditItemPrice(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-unit">
                      Portion Unit *
                    </label>
                    <input
                      id="edit-food-unit"
                      type="text"
                      list="portion-unit-suggestions"
                      className="stf-input"
                      value={editItemUnit}
                      onChange={(e) => setEditItemUnit(e.target.value)}
                      required
                    />
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-portions">
                      Available Portions *
                    </label>
                    <input
                      id="edit-food-portions"
                      type="number"
                      min="0"
                      step="1"
                      className="stf-input"
                      value={editItemPortions}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditItemPortions(val);
                        if (val !== '' && Number(val) === 0) {
                          setEditItemIsAvailable(false);
                        } else if (val !== '' && Number(val) > 0) {
                          setEditItemIsAvailable(true);
                        }
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-audience">
                      Available For *
                    </label>
                    <select
                      id="edit-food-audience"
                      className="stf-select"
                      value={editItemAvailableFor}
                      onChange={(e) => setEditItemAvailableFor(e.target.value)}
                    >
                      <option value="all">All Users (Student &amp; Faculty)</option>
                      <option value="student">Students Only</option>
                      <option value="faculty">Faculty Only</option>
                    </select>
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" htmlFor="edit-food-availability">
                      Availability Status
                    </label>
                    <select
                      id="edit-food-availability"
                      className="stf-select"
                      value={editItemIsAvailable ? 'true' : 'false'}
                      onChange={(e) => setEditItemIsAvailable(e.target.value === 'true')}
                    >
                      <option value="true">Available for Ordering</option>
                      <option value="false">Sold Out / Hidden</option>
                    </select>
                  </div>
                </div>

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="edit-food-desc">
                    Description (Optional)
                  </label>
                  <textarea
                    id="edit-food-desc"
                    className="stf-textarea"
                    rows="2"
                    value={editItemDescription}
                    onChange={(e) => setEditItemDescription(e.target.value)}
                  />
                </div>

                <div className="stf-form-group" style={{ marginBottom: 0 }}>
                  <label className="stf-label" htmlFor="edit-food-image-url">
                    Food Image (Optional)
                  </label>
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
                      className="stf-btn stf-btn-secondary stf-btn-sm"
                      style={{ cursor: 'pointer' }}
                    >
                      <ImageIcon size={14} />
                      <span>{editItemImageUploading ? 'Processing...' : 'Upload Image'}</span>
                    </label>
                    {editItemImage && (
                      <button
                        type="button"
                        className="stf-btn stf-btn-danger stf-btn-sm"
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
                    className="stf-input"
                    placeholder="Or paste image URL (https://...)"
                    value={editItemImage.startsWith('data:') ? '' : editItemImage}
                    onChange={(e) => setEditItemImage(e.target.value)}
                  />
                  {editItemImage && (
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
                        src={editItemImage}
                        alt="Food preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="stf-modal-footer">
                <button
                  type="button"
                  className="stf-btn stf-btn-secondary"
                  onClick={() => setEditFoodModalItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stf-btn stf-btn-primary"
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
        <div className="stf-modal-backdrop" role="dialog" aria-modal="true">
          <div className="stf-modal">
            <div className="stf-modal-header">
              <h3>
                Edit Record: {editRecordModalItem.foodItem?.name}
              </h3>
              <button
                type="button"
                className="stf-btn stf-btn-secondary stf-btn-sm"
                onClick={() => setEditRecordModalItem(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditRecord}>
              <div className="stf-modal-body">
                {editRecordError && (
                  <div className="stf-alert stf-alert--error">
                    <AlertCircle size={16} />
                    <span>{editRecordError}</span>
                  </div>
                )}

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label">Serving Period *</label>
                    <select
                      className="stf-select"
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

                  <div className="stf-form-group">
                    <label className="stf-label">Record Status *</label>
                    <select
                      className="stf-select"
                      value={editRecordStatus}
                      onChange={(e) => setEditRecordStatus(e.target.value)}
                    >
                      <option value="draft">Draft (In Progress)</option>
                      <option value="finalized">Finalized (Session Closed)</option>
                    </select>
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label">Prepared Quantity *</label>
                    <input
                      type="number"
                      min="0"
                      className="stf-input"
                      value={editRecordPrep}
                      onChange={(e) => {
                        setEditRecordManualWaste(false);
                        setEditRecordPrep(e.target.value);
                      }}
                      required
                    />
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" style={{ color: 'var(--stf-success)' }}>
                      Sold Quantity *
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="stf-input"
                      value={editRecordSold}
                      onChange={(e) => {
                        setEditRecordManualWaste(false);
                        setEditRecordSold(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="stf-grid-2">
                  <div className="stf-form-group">
                    <label className="stf-label">Leftover (Prepared − Sold)</label>
                    <input
                      type="number"
                      className="stf-input"
                      value={Math.max(
                        0,
                        (parseInt(editRecordPrep, 10) || 0) - (parseInt(editRecordSold, 10) || 0)
                      )}
                      readOnly
                    />
                  </div>

                  <div className="stf-form-group">
                    <label className="stf-label" style={{ color: 'var(--stf-error)' }}>
                      Wasted Quantity *
                    </label>
                    <input
                      type="number"
                      min="0"
                      className="stf-input"
                      value={editRecordDiscarded}
                      onChange={(e) => {
                        setEditRecordManualWaste(true);
                        setEditRecordDiscarded(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="stf-form-group">
                  <label className="stf-label">Reason for Waste</label>
                  <select
                    className="stf-select"
                    value={editRecordReason}
                    onChange={(e) => setEditRecordReason(e.target.value)}
                  >
                    <option value="">None / Not Discarded</option>
                    <option value="Overcooked">Overcooked</option>
                    <option value="Spoiled">Spoiled</option>
                    <option value="Expired">Expired</option>
                    <option value="Unsold">Unsold</option>
                    <option value="Over-prepared Batch">Over-prepared Batch</option>
                    <option value="End of Day Spoilage">End of Day Spoilage</option>
                    <option value="Cooking / Temperature Issue">Cooking / Temperature Issue</option>
                    <option value="Customer Plate Return">Customer Plate Return</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="stf-form-group" style={{ marginBottom: 0 }}>
                  <label className="stf-label">Notes / Remarks</label>
                  <input
                    type="text"
                    className="stf-input"
                    value={editRecordNotes}
                    onChange={(e) => setEditRecordNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="stf-modal-footer">
                <button
                  type="button"
                  className="stf-btn stf-btn-secondary"
                  onClick={() => setEditRecordModalItem(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="stf-btn stf-btn-primary"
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
