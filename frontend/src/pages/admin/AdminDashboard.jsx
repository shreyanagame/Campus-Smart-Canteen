import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  analyticsService,
  userService,
  foodItemService,
  wasteActionService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../../components/NotificationBell';
import {
  BarChart3,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Download,
  ShieldCheck,
  Utensils,
  ClipboardList,
  Sliders,
  Lightbulb,
  Info,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  Trash2,
  Clock,
  CheckSquare,
  Calendar,
  X
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const AdminDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics' | 'users'

  // Analytics State
  const [overview, setOverview] = useState(null);
  const [itemWise, setItemWise] = useState([]);
  const [trends, setTrends] = useState([]);
  const [trendInterval, setTrendInterval] = useState('daily');
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Configurable Waste/Leftover Threshold (Default: 20%)
  const [wasteThreshold, setWasteThreshold] = useState(20);

  // Analytics Date Range & Meal Period Filters
  const [filterPreset, setFilterPreset] = useState('all'); // 'all' | '7d' | '14d' | '30d' | 'custom'
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [servingPeriodFilter, setServingPeriodFilter] = useState('All'); // 'All' | 'Breakfast' | 'Lunch' | 'Snacks'

  // Menu-Wise Food Quantity Table Sorting State (Default: Highest Discarded Descending)
  const [menuSortField, setMenuSortField] = useState('discarded');
  const [menuSortOrder, setMenuSortOrder] = useState('desc');

  // User Management State
  const [users, setUsers] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('staff');
  const [userMsg, setUserMsg] = useState('');

  // Weekly Reduction Scorecard & Item Accountability State
  const [scorecard, setScorecard] = useState(null);
  const [scorecardRefDate, setScorecardRefDate] = useState('');
  const [accountabilityItems, setAccountabilityItems] = useState([]);
  const [accountabilityDays, setAccountabilityDays] = useState(30);
  const [wasteActions, setWasteActions] = useState([]);
  const [actionStatusFilter, setActionStatusFilter] = useState('');
  const [accountabilityLoading, setAccountabilityLoading] = useState(false);
  const [foodItemsList, setFoodItemsList] = useState([]);

  // Waste Reduction Action Modal State
  const [showActionModal, setShowActionModal] = useState(false);
  const [editingActionId, setEditingActionId] = useState(null);
  const [actionForm, setActionForm] = useState({
    foodItem: '',
    actionTitle: '',
    actionType: 'Reduce Preparation',
    targetServingPeriod: 'All-Day',
    status: 'Pending',
    plannedActionDetails: '',
    targetReductionPercentage: 20,
    resolutionNotes: ''
  });
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');

  const formatDateDDMMYYYY = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '—';
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : dateStr;
  };

  const applyDatePreset = (preset) => {
    setFilterPreset(preset);
    if (preset === 'all') {
      setStartDateFilter('');
      setEndDateFilter('');
      return;
    }
    const daysMap = { '7d': 7, '14d': 14, '30d': 30 };
    const span = daysMap[preset];
    if (!span) return;
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (span - 1));
    setStartDateFilter(start.toISOString().split('T')[0]);
    setEndDateFilter(end.toISOString().split('T')[0]);
  };

  const resetAnalyticsFilters = () => {
    setFilterPreset('all');
    setStartDateFilter('');
    setEndDateFilter('');
    setServingPeriodFilter('All');
  };

  // Fetch Analytics
  const loadAnalytics = async () => {
    try {
      setAnalyticsLoading(true);
      const commonParams = {};
      if (startDateFilter) commonParams.startDate = startDateFilter;
      if (endDateFilter) commonParams.endDate = endDateFilter;
      if (servingPeriodFilter && servingPeriodFilter !== 'All') {
        commonParams.servingPeriod = servingPeriodFilter;
      }

      const [ovRes, iwRes, trRes] = await Promise.all([
        analyticsService.getOverview(commonParams),
        analyticsService.getItemWise({ ...commonParams, threshold: wasteThreshold }),
        analyticsService.getTrends({ ...commonParams, interval: trendInterval })
      ]);

      if (ovRes.success) setOverview(ovRes);
      if (iwRes.success) setItemWise(iwRes.data || []);
      if (trRes.success) setTrends(trRes.data || []);
    } catch (err) {
      console.error('Failed to load analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  // Fetch Accountability & Scorecard Data
  const loadAccountabilityData = async () => {
    try {
      setAccountabilityLoading(true);
      const scParams = scorecardRefDate ? { referenceDate: scorecardRefDate } : {};
      const actParams = actionStatusFilter ? { status: actionStatusFilter } : {};

      const [scRes, accRes, actRes, itemsRes] = await Promise.all([
        analyticsService.getWeeklyScorecard(scParams),
        analyticsService.getItemAccountability({ days: accountabilityDays }),
        wasteActionService.getAll(actParams),
        foodItemService.getAll()
      ]);

      if (scRes.success) setScorecard(scRes.scorecard);
      if (accRes.success) setAccountabilityItems(accRes.data || []);
      if (actRes.success) setWasteActions(actRes.data || []);
      if (itemsRes.success) setFoodItemsList(itemsRes.data || itemsRes.foodItems || []);
    } catch (err) {
      console.error('Failed to load accountability data:', err);
    } finally {
      setAccountabilityLoading(false);
    }
  };

  // Fetch Users
  const loadUsers = async () => {
    try {
      const params = userRoleFilter ? { role: userRoleFilter } : {};
      const res = await userService.getAll(params);
      if (res.success && res.users) {
        setUsers(res.users);
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [trendInterval, startDateFilter, endDateFilter, servingPeriodFilter, wasteThreshold]);

  useEffect(() => {
    loadUsers();
  }, [userRoleFilter]);

  useEffect(() => {
    if (activeTab === 'accountability') {
      loadAccountabilityData();
    }
  }, [activeTab, scorecardRefDate, accountabilityDays, actionStatusFilter]);

  // Waste Reduction Action Handlers (Admin Only)
  const handleOpenActionModal = (preselectedItem = null, existingAction = null) => {
    setActionMsg('');
    setActionError('');
    if (existingAction) {
      setEditingActionId(existingAction._id);
      setActionForm({
        foodItem: existingAction.foodItem?._id || existingAction.foodItem || '',
        actionTitle: existingAction.actionTitle || '',
        actionType: existingAction.actionType || 'Reduce Preparation',
        targetServingPeriod: existingAction.targetServingPeriod || 'All-Day',
        status: existingAction.status || 'Pending',
        plannedActionDetails: existingAction.plannedActionDetails || '',
        targetReductionPercentage: existingAction.targetReductionPercentage || 20,
        resolutionNotes: existingAction.resolutionNotes || ''
      });
    } else {
      setEditingActionId(null);
      const defaultItemId = preselectedItem ? preselectedItem.foodItemId : (foodItemsList[0]?._id || '');
      const defaultTitle = preselectedItem
        ? `Reduce ${preselectedItem.foodItemName} preparation count`
        : '';
      const defaultDetails = preselectedItem
        ? `Item is averaging ${preselectedItem.discardedWasteRate}% discarded waste. Target smaller initial batches.`
        : '';

      setActionForm({
        foodItem: defaultItemId,
        actionTitle: defaultTitle,
        actionType: 'Reduce Preparation',
        targetServingPeriod: 'All-Day',
        status: 'Pending',
        plannedActionDetails: defaultDetails,
        targetReductionPercentage: 20,
        resolutionNotes: ''
      });
    }
    setShowActionModal(true);
  };

  const handleSaveAction = async (e) => {
    e.preventDefault();
    setActionMsg('');
    setActionError('');
    try {
      if (editingActionId) {
        const res = await wasteActionService.update(editingActionId, actionForm);
        if (res.success) {
          setActionMsg('Action updated successfully!');
          setTimeout(() => {
            setShowActionModal(false);
            loadAccountabilityData();
          }, 500);
        }
      } else {
        const res = await wasteActionService.create(actionForm);
        if (res.success) {
          setActionMsg('Action created successfully!');
          setTimeout(() => {
            setShowActionModal(false);
            loadAccountabilityData();
          }, 500);
        }
      }
    } catch (err) {
      setActionError(err.message || 'Failed to save waste reduction action.');
    }
  };

  const handleQuickStatusChange = async (actionId, newStatus) => {
    try {
      const res = await wasteActionService.update(actionId, { status: newStatus });
      if (res.success) {
        loadAccountabilityData();
      }
    } catch (err) {
      alert(err.message || 'Failed to update action status.');
    }
  };

  const handleDeleteAction = async (actionId) => {
    if (!window.confirm('Are you sure you want to delete this waste reduction action?')) {
      return;
    }
    try {
      const res = await wasteActionService.delete(actionId);
      if (res.success) {
        loadAccountabilityData();
      }
    } catch (err) {
      alert(err.message || 'Failed to delete action.');
    }
  };

  // Handle Creating Staff/Admin User
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserMsg('');
    try {
      const res = await userService.create({
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole
      });
      if (res.success) {
        setUserMsg(`Account created for ${res.user.name} (${res.user.role}) successfully!`);
        setNewUserName('');
        setNewUserEmail('');
        setNewUserPassword('');
        loadUsers();
      }
    } catch (err) {
      setUserMsg(err.message || 'Failed to create user account.');
    }
  };

  // Toggle Account Active/Suspended Status
  const handleToggleStatus = async (targetUser) => {
    const newStatus = targetUser.accountStatus === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Are you sure you want to change ${targetUser.name}'s account to ${newStatus}?`)) {
      return;
    }
    try {
      const res = await userService.updateStatus(targetUser._id, newStatus);
      if (res.success) {
        loadUsers();
      }
    } catch (err) {
      alert(err.message || 'Failed to update user status.');
    }
  };

  // Dynamic Rule-Based Recommendation prioritizing Actual Discarded Waste
  const getOverallRecommendation = (summary, threshold) => {
    if (!summary || summary.totalRecords === 0) {
      return {
        type: 'info',
        title: 'No Daily Records Recorded',
        text: 'No food records have been submitted for this period yet. Staff can record prepared, sold, and discarded quantities from the Staff Dashboard.'
      };
    }

    const discardedRate = parseFloat(summary.actualDiscardedWasteRate ?? summary.wastePercentage ?? 0);
    const leftoverRate = parseFloat(summary.leftoverRate ?? summary.leftoverPercentage ?? 0);
    const draftCount = parseInt(summary.draftRecordsCount || 0, 10);
    const stockouts = summary.stockoutsCount || 0;

    // Rule 1: High actual discarded waste (primary metric)
    if (discardedRate >= threshold) {
      return {
        type: 'warning',
        title: `High Actual Discarded Waste (${discardedRate}% ≥ ${threshold}% threshold)`,
        text: `Actual discarded food waste is at ${discardedRate}%, meeting or exceeding your ${threshold}% target. Suggest reducing portion preparation for the next comparable serving period to prevent avoidable kitchen waste.${draftCount > 0 ? ` (${draftCount} draft ${draftCount === 1 ? 'record pending' : 'records pending'} final sign-off).` : ''}`
      };
    }

    // Rule 2: Low actual discarded waste and frequent stockouts
    if (discardedRate < 5 && (stockouts > 0 || (summary.totalSold > 0 && summary.totalSold === summary.totalPrepared))) {
      return {
        type: 'info',
        title: `Low Discarded Waste with High Demand (${discardedRate}% discarded)`,
        text: 'Actual discarded food waste is negligible and menu items are selling out completely. Suggest cautiously increasing preparation quantities for peak serving periods.'
      };
    }

    // Rule 3: Draft records awaiting final sign-off
    if (draftCount > 0) {
      return {
        type: 'info',
        title: `Draft Records Awaiting Finalization (${draftCount} ${draftCount === 1 ? 'Record' : 'Records'} Pending Final Sign-Off)`,
        text: `${draftCount === 1 ? 'This daily record remains' : 'These daily records remain'} in Draft status awaiting kitchen staff end-of-shift finalization.`
      };
    }

    // Rule 2: Low actual discarded waste and frequent stockouts
    if (discardedRate < 5 && (stockouts > 0 || (summary.totalSold > 0 && summary.totalSold === summary.totalPrepared))) {
      return {
        type: 'info',
        title: `Low Discarded Waste with High Demand (${discardedRate}% discarded)`,
        text: 'Actual discarded food waste is negligible and menu items are selling out completely. Suggest cautiously increasing preparation quantities for peak serving periods.'
      };
    }

    // Default: Optimal balance
    return {
      type: 'success',
      title: `Optimal Kitchen Balance (${discardedRate}% discarded waste rate)`,
      text: 'Great job! Food preparation is closely matched to student and faculty consumption with minimal discarded waste.'
    };
  };

  const currentRecommendation = overview?.summary
    ? getOverallRecommendation(overview.summary, wasteThreshold)
    : null;

  // Chart Data: Operations Trend Line Chart
  const trendLabels = trends.map((t) => t.period);
  const trendChartData = {
    labels: trendLabels,
    datasets: [
      {
        label: 'Prepared (portions)',
        data: trends.map((t) => t.totalPrepared),
        borderColor: '#94a3b8',
        backgroundColor: 'rgba(148, 163, 184, 0.1)',
        tension: 0.3
      },
      {
        label: 'Sold / Consumed (portions)',
        data: trends.map((t) => t.totalSold),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        tension: 0.3,
        fill: true
      },
      {
        label: 'Discarded (portions)',
        data: trends.map((t) => t.totalDiscarded || 0),
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        tension: 0.3
      }
    ]
  };

  // Chart Data: Item-wise Comparison Bar Chart
  const topItems = itemWise.slice(0, 8);
  const itemLabels = topItems.map((i) => i.foodItem.name);
  const itemBarData = {
    labels: itemLabels,
    datasets: [
      {
        label: 'Quantity Sold',
        data: topItems.map((i) => i.totalSold),
        backgroundColor: '#10b981'
      },
      {
        label: 'Quantity Discarded',
        data: topItems.map((i) => i.totalDiscarded || 0),
        backgroundColor: '#ef4444'
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: '#94a3b8', font: { family: 'Inter', size: 12 } }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8' }
      },
      y: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8' }
      }
    }
  };

  // Processed Menu Items for Menu-Wise Food Quantity Table
  // Uses actual discarded quantities entered by staff (never Prepared - Sold)
  // Food Waste Percentage = (Actual Discarded / Quantity Prepared) * 100 (safe zero-division)
  const processedMenuItems = useMemo(() => {
    return itemWise.map((item) => {
      const prepared = Number(item.totalPrepared) || 0;
      const sold = Number(item.totalSold) || 0;
      const discarded = Number(item.totalDiscarded) || 0;
      const wastePercentage = prepared > 0 ? (discarded / prepared) * 100 : null;
      const price = typeof item.foodItem?.price === 'number' ? item.foodItem.price : 0;
      const estimatedDiscardedCost =
        item.estimatedDiscardedWasteCost !== undefined
          ? Number(item.estimatedDiscardedWasteCost) || 0
          : Math.round(discarded * price * 100) / 100;

      return {
        id: item.foodItem?.id || item.foodItem?._id || item.foodItem?.name || Math.random().toString(),
        name: item.foodItem?.name || 'Unnamed Item',
        category: item.foodItem?.category || 'General',
        servingPeriod: item.foodItem?.servingPeriod || item.foodItem?.category || 'Lunch',
        price,
        daysRecorded: Number(item.daysRecorded) || 0,
        highWasteDaysCount: Number(item.highWasteDaysCount) || 0,
        avgPrepared: Number(item.avgPrepared) || 0,
        avgSold: Number(item.avgSold) || 0,
        suggestedPrepQuantity: item.suggestedPrepQuantity ?? null,
        suggestionReason: item.suggestionReason || '',
        isRepeatedHighWaste: Boolean(item.isRepeatedHighWaste),
        quantityPrepared: prepared,
        quantitySold: sold,
        quantityDiscarded: discarded,
        foodWastePercentage: wastePercentage,
        estimatedDiscardedCost,
        hasValidPrice: price > 0
      };
    });
  }, [itemWise]);

  // Bottom Total row sums prepared, sold, and actual discarded across filtered menu items
  const totals = useMemo(() => {
    const prepared = processedMenuItems.reduce((sum, i) => sum + i.quantityPrepared, 0);
    const sold = processedMenuItems.reduce((sum, i) => sum + i.quantitySold, 0);
    const discarded = processedMenuItems.reduce((sum, i) => sum + i.quantityDiscarded, 0);
    const estimatedDiscardedCost = Math.round(
      processedMenuItems.reduce((sum, i) => sum + (i.estimatedDiscardedCost || 0), 0) * 100
    ) / 100;
    const overallWaste = prepared > 0 ? (discarded / prepared) * 100 : null;

    return {
      quantityPrepared: prepared,
      quantitySold: sold,
      quantityDiscarded: discarded,
      estimatedDiscardedCost,
      foodWastePercentage: overallWaste
    };
  }, [processedMenuItems]);

  // Identify which individual menu items have the highest discarded quantity and waste percentage
  const maxDiscardedQty = useMemo(() => {
    if (processedMenuItems.length === 0) return 0;
    return Math.max(...processedMenuItems.map((i) => i.quantityDiscarded), 0);
  }, [processedMenuItems]);

  const maxWastePercentage = useMemo(() => {
    const preparedItems = processedMenuItems.filter((i) => i.quantityPrepared > 0 && i.foodWastePercentage !== null);
    if (preparedItems.length === 0) return 0;
    return Math.max(...preparedItems.map((i) => i.foodWastePercentage), 0);
  }, [processedMenuItems]);

  const topDiscardedItem = useMemo(() => {
    if (maxDiscardedQty <= 0) return null;
    return processedMenuItems.find((i) => i.quantityDiscarded === maxDiscardedQty);
  }, [processedMenuItems, maxDiscardedQty]);

  const topWastePercentageItem = useMemo(() => {
    if (maxWastePercentage <= 0) return null;
    return processedMenuItems.find(
      (i) => i.quantityPrepared > 0 && i.foodWastePercentage !== null && Math.abs(i.foodWastePercentage - maxWastePercentage) < 0.001
    );
  }, [processedMenuItems, maxWastePercentage]);

  // Smart Waste Alerts: items meeting/exceeding configured threshold + repeated high-waste indicator
  const highWasteAlertItems = useMemo(() => {
    return processedMenuItems
      .filter((i) => i.quantityPrepared > 0 && i.foodWastePercentage !== null && i.foodWastePercentage >= wasteThreshold)
      .sort((a, b) => (b.isRepeatedHighWaste ? 1 : 0) - (a.isRepeatedHighWaste ? 1 : 0) || b.foodWastePercentage - a.foodWastePercentage);
  }, [processedMenuItems, wasteThreshold]);

  // Simple rule-based preparation suggestions from historical prepared & sold averages
  const preparationSuggestions = useMemo(() => {
    return processedMenuItems
      .filter((i) => i.daysRecorded > 0 && i.quantityPrepared > 0 && i.suggestedPrepQuantity !== null)
      .sort((a, b) => (b.foodWastePercentage || 0) - (a.foodWastePercentage || 0));
  }, [processedMenuItems]);

  // Sorted menu items based on selected sort field and order
  const sortedMenuItems = useMemo(() => {
    const list = [...processedMenuItems];
    list.sort((a, b) => {
      let valA = a[menuSortField];
      let valB = b[menuSortField];

      if (menuSortField === 'name') {
        valA = a.name.toLowerCase();
        valB = b.name.toLowerCase();
        return menuSortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      if (menuSortField === 'prepared') {
        valA = a.quantityPrepared;
        valB = b.quantityPrepared;
      } else if (menuSortField === 'sold') {
        valA = a.quantitySold;
        valB = b.quantitySold;
      } else if (menuSortField === 'discarded') {
        valA = a.quantityDiscarded;
        valB = b.quantityDiscarded;
      } else if (menuSortField === 'wastePercentage') {
        valA = a.foodWastePercentage ?? -1;
        valB = b.foodWastePercentage ?? -1;
      }

      if (valA === valB) {
        return b.quantityDiscarded - a.quantityDiscarded;
      }
      return menuSortOrder === 'asc' ? valA - valB : valB - valA;
    });
    return list;
  }, [processedMenuItems, menuSortField, menuSortOrder]);

  // Export Analytics CSV (respects active date range, meal period, and sort order)
  const handleExportCSV = () => {
    if (sortedMenuItems.length === 0) {
      alert('No data available to export for the selected filters.');
      return;
    }

    const activeDateLabel = startDateFilter || endDateFilter
      ? `${startDateFilter ? formatDateDDMMYYYY(startDateFilter) : 'Start'} - ${endDateFilter ? formatDateDDMMYYYY(endDateFilter) : 'Present'}`
      : 'All Dates';
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const headers = [
      'Menu Item,Meal Period Filter,Date Range,Quantity Prepared,Quantity Sold,Actual Discarded,Food Waste Percentage,Suggested Next Prep,Estimated Discarded Value (INR)'
    ];
    const rows = sortedMenuItems.map((i) => {
      const pctStr = i.quantityPrepared > 0 && i.foodWastePercentage !== null ? `${i.foodWastePercentage.toFixed(1)}%` : 'N/A';
      const prepSuggestion = i.suggestedPrepQuantity !== null ? i.suggestedPrepQuantity : 'N/A';
      const estCost = i.hasValidPrice ? i.estimatedDiscardedCost.toFixed(2) : 'N/A';
      return `${escapeCsv(i.name)},${escapeCsv(servingPeriodFilter)},${escapeCsv(activeDateLabel)},${i.quantityPrepared},${i.quantitySold},${i.quantityDiscarded},${pctStr},${prepSuggestion},${estCost}`;
    });
    const totalPctStr = totals.quantityPrepared > 0 && totals.foodWastePercentage !== null ? `${totals.foodWastePercentage.toFixed(1)}%` : 'N/A';
    rows.push(
      `"Total",${escapeCsv(servingPeriodFilter)},${escapeCsv(activeDateLabel)},${totals.quantityPrepared},${totals.quantitySold},${totals.quantityDiscarded},${totalPctStr},"-",${totals.estimatedDiscardedCost.toFixed(2)}`
    );

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const periodSlug = servingPeriodFilter.toLowerCase();
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `canteen_waste_report_${periodSlug}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasDiscardedRecorded = (overview?.summary?.totalDiscarded || 0) > 0;
  const totalPreparedOverview = overview?.summary?.totalPrepared || 0;
  const discardedRate = parseFloat(overview?.summary?.actualDiscardedWasteRate ?? overview?.summary?.wastePercentage ?? 0);
  const leftoverRate = parseFloat(overview?.summary?.leftoverRate ?? overview?.summary?.leftoverPercentage ?? 0);
  const isHighWaste = totalPreparedOverview > 0 && discardedRate >= wasteThreshold;
  const hasActiveFilters = Boolean(startDateFilter || endDateFilter || servingPeriodFilter !== 'All');

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <span className={`badge ${user?.role === 'admin' ? 'badge-admin' : 'badge-staff'}`}>
              {user?.role === 'admin' ? 'Administrator Hub' : 'Staff Reduction Oversight'}
            </span>
            <span className="badge badge-demo">Campus Smart Canteen</span>
          </div>
          <h1 style={{ fontSize: '2rem' }}>Canteen Food Waste Analytics</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Monitor prepared, sold, and discarded food quantities, evaluate waste percentages against configurable thresholds, and manage user accounts.
          </p>
        </div>

        {/* Quick Access to Canteen Menu & Staff Operations */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <NotificationBell />
          <Link
            to="/student"
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            title="View live food menu and pre-ordering"
          >
            <Utensils size={15} />
            <span>Canteen Menu</span>
          </Link>
          <Link
            to="/staff"
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            title="Open staff kitchen operations"
          >
            <ClipboardList size={15} />
            <span>Staff Dashboard</span>
          </Link>
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleExportCSV}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Food Waste Analytics
        </button>
        <button
          className={`tab-btn ${activeTab === 'accountability' ? 'active' : ''}`}
          onClick={() => setActiveTab('accountability')}
        >
          <Target size={16} style={{ display: 'inline', marginRight: '6px' }} />
          Weekly Reduction & Accountability
        </button>
        {user?.role === 'admin' && (
          <button
            className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <ShieldCheck size={16} style={{ display: 'inline', marginRight: '6px' }} />
            User & Staff Management
          </button>
        )}
      </div>

      {/* TAB 1: Food Waste Analytics */}
      {activeTab === 'analytics' && (
        <div>
          {/* Analytics Filters Bar (Date Range & Meal Period) */}
          <div className="card" style={{ marginBottom: '1.25rem', padding: '1.15rem 1.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.98rem' }}>
                <Calendar size={17} color="var(--color-primary)" />
                <span>Analytics Filters</span>
                {analyticsLoading && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-muted)' }}>Updating...</span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { key: 'all', label: 'All Dates' },
                  { key: '7d', label: 'Last 7 Days' },
                  { key: '14d', label: 'Last 14 Days' },
                  { key: '30d', label: 'Last 30 Days' }
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    className={`btn btn-sm ${filterPreset === p.key ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.78rem', padding: '0.28rem 0.65rem' }}
                    onClick={() => applyDatePreset(p.key)}
                  >
                    {p.label}
                  </button>
                ))}
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.76rem', padding: '0.28rem 0.6rem' }}
                    onClick={resetAnalyticsFilters}
                  >
                    <X size={13} style={{ marginRight: '3px' }} />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem', alignItems: 'end' }}>
              <div>
                <label className="form-label" htmlFor="analytics-start-date" style={{ fontSize: '0.78rem', marginBottom: '0.3rem' }}>
                  From Date {startDateFilter ? `(${formatDateDDMMYYYY(startDateFilter)})` : ''}
                </label>
                <input
                  id="analytics-start-date"
                  type="date"
                  className="form-input"
                  value={startDateFilter}
                  onChange={(e) => {
                    setFilterPreset('custom');
                    setStartDateFilter(e.target.value);
                  }}
                />
              </div>

              <div>
                <label className="form-label" htmlFor="analytics-end-date" style={{ fontSize: '0.78rem', marginBottom: '0.3rem' }}>
                  To Date {endDateFilter ? `(${formatDateDDMMYYYY(endDateFilter)})` : ''}
                </label>
                <input
                  id="analytics-end-date"
                  type="date"
                  className="form-input"
                  value={endDateFilter}
                  onChange={(e) => {
                    setFilterPreset('custom');
                    setEndDateFilter(e.target.value);
                  }}
                />
              </div>

              <div>
                <label className="form-label" htmlFor="analytics-meal-period" style={{ fontSize: '0.78rem', marginBottom: '0.3rem' }}>
                  Meal Period
                </label>
                <select
                  id="analytics-meal-period"
                  className="form-select"
                  value={servingPeriodFilter}
                  onChange={(e) => setServingPeriodFilter(e.target.value)}
                >
                  <option value="All">All Meal Periods</option>
                  <option value="Breakfast">Breakfast</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Snacks">Snacks</option>
                </select>
              </div>
            </div>
          </div>

          {/* Configurable Actual Discarded Waste Threshold Control */}
          <div className="card" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ background: 'rgba(239, 68, 68, 0.15)', color: 'var(--color-accent-rose)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
                <Sliders size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>Configurable Actual Discarded Waste Threshold</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Target threshold applied to <strong>Actual Discarded Food Waste Rate</strong> (Discarded ÷ Prepared × 100). Default: 20%. Note: Leftover rate is monitored separately.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Discarded Waste Threshold:</span>
              <input
                type="number"
                min="1"
                max="100"
                className="form-input"
                style={{ width: '80px', textAlign: 'center', fontWeight: 700 }}
                value={wasteThreshold}
                onChange={(e) => setWasteThreshold(Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 20)))}
              />
              <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>%</span>

              <div style={{ display: 'flex', gap: '0.25rem', marginLeft: '0.5rem' }}>
                {[10, 15, 20, 25].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-sm ${wasteThreshold === preset ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                    onClick={() => setWasteThreshold(preset)}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dynamic Rule-Based Recommendation Banner */}
          {currentRecommendation && (
            <div
              style={{
                marginBottom: '1.5rem',
                padding: '1rem 1.25rem',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                background:
                  currentRecommendation.type === 'warning'
                    ? 'rgba(239, 68, 68, 0.12)'
                    : currentRecommendation.type === 'info'
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'rgba(16, 185, 129, 0.12)',
                border: `1px solid ${
                  currentRecommendation.type === 'warning'
                    ? 'rgba(239, 68, 68, 0.3)'
                    : currentRecommendation.type === 'info'
                    ? 'rgba(245, 158, 11, 0.3)'
                    : 'rgba(16, 185, 129, 0.3)'
                }`,
                color:
                  currentRecommendation.type === 'warning'
                    ? 'var(--color-accent-rose)'
                    : currentRecommendation.type === 'info'
                    ? 'var(--color-accent-amber)'
                    : 'var(--color-accent-emerald)'
              }}
            >
              {currentRecommendation.type === 'warning' ? (
                <AlertTriangle size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
              ) : currentRecommendation.type === 'info' ? (
                <Lightbulb size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
              ) : (
                <CheckCircle2 size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
              )}
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.2rem' }}>
                  {currentRecommendation.title}
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
                  {currentRecommendation.text}
                </div>
              </div>
            </div>
          )}

          {/* Top KPI Stat Cards - 3 Food Quantity Fields */}
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            {/* 1. Prepared Portions */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1' }}>
                <BarChart3 size={24} />
              </div>
              <div>
                <div className="stat-value">{overview?.summary?.totalPrepared || 0}</div>
                <div className="stat-label">Quantity Prepared</div>
              </div>
            </div>

            {/* 2. Sold Portions */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-primary)' }}>
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: 'var(--color-primary)' }}>
                  {overview?.summary?.totalSold || 0}
                </div>
                <div className="stat-label">Quantity Sold</div>
              </div>
            </div>

            {/* 3. Quantity Discarded */}
            <div className="stat-card" style={{ border: isHighWaste ? '1px solid rgba(239, 68, 68, 0.4)' : undefined }}>
              <div
                className="stat-icon"
                style={{
                  background: isHighWaste ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)',
                  color: 'var(--color-accent-rose)'
                }}
              >
                <Trash2 size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--text-main)' }}>
                  {overview?.summary?.totalDiscarded || 0}
                </div>
                <div className="stat-label" style={{ fontWeight: 600 }}>
                  Quantity Discarded {isHighWaste && <span className="badge badge-rose" style={{ marginLeft: '4px' }}>≥ Threshold</span>}
                </div>
              </div>
            </div>

            {/* 4. Food Waste Percentage (Actual Discarded / Prepared * 100) */}
            <div className="stat-card" style={{ border: isHighWaste ? '1px solid rgba(239, 68, 68, 0.4)' : undefined }}>
              <div
                className="stat-icon"
                style={{
                  background: isHighWaste ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                  color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--color-primary)'
                }}
              >
                {isHighWaste ? <AlertTriangle size={24} /> : <TrendingDown size={24} />}
              </div>
              <div>
                <div className="stat-value" style={{ color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--color-primary)' }}>
                  {totalPreparedOverview > 0
                    ? `${discardedRate}%`
                    : (overview?.summary?.totalRecords || 0) > 0
                    ? 'N/A'
                    : '0%'}
                </div>
                <div className="stat-label">
                  Food Waste %{' '}
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-dim)', fontWeight: 400 }}>
                    (Actual Discarded ÷ Prepared)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Smart Waste Alerts & Previous Period Comparison */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
            {/* Smart Waste Alerts */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <AlertTriangle size={18} color={highWasteAlertItems.length > 0 ? 'var(--color-accent-rose)' : 'var(--color-primary)'} />
                  <span>Smart Waste Alerts (≥ {wasteThreshold}%)</span>
                </h3>
                <span className="badge" style={{ background: highWasteAlertItems.length > 0 ? 'rgba(239, 68, 68, 0.18)' : 'rgba(16, 185, 129, 0.15)', color: highWasteAlertItems.length > 0 ? 'var(--color-accent-rose)' : 'var(--color-primary)' }}>
                  {highWasteAlertItems.length} {highWasteAlertItems.length === 1 ? 'Alert' : 'Alerts'}
                </span>
              </div>

              {highWasteAlertItems.length === 0 ? (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.65rem 0' }}>
                  No menu items exceed the {wasteThreshold}% discarded waste threshold for the selected filters.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {highWasteAlertItems.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.22)'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span>{item.name}</span>
                          {item.isRepeatedHighWaste && (
                            <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.2)', color: 'var(--color-accent-amber)', fontSize: '0.68rem', padding: '0.1rem 0.4rem' }}>
                              Repeated ({item.highWasteDaysCount} sessions)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {item.quantityDiscarded} discarded of {item.quantityPrepared} prepared
                        </div>
                      </div>
                      <span style={{ fontWeight: 800, color: 'var(--color-accent-rose)', fontSize: '0.92rem', whiteSpace: 'nowrap' }}>
                        {item.foodWastePercentage.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Previous Equivalent Period Comparison */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {overview?.previousPeriodComparison?.direction === 'decreased' ? (
                    <TrendingDown size={18} color="var(--color-primary)" />
                  ) : overview?.previousPeriodComparison?.direction === 'increased' ? (
                    <TrendingUp size={18} color="var(--color-accent-rose)" />
                  ) : (
                    <BarChart3 size={18} color="var(--text-muted)" />
                  )}
                  <span>Previous Period Comparison</span>
                </h3>
                {overview?.previousPeriodComparison?.comparisonLabel && (
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
                    {overview.previousPeriodComparison.comparisonLabel}
                  </span>
                )}
              </div>

              {overview?.previousPeriodComparison?.hasPreviousData ? (() => {
                const cmp = overview.previousPeriodComparison;
                const isBetter = cmp.direction === 'decreased';
                const isWorse = cmp.direction === 'increased';
                const absDelta = Math.abs(cmp.rateDelta || 0).toFixed(2);
                return (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div style={{ background: 'var(--bg-elevated)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)' }}>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          Previous ({formatDateDDMMYYYY(cmp.previousPeriod.startDate)} – {formatDateDDMMYYYY(cmp.previousPeriod.endDate)})
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.2rem' }}>
                          {cmp.previousPeriod.wastePercentage}%
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-dim)' }}>
                          {cmp.previousPeriod.totalDiscarded}/{cmp.previousPeriod.totalPrepared} portions
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-elevated)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)' }}>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          Current ({formatDateDDMMYYYY(cmp.currentPeriod.startDate)} – {formatDateDDMMYYYY(cmp.currentPeriod.endDate)})
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.2rem', color: isBetter ? 'var(--color-primary)' : isWorse ? 'var(--color-accent-rose)' : 'var(--text-main)' }}>
                          {cmp.currentPeriod.wastePercentage}%
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-dim)' }}>
                          {cmp.currentPeriod.totalDiscarded}/{cmp.currentPeriod.totalPrepared} portions
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        color: isBetter ? 'var(--color-primary)' : isWorse ? 'var(--color-accent-rose)' : 'var(--text-muted)'
                      }}
                    >
                      {isBetter ? (
                        <>
                          <ArrowDownRight size={16} />
                          <span>Waste decreased by {absDelta} percentage points compared to the previous period.</span>
                        </>
                      ) : isWorse ? (
                        <>
                          <ArrowUpRight size={16} />
                          <span>Waste increased by {absDelta} percentage points compared to the previous period.</span>
                        </>
                      ) : (
                        <span>Waste percentage remained unchanged compared to the previous period.</span>
                      )}
                    </div>
                  </div>
                );
              })() : (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.65rem 0', lineHeight: 1.5 }}>
                  Insufficient baseline data in the previous equivalent period to compare waste percentages.
                </div>
              )}
            </div>
          </div>

          {/* Revenue & Financial Estimates Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1rem' }}>
            {/* Estimated Value of Discarded Food */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Discarded Food Value (Estimate)</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                {overview?.summary?.hasValidMenuPriceData ? (
                  `₹${(overview?.summary?.estimatedDiscardedWasteCost || 0).toLocaleString()}`
                ) : (
                  <span style={{ fontSize: '1.2rem', color: 'var(--text-dim)' }}>Pricing Unavailable</span>
                )}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                {overview?.summary?.hasValidMenuPriceData
                  ? 'Estimated loss calculated from Actual Discarded Quantity × Menu Price (unsold retained items excluded).'
                  : 'Menu price data is unavailable for discarded food items.'}
              </div>
            </div>

            {/* Estimated Sales Revenue */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Canteen Sales Revenue (Estimate)</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                ₹{overview?.summary?.totalRevenue?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Estimated sales revenue from sold portions (Sold Portions × Menu Price).
              </div>
            </div>

            {/* Estimated Unsold / Leftover Value */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Unsold Leftover Value (Estimate)</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-accent-amber)' }}>
                ₹{overview?.summary?.estimatedLeftoverCost?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Estimated value of unsold surplus portions — tracked separately and not assumed discarded.
              </div>
            </div>
          </div>

          {/* Distinction Banner: Actual Recorded Counts vs. Estimates */}
          <div
            style={{
              marginBottom: '2rem',
              padding: '0.75rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              fontSize: '0.82rem',
              color: 'var(--text-muted)'
            }}
          >
            <Info size={16} color="#60a5fa" style={{ flexShrink: 0 }} />
            <div>
              <strong>Actual Recorded Counts vs. Price Estimates:</strong> Prepared, sold, and discarded counts reflect exact staff entries. Financial figures (₹) are estimates calculated from current catalog prices, and unsold portions are not automatically treated as discarded.
            </div>
          </div>

          {/* Simple Rule-Based Preparation Suggestions */}
          {preparationSuggestions.length > 0 && (
            <div className="card" style={{ marginBottom: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Lightbulb size={18} color="var(--color-primary)" />
                    <span>Rule-Based Preparation Suggestions</span>
                  </h3>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Transparent rule using historical Prepared &amp; Sold averages per session (Avg Sold + 5% buffer). Not AI-generated.
                  </p>
                </div>
              </div>

              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Menu Item</th>
                      <th>Sessions</th>
                      <th>Avg Prepared</th>
                      <th>Avg Sold</th>
                      <th>Suggested Next Prep</th>
                      <th>Rule Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preparationSuggestions.slice(0, 6).map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontWeight: 600 }}>{item.name}</td>
                        <td>{item.daysRecorded}</td>
                        <td>{item.avgPrepared}</td>
                        <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{item.avgSold}</td>
                        <td>
                          <span className="badge badge-student" style={{ fontWeight: 700 }}>
                            {item.suggestedPrepQuantity} portions
                          </span>
                        </td>
                        <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.suggestionReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Charts: Timeline & Leftovers Comparison */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem', marginBottom: '2rem' }}>
            {/* Timeline Chart */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.15rem' }}>Daily Food Preparation & Consumption Timeline</h3>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {['daily', 'weekly', 'monthly'].map((int) => (
                    <button
                      key={int}
                      type="button"
                      className={`btn btn-sm ${trendInterval === int ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setTrendInterval(int)}
                    >
                      {int.charAt(0).toUpperCase() + int.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="chart-container">
                {trends.length > 0 ? (
                  <Line data={trendChartData} options={chartOptions} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-dim)' }}>
                    No timeline records available yet.
                  </div>
                )}
              </div>
            </div>

            {/* Item-wise Bar Chart */}
            <div className="card">
              <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem' }}>
                Sold Portions vs Discarded Portions by Menu Item
              </h3>
              <div className="chart-container">
                {itemWise.length > 0 ? (
                  <Bar data={itemBarData} options={chartOptions} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-dim)' }}>
                    No item records available.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Menu-Wise Food Quantity & Waste Analytics Table */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>Menu-Wise Food Quantity & Waste Breakdown</h3>
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Individual menu item quantities: Prepared, Sold, Actual Discarded, Food Waste % (Discarded ÷ Prepared × 100), and Estimated Discarded Loss.
                </p>
              </div>

              {processedMenuItems.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportCSV}
                  title="Export Menu-Wise Quantities to CSV"
                >
                  <Download size={14} style={{ marginRight: '0.4rem' }} />
                  Export Menu-Wise CSV
                </button>
              )}
            </div>

            {processedMenuItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1.5rem', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📊</div>
                <div style={{ fontWeight: 600, fontSize: '1.1rem', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
                  No Daily Food Records Found
                </div>
                <div style={{ maxWidth: '480px', margin: '0 auto 1.5rem', fontSize: '0.9rem', lineHeight: '1.5' }}>
                  No food preparation, leftover, or discarded food data has been logged for this period yet. Staff can log daily serving periods directly from the kitchen terminal.
                </div>
                <Link to="/staff" className="btn btn-primary btn-sm">
                  Go to Staff Operations Dashboard
                </Link>
              </div>
            ) : (
              <div>
                {/* Highlight Cards to immediately identify highest discarded quantity and waste percentage */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '1rem',
                    marginBottom: '1.25rem'
                  }}
                >
                  <div
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-accent-rose)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Highest Discarded Item
                      </div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '0.2rem' }}>
                        {topDiscardedItem ? topDiscardedItem.name : 'None'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'var(--color-accent-rose)', fontWeight: 700, fontSize: '0.85rem' }}>
                        {topDiscardedItem ? `${topDiscardedItem.quantityDiscarded} discarded` : '0'}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'rgba(245, 158, 11, 0.08)',
                      border: '1px solid rgba(245, 158, 11, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-accent-amber)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Highest Food Waste Rate
                      </div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '0.2rem' }}>
                        {topWastePercentageItem ? topWastePercentageItem.name : 'None'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.2)', color: 'var(--color-accent-amber)', fontWeight: 700, fontSize: '0.85rem' }}>
                        {topWastePercentageItem ? `${topWastePercentageItem.foodWastePercentage.toFixed(1)}% waste` : '0.0%'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Sort Controls */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>Quick Sort:</span>
                  <button
                    type="button"
                    className={`btn btn-sm ${menuSortField === 'discarded' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      if (menuSortField === 'discarded') {
                        setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setMenuSortField('discarded');
                        setMenuSortOrder('desc');
                      }
                    }}
                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                  >
                    Highest Discarded {menuSortField === 'discarded' ? (menuSortOrder === 'desc' ? '↓' : '↑') : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${menuSortField === 'wastePercentage' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      if (menuSortField === 'wastePercentage') {
                        setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setMenuSortField('wastePercentage');
                        setMenuSortOrder('desc');
                      }
                    }}
                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                  >
                    Highest Waste % {menuSortField === 'wastePercentage' ? (menuSortOrder === 'desc' ? '↓' : '↑') : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${menuSortField === 'prepared' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      if (menuSortField === 'prepared') {
                        setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setMenuSortField('prepared');
                        setMenuSortOrder('desc');
                      }
                    }}
                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                  >
                    Quantity Prepared {menuSortField === 'prepared' ? (menuSortOrder === 'desc' ? '↓' : '↑') : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${menuSortField === 'sold' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      if (menuSortField === 'sold') {
                        setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setMenuSortField('sold');
                        setMenuSortOrder('desc');
                      }
                    }}
                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                  >
                    Quantity Sold {menuSortField === 'sold' ? (menuSortOrder === 'desc' ? '↓' : '↑') : ''}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${menuSortField === 'name' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      if (menuSortField === 'name') {
                        setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                      } else {
                        setMenuSortField('name');
                        setMenuSortOrder('asc');
                      }
                    }}
                    style={{ fontSize: '0.78rem', padding: '0.25rem 0.6rem' }}
                  >
                    Menu Item {menuSortField === 'name' ? (menuSortOrder === 'asc' ? '↑' : '↓') : ''}
                  </button>
                </div>

                {/* Menu-Wise Table with exact columns and bottom Total row */}
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th
                          onClick={() => {
                            setMenuSortField('name');
                            setMenuSortOrder(menuSortField === 'name' && menuSortOrder === 'asc' ? 'desc' : 'asc');
                          }}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          title="Click to sort by Menu Item"
                        >
                          Menu Item {menuSortField === 'name' ? (menuSortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th
                          onClick={() => {
                            setMenuSortField('prepared');
                            setMenuSortOrder(menuSortField === 'prepared' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                          }}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          title="Click to sort by Quantity Prepared"
                        >
                          Quantity Prepared {menuSortField === 'prepared' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                        </th>
                        <th
                          onClick={() => {
                            setMenuSortField('sold');
                            setMenuSortOrder(menuSortField === 'sold' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                          }}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          title="Click to sort by Quantity Sold"
                        >
                          Quantity Sold {menuSortField === 'sold' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                        </th>
                        <th
                          onClick={() => {
                            setMenuSortField('discarded');
                            setMenuSortOrder(menuSortField === 'discarded' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                          }}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          title="Click to sort by Quantity Discarded"
                        >
                          Quantity Discarded {menuSortField === 'discarded' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                        </th>
                        <th
                          onClick={() => {
                            setMenuSortField('wastePercentage');
                            setMenuSortOrder(menuSortField === 'wastePercentage' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                          }}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          title="Click to sort by Food Waste Percentage"
                        >
                          Food Waste Percentage {menuSortField === 'wastePercentage' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                        </th>
                        <th>Est. Discarded Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedMenuItems.map((item) => {
                        const isTopDiscarded = maxDiscardedQty > 0 && item.quantityDiscarded === maxDiscardedQty;
                        const isTopWastePct =
                          maxWastePercentage > 0 &&
                          item.quantityPrepared > 0 &&
                          item.foodWastePercentage !== null &&
                          Math.abs(item.foodWastePercentage - maxWastePercentage) < 0.001;
                        const isHighWaste =
                          item.quantityPrepared > 0 &&
                          item.foodWastePercentage !== null &&
                          item.foodWastePercentage >= wasteThreshold;

                        return (
                          <tr
                            key={item.id}
                            style={{
                              background: isTopDiscarded ? 'rgba(239, 68, 68, 0.04)' : undefined
                            }}
                          >
                            <td style={{ fontWeight: 600 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span>{item.name}</span>
                                {isTopDiscarded && (
                                  <span
                                    className="badge"
                                    style={{
                                      background: 'rgba(239, 68, 68, 0.18)',
                                      color: 'var(--color-accent-rose)',
                                      fontSize: '0.7rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem'
                                    }}
                                    title="Item with the highest discarded quantity"
                                  >
                                    Top Discarded
                                  </span>
                                )}
                                {isTopWastePct && (
                                  <span
                                    className="badge"
                                    style={{
                                      background: 'rgba(245, 158, 11, 0.18)',
                                      color: 'var(--color-accent-amber)',
                                      fontSize: '0.7rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem'
                                    }}
                                    title="Item with the highest food waste percentage"
                                  >
                                    Highest Waste %
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>{item.quantityPrepared}</td>
                            <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{item.quantitySold}</td>
                            <td
                              style={{
                                color: item.quantityDiscarded > 0 ? 'var(--color-accent-rose)' : 'var(--text-dim)',
                                fontWeight: item.quantityDiscarded > 0 ? 700 : 500
                              }}
                            >
                              {item.quantityDiscarded}
                            </td>
                            <td>
                              {item.quantityPrepared > 0 && item.foodWastePercentage !== null ? (
                                <span
                                  className="badge"
                                  style={{
                                    background: isHighWaste
                                      ? 'rgba(239, 68, 68, 0.15)'
                                      : item.foodWastePercentage > 0
                                      ? 'rgba(245, 158, 11, 0.15)'
                                      : 'rgba(16, 185, 129, 0.15)',
                                    color: isHighWaste
                                      ? 'var(--color-accent-rose)'
                                      : item.foodWastePercentage > 0
                                      ? 'var(--color-accent-amber)'
                                      : 'var(--color-accent-emerald)',
                                    fontWeight: 700
                                  }}
                                >
                                  {item.foodWastePercentage.toFixed(1)}%
                                </span>
                              ) : (
                                <span className="badge badge-demo">N/A</span>
                              )}
                            </td>
                            <td style={{ color: item.estimatedDiscardedCost > 0 ? 'var(--color-accent-rose)' : 'var(--text-dim)', fontWeight: 600 }}>
                              {item.hasValidPrice ? `₹${item.estimatedDiscardedCost.toLocaleString()}` : 'N/A'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr
                        style={{
                          fontWeight: 'bold',
                          background: 'rgba(255, 255, 255, 0.05)',
                          borderTop: '2px solid var(--border-color)'
                        }}
                      >
                        <td style={{ fontWeight: 700, padding: '0.85rem 1rem' }}>
                          <strong>Total</strong>
                        </td>
                        <td style={{ fontWeight: 700, padding: '0.85rem 1rem' }}>{totals.quantityPrepared}</td>
                        <td style={{ fontWeight: 700, padding: '0.85rem 1rem', color: 'var(--color-primary)' }}>
                          {totals.quantitySold}
                        </td>
                        <td
                          style={{
                            fontWeight: 700,
                            padding: '0.85rem 1rem',
                            color: totals.quantityDiscarded > 0 ? 'var(--color-accent-rose)' : 'inherit'
                          }}
                        >
                          {totals.quantityDiscarded}
                        </td>
                        <td style={{ fontWeight: 700, padding: '0.85rem 1rem' }}>
                          {totals.quantityPrepared > 0 && totals.foodWastePercentage !== null ? (
                            <span
                              className="badge"
                              style={{
                                background: totals.foodWastePercentage >= wasteThreshold
                                  ? 'rgba(239, 68, 68, 0.15)'
                                  : totals.foodWastePercentage > 0
                                  ? 'rgba(245, 158, 11, 0.15)'
                                  : 'rgba(16, 185, 129, 0.15)',
                                color: totals.foodWastePercentage >= wasteThreshold
                                  ? 'var(--color-accent-rose)'
                                  : totals.foodWastePercentage > 0
                                  ? 'var(--color-accent-amber)'
                                  : 'var(--color-accent-emerald)',
                                fontWeight: 700
                              }}
                            >
                              {totals.foodWastePercentage.toFixed(1)}%
                            </span>
                          ) : (
                            <span className="badge badge-demo">N/A</span>
                          )}
                        </td>
                        <td style={{ fontWeight: 700, padding: '0.85rem 1rem', color: totals.estimatedDiscardedCost > 0 ? 'var(--color-accent-rose)' : 'inherit' }}>
                          ₹{totals.estimatedDiscardedCost.toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Food Waste Accountability & Weekly Reduction Tracker */}
      {activeTab === 'accountability' && (
        <div>
          {/* Header & Controls */}
          <div className="card" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-primary)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
                <Target size={22} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>Weekly Waste Reduction Scorecard & Accountability</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Track 7-day reduction progress, audit item disposal reasons, and manage targeted reduction actions.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Calendar size={15} color="var(--text-muted)" />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Reference End Date:</span>
                <input
                  type="date"
                  className="form-input"
                  style={{ width: 'auto', padding: '0.3rem 0.6rem', fontSize: '0.82rem' }}
                  value={scorecardRefDate}
                  onChange={(e) => setScorecardRefDate(e.target.value)}
                />
              </div>

              {scorecardRefDate && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setScorecardRefDate('')}
                  style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
                >
                  Reset to Current
                </button>
              )}

              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleOpenActionModal()}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Plus size={15} />
                  <span>Log Reduction Action</span>
                </button>
              )}
            </div>
          </div>

          {/* Section 1: Weekly Waste Reduction Scorecard */}
          <div className="card" style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>Weekly Discarded Food Reduction Scorecard</span>
                  {scorecard?.isComparable && (
                    <span className="badge badge-demo" style={{ fontSize: '0.75rem' }}>
                      Consecutive 7-Day Comparison
                    </span>
                  )}
                </h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Evaluates actual discarded portions over consecutive, non-overlapping 7-day calendar windows.
                </div>
              </div>
            </div>

            {/* Scorecard Reduction Outcome Banner */}
            {scorecard && (
              <div
                style={{
                  marginBottom: '1.5rem',
                  padding: '1.25rem',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  background: !scorecard.isComparable
                    ? 'rgba(245, 158, 11, 0.08)'
                    : scorecard.reductionPercentage > 0
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.15), rgba(19, 29, 51, 0.9))'
                    : scorecard.reductionPercentage < 0
                    ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(19, 29, 51, 0.9))'
                    : 'rgba(16, 185, 129, 0.08)',
                  border: `1px solid ${
                    !scorecard.isComparable
                      ? 'rgba(245, 158, 11, 0.3)'
                      : scorecard.reductionPercentage > 0
                      ? 'rgba(16, 185, 129, 0.4)'
                      : scorecard.reductionPercentage < 0
                      ? 'rgba(239, 68, 68, 0.4)'
                      : 'rgba(16, 185, 129, 0.3)'
                  }`
                }}
              >
                <div style={{ flexShrink: 0 }}>
                  {!scorecard.isComparable ? (
                    <Info size={32} color="var(--color-accent-amber)" />
                  ) : scorecard.reductionPercentage > 0 ? (
                    <div style={{ background: 'rgba(16, 185, 129, 0.2)', padding: '0.75rem', borderRadius: '50%', color: 'var(--color-primary)' }}>
                      <TrendingDown size={32} />
                    </div>
                  ) : scorecard.reductionPercentage < 0 ? (
                    <div style={{ background: 'rgba(239, 68, 68, 0.2)', padding: '0.75rem', borderRadius: '50%', color: 'var(--color-accent-rose)' }}>
                      <TrendingUp size={32} />
                    </div>
                  ) : (
                    <div style={{ background: 'rgba(16, 185, 129, 0.2)', padding: '0.75rem', borderRadius: '50%', color: 'var(--color-primary)' }}>
                      <CheckCircle2 size={32} />
                    </div>
                  )}
                </div>

                <div style={{ flexGrow: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                      {!scorecard.isComparable ? (
                        <span style={{ color: 'var(--color-accent-amber)' }}>Baseline Comparison Incomplete</span>
                      ) : scorecard.reductionPercentage > 0 ? (
                        <span style={{ color: 'var(--color-primary)' }}>
                          {scorecard.reductionPercentage}% Waste Reduction Achieved
                        </span>
                      ) : scorecard.reductionPercentage < 0 ? (
                        <span style={{ color: 'var(--color-accent-rose)' }}>
                          {Math.abs(scorecard.reductionPercentage)}% Waste Increase
                        </span>
                      ) : scorecard.status === 'zero_waste_maintained' ? (
                        <span style={{ color: 'var(--color-primary)' }}>
                          Zero Discarded Waste Sustained
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-main)' }}>
                          Discarded Waste Unchanged
                        </span>
                      )}
                    </div>

                    {scorecard.isComparable && scorecard.reductionPercentage !== null && (
                      <span
                        className="badge"
                        style={{
                          background: scorecard.reductionPercentage > 0 ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                          color: scorecard.reductionPercentage > 0 ? 'var(--color-primary)' : 'var(--color-accent-rose)',
                          fontWeight: 700
                        }}
                      >
                        {scorecard.reductionPercentage > 0 ? `-${scorecard.differenceDiscarded} portions` : `+${Math.abs(scorecard.differenceDiscarded || 0)} portions`}
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                    {scorecard.message}
                  </div>
                </div>
              </div>
            )}

            {/* Side-by-Side 7-Day Comparison Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
              {/* Previous 7-Day Baseline Card */}
              <div
                style={{
                  background: 'rgba(19, 29, 51, 0.6)',
                  border: '1px solid rgba(148, 163, 184, 0.15)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.25rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#94a3b8' }}>
                    Previous 7-Day Baseline
                  </div>
                  <span className="badge" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1', fontSize: '0.72rem' }}>
                    {scorecard?.previousWeek?.periodLabel || 'Prior 7 Days'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Prepared</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                      {scorecard?.previousWeek?.totalPrepared || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sold</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                      {scorecard?.previousWeek?.totalSold || 0}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.75rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-accent-rose)', fontWeight: 600 }}>
                      Actual Discarded Food
                    </div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                      {scorecard?.previousWeek?.totalDiscarded || 0} <span style={{ fontSize: '0.85rem' }}>portions</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Waste Rate</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-accent-rose)' }}>
                      {scorecard?.previousWeek?.discardedWasteRate || 0}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Current 7-Day Performance Card */}
              <div
                style={{
                  background: 'rgba(19, 29, 51, 0.6)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.25rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-primary)' }}>
                    Current 7-Day Period
                  </div>
                  <span className="badge badge-student" style={{ fontSize: '0.72rem' }}>
                    {scorecard?.currentWeek?.periodLabel || 'Current 7 Days'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Prepared</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                      {scorecard?.currentWeek?.totalPrepared || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sold</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                      {scorecard?.currentWeek?.totalSold || 0}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: (scorecard?.currentWeek?.discardedWasteRate || 0) <= (scorecard?.previousWeek?.discardedWasteRate || 0)
                      ? 'rgba(16, 185, 129, 0.08)'
                      : 'rgba(239, 68, 68, 0.08)',
                    border: `1px solid ${
                      (scorecard?.currentWeek?.discardedWasteRate || 0) <= (scorecard?.previousWeek?.discardedWasteRate || 0)
                        ? 'rgba(16, 185, 129, 0.25)'
                        : 'rgba(239, 68, 68, 0.25)'
                    }`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.75rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-main)', fontWeight: 600 }}>
                      Actual Discarded Food
                    </div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                      {scorecard?.currentWeek?.totalDiscarded || 0} <span style={{ fontSize: '0.85rem' }}>portions</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Waste Rate</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                      {scorecard?.currentWeek?.discardedWasteRate || 0}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Item-Wise Waste Accountability Table */}
          <div className="card" style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem' }}>Menu Item Waste Accountability & Disposal Reasons</h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Audits recurring food discard patterns and recorded disposal causes to support kitchen accountability.
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Analysis Window:</span>
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`btn btn-sm ${accountabilityDays === d ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                    onClick={() => setAccountabilityDays(d)}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            {accountabilityItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                No food records found within the selected {accountabilityDays}-day window.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Prepared</th>
                      <th>Sold</th>
                      <th>Actual Discarded</th>
                      <th>Discard Rate</th>
                      <th>Recorded Disposal Reasons</th>
                      <th>Accountability Status</th>
                      <th>Rule-Based Recommendation</th>
                      {user?.role === 'admin' && <th>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {accountabilityItems.map((item) => {
                      const isHighWaste = item.accountabilityStatus === 'HIGH_WASTE';
                      const isSurplus = item.accountabilityStatus === 'MODERATE_SURPLUS';

                      return (
                        <tr key={item.foodItemId}>
                          <td style={{ fontWeight: 600 }}>{item.foodItemName}</td>
                          <td>
                            <span className="badge badge-faculty">{item.category}</span>
                          </td>
                          <td>{item.totalPrepared}</td>
                          <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{item.totalSold}</td>
                          <td style={{ color: item.totalDiscarded > 0 ? 'var(--color-accent-rose)' : 'var(--text-dim)', fontWeight: 700 }}>
                            {item.totalDiscarded} portions
                          </td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background: isHighWaste ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--color-accent-emerald)',
                                fontWeight: 700
                              }}
                            >
                              {item.discardedWasteRate}%
                            </span>
                          </td>
                          <td>
                            {item.disposalReasons && item.disposalReasons.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                                {item.disposalReasons.map((dr, idx) => (
                                  <span
                                    key={idx}
                                    className="badge"
                                    style={{
                                      background: 'rgba(244, 63, 94, 0.1)',
                                      color: 'var(--color-accent-rose)',
                                      fontSize: '0.72rem'
                                    }}
                                  >
                                    {dr.reason} ×{dr.count}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>None logged</span>
                            )}
                          </td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background: isHighWaste
                                  ? 'rgba(239, 68, 68, 0.15)'
                                  : isSurplus
                                  ? 'rgba(245, 158, 11, 0.15)'
                                  : 'rgba(16, 185, 129, 0.15)',
                                color: isHighWaste
                                  ? 'var(--color-accent-rose)'
                                  : isSurplus
                                  ? 'var(--color-accent-amber)'
                                  : 'var(--color-accent-emerald)',
                                fontWeight: 700
                              }}
                            >
                              {item.accountabilityStatus.replace('_', ' ')}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.82rem', maxWidth: '280px', lineHeight: '1.4' }}>
                            {item.recommendation}
                          </td>
                          {user?.role === 'admin' && (
                            <td>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', whiteSpace: 'nowrap' }}
                                onClick={() => handleOpenActionModal(item)}
                              >
                                + Target Action
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Section 3: Waste Reduction Action Tracker */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>Waste Reduction Action Tracker</span>
                  <span className="badge badge-admin">{wasteActions.length} Actions</span>
                </h3>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Manage targeted preparation adjustments and measure post-action waste reduction impact.
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  {['', 'Pending', 'In Progress', 'Completed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`btn btn-sm ${actionStatusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                      onClick={() => setActionStatusFilter(st)}
                    >
                      {st || 'All Actions'}
                    </button>
                  ))}
                </div>

                {user?.role === 'admin' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleOpenActionModal()}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <Plus size={15} />
                    <span>Log Action</span>
                  </button>
                )}
              </div>
            </div>

            {wasteActions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                No waste reduction actions logged yet.
                {user?.role === 'admin' && (
                  <div style={{ marginTop: '0.75rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleOpenActionModal()}
                    >
                      Create First Reduction Action
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
                {wasteActions.map((act) => {
                  const isCompleted = act.status === 'Completed';
                  const isInProgress = act.status === 'In Progress';
                  const impact = act.impactAnalysis?.impact || 'pending_data';

                  return (
                    <div
                      key={act._id}
                      style={{
                        background: 'rgba(19, 29, 51, 0.7)',
                        border: `1px solid ${
                          impact === 'improved'
                            ? 'rgba(16, 185, 129, 0.35)'
                            : isCompleted
                            ? 'rgba(59, 130, 246, 0.3)'
                            : 'rgba(148, 163, 184, 0.18)'
                        }`,
                        borderRadius: 'var(--radius-md)',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div>
                        {/* Status & Type Bar */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                          <span
                            className="badge"
                            style={{
                              background: isCompleted
                                ? 'rgba(16, 185, 129, 0.15)'
                                : isInProgress
                                ? 'rgba(59, 130, 246, 0.15)'
                                : 'rgba(245, 158, 11, 0.15)',
                              color: isCompleted
                                ? 'var(--color-accent-emerald)'
                                : isInProgress
                                ? '#60a5fa'
                                : 'var(--color-accent-amber)',
                              fontWeight: 700
                            }}
                          >
                            {act.status}
                          </span>

                          <span className="badge badge-demo" style={{ fontSize: '0.7rem' }}>
                            {act.actionType} • {act.targetServingPeriod}
                          </span>
                        </div>

                        {/* Title */}
                        <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.35rem', color: 'var(--text-main)' }}>
                          {act.actionTitle}
                        </h4>

                        {/* Food Item */}
                        <div style={{ fontSize: '0.82rem', color: 'var(--color-primary)', fontWeight: 600, marginBottom: '0.6rem' }}>
                          {act.foodItem?.name || 'All Menu Items'} ({act.foodItem?.category || 'General'})
                        </div>

                        {/* Metrics Bar */}
                        <div
                          style={{
                            background: 'rgba(0, 0, 0, 0.25)',
                            padding: '0.6rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '0.78rem',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, 1fr)',
                            gap: '0.5rem',
                            marginBottom: '0.75rem'
                          }}
                        >
                          <div>
                            <span style={{ color: 'var(--text-muted)' }}>Baseline Discard: </span>
                            <strong>~{act.baselineDiscardedPortions} portions</strong>
                          </div>
                          <div>
                            <span style={{ color: 'var(--text-muted)' }}>Target Reduction: </span>
                            <strong>{act.targetReductionPercentage}%</strong>
                          </div>
                        </div>

                        {/* Planned Action Details */}
                        {act.plannedActionDetails && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem', lineHeight: '1.4' }}>
                            {act.plannedActionDetails}
                          </div>
                        )}

                        {/* Resolution Notes */}
                        {act.resolutionNotes && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--color-accent-emerald)', marginBottom: '0.75rem', fontStyle: 'italic' }}>
                            Resolution: {act.resolutionNotes}
                          </div>
                        )}
                      </div>

                      {/* Post-Action Impact Banner */}
                      <div style={{ marginTop: '0.75rem', borderTop: '1px solid rgba(148, 163, 184, 0.1)', paddingTop: '0.75rem' }}>
                        <div
                          style={{
                            padding: '0.5rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '0.78rem',
                            background: impact === 'improved'
                              ? 'rgba(16, 185, 129, 0.12)'
                              : impact === 'no_improvement'
                              ? 'rgba(245, 158, 11, 0.1)'
                              : 'rgba(148, 163, 184, 0.08)',
                            color: impact === 'improved'
                              ? 'var(--color-accent-emerald)'
                              : impact === 'no_improvement'
                              ? 'var(--color-accent-amber)'
                              : 'var(--text-dim)',
                            marginBottom: '0.75rem',
                            lineHeight: '1.4'
                          }}
                        >
                          <strong>Post-Action Impact: </strong>
                          {act.impactAnalysis?.improvementNote}
                        </div>

                        {/* Admin Action Controls vs Staff Read-Only Info */}
                        {user?.role === 'admin' ? (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                            <select
                              className="form-select"
                              style={{ width: 'auto', padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                              value={act.status}
                              onChange={(e) => handleQuickStatusChange(act._id, e.target.value)}
                            >
                              <option value="Pending">Pending</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                            </select>

                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                                onClick={() => handleOpenActionModal(null, act)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem', color: 'var(--color-accent-rose)' }}
                                onClick={() => handleDeleteAction(act._id)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            <span>Target Period: <strong style={{ color: 'var(--text-main)' }}>{act.targetServingPeriod}</strong></span>
                            <span>Assigned Goal: <strong style={{ color: 'var(--color-accent-emerald)' }}>-{act.targetReductionPercentage}% Discard</strong></span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Waste Action Modal (Admin Only) */}
          {showActionModal && (
            <div
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(0, 0, 0, 0.75)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
                padding: '1rem'
              }}
            >
              <div
                className="card"
                style={{
                  width: '100%',
                  maxWidth: '540px',
                  maxHeight: '90vh',
                  overflowY: 'auto'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Target size={20} color="var(--color-primary)" />
                    <span>{editingActionId ? 'Edit Waste Reduction Action' : 'Log Waste Reduction Action'}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowActionModal(false)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    <X size={20} />
                  </button>
                </div>

                {actionMsg && <div className="alert alert-success" style={{ marginBottom: '1rem' }}>{actionMsg}</div>}
                {actionError && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{actionError}</div>}

                <form onSubmit={handleSaveAction}>
                  <div className="form-group">
                    <label className="form-label">Target Menu Item *</label>
                    <select
                      className="form-select"
                      value={actionForm.foodItem}
                      onChange={(e) => setActionForm({ ...actionForm, foodItem: e.target.value })}
                      required
                    >
                      <option value="">Select food item...</option>
                      {foodItemsList.map((fi) => (
                        <option key={fi._id} value={fi._id}>
                          {fi.name} ({fi.category}) - ₹{fi.price}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Action Title *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Reduce Lunch portion preparation by 15 portions"
                      value={actionForm.actionTitle}
                      onChange={(e) => setActionForm({ ...actionForm, actionTitle: e.target.value })}
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                    <div className="form-group">
                      <label className="form-label">Action Strategy</label>
                      <select
                        className="form-select"
                        value={actionForm.actionType}
                        onChange={(e) => setActionForm({ ...actionForm, actionType: e.target.value })}
                      >
                        <option value="Reduce Preparation">Reduce Preparation</option>
                        <option value="Adjust Batch Timing">Adjust Batch Timing</option>
                        <option value="Portion Size Review">Portion Size Review</option>
                        <option value="Improve Storage & Reuse">Improve Storage & Reuse</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Serving Period</label>
                      <select
                        className="form-select"
                        value={actionForm.targetServingPeriod}
                        onChange={(e) => setActionForm({ ...actionForm, targetServingPeriod: e.target.value })}
                      >
                        <option value="All-Day">All-Day</option>
                        <option value="Breakfast">Breakfast</option>
                        <option value="Lunch">Lunch</option>
                        <option value="Snacks">Snacks</option>
                        <option value="Dinner">Dinner</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                    <div className="form-group">
                      <label className="form-label">Target Reduction (%)</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        className="form-input"
                        value={actionForm.targetReductionPercentage}
                        onChange={(e) => setActionForm({ ...actionForm, targetReductionPercentage: parseInt(e.target.value, 10) || 20 })}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Status</label>
                      <select
                        className="form-select"
                        value={actionForm.status}
                        onChange={(e) => setActionForm({ ...actionForm, status: e.target.value })}
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Planned Kitchen Details / Instructions</label>
                    <textarea
                      className="form-input"
                      rows={2}
                      placeholder="e.g. Cap initial batch at 80 portions. Prepare supplemental 15-portion batch only if sold out by 1:15 PM."
                      value={actionForm.plannedActionDetails}
                      onChange={(e) => setActionForm({ ...actionForm, plannedActionDetails: e.target.value })}
                    />
                  </div>

                  {actionForm.status === 'Completed' && (
                    <div className="form-group">
                      <label className="form-label">Resolution / Outcome Notes</label>
                      <textarea
                        className="form-input"
                        rows={2}
                        placeholder="e.g. Batch size reduced successfully; zero discarded portions recorded over 5 days."
                        value={actionForm.resolutionNotes}
                        onChange={(e) => setActionForm({ ...actionForm, resolutionNotes: e.target.value })}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setShowActionModal(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      {editingActionId ? 'Save Changes' : 'Create Reduction Action'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: User & Staff Management (Admin Only) */}
      {activeTab === 'users' && user?.role === 'admin' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 420px) 1fr', gap: '2rem' }}>
          {/* Create Staff / Admin Form */}
          <div className="card">
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={20} color="var(--color-primary)" />
              <span>Provision User Account</span>
            </h2>

            {userMsg && (
              <div className="alert alert-info">
                <span>{userMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Master Chef"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="e.g. chef@campus.edu"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Temporary password (min 6 chars)"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Assigned Role</label>
                <select
                  className="form-select"
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                >
                  <option value="staff">Canteen Staff</option>
                  <option value="admin">Administrator</option>
                  <option value="faculty">Faculty</option>
                  <option value="student">Student</option>
                </select>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Provision Account
              </button>
            </form>
          </div>

          {/* Users Directory */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem' }}>User Directory ({users.length})</h2>
              <select
                className="form-select"
                style={{ width: 'auto' }}
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
              >
                <option value="">All Roles</option>
                <option value="admin">Admin</option>
                <option value="staff">Staff</option>
                <option value="faculty">Faculty</option>
                <option value="student">Student</option>
              </select>
            </div>

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u._id}>
                      <td style={{ fontWeight: 600 }}>{u.name}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`badge badge-${u.role}`}>{u.role}</span>
                      </td>
                      <td>
                        <span className={`badge ${u.accountStatus === 'active' ? 'badge-student' : 'badge-staff'}`}>
                          {u.accountStatus}
                        </span>
                      </td>
                      <td>
                        {u._id !== user?.id && (
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                            onClick={() => handleToggleStatus(u)}
                          >
                            {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
