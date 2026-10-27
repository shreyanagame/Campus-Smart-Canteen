const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from backend/.env
dotenv.config({ path: path.join(__dirname, '../../.env') });

const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Demo accounts configuration.
 * All accounts are created with active status and hashed passwords via User model's pre('save') hook.
 */
const DEMO_ACCOUNTS = [
  {
    name: 'System Admin',
    email: 'admin@campus.edu',
    password: 'AdminPassword123',
    role: 'admin',
    department: 'Administration',
    phone: '9876543210',
    accountStatus: 'active'
  },
  {
    name: 'Canteen Staff',
    email: 'chef@campus.edu',
    password: 'ChefPassword123',
    role: 'staff',
    department: 'Canteen Kitchen',
    phone: '9876543211',
    accountStatus: 'active'
  },
  {
    name: 'Alice Smith',
    email: 'alice@campus.edu',
    password: 'StudentPass123',
    role: 'student',
    department: 'Computer Science',
    phone: '9876543212',
    accountStatus: 'active'
  },
  {
    name: 'Prof. Rajesh Sharma',
    email: 'prof.sharma@campus.edu',
    password: 'FacultyPass123',
    role: 'faculty',
    department: 'Information Technology',
    phone: '9876543213',
    accountStatus: 'active'
  }
];

// Existing non-demo student account to preserve in development environment
const PRESERVED_ACCOUNTS = [
  {
    name: 'Apurva',
    email: 'apurva@gmail.com',
    password: 'StudentPass123',
    role: 'student',
    department: 'Computer Science',
    phone: '9876543200',
    accountStatus: 'active'
  }
];

async function seedDemoAccounts() {
  console.log('='.repeat(60));
  console.log(' Campus Smart Canteen - Development Demo User Seeder');
  console.log('='.repeat(60));

  // Security check: strictly forbidden in production
  const currentEnv = process.env.NODE_ENV || 'development';
  if (currentEnv === 'production') {
    console.error('\n[SECURITY ERROR] Seeding demo accounts is strictly forbidden in production mode (NODE_ENV=production).');
    process.exit(1);
  }

  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/campus_canteen';
  console.log(`[Environment] Mode: ${currentEnv}`);
  console.log(`[Database] Connecting to: ${mongoURI}`);

  try {
    await mongoose.connect(mongoURI, { serverSelectionTimeoutMS: 5000 });
    console.log('[Database] Connected successfully.');

    // Count existing users before seeding
    const initialUserCount = await User.countDocuments();
    console.log(`[Info] Existing user records in database: ${initialUserCount}`);

    // Seed/Update Demo Accounts idempotently
    const results = [];

    for (const account of DEMO_ACCOUNTS) {
      let user = await User.findOne({ email: account.email.toLowerCase() }).select('+passwordHash');
      let action = 'CREATED';

      if (user) {
        // Idempotent update: update attributes and reset password hash cleanly
        action = 'UPDATED';
        user.name = account.name;
        user.role = account.role;
        user.department = account.department;
        user.phone = account.phone;
        user.accountStatus = account.accountStatus;
        // Setting passwordHash triggers the Mongoose pre('save') hook to rehash with salt
        user.passwordHash = account.password;
        await user.save();
      } else {
        // Create new user: pre('save') hook handles bcrypt hashing
        user = new User({
          name: account.name,
          email: account.email.toLowerCase(),
          passwordHash: account.password,
          role: account.role,
          department: account.department,
          phone: account.phone,
          accountStatus: account.accountStatus
        });
        await user.save();
      }

      // Re-fetch to test password match method
      const verifiedUser = await User.findOne({ email: account.email.toLowerCase() }).select('+passwordHash');
      const passwordValid = await verifiedUser.matchPassword(account.password);

      results.push({
        action,
        role: verifiedUser.role,
        name: verifiedUser.name,
        email: verifiedUser.email,
        status: verifiedUser.accountStatus,
        verified: passwordValid ? 'PASS' : 'FAIL'
      });
    }

    // Preserve/restore existing development account if missing
    for (const account of PRESERVED_ACCOUNTS) {
      const existing = await User.findOne({ email: account.email.toLowerCase() });
      if (!existing) {
        const user = new User({
          name: account.name,
          email: account.email.toLowerCase(),
          passwordHash: account.password,
          role: account.role,
          department: account.department,
          phone: account.phone,
          accountStatus: account.accountStatus
        });
        await user.save();
        console.log(`[Preserve] Restored developer user record: ${account.email}`);
      }
    }

    console.log('\n--- Seeding Summary ---');
    console.table(results);

    const totalUsers = await User.countDocuments();
    console.log(`[Success] Seeding complete. Total users in database: ${totalUsers}`);
    console.log('='.repeat(60));
  } catch (err) {
    console.error('\n[Error] Seeding failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('[Database] Disconnected.');
  }
}

// Execute if run directly
if (require.main === module) {
  seedDemoAccounts()
    .then(() => process.exit(process.exitCode || 0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = seedDemoAccounts;
