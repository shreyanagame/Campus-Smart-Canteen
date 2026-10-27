import React, { useState, useEffect } from 'react';
import {
  analyticsService,
  forecastService,
  userService
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  BarChart3,
  TrendingDown,
  Sparkles,
  Users,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  DollarSign,
  Download,
  ShieldCheck,
  RefreshCw,
  Cpu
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
  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics' | 'forecasts' | 'users'

  // Analytics State
  const [overview, setOverview] = useState(null);
  const [itemWise, setItemWise] = useState([]);
  const [trends, setTrends] = useState([]);
  const [trendInterval, setTrendInterval] = useState('daily');
  const [mostWasted, setMostWasted] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Forecasting State
  const [forecastSummary, setForecastSummary] = useState(null);
  const [forecastsList, setForecastsList] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [generationMsg, setGenerationMsg] = useState('');
  const [safetyMarginInput, setSafetyMarginInput] = useState(5.0);

  // Recommendations State
  const [recommendations, setRecommendations] = useState([]);
  const [adminRecDate, setAdminRecDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [recLoading, setRecLoading] = useState(false);

  // User Management State
  const [users, setUsers] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('staff');
  const [userMsg, setUserMsg] = useState('');

  // Fetch Analytics
  const loadAnalytics = async () => {
    try {
      setAnalyticsLoading(true);
      const [ovRes, iwRes, trRes, mwRes] = await Promise.all([
        analyticsService.getOverview(),
        analyticsService.getItemWise(),
        analyticsService.getTrends({ interval: trendInterval }),
        analyticsService.getMostWasted()
      ]);

      if (ovRes.success) setOverview(ovRes);
      if (iwRes.success) setItemWise(iwRes.data || []);
      if (trRes.success) setTrends(trRes.data || []);
      if (mwRes.success) setMostWasted(mwRes);
    } catch (err) {
      console.error('Failed to load analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  // Fetch Forecasts
  const loadForecasts = async () => {
    try {
      const [sumRes, listRes] = await Promise.all([
        forecastService.getSummary(),
        forecastService.getForecasts()
      ]);
      if (sumRes.success) setForecastSummary(sumRes.summary);
      if (listRes.success) setForecastsList(listRes.data || []);
    } catch (err) {
      console.error('Failed to load forecasts:', err);
    }
  };

  // Fetch Recommendations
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
    loadForecasts();
    loadUsers();
    loadRecommendations(adminRecDate);
  }, [trendInterval, userRoleFilter]);

  // Handle Triggering Forecast Generation
  const handleGenerateForecast = async () => {
    try {
      setGenerating(true);
      setGenerationMsg('');
      const res = await forecastService.generate(parseFloat(safetyMarginInput) || 5.0);
      if (res.success) {
        setGenerationMsg(`Forecast generated successfully: ${res.data.summary.totalForecastsSaved} daily predictions created across ${res.data.summary.totalItemsForecasted} food items.`);
        loadForecasts();
      }
    } catch (err) {
      setGenerationMsg(err.message || 'Failed to generate demand forecasts.');
    } finally {
      setGenerating(false);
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
        setUserMsg(`${newUserRole.toUpperCase()} account created successfully!`);
        setNewUserName('');
        setNewUserEmail('');
        setNewUserPassword('');
        loadUsers();
      }
    } catch (err) {
      setUserMsg(err.message || 'Failed to create user account.');
    }
  };

  // Handle Status Toggle (Suspend / Activate)
  const handleToggleStatus = async (targetUser) => {
    try {
      const newStatus = targetUser.accountStatus === 'active' ? 'suspended' : 'active';
      const res = await userService.updateStatus(targetUser._id, newStatus);
      if (res.success) {
        loadUsers();
      }
    } catch (err) {
      alert(err.message || 'Failed to update user status.');
    }
  };

  // Chart Data: Operations Trend Line Chart
  const trendLabels = trends.map((t) => t.period);
  const trendChartData = {
    labels: trendLabels,
    datasets: [
      {
        label: 'Prepared',
        data: trends.map((t) => t.totalPrepared),
        borderColor: '#94a3b8',
        backgroundColor: 'rgba(148, 163, 184, 0.1)',
        tension: 0.3
      },
      {
        label: 'Sold',
        data: trends.map((t) => t.totalSold),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        tension: 0.3,
        fill: true
      },
      {
        label: 'Leftovers',
        data: trends.map((t) => t.totalLeftovers),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        tension: 0.3
      },
      {
        label: 'Discarded Waste',
        data: trends.map((t) => t.totalDiscarded),
        borderColor: '#f43f5e',
        backgroundColor: 'rgba(244, 63, 94, 0.2)',
        tension: 0.3
      }
    ]
  };

  // Chart Data: Item-wise Waste Comparison Bar Chart
  const itemLabels = itemWise.slice(0, 8).map((i) => i.foodItem.name);
  const itemBarData = {
    labels: itemLabels,
    datasets: [
      {
        label: 'Discarded Waste (portions)',
        data: itemWise.slice(0, 8).map((i) => i.totalDiscarded),
        backgroundColor: '#f43f5e'
      },
      {
        label: 'Total Leftovers (portions)',
        data: itemWise.slice(0, 8).map((i) => i.totalLeftovers),
        backgroundColor: '#f59e0b'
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

    const headers = ['Food Item,Category,Total Prepared,Total Sold,Total Leftovers,Total Discarded Waste,Waste Percentage,Leftover Percentage,Estimated Waste Cost (INR)'];
    const rows = itemWise.map((i) =>
      `"${i.foodItem.name}","${i.foodItem.category}",${i.totalPrepared},${i.totalSold},${i.totalLeftovers},${i.totalDiscarded},${i.wastePercentage}%,${i.leftoverPercentage}%,${i.estimatedWasteCost}`
    );

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `canteen_waste_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <span className="badge badge-admin">Administrator Hub</span>
            <span className="badge badge-demo">[PRODUCTION BACKEND CONNECTED]</span>
          </div>
          <h1 style={{ fontSize: '2rem' }}>Canteen Optimization & Analytics</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Real-time food waste metrics, chronological machine learning forecasts, and user privilege controls.
          </p>
        </div>

        <button
          className="btn btn-secondary btn-sm"
          onClick={handleExportCSV}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <Download size={16} />
          <span>Export Analytics CSV</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          Food Waste Analytics
        </button>
        <button
          className={`tab-btn ${activeTab === 'forecasts' ? 'active' : ''}`}
          onClick={() => setActiveTab('forecasts')}
        >
          Machine Learning Forecasts
        </button>
        <button
          className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          User & Staff Management
        </button>
      </div>

      {/* TAB 1: Food Waste Analytics */}
      {activeTab === 'analytics' && (
        <div>
          {/* Data Quality Notice */}
          {overview?.dataQuality && (
            <div className="alert alert-info">
              <Sparkles size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Data Tracking Note:</strong> {overview.dataQuality.note}
              </span>
            </div>
          )}

          {/* Top KPI Stat Cards */}
          <div className="stat-grid">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1' }}>
                <BarChart3 size={24} />
              </div>
              <div>
                <div className="stat-value">{overview?.summary?.totalPrepared || 0}</div>
                <div className="stat-label">Total Prepared Portions</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-primary)' }}>
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: 'var(--color-primary)' }}>
                  {overview?.summary?.totalSold || 0}
                </div>
                <div className="stat-label">Total Sold Portions</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-accent-amber)' }}>
                <TrendingDown size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: 'var(--color-accent-amber)' }}>
                  {overview?.summary?.leftoverPercentage || 0}%
                </div>
                <div className="stat-label">Leftover Rate ({overview?.summary?.totalLeftovers || 0} portions)</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: 'rgba(244, 63, 94, 0.15)', color: 'var(--color-accent-rose)' }}>
                <AlertTriangle size={24} />
              </div>
              <div>
                <div className="stat-value" style={{ color: 'var(--color-accent-rose)' }}>
                  {overview?.summary?.wastePercentage || 0}%
                </div>
                <div className="stat-label">Actual Waste Rate ({overview?.summary?.totalDiscarded || 0} portions)</div>
              </div>
            </div>
          </div>

          {/* Revenue & Financial Waste Estimates */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Canteen Sales Revenue</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                ₹{overview?.summary?.totalRevenue?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Calculated from actual recorded portion sales and menu prices.
              </div>
            </div>

            <div className="card" style={{ background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.1), rgba(19, 29, 51, 0.8))' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Estimated Discarded Waste Cost</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-accent-rose)' }}>
                ₹{overview?.summary?.estimatedWasteCost?.toLocaleString() || 0}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                Financial loss incurred from food portions thrown away.
              </div>
            </div>
          </div>

          {/* Interactive Charts */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem', marginBottom: '2rem' }}>
            {/* Trend Line Chart */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.15rem' }}>Canteen Operations & Waste Timeline</h3>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {['daily', 'weekly', 'monthly'].map((int) => (
                    <button
                      key={int}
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
                Leftover & Waste Portions by Food Item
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
            <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem' }}>Item-Wise Waste & Leftover Summary</h3>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Food Item</th>
                    <th>Category</th>
                    <th>Prepared</th>
                    <th>Sold</th>
                    <th>Leftovers</th>
                    <th>Discarded Waste</th>
                    <th>Waste %</th>
                    <th>Leftover %</th>
                    <th>Waste Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {itemWise.map((item) => (
                    <tr key={item.foodItem.id}>
                      <td style={{ fontWeight: 600 }}>{item.foodItem.name}</td>
                      <td>
                        <span className="badge badge-faculty">{item.foodItem.category}</span>
                      </td>
                      <td>{item.totalPrepared}</td>
                      <td style={{ color: 'var(--color-primary)' }}>{item.totalSold}</td>
                      <td style={{ color: 'var(--color-accent-amber)' }}>{item.totalLeftovers}</td>
                      <td style={{ color: 'var(--color-accent-rose)', fontWeight: 600 }}>{item.totalDiscarded}</td>
                      <td>{item.wastePercentage}%</td>
                      <td>{item.leftoverPercentage}%</td>
                      <td>₹{item.estimatedWasteCost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Machine Learning Forecasts */}
      {activeTab === 'forecasts' && (
        <div>
          {/* Generation Trigger Panel */}
          <div className="card" style={{ marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Cpu size={22} color="var(--color-primary)" />
              <span>Machine Learning Demand Prediction Hub</span>
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              The demand forecasting engine executes a chronological train/test validation split (80/20) without data leakage, compares weekday historical averages against interpretable regression models, evaluates MAE and RMSE metrics, and outputs daily demand predictions for the next calendar month.
            </p>

            {generationMsg && (
              <div className="alert alert-info">
                <span>{generationMsg}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Safety Margin (%):</span>
                <input
                  type="number"
                  min="0"
                  max="50"
                  className="form-input"
                  style={{ width: '90px' }}
                  value={safetyMarginInput}
                  onChange={(e) => setSafetyMarginInput(e.target.value)}
                />
              </div>

              <button
                className="btn btn-primary"
                onClick={handleGenerateForecast}
                disabled={generating}
              >
                <RefreshCw size={18} className={generating ? 'animate-spin' : ''} />
                <span>{generating ? 'Running Forecasting Pipeline...' : 'Generate Next-Month Forecast'}</span>
              </button>
            </div>
          </div>

          {/* Model Evaluation Panel */}
          {forecastSummary && (
            <div className="card" style={{ marginBottom: '2rem' }}>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem' }}>Model Performance & Evaluation Metrics</h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Forecasting Model</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '0.2rem' }}>{forecastSummary.modelName}</div>
                </div>

                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Overall MAE (Mean Absolute Error)</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--color-primary)', marginTop: '0.2rem' }}>
                    {forecastSummary.overallMae !== null ? `${forecastSummary.overallMae} portions` : 'N/A (Data < 10 days)'}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Overall RMSE (Root Mean Sq Error)</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--color-accent-amber)', marginTop: '0.2rem' }}>
                    {forecastSummary.overallRmse !== null ? `${forecastSummary.overallRmse} portions` : 'N/A (Data < 10 days)'}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Validation Method</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '0.2rem' }}>
                    Chronological 80/20 Train-Test
                  </div>
                </div>
              </div>

              {/* Data Coverage & Warnings Table */}
              <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Training Coverage & Data Quality Warnings</h4>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Food Item</th>
                      <th>Category</th>
                      <th>Records Analyzed</th>
                      <th>Data Sufficiency</th>
                      <th>MAE / RMSE</th>
                      <th>Quality Notice</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecastSummary.items.map((it) => (
                      <tr key={it.foodItemId}>
                        <td style={{ fontWeight: 600 }}>{it.name}</td>
                        <td>
                          <span className="badge badge-faculty">{it.category}</span>
                        </td>
                        <td>{it.trainingCoverage?.recordCount || 0} day(s)</td>
                        <td>
                          <span className={`badge ${it.trainingCoverage?.isDataSufficient ? 'badge-student' : 'badge-staff'}`}>
                            {it.trainingCoverage?.isDataSufficient ? 'Sufficient (>=14d)' : 'Baseline Only (<14d)'}
                          </span>
                        </td>
                        <td>
                          {it.mae !== null ? `${it.mae} / ${it.rmse}` : 'N/A'}
                        </td>
                        <td style={{ fontSize: '0.8rem', color: it.trainingCoverage?.warningMessage ? '#fca5a5' : 'var(--text-dim)' }}>
                          {it.trainingCoverage?.warningMessage || 'Data meets reliability threshold.'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Daily Preparation Recommendations Viewer */}
          <div className="card" style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Sparkles size={20} color="var(--color-primary)" />
                  <span>Kitchen Preparation Recommendations</span>
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Automated portion recommendations derived from trained machine learning models, factoring in day-of-week demand and safety buffers.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Calendar size={18} color="var(--color-primary)" />
                <input
                  type="date"
                  className="form-input"
                  style={{ width: 'auto', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
                  value={adminRecDate}
                  onChange={(e) => {
                    setAdminRecDate(e.target.value);
                    loadRecommendations(e.target.value);
                  }}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadRecommendations(adminRecDate)}
                >
                  Refresh
                </button>
              </div>
            </div>

            {recLoading ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                Loading recommendations...
              </div>
            ) : recommendations.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                No preparation recommendations available for {adminRecDate}. Generate forecasts above to calculate recommendations.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {recommendations.map((rec) => (
                  <div key={rec.foodItemId} style={{ background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '1rem' }}>{rec.foodItemName}</span>
                      <span className="badge badge-faculty">{rec.category}</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                      <span>Predicted Demand:</span>
                      <span style={{ fontWeight: 600 }}>{rec.predictedDemand} {rec.portionUnit}s</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                      <span style={{ fontWeight: 600 }}>Suggested Prep:</span>
                      <span style={{ fontWeight: 800, color: 'var(--color-primary)', fontSize: '1.1rem' }}>
                        {rec.recommendedPreparation} {rec.portionUnit}s
                      </span>
                    </div>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: '0.5rem' }}>
                      {rec.recommendationReason}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stored Forecasts Timeline Table */}
          <div className="card">
            <h3 style={{ fontSize: '1.15rem', marginBottom: '1rem' }}>
              Next-Month Forecast Horizon ({forecastsList.length} daily entries)
            </h3>
            {forecastsList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                No stored forecasts found. Click "Generate Next-Month Forecast" above to run the forecasting engine.
              </div>
            ) : (
              <div className="table-responsive" style={{ maxHeight: '400px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Forecast Date</th>
                      <th>Food Item</th>
                      <th>Predicted Demand</th>
                      <th>Recommended Prep</th>
                      <th>Safety Buffer</th>
                      <th>Recommendation Rationale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecastsList.slice(0, 50).map((f) => (
                      <tr key={f._id}>
                        <td>{new Date(f.forecastDate).toISOString().split('T')[0]}</td>
                        <td style={{ fontWeight: 600 }}>{f.foodItem?.name || 'Unknown'}</td>
                        <td>{f.predictedDemand} portions</td>
                        <td style={{ color: 'var(--color-primary)', fontWeight: 700 }}>
                          {f.recommendedPreparation} portions
                        </td>
                        <td>{f.safetyMarginPercent}%</td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {f.recommendationReason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: User & Staff Management */}
      {activeTab === 'users' && (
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
