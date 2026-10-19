const csv = require('csv-parser');
const { Readable } = require('stream');
const mongoose = require('mongoose');
const FoodItem = require('../models/FoodItem');
const DailyRecord = require('../models/DailyRecord');

// Helper to normalize header keys (e.g., 'Food Item Name' -> 'fooditem')
const normalizeKey = (key) => {
  return key
    .replace(/^\uFEFF/, '') // Strip UTF-8 BOM
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
};

// Normalize date to UTC start of day
const normalizeDate = (dateStr) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

/**
 * Parses and processes a CSV buffer of historical canteen records.
 *
 * @param {Buffer} buffer - In-memory file buffer from multer
 * @param {ObjectId} userId - ID of the staff/admin user performing the import
 * @returns {Promise<Object>} Summary of import operation including row-level errors
 */
const processCanteenCSV = async (buffer, userId) => {
  return new Promise((resolve, reject) => {
    const rows = [];
    const maxRows = 1000;
    let rowCount = 0;
    let limitExceeded = false;

    const stream = Readable.from(buffer);

    stream
      .pipe(
        csv({
          mapHeaders: ({ header }) => normalizeKey(header)
        })
      )
      .on('data', (data) => {
        rowCount++;
        if (rowCount > maxRows) {
          limitExceeded = true;
          return;
        }
        rows.push({ rowIndex: rowCount + 1, data }); // Row 1 is header
      })
      .on('error', (err) => {
        reject(new Error(`CSV parsing failed: ${err.message}`));
      })
      .on('end', async () => {
        if (limitExceeded) {
          return reject(
            new Error(`CSV file exceeds maximum limit of ${maxRows} rows. Please split the file into smaller batches.`)
          );
        }

        if (rows.length === 0) {
          return resolve({
            totalRows: 0,
            successfulRows: 0,
            failedRows: 0,
            errors: [{ row: 1, reason: 'The uploaded CSV file is empty or contains only headers.' }],
            insertedCount: 0
          });
        }

        try {
          // Pre-fetch all food items to minimize database calls during batch processing
          const allFoodItems = await FoodItem.find({});
          const itemMapByName = new Map();
          const itemMapById = new Map();

          allFoodItems.forEach((item) => {
            itemMapByName.set(item.name.toLowerCase().trim(), item);
            itemMapById.set(item._id.toString(), item);
          });

          const errors = [];
          const validRecordsToInsert = [];
          const seenInBatch = new Set();

          for (const { rowIndex, data } of rows) {
            // Locate field values using normalized keys
            const dateVal = data.date || data.recorddate;
            const foodItemVal =
              data.fooditem ||
              data.fooditemname ||
              data.item ||
              data.itemname ||
              data.fooditemid;
            const prepVal =
              data.quantityprepared ||
              data.prepared ||
              data.qtyprepared ||
              data.preparedqty;
            const soldVal =
              data.quantitysold ||
              data.sold ||
              data.qtysold ||
              data.soldqty;
            const leftoverVal =
              data.leftoverquantity ||
              data.leftover ||
              data.leftovers ||
              data.qtyleftover;
            const discardedVal =
              data.discardedquantity ||
              data.discarded ||
              data.actualwastedquantity ||
              data.wasted ||
              data.actualwasted;
            const preordersVal =
              data.confirmedpreorders ||
              data.preorders ||
              data.preorder;
            const notesVal = data.notes || data.note || data.remarks || '';
            const holidayVal =
              data.isholidayorevent ||
              data.holiday ||
              data.event ||
              'false';

            // 1. Check required fields
            if (!dateVal || !foodItemVal || prepVal === undefined || soldVal === undefined) {
              errors.push({
                row: rowIndex,
                date: dateVal || 'Missing',
                foodItem: foodItemVal || 'Missing',
                reason: 'Missing required field(s). Required columns: Date, FoodItem, QuantityPrepared, QuantitySold.'
              });
              continue;
            }

            // 2. Validate and normalize date
            const parsedDate = normalizeDate(dateVal);
            if (!parsedDate) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: foodItemVal,
                reason: `Invalid date format: "${dateVal}". Please use YYYY-MM-DD or standard ISO date format.`
              });
              continue;
            }

            // 3. Resolve Food Item (by ID or case-insensitive Name)
            let resolvedFoodItem = null;
            const trimmedItemVal = foodItemVal.trim();

            if (mongoose.Types.ObjectId.isValid(trimmedItemVal) && itemMapById.has(trimmedItemVal)) {
              resolvedFoodItem = itemMapById.get(trimmedItemVal);
            } else if (itemMapByName.has(trimmedItemVal.toLowerCase())) {
              resolvedFoodItem = itemMapByName.get(trimmedItemVal.toLowerCase());
            }

            if (!resolvedFoodItem) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: foodItemVal,
                reason: `Food item "${foodItemVal}" does not exist in the food catalog. Please add this item to the menu first.`
              });
              continue;
            }

            // 4. Validate Quantities
            const prep = parseInt(prepVal, 10);
            const sold = parseInt(soldVal, 10);
            const discarded = discardedVal !== undefined && discardedVal !== '' ? parseInt(discardedVal, 10) : 0;
            const preorders = preordersVal !== undefined && preordersVal !== '' ? parseInt(preordersVal, 10) : 0;

            if (isNaN(prep) || prep < 0) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Quantity prepared must be a non-negative integer (received: "${prepVal}").`
              });
              continue;
            }

            if (isNaN(sold) || sold < 0) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Quantity sold must be a non-negative integer (received: "${soldVal}").`
              });
              continue;
            }

            if (sold > prep) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Quantity sold (${sold}) cannot exceed quantity prepared (${prep}).`
              });
              continue;
            }

            const calculatedLeftovers = prep - sold;

            // If leftoverQuantity was explicitly provided in the CSV, verify consistency
            if (leftoverVal !== undefined && leftoverVal !== '') {
              const providedLeftovers = parseInt(leftoverVal, 10);
              if (isNaN(providedLeftovers) || providedLeftovers < 0) {
                errors.push({
                  row: rowIndex,
                  date: dateVal,
                  foodItem: resolvedFoodItem.name,
                  reason: `Leftover quantity must be a non-negative integer (received: "${leftoverVal}").`
                });
                continue;
              }
              if (providedLeftovers !== calculatedLeftovers) {
                errors.push({
                  row: rowIndex,
                  date: dateVal,
                  foodItem: resolvedFoodItem.name,
                  reason: `Inconsistent leftover quantity: provided (${providedLeftovers}) does not equal prepared (${prep}) minus sold (${sold}) = ${calculatedLeftovers}.`
                });
                continue;
              }
            }

            if (isNaN(discarded) || discarded < 0) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Discarded/wasted quantity must be a non-negative integer (received: "${discardedVal}").`
              });
              continue;
            }

            if (discarded > calculatedLeftovers) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Discarded/wasted quantity (${discarded}) cannot exceed leftover quantity (${calculatedLeftovers}).`
              });
              continue;
            }

            if (isNaN(preorders) || preorders < 0) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Confirmed preorders must be a non-negative integer (received: "${preordersVal}").`
              });
              continue;
            }

            // 5. Duplicate Check
            const batchKey = `${parsedDate.toISOString().split('T')[0]}_${resolvedFoodItem._id.toString()}`;
            if (seenInBatch.has(batchKey)) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `Duplicate row in CSV: multiple records found for "${resolvedFoodItem.name}" on ${dateVal}.`
              });
              continue;
            }
            seenInBatch.add(batchKey);

            // Check if record already exists in database
            const dbExisting = await DailyRecord.findOne({
              date: parsedDate,
              foodItem: resolvedFoodItem._id
            });

            if (dbExisting) {
              errors.push({
                row: rowIndex,
                date: dateVal,
                foodItem: resolvedFoodItem.name,
                reason: `A daily record already exists in the database for "${resolvedFoodItem.name}" on ${dateVal}.`
              });
              continue;
            }

            // Valid row ready for insertion
            validRecordsToInsert.push({
              date: parsedDate,
              foodItem: resolvedFoodItem._id,
              quantityPrepared: prep,
              quantitySold: sold,
              leftoverQuantity: calculatedLeftovers,
              discardedQuantity: discarded,
              confirmedPreorders: preorders,
              isStockout: prep > 0 && sold >= prep,
              isHolidayOrEvent: holidayVal.toLowerCase() === 'true' || holidayVal === '1',
              notes: notesVal.trim(),
              createdBy: userId
            });
          }

          // 6. Safe insertion of valid records
          let insertedRecords = [];
          if (validRecordsToInsert.length > 0) {
            insertedRecords = await DailyRecord.insertMany(validRecordsToInsert, { ordered: false });
          }

          resolve({
            totalRows: rows.length,
            successfulRows: insertedRecords.length,
            failedRows: errors.length,
            errors,
            insertedCount: insertedRecords.length
          });
        } catch (dbErr) {
          reject(new Error(`Database error during CSV import: ${dbErr.message}`));
        }
      });
  });
};

module.exports = {
  processCanteenCSV,
  normalizeKey,
  normalizeDate
};
