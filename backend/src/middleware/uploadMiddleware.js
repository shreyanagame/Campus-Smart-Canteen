const multer = require('multer');
const path = require('path');

// Configure memory storage for in-memory CSV parsing
const storage = multer.memoryStorage();

// File filter to ensure only CSV files are accepted
const csvFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;

  const isCsvExt = ext === '.csv';
  const isCsvMime = 
    mime === 'text/csv' ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'text/plain' ||
    mime === 'application/csv';

  if (isCsvExt || isCsvMime) {
    return cb(null, true);
  }

  cb(new Error('Invalid file type. Please upload a valid CSV (.csv) file.'), false);
};

// Multer upload instance with 5MB file-size limit
const uploadCSV = multer({
  storage,
  fileFilter: csvFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Wrapper middleware to provide clean error responses on multer rejections
const handleCsvUpload = (req, res, next) => {
  uploadCSV.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'File size exceeds maximum allowed limit (5MB)'
        });
      }
      return res.status(400).json({
        success: false,
        message: `Upload error: ${err.message}`
      });
    } else if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    next();
  });
};

module.exports = {
  uploadCSV,
  handleCsvUpload
};
