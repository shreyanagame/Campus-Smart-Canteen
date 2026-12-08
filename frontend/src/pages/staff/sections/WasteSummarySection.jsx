import React, { useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  RefreshCw,
  AlertCircle,
  Utensils,
  TrendingDown,
  Package,
  ShoppingBag,
  Check,
  Edit,
  Trash2
} from 'lucide-react';
import { Bar, Doughnut } from 'react-chartjs-2';

const WasteSummarySection = ({
  summaryPeriod,
  setSummaryPeriod,
  summaryStartDate,
  setSummaryStartDate,
  summaryEndDate,
  setSummaryEndDate,
  summaryLoading,
  overviewData,
  trendsData,
  itemWiseData,
  historyRecords,
  onRefreshAnalytics,
  onApplyPreset,
  handleQuickFinalize,
  openEditRecordModal,
  handleDeleteRecord
}) => {
  const summary = overviewData || {
    totalPrepared: 0,
    totalSold: 0,
    totalLeftovers: 0,
    totalDiscarded: 0,
    wastePercentage: 0,
    leftoverPercentage: 0
  };

  // Waste Reason Analysis aggregated strictly from real DB records
  const reasonAnalysis = useMemo(() => {
    const map = new Map();
    let totalWastedFromReasons = 0;

    historyRecords.forEach((r) => {
      const wasted = r.discardedQuantity || 0;
      if (wasted <= 0) return;
      const reason = r.disposalReason && r.disposalReason.trim() ? r.disposalReason.trim() : 'Unspecified';
      if (!map.has(reason)) {
        map.set(reason, { reason, wastedQty: 0, count: 0 });
      }
      const entry = map.get(reason);
      entry.wastedQty += wasted;
      entry.count += 1;
      totalWastedFromReasons += wasted;
    });

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        share: totalWastedFromReasons > 0 ? Number(((item.wastedQty / totalWastedFromReasons) * 100).toFixed(1)) : 0
      }))
      .sort((a, b) => b.wastedQty - a.wastedQty);
  }, [historyRecords]);

  // Trends Chart Data
  const trendsChartData = useMemo(() => {
    const labels = trendsData.map((t) => t.period);
    return {
      labels,
      datasets: [
        {
          label: 'Prepared',
          data: trendsData.map((t) => t.totalPrepared || 0),
          backgroundColor: 'rgba(249, 115, 22, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Sold',
          data: trendsData.map((t) => t.totalSold || 0),
          backgroundColor: 'rgba(16, 185, 129, 0.82)',
          borderRadius: 6
        },
        {
          label: 'Leftover',
          data: trendsData.map((t) => t.totalLeftovers || 0),
          backgroundColor: 'rgba(245, 158, 11, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Wasted',
          data: trendsData.map((t) => t.totalDiscarded || 0),
          backgroundColor: 'rgba(225, 29, 72, 0.82)',
          borderRadius: 6
        }
      ]
    };
  }, [trendsData]);

  const reasonChartData = useMemo(() => {
    const palette = ['#ea580c', '#f59e0b', '#e11d48', '#16a34a', '#7c5d4a', '#fb923c'];
    return {
      labels: reasonAnalysis.map((r) => r.reason),
      datasets: [
        {
          data: reasonAnalysis.map((r) => r.wastedQty),
          backgroundColor: reasonAnalysis.map((_, i) => palette[i % palette.length]),
          borderWidth: 2,
          borderColor: '#ffffff'
        }
      ]
    };
  }, [reasonAnalysis]);

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: { color: '#432818', font: { family: 'Inter, sans-serif', weight: '600', size: 12 } }
      }
    },
    scales: {
      x: {
        ticks: { color: '#7c5d4a' },
        grid: { display: false }
      },
      y: {
        beginAtZero: true,
        ticks: { color: '#7c5d4a' },
        grid: { color: 'rgba(180, 120, 70, 0.12)' }
      }
    }
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: '#432818', font: { family: 'Inter, sans-serif', size: 12 } }
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary Cards */}
      <div className="stf-stats-grid">
        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--orange">
            <Package size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{summary.totalPrepared || 0}</div>
            <div className="stf-stat-label">Total Food Prepared</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--green">
            <ShoppingBag size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{summary.totalSold || 0}</div>
            <div className="stf-stat-label">Total Food Sold</div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--yellow">
            <Utensils size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{summary.totalLeftovers || 0}</div>
            <div className="stf-stat-label">
              Total Leftover Food ({summary.leftoverPercentage || 0}%)
            </div>
          </div>
        </div>

        <div className="stf-stat-card">
          <div className="stf-stat-icon stf-stat-icon--red">
            <TrendingDown size={20} />
          </div>
          <div>
            <div className="stf-stat-value">{summary.totalDiscarded || 0}</div>
            <div className="stf-stat-label">
              Total Food Wasted ({summary.wastePercentage || 0}%)
            </div>
          </div>
        </div>
      </div>

      {/* Period & Date Filter Bar */}
      <div className="stf-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.9rem'
          }}
        >
          <div className="stf-pill-group" role="group" aria-label="Waste summary interval">
            {[
              { key: 'daily', label: 'Daily Summary' },
              { key: 'weekly', label: 'Weekly Summary' },
              { key: 'monthly', label: 'Monthly Summary' }
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                className={`stf-pill ${summaryPeriod === p.key ? 'is-active' : ''}`}
                onClick={() => setSummaryPeriod(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="stf-btn stf-btn-soft stf-btn-sm" onClick={() => onApplyPreset('today')}>
              Today
            </button>
            <button type="button" className="stf-btn stf-btn-soft stf-btn-sm" onClick={() => onApplyPreset('7d')}>
              7 Days
            </button>
            <button type="button" className="stf-btn stf-btn-soft stf-btn-sm" onClick={() => onApplyPreset('30d')}>
              30 Days
            </button>
            <button type="button" className="stf-btn stf-btn-soft stf-btn-sm" onClick={() => onApplyPreset('all')}>
              All Time
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            flexWrap: 'wrap',
            marginTop: '0.9rem',
            paddingTop: '0.9rem',
            borderTop: '1px solid #f2e6d8'
          }}
        >
          <Calendar size={16} color="var(--stf-orange-dark)" />
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--stf-text-body)' }}>
            Date Range:
          </span>
          <input
            type="date"
            className="stf-input"
            style={{ width: 'auto' }}
            value={summaryStartDate}
            onChange={(e) => setSummaryStartDate(e.target.value)}
            aria-label="Start date"
          />
          <span style={{ color: 'var(--stf-text-muted)', fontSize: '0.85rem' }}>to</span>
          <input
            type="date"
            className="stf-input"
            style={{ width: 'auto' }}
            value={summaryEndDate}
            onChange={(e) => setSummaryEndDate(e.target.value)}
            aria-label="End date"
          />
          <button
            type="button"
            className="stf-btn stf-btn-secondary stf-btn-sm"
            onClick={onRefreshAnalytics}
            disabled={summaryLoading}
          >
            <RefreshCw size={14} className={summaryLoading ? 'stf-spin' : ''} />
            <span>{summaryLoading ? 'Loading...' : 'Apply & Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="stf-charts-grid">
        <div className="stf-card">
          <div className="stf-card-header">
            <div>
              <h3 className="stf-card-title">
                <BarChart3 size={18} />
                <span>
                  {summaryPeriod === 'monthly'
                    ? 'Monthly'
                    : summaryPeriod === 'weekly'
                    ? 'Weekly'
                    : 'Daily'}{' '}
                  Preparation vs Waste Trend
                </span>
              </h3>
              <p className="stf-card-sub">Real aggregated quantities from saved daily records.</p>
            </div>
          </div>

          {trendsData.length === 0 ? (
            <div className="stf-empty">
              <p>No trend records found for this date range.</p>
            </div>
          ) : (
            <div className="stf-chart-box">
              <Bar data={trendsChartData} options={barOptions} />
            </div>
          )}
        </div>

        <div className="stf-card">
          <div className="stf-card-header">
            <div>
              <h3 className="stf-card-title">
                <AlertCircle size={18} />
                <span>Waste Reason Analysis</span>
              </h3>
              <p className="stf-card-sub">Breakdown of wasted portions by logged disposal reason.</p>
            </div>
          </div>

          {reasonAnalysis.length === 0 ? (
            <div className="stf-empty">
              <p>No wasted food quantities logged in this date range.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="stf-chart-box" style={{ height: '220px' }}>
                <Doughnut data={reasonChartData} options={doughnutOptions} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {reasonAnalysis.map((r) => (
                  <div
                    key={r.reason}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.82rem',
                      padding: '0.35rem 0.6rem',
                      borderRadius: '9px',
                      background: 'var(--stf-surface-cream)'
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{r.reason}</span>
                    <span style={{ color: 'var(--stf-error)', fontWeight: 700 }}>
                      {r.wastedQty} portions ({r.share}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Food-Wise Waste History */}
      <div className="stf-card">
        <div className="stf-card-header">
          <div>
            <h3 className="stf-card-title">
              <Utensils size={18} />
              <span>Food-Wise Waste History ({itemWiseData.length})</span>
            </h3>
            <p className="stf-card-sub">Aggregated preparation, sales, leftovers, and waste per dish.</p>
          </div>
        </div>

        {itemWiseData.length === 0 ? (
          <div className="stf-empty">
            <p>No food-wise waste records available for the selected range.</p>
          </div>
        ) : (
          <div className="stf-table-wrap">
            <table className="stf-table">
              <thead>
                <tr>
                  <th>Food Item</th>
                  <th>Days</th>
                  <th style={{ textAlign: 'right' }}>Prepared</th>
                  <th style={{ textAlign: 'right' }}>Sold</th>
                  <th style={{ textAlign: 'right' }}>Leftover</th>
                  <th style={{ textAlign: 'right' }}>Wasted</th>
                  <th style={{ textAlign: 'right' }}>Waste %</th>
                  <th style={{ textAlign: 'right' }}>Est. Waste Cost</th>
                </tr>
              </thead>
              <tbody>
                {itemWiseData.map((row) => (
                  <tr key={row.foodItem?.id || row.foodItem?.name}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{row.foodItem?.name || 'Unknown'}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>
                        {row.foodItem?.category}
                      </div>
                    </td>
                    <td>{row.daysRecorded}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{row.totalPrepared}</td>
                    <td style={{ textAlign: 'right', color: 'var(--stf-success)', fontWeight: 700 }}>
                      {row.totalSold}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--stf-warning)', fontWeight: 700 }}>
                      {row.totalLeftovers}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--stf-error)', fontWeight: 700 }}>
                      {row.totalDiscarded}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span
                        className={`stf-badge ${
                          row.wastePercentage >= 20
                            ? 'stf-badge--red'
                            : row.wastePercentage > 0
                            ? 'stf-badge--yellow'
                            : 'stf-badge--green'
                        }`}
                      >
                        {row.wastePercentage}%
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>₹{row.estimatedWasteCost || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detailed Waste History Table */}
      <div className="stf-card">
        <div className="stf-card-header">
          <div>
            <h3 className="stf-card-title">
              <Calendar size={18} />
              <span>Waste History Log ({historyRecords.length})</span>
            </h3>
            <p className="stf-card-sub">Individual daily records with edit, finalize, and delete controls.</p>
          </div>
        </div>

        {summaryLoading && historyRecords.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--stf-text-muted)' }}>
            Loading waste history...
          </div>
        ) : historyRecords.length === 0 ? (
          <div className="stf-empty">
            <p>No waste records found for the selected date range.</p>
          </div>
        ) : (
          <div className="stf-table-wrap">
            <table className="stf-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Period</th>
                  <th>Food Item</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Prepared</th>
                  <th style={{ textAlign: 'right' }}>Sold</th>
                  <th style={{ textAlign: 'right' }}>Leftover</th>
                  <th style={{ textAlign: 'right' }}>Wasted</th>
                  <th>Waste %</th>
                  <th>Reason</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {historyRecords.map((r) => {
                  const prep = r.quantityPrepared || 0;
                  const sold =
                    r.quantitySold !== undefined
                      ? r.quantitySold
                      : Math.max(0, prep - (r.leftoverQuantity || 0));
                  const leftover =
                    r.leftoverQuantity !== undefined ? r.leftoverQuantity : Math.max(0, prep - sold);
                  const discarded = r.discardedQuantity || 0;
                  const wastePct = prep > 0 ? parseFloat(((discarded / prep) * 100).toFixed(1)) : 0;
                  const isFinal = r.status === 'finalized';

                  return (
                    <tr key={r._id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                        {r.date ? new Date(r.date).toISOString().split('T')[0] : '—'}
                      </td>
                      <td>
                        <span className="stf-badge stf-badge--orange">{r.servingPeriod || 'Lunch'}</span>
                      </td>
                      <td style={{ fontWeight: 700 }}>{r.foodItem?.name || 'Unknown'}</td>
                      <td>
                        <span className={`stf-badge ${isFinal ? 'stf-badge--green' : 'stf-badge--yellow'}`}>
                          {isFinal ? 'Finalized' : 'Draft'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>{prep}</td>
                      <td style={{ textAlign: 'right', color: 'var(--stf-success)', fontWeight: 700 }}>{sold}</td>
                      <td style={{ textAlign: 'right', color: 'var(--stf-warning)', fontWeight: 700 }}>{leftover}</td>
                      <td style={{ textAlign: 'right', color: 'var(--stf-error)', fontWeight: 700 }}>{discarded}</td>
                      <td>
                        <span
                          className={`stf-badge ${
                            wastePct >= 20
                              ? 'stf-badge--red'
                              : wastePct > 0
                              ? 'stf-badge--yellow'
                              : 'stf-badge--green'
                          }`}
                        >
                          {wastePct}%
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--stf-text-muted)' }}>
                        {r.disposalReason || '—'}
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          {!isFinal && (
                            <button
                              type="button"
                              className="stf-btn stf-btn-soft stf-btn-sm"
                              onClick={() => handleQuickFinalize(r)}
                              title="Finalize Record"
                            >
                              <Check size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="stf-btn stf-btn-secondary stf-btn-sm"
                            onClick={() => openEditRecordModal(r)}
                            title="Edit Record"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            type="button"
                            className="stf-btn stf-btn-danger stf-btn-sm"
                            onClick={() => handleDeleteRecord(r)}
                            title="Delete Record"
                          >
                            <Trash2 size={13} />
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

export default WasteSummarySection;
