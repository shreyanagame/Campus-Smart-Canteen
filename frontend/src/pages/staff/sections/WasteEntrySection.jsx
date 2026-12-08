import React, { useState } from 'react';
import {
  ClipboardList,
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  Calendar,
  Utensils,
  Edit,
  Trash2,
  UploadCloud
} from 'lucide-react';

const WasteEntrySection = ({
  recordDate,
  setRecordDate,
  servingPeriod,
  setServingPeriod,
  selectedFoodItem,
  setSelectedFoodItem,
  quantityPrepared,
  setQuantityPrepared,
  quantitySold,
  setQuantitySold,
  discardedQuantity,
  setDiscardedQuantity,
  setWasteManuallyEdited,
  disposalReason,
  setDisposalReason,
  recordStatus,
  setRecordStatus,
  notes,
  setNotes,
  formError,
  formSuccess,
  submittingRecord,
  loadingItems,
  availableFoodItems,
  handleRecordSubmit,
  loadDailySummary,
  onGoToMenu,
  summaryData,
  foodItemWiseSummary,
  openEditRecordModal,
  handleDeleteRecord,
  getWasteRuleSuggestion,
  // CSV Import props
  csvFile,
  setCsvFile,
  importResult,
  importError,
  importing,
  handleCsvUpload
}) => {
  const [entryMode, setEntryMode] = useState('manual'); // 'manual' | 'csv'

  const isWholeNumberInput = (val) => /^\d+$/.test(String(val ?? '').trim());
  const formatServiceDateDDMMYYYY = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '—';
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return dateStr;
  };

  const prepIsWhole = quantityPrepared !== '' && isWholeNumberInput(quantityPrepared);
  const soldIsWhole = quantitySold !== '' && isWholeNumberInput(quantitySold);
  const wastedIsWhole = discardedQuantity === '' || isWholeNumberInput(discardedQuantity);

  const prepNum = prepIsWhole ? parseInt(quantityPrepared, 10) : NaN;
  const soldNum = soldIsWhole ? parseInt(quantitySold, 10) : NaN;
  const wastedNum =
    discardedQuantity === '' ? 0 : wastedIsWhole ? parseInt(discardedQuantity, 10) : NaN;

  const hasValidInputs = prepIsWhole && soldIsWhole && prepNum > 0 && soldNum >= 0;
  const isNegativePrep = quantityPrepared !== '' && (!prepIsWhole || prepNum <= 0);
  const isNegativeSold = quantitySold !== '' && (!soldIsWhole || soldNum < 0);
  const isNegativeWasted = discardedQuantity !== '' && (!wastedIsWhole || wastedNum < 0);
  const isSoldExceeding = hasValidInputs && soldNum > prepNum;

  const autoLeftover =
    hasValidInputs && !isSoldExceeding
      ? Math.max(0, prepNum - soldNum)
      : 0;

  const isWastedExceeding =
    hasValidInputs && !isNegativeWasted && !isSoldExceeding && wastedNum > autoLeftover;

  const hasValidationError =
    isNegativePrep || isNegativeSold || isNegativeWasted || isSoldExceeding || isWastedExceeding;

  const retainedNum =
    hasValidInputs && !isSoldExceeding && !isWastedExceeding && !isNegativeWasted
      ? Math.max(0, autoLeftover - Math.max(0, wastedNum))
      : 0;

  const wastePct =
    hasValidInputs && prepNum > 0 && !isSoldExceeding && !isWastedExceeding
      ? ((Math.max(0, wastedNum) / prepNum) * 100).toFixed(2)
      : '0.00';

  const liveGuidance =
    hasValidInputs &&
    !isNegativePrep &&
    !isNegativeSold &&
    !isNegativeWasted &&
    !isSoldExceeding &&
    !isWastedExceeding
      ? getWasteRuleSuggestion(wastePct)
      : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Sub-mode Switcher: Manual Entry vs CSV Bulk Import */}
      <div className="stf-card" style={{ padding: '0.95rem 1.25rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}
        >
          <div className="stf-pill-group">
            <button
              type="button"
              className={`stf-pill ${entryMode === 'manual' ? 'is-active' : ''}`}
              onClick={() => setEntryMode('manual')}
            >
              <ClipboardList size={14} />
              <span>Daily Food Waste Entry</span>
            </button>
            <button
              type="button"
              className={`stf-pill ${entryMode === 'csv' ? 'is-active' : ''}`}
              onClick={() => setEntryMode('csv')}
            >
              <UploadCloud size={14} />
              <span>Bulk CSV Data Import</span>
            </button>
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--stf-text-muted)' }}>
            Leftover Quantity = Prepared Quantity − Sold Quantity
          </span>
        </div>
      </div>

      {entryMode === 'csv' ? (
        <div className="stf-card" style={{ maxWidth: '780px' }}>
          <div className="stf-card-header">
            <div>
              <h2 className="stf-card-title">
                <UploadCloud size={20} />
                <span>Bulk Historical Canteen Data Import</span>
              </h2>
              <p className="stf-card-sub">
                Upload CSV logs. Validates dates, prevents duplicates, and rejects rows where sold
                portions exceed prepared portions.
              </p>
            </div>
          </div>

          {importError && (
            <div className="stf-alert stf-alert--error">
              <AlertCircle size={17} />
              <span>{importError}</span>
            </div>
          )}

          <form onSubmit={handleCsvUpload}>
            <div
              style={{
                border: '2px dashed #e2d1be',
                borderRadius: '16px',
                padding: '2rem',
                textAlign: 'center',
                marginBottom: '1.25rem',
                background: 'var(--stf-surface-cream)'
              }}
            >
              <input
                type="file"
                accept=".csv,text/csv"
                id="csvFileInput"
                style={{ display: 'none' }}
                onChange={(e) => setCsvFile(e.target.files[0] || null)}
              />
              <label htmlFor="csvFileInput" style={{ cursor: 'pointer', display: 'inline-block' }}>
                <UploadCloud size={38} color="var(--stf-orange-dark)" style={{ margin: '0 auto 0.6rem' }} />
                <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                  {csvFile ? csvFile.name : 'Click to select CSV file'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--stf-text-muted)' }}>
                  Format: Date,FoodItem,QuantityPrepared,QuantitySold,LeftoverQuantity,DiscardedQuantity,...
                </div>
              </label>
            </div>

            <button
              type="submit"
              className="stf-btn stf-btn-primary"
              style={{ width: '100%' }}
              disabled={!csvFile || importing}
            >
              {importing ? 'Validating and Importing...' : 'Upload & Process CSV'}
            </button>
          </form>

          {importResult && (
            <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid #efe3d4' }}>
              <h3 style={{ fontSize: '1.05rem', marginBottom: '0.9rem' }}>Import Execution Summary</h3>
              <div className="stf-grid-3" style={{ marginBottom: '1rem' }}>
                <div className="stf-rec-metric" style={{ textAlign: 'center' }}>
                  <div className="stf-rec-metric-label">Total Rows</div>
                  <div className="stf-rec-metric-val">{importResult.summary?.totalRows || 0}</div>
                </div>
                <div className="stf-rec-metric" style={{ textAlign: 'center' }}>
                  <div className="stf-rec-metric-label" style={{ color: 'var(--stf-success)' }}>Inserted</div>
                  <div className="stf-rec-metric-val" style={{ color: 'var(--stf-success)' }}>
                    {importResult.summary?.successfulRows || 0}
                  </div>
                </div>
                <div className="stf-rec-metric" style={{ textAlign: 'center' }}>
                  <div className="stf-rec-metric-label" style={{ color: 'var(--stf-error)' }}>Rejected</div>
                  <div className="stf-rec-metric-val" style={{ color: 'var(--stf-error)' }}>
                    {importResult.summary?.failedRows || 0}
                  </div>
                </div>
              </div>

              {importResult.errors && importResult.errors.length > 0 && (
                <div className="stf-table-wrap" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                  <table className="stf-table">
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
                          <td style={{ color: 'var(--stf-error)' }}>{err.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="stf-split-waste">
          {/* Waste Recording Form */}
          <div className="stf-card">
            <div className="stf-card-header">
              <div>
                <h2 className="stf-card-title">
                  <ClipboardList size={20} />
                  <span>Record Daily Preparation &amp; Food Waste</span>
                </h2>
                <p className="stf-card-sub">
                  Enter prepared and sold quantities to calculate leftover portions automatically.
                </p>
              </div>
            </div>

            {formError && (
              <div className="stf-alert stf-alert--error">
                <AlertCircle size={17} />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div className="stf-alert stf-alert--success">
                <CheckCircle2 size={17} />
                <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleRecordSubmit}>
              <div className="stf-grid-3">
                <div className="stf-form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <label className="stf-label" htmlFor="waste-date">
                      Date *
                    </label>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--stf-orange-dark)' }}>
                      {formatServiceDateDDMMYYYY(recordDate)}
                    </span>
                  </div>
                  <input
                    id="waste-date"
                    type="date"
                    className="stf-input"
                    value={recordDate}
                    onChange={(e) => {
                      setRecordDate(e.target.value);
                      loadDailySummary(e.target.value);
                    }}
                    required
                  />
                </div>

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-period">
                    Serving Period *
                  </label>
                  <select
                    id="waste-period"
                    className="stf-select"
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

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-food-item">
                    Food Item *
                  </label>
                  {loadingItems ? (
                    <div style={{ fontSize: '0.84rem', color: 'var(--stf-text-muted)', padding: '0.5rem 0' }}>
                      Loading food items...
                    </div>
                  ) : availableFoodItems.length === 0 ? (
                    <div>
                      <select id="waste-food-item" className="stf-select" disabled value="">
                        <option value="">No available food items</option>
                      </select>
                      <button
                        type="button"
                        onClick={onGoToMenu}
                        style={{
                          marginTop: '0.35rem',
                          background: 'none',
                          border: 'none',
                          color: 'var(--stf-orange-dark)',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        Add food items in Food Item Management
                      </button>
                    </div>
                  ) : (
                    <select
                      id="waste-food-item"
                      className="stf-select"
                      value={selectedFoodItem}
                      onChange={(e) => setSelectedFoodItem(e.target.value)}
                      required
                    >
                      <option value="" disabled>
                        -- Select Food Item --
                      </option>
                      {availableFoodItems.map((item) => (
                        <option key={item._id} value={item._id}>
                          {item.name} (₹{item.price} • {item.servingPeriod || item.category})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="stf-grid-2">
                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-prepared">
                    Total Prepared Quantity *
                  </label>
                  <input
                    id="waste-prepared"
                    type="number"
                    min="1"
                    step="1"
                    className="stf-input"
                    placeholder="e.g. 100"
                    value={quantityPrepared}
                    onChange={(e) => setQuantityPrepared(e.target.value)}
                    required
                  />
                </div>

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-sold" style={{ color: 'var(--stf-success)' }}>
                    Total Sold Quantity *
                  </label>
                  <input
                    id="waste-sold"
                    type="number"
                    min="0"
                    className="stf-input"
                    placeholder="e.g. 85"
                    value={quantitySold}
                    onChange={(e) => setQuantitySold(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="stf-grid-2">
                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-leftover">
                    Leftover Quantity (Auto: Prepared − Sold)
                  </label>
                  <input
                    id="waste-leftover"
                    type="number"
                    className="stf-input"
                    value={hasValidInputs && !isSoldExceeding && !isNegativePrep && !isNegativeSold ? autoLeftover : ''}
                    placeholder="Auto-calculated"
                    readOnly
                  />
                </div>

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-discarded" style={{ color: 'var(--stf-error)' }}>
                    Wasted Quantity (≤ Leftover) *
                  </label>
                  <input
                    id="waste-discarded"
                    type="number"
                    min="0"
                    max={autoLeftover}
                    className="stf-input"
                    placeholder="e.g. 15"
                    value={discardedQuantity}
                    onChange={(e) => {
                      setWasteManuallyEdited(true);
                      setDiscardedQuantity(e.target.value);
                    }}
                    required
                  />
                </div>
              </div>

              <div className="stf-grid-2">
                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-reason">
                    Reason for Waste
                  </label>
                  <select
                    id="waste-reason"
                    className="stf-select"
                    value={disposalReason}
                    onChange={(e) => setDisposalReason(e.target.value)}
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

                <div className="stf-form-group">
                  <label className="stf-label" htmlFor="waste-status">
                    Record Status
                  </label>
                  <select
                    id="waste-status"
                    className="stf-select"
                    value={recordStatus}
                    onChange={(e) => setRecordStatus(e.target.value)}
                  >
                    <option value="draft">Draft (In Progress)</option>
                    <option value="finalized">Finalized (Session Closed)</option>
                  </select>
                </div>
              </div>

              {/* Live Calculation Box */}
              {(hasValidInputs || hasValidationError) && (
                <div
                  style={{
                    background: 'var(--stf-surface-cream)',
                    border: '1px solid #efe3d4',
                    borderRadius: '14px',
                    padding: '0.9rem 1rem',
                    marginBottom: '1rem'
                  }}
                >
                  {hasValidInputs && (
                    <div className="stf-grid-3" style={{ marginBottom: '0.6rem' }}>
                      <div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>Leftover</div>
                        <div style={{ fontWeight: 800 }}>{autoLeftover}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>Retained / Reused</div>
                        <div style={{ fontWeight: 800, color: 'var(--stf-success)' }}>{retainedNum}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--stf-text-muted)' }}>Food Waste %</div>
                        <div
                          style={{
                            fontWeight: 800,
                            color: parseFloat(wastePct) >= 20 ? 'var(--stf-error)' : 'var(--stf-text-strong)'
                          }}
                        >
                          {Math.max(0, wastedNum || 0)} ({wastePct}%)
                        </div>
                      </div>
                    </div>
                  )}

                  {isNegativePrep ? (
                    <div className="stf-alert stf-alert--error" style={{ marginBottom: 0 }}>
                      <AlertCircle size={16} />
                      <span>Prepared quantity must be a positive whole number (at least 1).</span>
                    </div>
                  ) : isNegativeSold ? (
                    <div className="stf-alert stf-alert--error" style={{ marginBottom: 0 }}>
                      <AlertCircle size={16} />
                      <span>Sold quantity must be a non-negative whole number.</span>
                    </div>
                  ) : isNegativeWasted ? (
                    <div className="stf-alert stf-alert--error" style={{ marginBottom: 0 }}>
                      <AlertCircle size={16} />
                      <span>Wasted quantity must be a non-negative whole number.</span>
                    </div>
                  ) : isSoldExceeding ? (
                    <div className="stf-alert stf-alert--error" style={{ marginBottom: 0 }}>
                      <AlertCircle size={16} />
                      <span>
                        Sold quantity ({soldNum}) cannot exceed prepared quantity ({prepNum}).
                      </span>
                    </div>
                  ) : isWastedExceeding ? (
                    <div className="stf-alert stf-alert--error" style={{ marginBottom: 0 }}>
                      <AlertCircle size={16} />
                      <span>
                        Wasted quantity ({wastedNum}) cannot exceed leftover quantity ({autoLeftover}).
                      </span>
                    </div>
                  ) : (
                    liveGuidance && (
                      <div
                        className={`stf-alert ${
                          parseFloat(wastePct) >= 20 ? 'stf-alert--warning' : 'stf-alert--success'
                        }`}
                        style={{ marginBottom: 0 }}
                      >
                        <Lightbulb size={16} />
                        <span>
                          <strong>Guidance:</strong> {liveGuidance}
                        </span>
                      </div>
                    )
                  )}
                </div>
              )}

              <div className="stf-form-group">
                <label className="stf-label" htmlFor="waste-notes">
                  Notes / Remarks (Optional)
                </label>
                <input
                  id="waste-notes"
                  type="text"
                  className="stf-input"
                  placeholder="e.g. Rainy morning, campus event rush"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="stf-btn stf-btn-primary"
                style={{ width: '100%' }}
                disabled={submittingRecord || hasValidationError}
              >
                {submittingRecord
                  ? 'Saving Waste Record...'
                  : `Save Food Waste Record (${recordStatus === 'finalized' ? 'Finalized' : 'Draft'})`}
              </button>
            </form>
          </div>

          {/* Right Column: Daily Totals + Logged Records */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {summaryData?.summary && (
              <div className="stf-card">
                <h3 className="stf-card-title" style={{ fontSize: '1.06rem', marginBottom: '0.85rem' }}>
                  <Calendar size={18} />
                  <span>Canteen Totals for {recordDate}</span>
                </h3>
                <div className="stf-grid-2" style={{ gap: '0.65rem', marginBottom: '0.85rem' }}>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label">Total Prepared</div>
                    <div className="stf-rec-metric-val">{summaryData.summary.totalPrepared || 0}</div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label" style={{ color: 'var(--stf-success)' }}>Total Sold</div>
                    <div className="stf-rec-metric-val" style={{ color: 'var(--stf-success)' }}>
                      {summaryData.summary.totalSold || 0}
                    </div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label" style={{ color: 'var(--stf-warning)' }}>Total Leftover</div>
                    <div className="stf-rec-metric-val" style={{ color: 'var(--stf-warning)' }}>
                      {summaryData.summary.totalLeftovers ?? Math.max(0, (summaryData.summary.totalPrepared || 0) - (summaryData.summary.totalSold || 0))}
                    </div>
                  </div>
                  <div className="stf-rec-metric">
                    <div className="stf-rec-metric-label" style={{ color: 'var(--stf-error)' }}>Total Wasted</div>
                    <div className="stf-rec-metric-val" style={{ color: 'var(--stf-error)' }}>
                      {summaryData.summary.totalDiscarded || 0}
                    </div>
                  </div>
                </div>
                {summaryData.summary.suggestion && (
                  <div className="stf-alert stf-alert--warning" style={{ marginBottom: 0 }}>
                    <Lightbulb size={15} />
                    <span>{summaryData.summary.suggestion}</span>
                  </div>
                )}
              </div>
            )}

            {/* Food-Item-Wise Summary */}
            <div className="stf-card">
              <div className="stf-card-header" style={{ marginBottom: '0.75rem' }}>
                <h3 className="stf-card-title" style={{ fontSize: '1.05rem' }}>
                  <Utensils size={17} />
                  <span>Food-Item Summary ({recordDate})</span>
                </h3>
                <span className="stf-badge stf-badge--orange">{foodItemWiseSummary.length} items</span>
              </div>

              {foodItemWiseSummary.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.25rem', color: 'var(--stf-text-muted)', fontSize: '0.86rem' }}>
                  No waste entries logged for {recordDate} yet.
                </div>
              ) : (
                <div className="stf-table-wrap">
                  <table className="stf-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th style={{ textAlign: 'right' }}>Prep</th>
                        <th style={{ textAlign: 'right' }}>Sold</th>
                        <th style={{ textAlign: 'right' }}>Leftover</th>
                        <th style={{ textAlign: 'right' }}>Wasted</th>
                      </tr>
                    </thead>
                    <tbody>
                      {foodItemWiseSummary.map((item) => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 700 }}>{item.name}</td>
                          <td style={{ textAlign: 'right' }}>{item.prepared}</td>
                          <td style={{ textAlign: 'right', color: 'var(--stf-success)', fontWeight: 700 }}>
                            {item.sold}
                          </td>
                          <td style={{ textAlign: 'right', color: 'var(--stf-warning)', fontWeight: 700 }}>
                            {item.leftover}
                          </td>
                          <td style={{ textAlign: 'right', color: 'var(--stf-error)', fontWeight: 700 }}>
                            {item.discarded}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Logged Entries for Selected Date */}
            {summaryData?.records && summaryData.records.length > 0 && (
              <div className="stf-card">
                <div className="stf-card-header" style={{ marginBottom: '0.75rem' }}>
                  <h3 className="stf-card-title" style={{ fontSize: '1.05rem' }}>
                    <ClipboardList size={17} />
                    <span>Saved Records ({recordDate})</span>
                  </h3>
                  <span className="stf-badge stf-badge--neutral">{summaryData.records.length} entries</span>
                </div>
                <div className="stf-table-wrap">
                  <table className="stf-table">
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Item</th>
                        <th style={{ textAlign: 'right' }}>Prep</th>
                        <th style={{ textAlign: 'right' }}>Sold</th>
                        <th style={{ textAlign: 'right' }}>Wasted</th>
                        <th style={{ textAlign: 'center' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryData.records.map((r) => {
                        const prep = r.quantityPrepared || 0;
                        const sold =
                          r.quantitySold !== undefined
                            ? r.quantitySold
                            : Math.max(0, prep - (r.leftoverQuantity || 0));
                        const wasted = r.discardedQuantity || 0;
                        return (
                          <tr key={r._id}>
                            <td>
                              <span className="stf-badge stf-badge--orange">{r.servingPeriod || 'Lunch'}</span>
                            </td>
                            <td style={{ fontWeight: 700 }}>{r.foodItem?.name || 'Unknown'}</td>
                            <td style={{ textAlign: 'right' }}>{prep}</td>
                            <td style={{ textAlign: 'right', color: 'var(--stf-success)', fontWeight: 700 }}>
                              {sold}
                            </td>
                            <td style={{ textAlign: 'right', color: 'var(--stf-error)', fontWeight: 700 }}>
                              {wasted}
                            </td>
                            <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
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
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WasteEntrySection;
