import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  analyticsService,
  userService,
  foodItemService,
  wasteActionService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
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

  // Fetch Analytics
  const loadAnalytics = async () => {
    try {
      setAnalyticsLoading(true);
      const [ovRes, iwRes, trRes] = await Promise.all([
        analyticsService.getOverview(),
        analyticsService.getItemWise(),
        analyticsService.getTrends({ interval: trendInterval })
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
    loadUsers();
  }, [trendInterval, userRoleFilter]);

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
        text: 'No food records have been submitted for this period yet. Staff can record prepared, sold, leftover, discarded, and retained quantities from the Staff Dashboard.'
      };
    }

    const discardedRate = parseFloat(summary.actualDiscardedWasteRate ?? summary.wastePercentage ?? 0);
    const leftoverRate = parseFloat(summary.leftoverRate ?? summary.leftoverPercentage ?? 0);
    const unresolvedQty = parseInt(summary.totalUnresolved || 0, 10);
    const draftCount = parseInt(summary.draftRecordsCount || 0, 10);
    const stockouts = summary.stockoutsCount || 0;

    // Rule 4: Missing disposal information / Unresolved leftovers
    if (unresolvedQty > 0 || draftCount > 0) {
      return {
        type: 'warning',
        title: `Pending Kitchen Reconciliation (${unresolvedQty} unresolved leftover portions across ${draftCount} draft records)`,
        text: 'Some records have unaccounted leftovers where closing leftovers do not equal discarded + retained quantities, or remain in Draft status. Ask kitchen staff to complete and finalize the record before considering it closed.'
      };
    }

    // Rule 1: High actual discarded waste
    if (discardedRate >= threshold) {
      return {
        type: 'warning',
        title: `High Actual Discarded Waste (${discardedRate}% ≥ ${threshold}% threshold)`,
        text: `Actual discarded food waste is at ${discardedRate}%, meeting or exceeding your ${threshold}% target. Suggest reducing portion preparation for the next comparable serving period to prevent avoidable kitchen waste.`
      };
    }

    // Rule 3: High leftovers but low discarded waste
    if (leftoverRate >= threshold && discardedRate < threshold) {
      return {
        type: 'info',
        title: `High Leftovers with Controlled Disposal (${leftoverRate}% leftovers, ${discardedRate}% discarded)`,
        text: `Surplus food was produced (${leftoverRate}% leftover rate), but portions were safely retained or reused rather than discarded (${discardedRate}% discarded). Suggest reviewing safe storage guidelines, reuse practices, and prep timing to balance batch sizes.`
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
        label: 'Closing Leftovers (portions)',
        data: trends.map((t) => t.totalLeftovers),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        tension: 0.3
      },
      {
        label: 'Actual Discarded (portions)',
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
        label: 'Sold / Consumed',
        data: topItems.map((i) => i.totalSold),
        backgroundColor: '#10b981'
      },
      {
        label: 'Closing Leftovers',
        data: topItems.map((i) => i.totalLeftovers),
        backgroundColor: '#f59e0b'
      },
      {
        label: 'Actual Discarded',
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

  // Export Analytics CSV
  const handleExportCSV = () => {
    if (itemWise.length === 0) {
      alert('No data available to export.');
      return;
    }

    const headers = ['Food Item,Category,Total Prepared,Total Sold,Closing Leftovers,Leftover Rate (%),Actual Discarded,Actual Discarded Rate (%),Retained/Reused,Unresolved,Est. Discarded Cost (INR)'];
    const rows = itemWise.map((i) => {
      const leftoverRate = i.totalPrepared > 0 ? ((i.totalLeftovers / i.totalPrepared) * 100).toFixed(1) : '0.0';
      const discardedRate = i.totalPrepared > 0 ? (((i.totalDiscarded || 0) / i.totalPrepared) * 100).toFixed(1) : '0.0';
      return `"${i.foodItem.name}","${i.foodItem.category}",${i.totalPrepared},${i.totalSold},${i.totalLeftovers},${leftoverRate}%,${i.totalDiscarded || 0},${discardedRate}%,${i.totalRetained || 0},${i.totalUnresolved || 0},${i.estimatedDiscardedWasteCost || i.estimatedWasteCost || 0}`;
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `canteen_actual_discarded_waste_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasDiscardedRecorded = (overview?.summary?.totalDiscarded || 0) > 0;
  const discardedRate = parseFloat(overview?.summary?.actualDiscardedWasteRate ?? overview?.summary?.wastePercentage ?? 0);
  const leftoverRate = parseFloat(overview?.summary?.leftoverRate ?? overview?.summary?.leftoverPercentage ?? 0);
  const isHighWaste = discardedRate >= wasteThreshold;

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
            Monitor prepared, sold, and leftover food quantities, evaluate waste rates against configurable thresholds, and manage user accounts.
          </p>
        </div>

        {/* Quick Access to Canteen Menu & Staff Operations */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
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

          {/* Top KPI Stat Cards - Actual Discarded Food Prioritized */}
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            {/* 1. Prepared Portions */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1' }}>
                <BarChart3 size={24} />
              </div>
              <div>
                <div className="stat-value">{overview?.summary?.totalPrepared || 0}</div>
                <div className="stat-label">Prepared Portions</div>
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
                <div className="stat-label">Sold / Consumed Portions</div>
              </div>
            </div>

            {/* 3. Actual Discarded Waste (PRIMARY METRIC) */}
            <div className="stat-card" style={{ border: isHighWaste ? '1px solid rgba(239, 68, 68, 0.4)' : undefined }}>
              <div
                className="stat-icon"
                style={{
                  background: isHighWaste ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.12)',
                  color: 'var(--color-accent-rose)'
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--text-main)' }}>
                  {overview?.summary?.totalDiscarded || 0}
                  <span style={{ fontSize: '1rem', marginLeft: '0.35rem', color: isHighWaste ? 'var(--color-accent-rose)' : 'var(--color-primary)' }}>
                    ({discardedRate}%)
                  </span>
                </div>
                <div className="stat-label" style={{ fontWeight: 600 }}>
                  Actual Discarded Waste {isHighWaste && <span className="badge badge-rose" style={{ marginLeft: '4px' }}>≥ Threshold</span>}
                </div>
              </div>
            </div>

            {/* 4. Closing Leftovers */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-accent-amber)' }}>
                <TrendingDown size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: 'var(--color-accent-amber)' }}>
                  {overview?.summary?.totalLeftovers || 0}
                  <span style={{ fontSize: '1rem', marginLeft: '0.35rem' }}>
                    ({leftoverRate}%)
                  </span>
                </div>
                <div className="stat-label">Closing Leftovers</div>
              </div>
            </div>

            {/* 5. Safely Retained / Reused */}
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>
                <Utensils size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: '#60a5fa' }}>
                  {overview?.summary?.totalRetained || 0}
                </div>
                <div className="stat-label">Safely Retained / Reused</div>
              </div>
            </div>

            {/* 6. Unresolved Leftovers */}
            <div className="stat-card" style={{ border: (overview?.summary?.totalUnresolved || 0) > 0 ? '1px solid rgba(245, 158, 11, 0.4)' : undefined }}>
              <div
                className="stat-icon"
                style={{
                  background: (overview?.summary?.totalUnresolved || 0) > 0 ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.12)',
                  color: (overview?.summary?.totalUnresolved || 0) > 0 ? 'var(--color-accent-amber)' : 'var(--color-primary)'
                }}
              >
                {(overview?.summary?.totalUnresolved || 0) > 0 ? <AlertTriangle size={24} /> : <CheckCircle2 size={24} />}
              </div>
              <div>
                <div className="stat-value" style={{ color: (overview?.summary?.totalUnresolved || 0) > 0 ? 'var(--color-accent-amber)' : 'var(--color-primary)' }}>
                  {overview?.summary?.totalUnresolved || 0}
                </div>
                <div className="stat-label">Unresolved Leftovers</div>
              </div>
            </div>
          </div>

          {/* Revenue & Financial Estimates Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1rem' }}>
            {/* Estimated Value of Discarded Food */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Value of Discarded Food</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                {overview?.summary?.hasValidMenuPriceData ? (
                  `₹${(overview?.summary?.estimatedDiscardedWasteCost || 0).toLocaleString()}`
                ) : (
                  <span style={{ fontSize: '1.2rem', color: 'var(--text-dim)' }}>Pricing Unavailable</span>
                )}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                {overview?.summary?.hasValidMenuPriceData
                  ? 'Estimated financial loss from recorded discarded portions (Discarded × Menu Price).'
                  : 'Menu price data is unavailable for discarded food items.'}
              </div>
            </div>

            {/* Estimated Sales Revenue */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Canteen Sales Revenue</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                ₹{overview?.summary?.totalRevenue?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Estimated revenue from consumed meal portions (Sold Portions × Menu Price).
              </div>
            </div>

            {/* Estimated Leftover Value */}
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Surplus Leftover Value</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-accent-amber)' }}>
                ₹{overview?.summary?.estimatedLeftoverCost?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Potential recoverable meal value from surplus leftovers before disposition.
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
              <strong>Recorded Values vs. Price Estimates:</strong> Prepared, sold, closing leftover, discarded, retained, and unresolved numbers are exact physical portions recorded by kitchen staff. Rupee amounts (₹) are estimated based on current menu catalog prices.
            </div>
          </div>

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
                Sold Portions vs Leftovers vs Discarded by Menu Item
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

          {/* Item-Wise Comparison Table */}
          <div className="card">
            <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem' }}>Item-Wise Actual Discarded Food & Waste Reconciliation</h3>
            {itemWise.length === 0 ? (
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
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Prepared</th>
                      <th>Sold</th>
                      <th>Closing Leftovers</th>
                      <th>Actual Discarded</th>
                      <th>Actual Waste Rate</th>
                      <th>Retained</th>
                      <th>Unresolved</th>
                      <th>Est. Discarded Cost</th>
                      <th>Operational Recommendation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemWise.map((item) => {
                      const itemDiscardedRate = item.totalPrepared > 0
                        ? parseFloat((((item.totalDiscarded || 0) / item.totalPrepared) * 100).toFixed(1))
                        : 0;
                      const itemLeftoverRate = item.totalPrepared > 0
                        ? parseFloat(((item.totalLeftovers / item.totalPrepared) * 100).toFixed(1))
                        : 0;
                      const isItemHighWaste = itemDiscardedRate >= wasteThreshold;
                      const hasUnresolved = (item.totalUnresolved || 0) > 0;

                      let recommendationText = 'Optimal Kitchen Operations';
                      let recBadgeStyle = { background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-accent-emerald)', fontWeight: 600 };

                      if (hasUnresolved) {
                        recommendationText = `Reconcile ${item.totalUnresolved} unaccounted portions`;
                        recBadgeStyle = { background: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-accent-amber)', fontWeight: 600 };
                      } else if (isItemHighWaste) {
                        recommendationText = 'High Waste: Reduce preparation for next serving';
                        recBadgeStyle = { background: 'rgba(239, 68, 68, 0.15)', color: 'var(--color-accent-rose)', fontWeight: 700 };
                      } else if (itemLeftoverRate >= wasteThreshold && itemDiscardedRate < wasteThreshold) {
                        recommendationText = 'High Leftovers: Review storage & batch prep timing';
                        recBadgeStyle = { background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', fontWeight: 600 };
                      } else if (itemDiscardedRate < 5 && item.totalSold === item.totalPrepared && item.totalPrepared > 0) {
                        recommendationText = 'High Demand: Cautiously increase preparation';
                        recBadgeStyle = { background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-accent-emerald)', fontWeight: 600 };
                      }

                      return (
                        <tr key={item.foodItem.id}>
                          <td style={{ fontWeight: 600 }}>{item.foodItem.name}</td>
                          <td>
                            <span className="badge badge-faculty">{item.foodItem.category}</span>
                          </td>
                          <td>{item.totalPrepared}</td>
                          <td style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{item.totalSold}</td>
                          <td style={{ color: 'var(--color-accent-amber)', fontWeight: 600 }}>
                            {item.totalLeftovers}
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginLeft: '4px' }}>
                              ({itemLeftoverRate}%)
                            </span>
                          </td>
                          <td style={{ color: (item.totalDiscarded || 0) > 0 ? 'var(--color-accent-rose)' : 'var(--text-dim)', fontWeight: 600 }}>
                            {item.totalDiscarded || 0}
                          </td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background: isItemHighWaste
                                  ? 'rgba(239, 68, 68, 0.15)'
                                  : itemDiscardedRate > 0
                                  ? 'rgba(245, 158, 11, 0.15)'
                                  : 'rgba(16, 185, 129, 0.15)',
                                color: isItemHighWaste
                                  ? 'var(--color-accent-rose)'
                                  : itemDiscardedRate > 0
                                  ? 'var(--color-accent-amber)'
                                  : 'var(--color-accent-emerald)',
                                fontWeight: 700
                              }}
                            >
                              {itemDiscardedRate}%
                            </span>
                          </td>
                          <td style={{ color: '#60a5fa' }}>{item.totalRetained || 0}</td>
                          <td style={{ color: hasUnresolved ? 'var(--color-accent-amber)' : 'var(--text-dim)', fontWeight: hasUnresolved ? 700 : 400 }}>
                            {item.totalUnresolved || 0}
                          </td>
                          <td style={{ fontWeight: 600 }}>
                            ₹{(item.estimatedDiscardedWasteCost ?? item.estimatedWasteCost ?? 0).toLocaleString()}
                          </td>
                          <td>
                            <span className="badge" style={recBadgeStyle}>
                              {recommendationText}
                            </span>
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
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Leftovers</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-accent-amber)' }}>
                      {scorecard?.previousWeek?.totalLeftovers || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Retained/Reused</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#60a5fa' }}>
                      {scorecard?.previousWeek?.totalRetained || 0}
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
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Leftovers</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--color-accent-amber)' }}>
                      {scorecard?.currentWeek?.totalLeftovers || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Retained/Reused</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#60a5fa' }}>
                      {scorecard?.currentWeek?.totalRetained || 0}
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
                {[7, 14, 30, 60].map((d) => (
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
                      <th>Closing Leftovers</th>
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
                          <td style={{ color: 'var(--color-accent-amber)' }}>{item.totalLeftovers}</td>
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
