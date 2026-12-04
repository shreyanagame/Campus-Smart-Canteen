import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  UtensilsCrossed,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  ClipboardList,
  Users,
  GraduationCap,
  Briefcase,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Coffee,
  ChefHat,
  Leaf,
  Sparkles
} from 'lucide-react';

const Login = () => {
  const [portal, setPortal] = useState('user'); // 'user' | 'staff' | 'admin'
  const [selectedRole, setSelectedRole] = useState('student'); // 'student' | 'faculty' | 'staff' | 'admin'

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSelectPortal = (nextPortal) => {
    setPortal(nextPortal);
    setError('');
    if (nextPortal === 'admin') {
      setSelectedRole('admin');
    } else if (nextPortal === 'staff') {
      setSelectedRole('staff');
    } else {
      // Preserve student/faculty choice if already in user sub-roles, otherwise default to student
      setSelectedRole((prev) => (prev === 'faculty' ? 'faculty' : 'student'));
    }
  };

  const handleSelectUserRole = (userRole) => {
    setPortal('user');
    setSelectedRole(userRole);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please provide both email and password.');
      return;
    }

    try {
      setLoading(true);
      const res = await login(email.trim(), password, selectedRole);
      if (res.success && res.user) {
        if (res.user.role === 'admin') {
          navigate('/admin');
        } else if (res.user.role === 'staff') {
          navigate('/staff');
        } else {
          // student or faculty
          navigate('/student');
        }
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const getRoleDisplayName = (role) => {
    switch (role) {
      case 'admin':
        return 'Admin';
      case 'staff':
        return 'Canteen Staff';
      case 'faculty':
        return 'Faculty';
      default:
        return 'Student';
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="login-page">
      {/* Subtle food-related decorative backdrop */}
      <div className="login-decor-layer" aria-hidden="true">
        <div className="login-decor-item login-decor-item--tl">
          <Coffee size={88} strokeWidth={1.3} />
        </div>
        <div className="login-decor-item login-decor-item--tr">
          <ChefHat size={92} strokeWidth={1.3} />
        </div>
        <div className="login-decor-item login-decor-item--bl">
          <Leaf size={84} strokeWidth={1.3} />
        </div>
        <div className="login-decor-item login-decor-item--br">
          <UtensilsCrossed size={90} strokeWidth={1.3} />
        </div>
      </div>

      <main className="login-main">
        {/* Brand Header */}
        <header className="login-brand-header">
          <div className="login-logo-badge" aria-hidden="true">
            <UtensilsCrossed size={28} strokeWidth={2.2} />
          </div>
          <h1 className="login-brand-title">
            Campus <span className="login-brand-highlight">Smart Canteen</span>
          </h1>
          <div className="login-tagline-pill">
            <span className="login-tagline-dot" aria-hidden="true" />
            <span>Smart Ordering, Less Food Waste.</span>
          </div>
        </header>

        {/* Centered White Login Card */}
        <section className="login-card" aria-label="Sign in">
          <div className="login-card-header">
            <h2 className="login-card-title">Welcome Back!</h2>
            <p className="login-card-subtitle">
              Your campus dining experience starts here.
            </p>
          </div>

          {error && (
            <div className="login-alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{error}</span>
            </div>
          )}

          {/* Role Selection */}
          <div>
            <span className="login-section-label">Select Your Role</span>
            <div className="login-role-grid" role="group" aria-label="Portal selection">
              <button
                id="role-option-user"
                type="button"
                className={`login-role-btn ${portal === 'user' ? 'is-active' : ''}`}
                aria-pressed={portal === 'user'}
                onClick={() => handleSelectPortal('user')}
              >
                <span className="login-role-icon" aria-hidden="true">
                  <Users size={18} />
                </span>
                <span className="login-role-name">User</span>
                <span className="login-role-desc">Student &amp; Faculty</span>
              </button>

              <button
                id="role-option-staff"
                type="button"
                className={`login-role-btn ${portal === 'staff' ? 'is-active' : ''}`}
                aria-pressed={portal === 'staff'}
                onClick={() => handleSelectPortal('staff')}
              >
                <span className="login-role-icon" aria-hidden="true">
                  <ClipboardList size={18} />
                </span>
                <span className="login-role-name">Staff</span>
                <span className="login-role-desc">Kitchen &amp; Menu</span>
              </button>

              <button
                id="role-option-admin"
                type="button"
                className={`login-role-btn ${portal === 'admin' ? 'is-active' : ''}`}
                aria-pressed={portal === 'admin'}
                onClick={() => handleSelectPortal('admin')}
              >
                <span className="login-role-icon" aria-hidden="true">
                  <ShieldCheck size={18} />
                </span>
                <span className="login-role-name">Admin</span>
                <span className="login-role-desc">Analytics &amp; Control</span>
              </button>
            </div>

            {/* Student / Faculty Sub-selection under User */}
            {portal === 'user' && (
              <div className="login-subrole-wrap">
                <div className="login-subrole-grid" role="group" aria-label="User account type">
                  <button
                    id="role-option-student"
                    type="button"
                    className={`login-subrole-btn ${selectedRole === 'student' ? 'is-active' : ''}`}
                    aria-pressed={selectedRole === 'student'}
                    onClick={() => handleSelectUserRole('student')}
                  >
                    <GraduationCap size={16} aria-hidden="true" />
                    <span>Student</span>
                  </button>

                  <button
                    id="role-option-faculty"
                    type="button"
                    className={`login-subrole-btn ${selectedRole === 'faculty' ? 'is-active' : ''}`}
                    aria-pressed={selectedRole === 'faculty'}
                    onClick={() => handleSelectUserRole('faculty')}
                  >
                    <Briefcase size={16} aria-hidden="true" />
                    <span>Faculty</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Credentials Form */}
          <form onSubmit={handleSubmit} noValidate>
            <div className="login-form-group">
              <label className="login-label" htmlFor="login-email">
                Email Address
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <Mail size={17} />
                </span>
                <input
                  id="login-email"
                  type="email"
                  className="login-input"
                  placeholder="Enter your campus email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="off"
                  required
                />
              </div>
            </div>

            <div className="login-form-group">
              <label className="login-label" htmlFor="login-password">
                Password
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <Lock size={17} />
                </span>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-input login-input--password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              id="login-submit-btn"
              type="submit"
              className="login-submit-btn"
              disabled={loading}
            >
              <span>
                {loading ? 'Signing In...' : `Sign In as ${getRoleDisplayName(selectedRole)}`}
              </span>
              {!loading && <ArrowRight size={18} aria-hidden="true" />}
            </button>
          </form>

          <div className="login-register-row">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="login-register-link">
              Register here
            </Link>
          </div>
        </section>

        {/* Subtle system highlights (no invented metrics) */}
        <div className="login-highlights" aria-label="System highlights">
          <span className="login-highlight-chip">
            <UtensilsCrossed size={13} aria-hidden="true" />
            <span>Meal Pre-Ordering</span>
          </span>
          <span className="login-highlight-chip">
            <Leaf size={13} aria-hidden="true" />
            <span>Waste Reduction</span>
          </span>
          <span className="login-highlight-chip">
            <Sparkles size={13} aria-hidden="true" />
            <span>Smart Demand Forecast</span>
          </span>
        </div>
      </main>

      <footer className="login-footer">
        &copy; {currentYear} Campus Smart Canteen &amp; Food Waste Optimization System. All rights reserved.
      </footer>
    </div>
  );
};

export default Login;
