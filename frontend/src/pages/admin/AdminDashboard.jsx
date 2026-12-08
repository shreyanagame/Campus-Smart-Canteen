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
import '../../styles/AdminDashboard.css';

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
  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics' | 'accountability' | 'users'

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
        borderColor: '#E98A35',
        backgroundColor: 'rgba(233, 138, 53, 0.1)',
        tension: 0.3
      },
      {
        label: 'Sold / Consumed (portions)',
        data: trends.map((t) => t.totalSold),
        borderColor: '#15803D',
        backgroundColor: 'rgba(21, 128, 61, 0.1)',
        tension: 0.3,
        fill: true
      },
      {
        label: 'Discarded (portions)',
        data: trends.map((t) => t.totalDiscarded || 0),
        borderColor: '#B91C1C',
        backgroundColor: 'rgba(185, 28, 28, 0.08)',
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
        backgroundColor: '#16A34A',
        borderRadius: 6
      },
      {
        label: 'Quantity Discarded',
        data: topItems.map((i) => i.totalDiscarded || 0),
        backgroundColor: '#DC2626',
        borderRadius: 6
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: '#292929', font: { family: 'Inter', weight: '600', size: 12 } }
      }
    },
    scales: {
      x: {
        grid: { color: '#F1E7DB' },
        ticks: { color: '#77716A' }
      },
      y: {
        beginAtZero: true,
        grid: { color: '#F1E7DB' },
        ticks: { color: '#77716A' }
      }
    }
  };

  // Processed Menu Items for Menu-Wise Food Quantity Table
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

  const totalPreparedOverview = overview?.summary?.totalPrepared || 0;
  const discardedRate = parseFloat(overview?.summary?.actualDiscardedWasteRate ?? overview?.summary?.wastePercentage ?? 0);
  const isHighWaste = totalPreparedOverview > 0 && discardedRate >= wasteThreshold;
  const hasActiveFilters = Boolean(startDateFilter || endDateFilter || servingPeriodFilter !== 'All');

  return (
    <div className="adm-page">
      <div className="adm-container">
        {/* Header */}
        <header className="adm-header">
          <div>
            <div className="adm-header-badges">
              <span className="adm-badge adm-badge--peach">
                {user?.role === 'admin' ? 'Administrator Hub' : 'Staff Reduction Oversight'}
              </span>
              <span className="adm-badge adm-badge--neutral">Campus Smart Canteen</span>
            </div>
            <h1 className="adm-title">Canteen Food Waste Analytics</h1>
            <p className="adm-subtitle">
              Monitor prepared, sold, and discarded food quantities, evaluate waste percentages against configurable thresholds, and manage user accounts.
            </p>
          </div>

          <div className="adm-header-actions">
            <NotificationBell variant="cream" />
            <Link
              to="/student"
              className="adm-btn adm-btn-secondary adm-btn-sm"
              title="View live food menu and pre-ordering"
            >
              <Utensils size={15} />
              <span>Canteen Menu</span>
            </Link>
            <Link
              to="/staff"
              className="adm-btn adm-btn-secondary adm-btn-sm"
              title="Open staff kitchen operations"
            >
              <ClipboardList size={15} />
              <span>Staff Dashboard</span>
            </Link>
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-sm"
              onClick={handleExportCSV}
            >
              <Download size={15} />
              <span>Export CSV</span>
            </button>
          </div>
        </header>

        {/* Navigation Tabs */}
        <nav className="adm-tabs" aria-label="Admin dashboard sections">
          <button
            type="button"
            className={`adm-tab ${activeTab === 'analytics' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            <BarChart3 size={16} />
            <span>Food Waste Analytics</span>
          </button>
          <button
            type="button"
            className={`adm-tab ${activeTab === 'accountability' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('accountability')}
          >
            <Target size={16} />
            <span>Weekly Reduction &amp; Accountability</span>
          </button>
          {user?.role === 'admin' && (
            <button
              type="button"
              className={`adm-tab ${activeTab === 'users' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('users')}
            >
              <ShieldCheck size={16} />
              <span>User &amp; Staff Management</span>
            </button>
          )}
        </nav>

        {/* ============================================================
            TAB 1: Food Waste Analytics
            ============================================================ */}
        {activeTab === 'analytics' && (
          <div className="adm-stack">
            {/* Analytics Filters Bar */}
            <section className="adm-card" aria-label="Analytics filters">
              <div className="adm-section-head">
                <div className="adm-section-title">
                  <Calendar size={18} color="#E98A35" />
                  <span>Analytics Filters</span>
                  {analyticsLoading && (
                    <span className="adm-badge adm-badge--peach">Updating...</span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  {[
                    { key: 'all', label: 'All Dates' },
                    { key: '7d', label: 'Last 7 Days' },
                    { key: '14d', label: 'Last 14 Days' },
                    { key: '30d', label: 'Last 30 Days' }
                  ].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={`adm-btn adm-btn-xs ${filterPreset === p.key ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                      onClick={() => applyDatePreset(p.key)}
                    >
                      {p.label}
                    </button>
                  ))}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="adm-btn adm-btn-soft adm-btn-xs"
                      onClick={resetAnalyticsFilters}
                    >
                      <X size={13} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-filters-grid">
                <div>
                  <label className="adm-label" htmlFor="analytics-start-date">
                    From Date {startDateFilter ? `(${formatDateDDMMYYYY(startDateFilter)})` : ''}
                  </label>
                  <input
                    id="analytics-start-date"
                    type="date"
                    className="adm-input"
                    value={startDateFilter}
                    onChange={(e) => {
                      setFilterPreset('custom');
                      setStartDateFilter(e.target.value);
                    }}
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="analytics-end-date">
                    To Date {endDateFilter ? `(${formatDateDDMMYYYY(endDateFilter)})` : ''}
                  </label>
                  <input
                    id="analytics-end-date"
                    type="date"
                    className="adm-input"
                    value={endDateFilter}
                    onChange={(e) => {
                      setFilterPreset('custom');
                      setEndDateFilter(e.target.value);
                    }}
                  />
                </div>

                <div>
                  <label className="adm-label" htmlFor="analytics-meal-period">
                    Meal Period
                  </label>
                  <select
                    id="analytics-meal-period"
                    className="adm-select"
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
            </section>

            {/* Configurable Actual Discarded Waste Threshold */}
            <section
              className="adm-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: '1 1 320px' }}>
                <div className="adm-icon-box adm-icon-box--peach">
                  <Sliders size={19} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                    Configurable Actual Discarded Waste Threshold
                  </div>
                  <div style={{ color: 'var(--adm-text-secondary)', fontSize: '0.84rem' }}>
                    Target threshold applied to <strong>Actual Discarded Food Waste Rate</strong> (Discarded ÷ Prepared × 100). Default: 20%. Note: Leftover rate is monitored separately.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.84rem', color: 'var(--adm-text-secondary)', fontWeight: 600 }}>
                  Threshold:
                </span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  className="adm-input"
                  style={{ width: '78px', textAlign: 'center', fontWeight: 700 }}
                  value={wasteThreshold}
                  onChange={(e) =>
                    setWasteThreshold(Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 20)))
                  }
                />
                <span style={{ fontWeight: 700, color: 'var(--adm-text-secondary)' }}>%</span>

                <div style={{ display: 'flex', gap: '0.3rem', marginLeft: '0.35rem' }}>
                  {[10, 15, 20, 25].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`adm-btn adm-btn-xs ${wasteThreshold === preset ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                      onClick={() => setWasteThreshold(preset)}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Dynamic Rule-Based Recommendation Banner */}
            {currentRecommendation && (
              <div
                className={`adm-alert ${
                  currentRecommendation.type === 'warning'
                    ? 'adm-alert--error'
                    : currentRecommendation.type === 'info'
                    ? 'adm-alert--warning'
                    : 'adm-alert--success'
                }`}
              >
                {currentRecommendation.type === 'warning' ? (
                  <AlertTriangle size={20} />
                ) : currentRecommendation.type === 'info' ? (
                  <Lightbulb size={20} />
                ) : (
                  <CheckCircle2 size={20} />
                )}
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>
                    {currentRecommendation.title}
                  </div>
                  <div className="adm-alert-body">{currentRecommendation.text}</div>
                </div>
              </div>
            )}

            {/* Top KPI Stat Cards */}
            <section className="adm-kpi-grid" aria-label="Key food waste metrics">
              <div className="adm-kpi-card">
                <div className="adm-icon-box adm-icon-box--peach">
                  <BarChart3 size={22} />
                </div>
                <div>
                  <div className="adm-kpi-value">{overview?.summary?.totalPrepared || 0}</div>
                  <div className="adm-kpi-label">Quantity Prepared</div>
                </div>
              </div>

              <div className="adm-kpi-card">
                <div className="adm-icon-box adm-icon-box--success">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <div className="adm-kpi-value" style={{ color: 'var(--adm-success-text)' }}>
                    {overview?.summary?.totalSold || 0}
                  </div>
                  <div className="adm-kpi-label">Quantity Sold</div>
                </div>
              </div>

              <div className={`adm-kpi-card ${isHighWaste ? 'adm-kpi-card--alert' : ''}`}>
                <div className="adm-icon-box adm-icon-box--error">
                  <Trash2 size={22} />
                </div>
                <div>
                  <div
                    className="adm-kpi-value"
                    style={{ color: isHighWaste ? 'var(--adm-error-text)' : 'var(--adm-text)' }}
                  >
                    {overview?.summary?.totalDiscarded || 0}
                  </div>
                  <div className="adm-kpi-label">
                    Quantity Discarded{' '}
                    {isHighWaste && (
                      <span className="adm-badge adm-badge--error" style={{ marginLeft: '4px', padding: '0.12rem 0.45rem' }}>
                        ≥ Threshold
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className={`adm-kpi-card ${isHighWaste ? 'adm-kpi-card--alert' : ''}`}>
                <div className={`adm-icon-box ${isHighWaste ? 'adm-icon-box--error' : 'adm-icon-box--success'}`}>
                  {isHighWaste ? <AlertTriangle size={22} /> : <TrendingDown size={22} />}
                </div>
                <div>
                  <div
                    className="adm-kpi-value"
                    style={{ color: isHighWaste ? 'var(--adm-error-text)' : 'var(--adm-success-text)' }}
                  >
                    {totalPreparedOverview > 0
                      ? `${discardedRate}%`
                      : (overview?.summary?.totalRecords || 0) > 0
                      ? 'N/A'
                      : '0%'}
                  </div>
                  <div className="adm-kpi-label">
                    Food Waste %{' '}
                    <span style={{ fontSize: '0.73rem', fontWeight: 500 }}>
                      (Actual Discarded ÷ Prepared)
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Smart Waste Alerts & Previous Period Comparison */}
            <div className="adm-grid-2">
              {/* Smart Waste Alerts */}
              <div className="adm-card">
                <div className="adm-section-head" style={{ marginBottom: '0.75rem' }}>
                  <h3 className="adm-section-title">
                    <AlertTriangle
                      size={18}
                      color={highWasteAlertItems.length > 0 ? '#B91C1C' : '#15803D'}
                    />
                    <span>Smart Waste Alerts (≥ {wasteThreshold}%)</span>
                  </h3>
                  <span
                    className={`adm-badge ${
                      highWasteAlertItems.length > 0 ? 'adm-badge--error' : 'adm-badge--success'
                    }`}
                  >
                    {highWasteAlertItems.length} {highWasteAlertItems.length === 1 ? 'Alert' : 'Alerts'}
                  </span>
                </div>

                {highWasteAlertItems.length === 0 ? (
                  <div style={{ fontSize: '0.86rem', color: 'var(--adm-text-secondary)', padding: '0.5rem 0' }}>
                    No menu items exceed the {wasteThreshold}% discarded waste threshold for the selected filters.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    {highWasteAlertItems.slice(0, 5).map((item) => (
                      <div key={item.id} className="adm-waste-alert-row">
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: '0.88rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              flexWrap: 'wrap'
                            }}
                          >
                            <span>{item.name}</span>
                            {item.isRepeatedHighWaste && (
                              <span className="adm-badge adm-badge--warning">
                                Repeated ({item.highWasteDaysCount} sessions)
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-secondary)' }}>
                            {item.quantityDiscarded} discarded of {item.quantityPrepared} prepared
                          </div>
                        </div>
                        <span
                          style={{
                            fontWeight: 800,
                            color: 'var(--adm-error-text)',
                            fontSize: '0.94rem',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {item.foodWastePercentage.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Previous Equivalent Period Comparison */}
              <div className="adm-card">
                <div className="adm-section-head" style={{ marginBottom: '0.75rem' }}>
                  <h3 className="adm-section-title">
                    {overview?.previousPeriodComparison?.direction === 'decreased' ? (
                      <TrendingDown size={18} color="#15803D" />
                    ) : overview?.previousPeriodComparison?.direction === 'increased' ? (
                      <TrendingUp size={18} color="#B91C1C" />
                    ) : (
                      <BarChart3 size={18} color="#77716A" />
                    )}
                    <span>Previous Period Comparison</span>
                  </h3>
                  {overview?.previousPeriodComparison?.comparisonLabel && (
                    <span style={{ fontSize: '0.76rem', color: 'var(--adm-text-secondary)' }}>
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
                      <div className="adm-grid-2" style={{ gap: '0.75rem', marginBottom: '0.8rem' }}>
                        <div className="adm-subpanel">
                          <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-secondary)' }}>
                            Previous ({formatDateDDMMYYYY(cmp.previousPeriod.startDate)} – {formatDateDDMMYYYY(cmp.previousPeriod.endDate)})
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.2rem' }}>
                            {cmp.previousPeriod.wastePercentage}%
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>
                            {cmp.previousPeriod.totalDiscarded}/{cmp.previousPeriod.totalPrepared} portions
                          </div>
                        </div>

                        <div className="adm-subpanel">
                          <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-secondary)' }}>
                            Current ({formatDateDDMMYYYY(cmp.currentPeriod.startDate)} – {formatDateDDMMYYYY(cmp.currentPeriod.endDate)})
                          </div>
                          <div
                            style={{
                              fontSize: '1.25rem',
                              fontWeight: 800,
                              marginTop: '0.2rem',
                              color: isBetter
                                ? 'var(--adm-success-text)'
                                : isWorse
                                ? 'var(--adm-error-text)'
                                : 'var(--adm-text)'
                            }}
                          >
                            {cmp.currentPeriod.wastePercentage}%
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>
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
                          color: isBetter
                            ? 'var(--adm-success-text)'
                            : isWorse
                            ? 'var(--adm-error-text)'
                            : 'var(--adm-text-secondary)'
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
                  <div style={{ fontSize: '0.86rem', color: 'var(--adm-text-secondary)', padding: '0.5rem 0', lineHeight: 1.5 }}>
                    Insufficient baseline data in the previous equivalent period to compare waste percentages.
                  </div>
                )}
              </div>
            </div>

            {/* Financial Analytics */}
            <section className="adm-grid-3" aria-label="Financial analytics">
              <div className="adm-finance-card adm-finance-card--error">
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--adm-text-secondary)' }}>
                  Estimated Discarded Food Value (Estimate)
                </div>
                <div className="adm-finance-value" style={{ color: 'var(--adm-error-text)' }}>
                  {overview?.summary?.hasValidMenuPriceData ? (
                    `₹${(overview?.summary?.estimatedDiscardedWasteCost || 0).toLocaleString()}`
                  ) : (
                    <span style={{ fontSize: '1.15rem', color: 'var(--adm-text-secondary)' }}>
                      Pricing Unavailable
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-secondary)', lineHeight: 1.45 }}>
                  {overview?.summary?.hasValidMenuPriceData
                    ? 'Estimated loss calculated from Actual Discarded Quantity × Menu Price (unsold retained items excluded).'
                    : 'Menu price data is unavailable for discarded food items.'}
                </div>
              </div>

              <div className="adm-finance-card adm-finance-card--success">
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--adm-text-secondary)' }}>
                  Estimated Canteen Sales Revenue (Estimate)
                </div>
                <div className="adm-finance-value" style={{ color: 'var(--adm-success-text)' }}>
                  ₹{overview?.summary?.totalRevenue?.toLocaleString() || 0}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-secondary)', lineHeight: 1.45 }}>
                  Estimated sales revenue from sold portions (Sold Portions × Menu Price).
                </div>
              </div>

              <div className="adm-finance-card adm-finance-card--warning">
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--adm-text-secondary)' }}>
                  Estimated Unsold Leftover Value (Estimate)
                </div>
                <div className="adm-finance-value" style={{ color: 'var(--adm-warning-text)' }}>
                  ₹{overview?.summary?.estimatedLeftoverCost?.toLocaleString() || 0}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-secondary)', lineHeight: 1.45 }}>
                  Estimated value of unsold surplus portions — tracked separately and not assumed discarded.
                </div>
              </div>
            </section>

            {/* Actual Recorded Counts vs. Estimates */}
            <div className="adm-alert adm-alert--info">
              <Info size={17} />
              <div className="adm-alert-body" style={{ marginTop: 0 }}>
                <strong>Actual Recorded Counts vs. Price Estimates:</strong> Prepared, sold, and discarded counts reflect exact staff entries. Financial figures (₹) are estimates calculated from current catalog prices, and unsold portions are not automatically treated as discarded.
              </div>
            </div>

            {/* Rule-Based Preparation Suggestions */}
            {preparationSuggestions.length > 0 && (
              <div className="adm-card">
                <div className="adm-section-head">
                  <div>
                    <h3 className="adm-section-title">
                      <Lightbulb size={18} color="#E98A35" />
                      <span>Rule-Based Preparation Suggestions</span>
                    </h3>
                    <p className="adm-section-sub">
                      Transparent rule using historical Prepared &amp; Sold averages per session (Avg Sold + 5% buffer). Not AI-generated.
                    </p>
                  </div>
                </div>

                <div className="adm-table-wrap">
                  <table className="adm-table">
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
                          <td style={{ fontWeight: 700 }}>{item.name}</td>
                          <td>{item.daysRecorded}</td>
                          <td>{item.avgPrepared}</td>
                          <td style={{ color: 'var(--adm-success-text)', fontWeight: 700 }}>
                            {item.avgSold}
                          </td>
                          <td>
                            <span className="adm-badge adm-badge--peach">
                              {item.suggestedPrepQuantity} portions
                            </span>
                          </td>
                          <td style={{ fontSize: '0.82rem', color: 'var(--adm-text-secondary)' }}>
                            {item.suggestionReason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Food Preparation Timeline Chart */}
            <div className="adm-card">
              <div className="adm-section-head">
                <h3 className="adm-section-title">Daily Food Preparation &amp; Consumption Timeline</h3>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {['daily', 'weekly', 'monthly'].map((int) => (
                    <button
                      key={int}
                      type="button"
                      className={`adm-btn adm-btn-sm ${trendInterval === int ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                      onClick={() => setTrendInterval(int)}
                    >
                      {int.charAt(0).toUpperCase() + int.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="adm-chart-container">
                {trends.length > 0 ? (
                  <Line data={trendChartData} options={chartOptions} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--adm-text-secondary)' }}>
                    No timeline records available yet.
                  </div>
                )}
              </div>
            </div>

            {/* Item-wise Bar Chart */}
            <div className="adm-card">
              <div className="adm-section-head">
                <h3 className="adm-section-title">
                  Sold Portions vs Discarded Portions by Menu Item
                </h3>
              </div>
              <div className="adm-chart-container">
                {itemWise.length > 0 ? (
                  <Bar data={itemBarData} options={chartOptions} />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--adm-text-secondary)' }}>
                    No item records available.
                  </div>
                )}
              </div>
            </div>

            {/* Menu-Wise Food Quantity & Waste Breakdown */}
            <div className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h3 className="adm-section-title">Menu-Wise Food Quantity &amp; Waste Breakdown</h3>
                  <p className="adm-section-sub">
                    Individual menu item quantities: Prepared, Sold, Actual Discarded, Food Waste % (Discarded ÷ Prepared × 100), and Estimated Discarded Loss.
                  </p>
                </div>

                {processedMenuItems.length > 0 && (
                  <button
                    type="button"
                    className="adm-btn adm-btn-soft adm-btn-sm"
                    onClick={handleExportCSV}
                    title="Export Menu-Wise Quantities to CSV"
                  >
                    <Download size={14} />
                    <span>Export Menu-Wise CSV</span>
                  </button>
                )}
              </div>

              {processedMenuItems.length === 0 ? (
                <div className="adm-empty">
                  <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--adm-text)', marginBottom: '0.45rem' }}>
                    No Daily Food Records Found
                  </div>
                  <div style={{ maxWidth: '480px', margin: '0 auto 1.25rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
                    No food preparation, leftover, or discarded food data has been logged for this period yet. Staff can log daily serving periods directly from the kitchen terminal.
                  </div>
                  <Link to="/staff" className="adm-btn adm-btn-primary adm-btn-sm">
                    Go to Staff Operations Dashboard
                  </Link>
                </div>
              ) : (
                <div>
                  {/* Highlight Cards */}
                  <div className="adm-grid-2" style={{ marginBottom: '1.15rem' }}>
                    <div className="adm-highlight-box adm-highlight-box--error">
                      <div>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--adm-error-text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Highest Discarded Item
                        </div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>
                          {topDiscardedItem ? topDiscardedItem.name : 'None'}
                        </div>
                      </div>
                      <span className="adm-badge adm-badge--error" style={{ fontSize: '0.84rem' }}>
                        {topDiscardedItem ? `${topDiscardedItem.quantityDiscarded} discarded` : '0'}
                      </span>
                    </div>

                    <div className="adm-highlight-box adm-highlight-box--warning">
                      <div>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--adm-warning-text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Highest Food Waste Rate
                        </div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>
                          {topWastePercentageItem ? topWastePercentageItem.name : 'None'}
                        </div>
                      </div>
                      <span className="adm-badge adm-badge--warning" style={{ fontSize: '0.84rem' }}>
                        {topWastePercentageItem ? `${topWastePercentageItem.foodWastePercentage.toFixed(1)}% waste` : '0.0%'}
                      </span>
                    </div>
                  </div>

                  {/* Quick Sort Controls */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--adm-text-secondary)', fontWeight: 600 }}>
                      Quick Sort:
                    </span>
                    {[
                      { field: 'discarded', label: 'Highest Discarded', defaultOrder: 'desc' },
                      { field: 'wastePercentage', label: 'Highest Waste %', defaultOrder: 'desc' },
                      { field: 'prepared', label: 'Quantity Prepared', defaultOrder: 'desc' },
                      { field: 'sold', label: 'Quantity Sold', defaultOrder: 'desc' },
                      { field: 'name', label: 'Menu Item', defaultOrder: 'asc' }
                    ].map((s) => {
                      const isActive = menuSortField === s.field;
                      const arrow = isActive ? (menuSortOrder === 'desc' ? ' ↓' : ' ↑') : '';
                      return (
                        <button
                          key={s.field}
                          type="button"
                          className={`adm-btn adm-btn-xs ${isActive ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                          onClick={() => {
                            if (menuSortField === s.field) {
                              setMenuSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                            } else {
                              setMenuSortField(s.field);
                              setMenuSortOrder(s.defaultOrder);
                            }
                          }}
                        >
                          {s.label}
                          {arrow}
                        </button>
                      );
                    })}
                  </div>

                  {/* Menu-Wise Table */}
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th
                            onClick={() => {
                              setMenuSortField('name');
                              setMenuSortOrder(menuSortField === 'name' && menuSortOrder === 'asc' ? 'desc' : 'asc');
                            }}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                          >
                            Menu Item {menuSortField === 'name' ? (menuSortOrder === 'asc' ? '▲' : '▼') : ''}
                          </th>
                          <th
                            onClick={() => {
                              setMenuSortField('prepared');
                              setMenuSortOrder(menuSortField === 'prepared' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                            }}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                          >
                            Quantity Prepared {menuSortField === 'prepared' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                          </th>
                          <th
                            onClick={() => {
                              setMenuSortField('sold');
                              setMenuSortOrder(menuSortField === 'sold' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                            }}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                          >
                            Quantity Sold {menuSortField === 'sold' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                          </th>
                          <th
                            onClick={() => {
                              setMenuSortField('discarded');
                              setMenuSortOrder(menuSortField === 'discarded' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                            }}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                          >
                            Quantity Discarded {menuSortField === 'discarded' ? (menuSortOrder === 'desc' ? '▼' : '▲') : ''}
                          </th>
                          <th
                            onClick={() => {
                              setMenuSortField('wastePercentage');
                              setMenuSortOrder(menuSortField === 'wastePercentage' && menuSortOrder === 'desc' ? 'asc' : 'desc');
                            }}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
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
                          const isItemHighWaste =
                            item.quantityPrepared > 0 &&
                            item.foodWastePercentage !== null &&
                            item.foodWastePercentage >= wasteThreshold;

                          return (
                            <tr
                              key={item.id}
                              style={{ background: isTopDiscarded ? '#FFF6F6' : undefined }}
                            >
                              <td style={{ fontWeight: 700 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                  <span>{item.name}</span>
                                  {isTopDiscarded && (
                                    <span className="adm-badge adm-badge--error">Top Discarded</span>
                                  )}
                                  {isTopWastePct && (
                                    <span className="adm-badge adm-badge--warning">Highest Waste %</span>
                                  )}
                                </div>
                              </td>
                              <td>{item.quantityPrepared}</td>
                              <td style={{ color: 'var(--adm-success-text)', fontWeight: 700 }}>
                                {item.quantitySold}
                              </td>
                              <td
                                style={{
                                  color: item.quantityDiscarded > 0 ? 'var(--adm-error-text)' : 'var(--adm-text-secondary)',
                                  fontWeight: item.quantityDiscarded > 0 ? 700 : 500
                                }}
                              >
                                {item.quantityDiscarded}
                              </td>
                              <td>
                                {item.quantityPrepared > 0 && item.foodWastePercentage !== null ? (
                                  <span
                                    className={`adm-badge ${
                                      isItemHighWaste
                                        ? 'adm-badge--error'
                                        : item.foodWastePercentage > 0
                                        ? 'adm-badge--warning'
                                        : 'adm-badge--success'
                                    }`}
                                  >
                                    {item.foodWastePercentage.toFixed(1)}%
                                  </span>
                                ) : (
                                  <span className="adm-badge adm-badge--neutral">N/A</span>
                                )}
                              </td>
                              <td
                                style={{
                                  color: item.estimatedDiscardedCost > 0 ? 'var(--adm-error-text)' : 'var(--adm-text-secondary)',
                                  fontWeight: 600
                                }}
                              >
                                {item.hasValidPrice ? `₹${item.estimatedDiscardedCost.toLocaleString()}` : 'N/A'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td>Total</td>
                          <td>{totals.quantityPrepared}</td>
                          <td style={{ color: 'var(--adm-success-text)' }}>{totals.quantitySold}</td>
                          <td style={{ color: totals.quantityDiscarded > 0 ? 'var(--adm-error-text)' : 'inherit' }}>
                            {totals.quantityDiscarded}
                          </td>
                          <td>
                            {totals.quantityPrepared > 0 && totals.foodWastePercentage !== null ? (
                              <span
                                className={`adm-badge ${
                                  totals.foodWastePercentage >= wasteThreshold
                                    ? 'adm-badge--error'
                                    : totals.foodWastePercentage > 0
                                    ? 'adm-badge--warning'
                                    : 'adm-badge--success'
                                }`}
                              >
                                {totals.foodWastePercentage.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="adm-badge adm-badge--neutral">N/A</span>
                            )}
                          </td>
                          <td style={{ color: totals.estimatedDiscardedCost > 0 ? 'var(--adm-error-text)' : 'inherit' }}>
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

        {/* ============================================================
            TAB 2: Weekly Reduction & Accountability
            ============================================================ */}
        {activeTab === 'accountability' && (
          <div className="adm-stack">
            {/* Header & Controls */}
            <div
              className="adm-card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div className="adm-icon-box adm-icon-box--peach">
                  <Target size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                    Weekly Waste Reduction Scorecard &amp; Accountability
                  </div>
                  <div style={{ color: 'var(--adm-text-secondary)', fontSize: '0.85rem' }}>
                    Track 7-day reduction progress, audit item disposal reasons, and manage targeted reduction actions.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Calendar size={15} color="#77716A" />
                  <span style={{ fontSize: '0.82rem', color: 'var(--adm-text-secondary)', fontWeight: 600 }}>
                    Reference End Date:
                  </span>
                  <input
                    type="date"
                    className="adm-input"
                    style={{ width: 'auto', padding: '0.38rem 0.65rem', fontSize: '0.82rem' }}
                    value={scorecardRefDate}
                    onChange={(e) => setScorecardRefDate(e.target.value)}
                  />
                </div>

                {scorecardRefDate && (
                  <button
                    type="button"
                    className="adm-btn adm-btn-secondary adm-btn-xs"
                    onClick={() => setScorecardRefDate('')}
                  >
                    Reset to Current
                  </button>
                )}

                {user?.role === 'admin' && (
                  <button
                    type="button"
                    className="adm-btn adm-btn-primary adm-btn-sm"
                    onClick={() => handleOpenActionModal()}
                  >
                    <Plus size={15} />
                    <span>Log Reduction Action</span>
                  </button>
                )}
              </div>
            </div>

            {/* Section 1: Weekly Waste Reduction Scorecard */}
            <div className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h3 className="adm-section-title">
                    <span>Weekly Discarded Food Reduction Scorecard</span>
                    {scorecard?.isComparable && (
                      <span className="adm-badge adm-badge--peach">Consecutive 7-Day Comparison</span>
                    )}
                  </h3>
                  <p className="adm-section-sub">
                    Evaluates actual discarded portions over consecutive, non-overlapping 7-day calendar windows.
                  </p>
                </div>
                {accountabilityLoading && (
                  <span className="adm-badge adm-badge--neutral">Updating...</span>
                )}
              </div>

              {/* Scorecard Outcome Banner */}
              {scorecard && (
                <div
                  className={`adm-alert ${
                    !scorecard.isComparable
                      ? 'adm-alert--warning'
                      : scorecard.reductionPercentage < 0
                      ? 'adm-alert--error'
                      : 'adm-alert--success'
                  }`}
                  style={{ marginBottom: '1.25rem', alignItems: 'center' }}
                >
                  <div style={{ flexShrink: 0 }}>
                    {!scorecard.isComparable ? (
                      <Info size={26} />
                    ) : scorecard.reductionPercentage > 0 ? (
                      <TrendingDown size={26} />
                    ) : scorecard.reductionPercentage < 0 ? (
                      <TrendingUp size={26} />
                    ) : (
                      <CheckCircle2 size={26} />
                    )}
                  </div>

                  <div style={{ flexGrow: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                        {!scorecard.isComparable
                          ? 'Baseline Comparison Incomplete'
                          : scorecard.reductionPercentage > 0
                          ? `${scorecard.reductionPercentage}% Waste Reduction Achieved`
                          : scorecard.reductionPercentage < 0
                          ? `${Math.abs(scorecard.reductionPercentage)}% Waste Increase`
                          : scorecard.status === 'zero_waste_maintained'
                          ? 'Zero Discarded Waste Sustained'
                          : 'Discarded Waste Unchanged'}
                      </div>

                      {scorecard.isComparable && scorecard.reductionPercentage !== null && (
                        <span
                          className={`adm-badge ${
                            scorecard.reductionPercentage > 0 ? 'adm-badge--success' : 'adm-badge--error'
                          }`}
                        >
                          {scorecard.reductionPercentage > 0
                            ? `-${scorecard.differenceDiscarded} portions`
                            : `+${Math.abs(scorecard.differenceDiscarded || 0)} portions`}
                        </span>
                      )}
                    </div>

                    <div className="adm-alert-body" style={{ marginTop: 0 }}>
                      {scorecard.message}
                    </div>
                  </div>
                </div>
              )}

              {/* Side-by-Side 7-Day Comparison Grid */}
              <div className="adm-grid-2">
                <div className="adm-card adm-card--soft">
                  <div className="adm-section-head" style={{ marginBottom: '0.85rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--adm-text-secondary)' }}>
                      Previous 7-Day Baseline
                    </div>
                    <span className="adm-badge adm-badge--neutral">
                      {scorecard?.previousWeek?.periodLabel || 'Prior 7 Days'}
                    </span>
                  </div>

                  <div className="adm-grid-2" style={{ gap: '0.75rem', marginBottom: '0.9rem' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>Prepared</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                        {scorecard?.previousWeek?.totalPrepared || 0}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>Sold</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-success-text)' }}>
                        {scorecard?.previousWeek?.totalSold || 0}
                      </div>
                    </div>
                  </div>

                  <div className="adm-highlight-box adm-highlight-box--error">
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-error-text)', fontWeight: 600 }}>
                        Actual Discarded Food
                      </div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--adm-error-text)' }}>
                        {scorecard?.previousWeek?.totalDiscarded || 0}{' '}
                        <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>portions</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-secondary)' }}>Waste Rate</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--adm-error-text)' }}>
                        {scorecard?.previousWeek?.discardedWasteRate || 0}%
                      </div>
                    </div>
                  </div>
                </div>

                <div className="adm-card adm-card--soft" style={{ borderColor: '#F3C49A' }}>
                  <div className="adm-section-head" style={{ marginBottom: '0.85rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#9A4D0D' }}>
                      Current 7-Day Period
                    </div>
                    <span className="adm-badge adm-badge--peach">
                      {scorecard?.currentWeek?.periodLabel || 'Current 7 Days'}
                    </span>
                  </div>

                  <div className="adm-grid-2" style={{ gap: '0.75rem', marginBottom: '0.9rem' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>Prepared</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                        {scorecard?.currentWeek?.totalPrepared || 0}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-secondary)' }}>Sold</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-success-text)' }}>
                        {scorecard?.currentWeek?.totalSold || 0}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`adm-highlight-box ${
                      (scorecard?.currentWeek?.discardedWasteRate || 0) <= (scorecard?.previousWeek?.discardedWasteRate || 0)
                        ? 'adm-alert--success'
                        : 'adm-highlight-box--error'
                    }`}
                  >
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600 }}>Actual Discarded Food</div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                        {scorecard?.currentWeek?.totalDiscarded || 0}{' '}
                        <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>portions</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-secondary)' }}>Waste Rate</div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                        {scorecard?.currentWeek?.discardedWasteRate || 0}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Item-Wise Waste Accountability Table */}
            <div className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h3 className="adm-section-title">Menu Item Waste Accountability &amp; Disposal Reasons</h3>
                  <p className="adm-section-sub">
                    Audits recurring food discard patterns and recorded disposal causes to support kitchen accountability.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--adm-text-secondary)', fontWeight: 600 }}>
                    Analysis Window:
                  </span>
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`adm-btn adm-btn-xs ${accountabilityDays === d ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                      onClick={() => setAccountabilityDays(d)}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>

              {accountabilityItems.length === 0 ? (
                <div className="adm-empty">
                  No food records found within the selected {accountabilityDays}-day window.
                </div>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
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
                        const isItemHighWaste = item.accountabilityStatus === 'HIGH_WASTE';
                        const isSurplus = item.accountabilityStatus === 'MODERATE_SURPLUS';

                        return (
                          <tr key={item.foodItemId}>
                            <td style={{ fontWeight: 700 }}>{item.foodItemName}</td>
                            <td>
                              <span className="adm-badge adm-badge--peach">{item.category}</span>
                            </td>
                            <td>{item.totalPrepared}</td>
                            <td style={{ color: 'var(--adm-success-text)', fontWeight: 700 }}>
                              {item.totalSold}
                            </td>
                            <td
                              style={{
                                color: item.totalDiscarded > 0 ? 'var(--adm-error-text)' : 'var(--adm-text-secondary)',
                                fontWeight: 700
                              }}
                            >
                              {item.totalDiscarded} portions
                            </td>
                            <td>
                              <span className={`adm-badge ${isItemHighWaste ? 'adm-badge--error' : 'adm-badge--success'}`}>
                                {item.discardedWasteRate}%
                              </span>
                            </td>
                            <td>
                              {item.disposalReasons && item.disposalReasons.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                                  {item.disposalReasons.map((dr, idx) => (
                                    <span key={idx} className="adm-badge adm-badge--error">
                                      {dr.reason} ×{dr.count}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--adm-text-secondary)', fontSize: '0.8rem' }}>
                                  None logged
                                </span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`adm-badge ${
                                  isItemHighWaste
                                    ? 'adm-badge--error'
                                    : isSurplus
                                    ? 'adm-badge--warning'
                                    : 'adm-badge--success'
                                }`}
                              >
                                {item.accountabilityStatus.replace('_', ' ')}
                              </span>
                            </td>
                            <td style={{ fontSize: '0.82rem', maxWidth: '280px', lineHeight: 1.4 }}>
                              {item.recommendation}
                            </td>
                            {user?.role === 'admin' && (
                              <td>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-soft adm-btn-xs"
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
            <div className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h3 className="adm-section-title">
                    <span>Waste Reduction Action Tracker</span>
                    <span className="adm-badge adm-badge--peach">{wasteActions.length} Actions</span>
                  </h3>
                  <p className="adm-section-sub">
                    Manage targeted preparation adjustments and measure post-action waste reduction impact.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  {['', 'Pending', 'In Progress', 'Completed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`adm-btn adm-btn-xs ${actionStatusFilter === st ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                      onClick={() => setActionStatusFilter(st)}
                    >
                      {st || 'All Actions'}
                    </button>
                  ))}

                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      className="adm-btn adm-btn-primary adm-btn-sm"
                      onClick={() => handleOpenActionModal()}
                    >
                      <Plus size={14} />
                      <span>Log Action</span>
                    </button>
                  )}
                </div>
              </div>

              {wasteActions.length === 0 ? (
                <div className="adm-empty">
                  <div>No waste reduction actions logged yet.</div>
                  {user?.role === 'admin' && (
                    <div style={{ marginTop: '0.75rem' }}>
                      <button
                        type="button"
                        className="adm-btn adm-btn-soft adm-btn-sm"
                        onClick={() => handleOpenActionModal()}
                      >
                        Create First Reduction Action
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="adm-actions-grid">
                  {wasteActions.map((act) => {
                    const isCompleted = act.status === 'Completed';
                    const isInProgress = act.status === 'In Progress';
                    const impact = act.impactAnalysis?.impact || 'pending_data';

                    return (
                      <div
                        key={act._id}
                        className="adm-card adm-card--soft"
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          borderColor:
                            impact === 'improved'
                              ? 'var(--adm-success-border)'
                              : 'var(--adm-border)'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                            <span
                              className={`adm-badge ${
                                isCompleted
                                  ? 'adm-badge--success'
                                  : isInProgress
                                  ? 'adm-badge--peach'
                                  : 'adm-badge--warning'
                              }`}
                            >
                              {act.status}
                            </span>

                            <span className="adm-badge adm-badge--neutral">
                              {act.actionType} • {act.targetServingPeriod}
                            </span>
                          </div>

                          <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.3rem' }}>
                            {act.actionTitle}
                          </h4>

                          <div style={{ fontSize: '0.82rem', color: '#9A4D0D', fontWeight: 700, marginBottom: '0.6rem' }}>
                            {act.foodItem?.name || 'All Menu Items'} ({act.foodItem?.category || 'General'})
                          </div>

                          <div className="adm-subpanel adm-grid-2" style={{ gap: '0.5rem', fontSize: '0.78rem', marginBottom: '0.7rem', background: '#FFFFFF' }}>
                            <div>
                              <span style={{ color: 'var(--adm-text-secondary)' }}>Baseline Discard: </span>
                              <strong>~{act.baselineDiscardedPortions} portions</strong>
                            </div>
                            <div>
                              <span style={{ color: 'var(--adm-text-secondary)' }}>Target Reduction: </span>
                              <strong>{act.targetReductionPercentage}%</strong>
                            </div>
                          </div>

                          {act.plannedActionDetails && (
                            <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-secondary)', marginBottom: '0.65rem', lineHeight: 1.45 }}>
                              {act.plannedActionDetails}
                            </div>
                          )}

                          {act.resolutionNotes && (
                            <div style={{ fontSize: '0.79rem', color: 'var(--adm-success-text)', marginBottom: '0.65rem', fontStyle: 'italic' }}>
                              Resolution: {act.resolutionNotes}
                            </div>
                          )}
                        </div>

                        <div style={{ marginTop: '0.65rem', borderTop: '1px solid var(--adm-border)', paddingTop: '0.75rem' }}>
                          <div
                            className={`adm-alert ${
                              impact === 'improved'
                                ? 'adm-alert--success'
                                : impact === 'no_improvement'
                                ? 'adm-alert--warning'
                                : 'adm-alert--info'
                            }`}
                            style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', marginBottom: '0.7rem' }}
                          >
                            <div>
                              <strong>Post-Action Impact: </strong>
                              {act.impactAnalysis?.improvementNote}
                            </div>
                          </div>

                          {user?.role === 'admin' ? (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                              <select
                                className="adm-select"
                                style={{ width: 'auto', padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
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
                                  className="adm-btn adm-btn-secondary adm-btn-xs"
                                  onClick={() => handleOpenActionModal(null, act)}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-danger adm-btn-xs"
                                  onClick={() => handleDeleteAction(act._id)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--adm-text-secondary)' }}>
                              <span>Target Period: <strong style={{ color: 'var(--adm-text)' }}>{act.targetServingPeriod}</strong></span>
                              <span>Assigned Goal: <strong style={{ color: 'var(--adm-success-text)' }}>-{act.targetReductionPercentage}% Discard</strong></span>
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
              <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
                <div className="adm-modal">
                  <div className="adm-section-head" style={{ marginBottom: '1.1rem' }}>
                    <h3 className="adm-section-title">
                      <Target size={19} color="#E98A35" />
                      <span>{editingActionId ? 'Edit Waste Reduction Action' : 'Log Waste Reduction Action'}</span>
                    </h3>
                    <button
                      type="button"
                      className="adm-btn adm-btn-secondary adm-btn-xs"
                      onClick={() => setShowActionModal(false)}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {actionMsg && <div className="adm-alert adm-alert--success" style={{ marginBottom: '1rem' }}>{actionMsg}</div>}
                  {actionError && <div className="adm-alert adm-alert--error" style={{ marginBottom: '1rem' }}>{actionError}</div>}

                  <form onSubmit={handleSaveAction}>
                    <div className="adm-form-group">
                      <label className="adm-label">Target Menu Item *</label>
                      <select
                        className="adm-select"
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

                    <div className="adm-form-group">
                      <label className="adm-label">Action Title *</label>
                      <input
                        type="text"
                        className="adm-input"
                        placeholder="e.g. Reduce Lunch portion preparation by 15 portions"
                        value={actionForm.actionTitle}
                        onChange={(e) => setActionForm({ ...actionForm, actionTitle: e.target.value })}
                        required
                      />
                    </div>

                    <div className="adm-grid-2" style={{ gap: '0.9rem' }}>
                      <div className="adm-form-group">
                        <label className="adm-label">Action Strategy</label>
                        <select
                          className="adm-select"
                          value={actionForm.actionType}
                          onChange={(e) => setActionForm({ ...actionForm, actionType: e.target.value })}
                        >
                          <option value="Reduce Preparation">Reduce Preparation</option>
                          <option value="Adjust Batch Timing">Adjust Batch Timing</option>
                          <option value="Portion Size Review">Portion Size Review</option>
                          <option value="Improve Storage & Reuse">Improve Storage &amp; Reuse</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="adm-form-group">
                        <label className="adm-label">Serving Period</label>
                        <select
                          className="adm-select"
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

                    <div className="adm-grid-2" style={{ gap: '0.9rem' }}>
                      <div className="adm-form-group">
                        <label className="adm-label">Target Reduction (%)</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          className="adm-input"
                          value={actionForm.targetReductionPercentage}
                          onChange={(e) =>
                            setActionForm({
                              ...actionForm,
                              targetReductionPercentage: parseInt(e.target.value, 10) || 20
                            })
                          }
                        />
                      </div>

                      <div className="adm-form-group">
                        <label className="adm-label">Status</label>
                        <select
                          className="adm-select"
                          value={actionForm.status}
                          onChange={(e) => setActionForm({ ...actionForm, status: e.target.value })}
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                    </div>

                    <div className="adm-form-group">
                      <label className="adm-label">Planned Kitchen Details / Instructions</label>
                      <textarea
                        className="adm-textarea"
                        rows={2}
                        placeholder="e.g. Cap initial batch at 80 portions. Prepare supplemental 15-portion batch only if sold out by 1:15 PM."
                        value={actionForm.plannedActionDetails}
                        onChange={(e) => setActionForm({ ...actionForm, plannedActionDetails: e.target.value })}
                      />
                    </div>

                    {actionForm.status === 'Completed' && (
                      <div className="adm-form-group">
                        <label className="adm-label">Resolution / Outcome Notes</label>
                        <textarea
                          className="adm-textarea"
                          rows={2}
                          placeholder="e.g. Batch size reduced successfully; zero discarded portions recorded over 5 days."
                          value={actionForm.resolutionNotes}
                          onChange={(e) => setActionForm({ ...actionForm, resolutionNotes: e.target.value })}
                        />
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                      <button
                        type="button"
                        className="adm-btn adm-btn-secondary"
                        onClick={() => setShowActionModal(false)}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="adm-btn adm-btn-primary">
                        {editingActionId ? 'Save Changes' : 'Create Reduction Action'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: User & Staff Management (Admin Only)
            ============================================================ */}
        {activeTab === 'users' && user?.role === 'admin' && (
          <div className="adm-users-grid">
            {/* Create Staff / Admin Form */}
            <div className="adm-card">
              <div className="adm-section-head">
                <h2 className="adm-section-title">
                  <ShieldCheck size={19} color="#E98A35" />
                  <span>Provision User Account</span>
                </h2>
              </div>

              {userMsg && (
                <div className="adm-alert adm-alert--info" style={{ marginBottom: '1rem' }}>
                  <span>{userMsg}</span>
                </div>
              )}

              <form onSubmit={handleCreateUser}>
                <div className="adm-form-group">
                  <label className="adm-label">Full Name</label>
                  <input
                    type="text"
                    className="adm-input"
                    placeholder="e.g. Master Chef"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    required
                  />
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Email Address</label>
                  <input
                    type="email"
                    className="adm-input"
                    placeholder="e.g. chef@campus.edu"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Password</label>
                  <input
                    type="password"
                    className="adm-input"
                    placeholder="Temporary password (min 6 chars)"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    required
                  />
                </div>

                <div className="adm-form-group">
                  <label className="adm-label">Assigned Role</label>
                  <select
                    className="adm-select"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                  >
                    <option value="staff">Canteen Staff</option>
                    <option value="admin">Administrator</option>
                    <option value="faculty">Faculty</option>
                    <option value="student">Student</option>
                  </select>
                </div>

                <button type="submit" className="adm-btn adm-btn-primary" style={{ width: '100%' }}>
                  Provision Account
                </button>
              </form>
            </div>

            {/* Users Directory */}
            <div className="adm-card">
              <div className="adm-section-head">
                <h2 className="adm-section-title">User Directory ({users.length})</h2>
                <select
                  className="adm-select"
                  style={{ width: 'auto', minWidth: '140px' }}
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

              <div className="adm-table-wrap">
                <table className="adm-table">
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
                        <td style={{ fontWeight: 700 }}>{u.name}</td>
                        <td style={{ color: 'var(--adm-text-secondary)' }}>{u.email}</td>
                        <td>
                          <span className={`adm-badge adm-badge--role-${u.role}`}>
                            {u.role}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`adm-badge ${
                              u.accountStatus === 'active' ? 'adm-badge--success' : 'adm-badge--warning'
                            }`}
                          >
                            {u.accountStatus}
                          </span>
                        </td>
                        <td>
                          {u._id !== user?.id && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-secondary adm-btn-xs"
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
    </div>
  );
};

export default AdminDashboard;
