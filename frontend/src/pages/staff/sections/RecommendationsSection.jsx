import React, { useMemo } from 'react';
import {
  TrendingUp,
  Calendar,
  RefreshCw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  BarChart3
} from 'lucide-react';
import { Bar } from 'react-chartjs-2';

const RecommendationsSection = ({
  recDate,
  setRecDate,
  recommendations,
  recTotals,
  recLoading,
  generatingForecast,
  forecastMsg,
  forecastError,
  loadRecommendations,
  handleGenerateForecasts
}) => {
  const chartData = useMemo(() => {
    const labels = recommendations.map((r) => r.foodItemName);
    return {
      labels,
      datasets: [
        {
          label: 'Previous Sales',
          data: recommendations.map((r) => (typeof r.previousSales === 'number' ? r.previousSales : 0)),
          backgroundColor: 'rgba(124, 93, 74, 0.72)',
          borderRadius: 6
        },
        {
          label: 'Pre-Booked Orders',
          data: recommendations.map((r) => r.prebookedOrders ?? r.activePreorders ?? 0),
          backgroundColor: 'rgba(245, 158, 11, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Predicted Demand',
          data: recommendations.map((r) => r.predictedDemand || 0),
          backgroundColor: 'rgba(249, 115, 22, 0.85)',
          borderRadius: 6
        },
        {
          label: 'Recommended Prep',
          data: recommendations.map((r) => r.recommendedPreparation || 0),
          backgroundColor: 'rgba(4, 120, 87, 0.85)',
          borderRadius: 6
        }
      ]
    };
  }, [recommendations]);

  const chartOptions = {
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Controls Bar */}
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
          <div>
            <h2 className="stf-card-title">
              <TrendingUp size={20} />
              <span>Smart Preparation Recommendations</span>
            </h2>
            <p className="stf-card-sub">
              Generated from real MongoDB historical sales, leftover records, walk-in orders, and
              active pre-bookings using the weekday ML baseline model.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <Calendar size={16} color="var(--stf-orange-dark)" />
            <input
              type="date"
              className="stf-input"
              style={{ width: 'auto' }}
              value={recDate}
              onChange={(e) => {
                setRecDate(e.target.value);
                loadRecommendations(e.target.value);
              }}
              aria-label="Target recommendation date"
            />
            <button
              type="button"
              className="stf-btn stf-btn-secondary stf-btn-sm"
              onClick={() => loadRecommendations(recDate)}
              disabled={recLoading}
            >
              <RefreshCw size={14} className={recLoading ? 'stf-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="stf-btn stf-btn-primary stf-btn-sm"
              onClick={handleGenerateForecasts}
              disabled={generatingForecast}
            >
              <Sparkles size={14} />
              <span>{generatingForecast ? 'Generating...' : 'Generate ML Forecasts'}</span>
            </button>
          </div>
        </div>

        {forecastMsg && (
          <div className="stf-alert stf-alert--success" style={{ marginTop: '1rem', marginBottom: 0 }}>
            <CheckCircle2 size={17} />
            <span>{forecastMsg}</span>
          </div>
        )}

        {forecastError && (
          <div className="stf-alert stf-alert--error" style={{ marginTop: '1rem', marginBottom: 0 }}>
            <AlertCircle size={17} />
            <span>{forecastError}</span>
          </div>
        )}
      </div>

      {recLoading ? (
        <div className="stf-card" style={{ textAlign: 'center', padding: '3rem 1.5rem', color: 'var(--stf-text-muted)' }}>
          Loading demand forecasts and historical sales recommendations...
        </div>
      ) : recommendations.length === 0 ? (
        <div className="stf-card">
          <div className="stf-empty">
            <div className="stf-empty-icon">
              <TrendingUp size={24} />
            </div>
            <h3>No Forecast Recommendations Found for {recDate}</h3>
            <p>
              No ML demand predictions are saved in the database for this date yet. Click{' '}
              <strong>Generate ML Forecasts</strong> to run the next-month prediction model from
              your real daily records, or choose a date within the generated forecast horizon.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Totals Summary Strip */}
          {recTotals && (
            <div className="stf-stats-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <div className="stf-stat-card">
                <div className="stf-stat-icon stf-stat-icon--orange">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <div className="stf-stat-value">{recTotals.totalPredictedDemand ?? 0}</div>
                  <div className="stf-stat-label">Total Predicted Demand</div>
                </div>
              </div>

              <div className="stf-stat-card">
                <div className="stf-stat-icon stf-stat-icon--yellow">
                  <Calendar size={20} />
                </div>
                <div>
                  <div className="stf-stat-value">{recTotals.totalActivePreorders ?? 0}</div>
                  <div className="stf-stat-label">Confirmed Pre-Booked Orders</div>
                </div>
              </div>

              <div className="stf-stat-card">
                <div className="stf-stat-icon stf-stat-icon--green">
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <div className="stf-stat-value">{recTotals.totalSuggestedPreparation ?? 0}</div>
                  <div className="stf-stat-label">Total Recommended Prep</div>
                </div>
              </div>
            </div>
          )}

          {/* Comparison Chart */}
          <div className="stf-card">
            <div className="stf-card-header">
              <div>
                <h3 className="stf-card-title">
                  <BarChart3 size={18} />
                  <span>Demand &amp; Preparation Comparison ({recDate})</span>
                </h3>
                <p className="stf-card-sub">
                  Compares previous recorded sales, active pre-bookings, ML demand predictions, and
                  recommended preparation quantities.
                </p>
              </div>
            </div>
            <div className="stf-chart-box" style={{ height: '310px' }}>
              <Bar data={chartData} options={chartOptions} />
            </div>
          </div>

          {/* Itemized Comparison Table */}
          <div className="stf-card">
            <div className="stf-card-header">
              <div>
                <h3 className="stf-card-title">
                  <span>Item-by-Item Kitchen Preparation Plan</span>
                </h3>
              </div>
            </div>
            <div className="stf-table-wrap">
              <table className="stf-table">
                <thead>
                  <tr>
                    <th>Food Item</th>
                    <th style={{ textAlign: 'right' }}>Previous Sales</th>
                    <th style={{ textAlign: 'right' }}>Previous Leftover</th>
                    <th style={{ textAlign: 'right' }}>Pre-Booked Orders</th>
                    <th style={{ textAlign: 'right' }}>Predicted Demand</th>
                    <th style={{ textAlign: 'right' }}>Recommended Prep</th>
                    <th>Data Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {recommendations.map((rec) => {
                    const insufficient = rec.trainingCoverage && !rec.trainingCoverage.isDataSufficient;
                    return (
                      <tr key={rec.foodItemId}>
                        <td>
                          <div style={{ fontWeight: 800 }}>{rec.foodItemName}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--stf-text-muted)' }}>
                            {rec.category} • per {rec.portionUnit || 'plate'}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          {typeof rec.previousSales === 'number' ? rec.previousSales : 'No history'}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            color:
                              typeof rec.previousLeftoverQuantity === 'number' &&
                              rec.previousLeftoverQuantity > 0
                                ? 'var(--stf-warning)'
                                : 'inherit'
                          }}
                        >
                          {typeof rec.previousLeftoverQuantity === 'number'
                            ? rec.previousLeftoverQuantity
                            : 'No history'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--stf-orange-deep)' }}>
                          {rec.prebookedOrders ?? rec.activePreorders ?? 0}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{rec.predictedDemand}</td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="stf-badge stf-badge--green" style={{ fontSize: '0.84rem' }}>
                            {rec.recommendedPreparation} {rec.portionUnit || 'plate'}s
                          </span>
                        </td>
                        <td>
                          <span className={`stf-badge ${insufficient ? 'stf-badge--yellow' : 'stf-badge--green'}`}>
                            {rec.trainingCoverage?.recordCount || 0} day(s)
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed Cards */}
          <div className="stf-rec-grid">
            {recommendations.map((rec) => (
              <div key={rec.foodItemId} className="stf-rec-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{rec.foodItemName}</h3>
                  <span className="stf-badge stf-badge--orange">{rec.category}</span>
                </div>

                <div className="stf-rec-metrics">
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label">Previous Sales</div>
                    <div className="stf-rec-metric-val">
                      {typeof rec.previousSales === 'number' ? `${rec.previousSales}` : '—'}
                    </div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label">Previous Leftover</div>
                    <div className="stf-rec-metric-val" style={{ color: 'var(--stf-warning)' }}>
                      {typeof rec.previousLeftoverQuantity === 'number'
                        ? `${rec.previousLeftoverQuantity}`
                        : '—'}
                    </div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label">Pre-Booked Orders</div>
                    <div className="stf-rec-metric-val" style={{ color: 'var(--stf-orange-deep)' }}>
                      {rec.prebookedOrders ?? rec.activePreorders ?? 0}
                    </div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label">Predicted Demand</div>
                    <div className="stf-rec-metric-val">{rec.predictedDemand}</div>
                  </div>
                </div>

                <div className="stf-rec-highlight">
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--stf-text-strong)' }}>
                    Recommended Preparation
                  </span>
                  <span style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--stf-orange-deep)' }}>
                    {rec.recommendedPreparation} {rec.portionUnit || 'plate'}s
                  </span>
                </div>

                <p style={{ fontSize: '0.8rem', color: 'var(--stf-text-muted)', lineHeight: 1.5, margin: 0 }}>
                  <strong>Model Basis:</strong> {rec.recommendationReason}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default RecommendationsSection;
