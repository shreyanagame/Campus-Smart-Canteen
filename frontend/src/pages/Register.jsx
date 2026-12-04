import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import canteenHeroImg from '../assets/canteen-hero.jpg';
import {
  UtensilsCrossed,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Building2,
  Phone,
  GraduationCap,
  Briefcase,
  ClipboardList,
  KeyRound,
  Leaf,
  Sparkles,
  Loader2
} from 'lucide-react';

const Register = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student',
    department: '',
    phone: '',
    staffAccessCode: ''
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showStaffCode, setShowStaffCode] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectTimerRef = useRef(null);
  const { register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
    if (error) setError('');
  };

  const handleRoleSelect = (role) => {
    setFormData((prev) => ({
      ...prev,
      role,
      staffAccessCode: role === 'staff' ? prev.staffAccessCode : ''
    }));
    setError('');
  };

  const passwordsMismatch =
    confirmPassword.length > 0 && formData.password !== confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();

    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters long.');
      return;
    }

    if (!trimmedEmail) {
      setError('Please provide a valid campus email address.');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (formData.password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      return;
    }

    if (formData.role === 'staff' && !formData.staffAccessCode.trim()) {
      setError('Canteen Staff registration requires a valid authorization passcode.');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        ...formData,
        name: trimmedName,
        email: trimmedEmail,
        department: formData.department.trim(),
        phone: formData.phone.trim(),
        staffAccessCode: formData.staffAccessCode.trim()
      };

      const res = await register(payload);
      if (res.success && res.user) {
        setSuccessMsg('Account created successfully! Redirecting to your portal...');
        const targetPath =
          res.user.role === 'admin'
            ? '/admin'
            : res.user.role === 'staff'
            ? '/staff'
            : '/student';

        redirectTimerRef.current = setTimeout(() => {
          navigate(targetPath);
        }, 450);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="register-page">
      {/* LEFT SIDE: Food Photography & Project Branding */}
      <aside className="register-hero" aria-label="Campus Smart Canteen overview">
        <img
          src={canteenHeroImg}
          alt="Freshly prepared campus canteen meals including dosa, grilled sandwiches, and grain bowl"
          className="register-hero-img"
        />
        <div className="register-hero-overlay" aria-hidden="true" />

        <div className="register-hero-top">
          <div className="register-hero-brand">
            <div className="register-hero-logo" aria-hidden="true">
              <UtensilsCrossed size={24} strokeWidth={2.2} />
            </div>
            <div>
              <div className="register-hero-brand-name">Campus Smart Canteen</div>
              <div className="register-hero-brand-sub">Food Waste Optimization System</div>
            </div>
          </div>
        </div>

        <div className="register-hero-bottom">
          <div className="register-hero-pill">
            <Leaf size={14} aria-hidden="true" />
            <span>Smart Campus Dining</span>
          </div>

          <h1 className="register-hero-title">
            Fresh Food. <span className="register-hero-accent">Smart Ordering.</span> Less Waste.
          </h1>

          <p className="register-hero-desc">
            Making campus dining smarter and reducing food waste.
          </p>

          <div className="register-hero-features">
            <span className="register-hero-chip">
              <UtensilsCrossed size={14} aria-hidden="true" />
              <span>Meal Pre-Ordering</span>
            </span>
            <span className="register-hero-chip">
              <Leaf size={14} aria-hidden="true" />
              <span>Waste Reduction</span>
            </span>
            <span className="register-hero-chip">
              <Sparkles size={14} aria-hidden="true" />
              <span>Demand Insights</span>
            </span>
          </div>
        </div>
      </aside>

      {/* RIGHT SIDE: Clean White Registration Form */}
      <main className="register-form-pane">
        <section className="register-card" aria-label="Create your account">
          <div className="register-card-header">
            <h2 className="register-card-title">Create Your Account</h2>
            <p className="register-card-subtitle">
              Join your campus dining community.
            </p>
          </div>

          {error && (
            <div className="login-alert-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="register-alert-success" role="status">
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Account Type / Role Selection */}
            <div className="login-form-group">
              <span className="login-section-label">Account Type</span>
              <div className="register-role-grid" role="group" aria-label="Select account type">
                <button
                  id="register-role-student"
                  type="button"
                  className={`register-role-pill ${formData.role === 'student' ? 'is-active' : ''}`}
                  aria-pressed={formData.role === 'student'}
                  onClick={() => handleRoleSelect('student')}
                >
                  <GraduationCap size={16} aria-hidden="true" />
                  <span>Student</span>
                </button>

                <button
                  id="register-role-faculty"
                  type="button"
                  className={`register-role-pill ${formData.role === 'faculty' ? 'is-active' : ''}`}
                  aria-pressed={formData.role === 'faculty'}
                  onClick={() => handleRoleSelect('faculty')}
                >
                  <Briefcase size={16} aria-hidden="true" />
                  <span>Faculty</span>
                </button>

                <button
                  id="register-role-staff"
                  type="button"
                  className={`register-role-pill ${formData.role === 'staff' ? 'is-active' : ''}`}
                  aria-pressed={formData.role === 'staff'}
                  onClick={() => handleRoleSelect('staff')}
                >
                  <ClipboardList size={16} aria-hidden="true" />
                  <span>Canteen Staff</span>
                </button>
              </div>
            </div>

            {/* Full Name */}
            <div className="login-form-group">
              <label className="login-label" htmlFor="register-name">
                Full Name
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <User size={17} />
                </span>
                <input
                  id="register-name"
                  type="text"
                  name="name"
                  className="login-input"
                  placeholder="Enter your full name"
                  value={formData.name}
                  onChange={handleChange}
                  autoComplete="name"
                  required
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="login-form-group">
              <label className="login-label" htmlFor="register-email">
                Email Address
              </label>
              <div className="login-input-wrap">
                <span className="login-input-icon" aria-hidden="true">
                  <Mail size={17} />
                </span>
                <input
                  id="register-email"
                  type="email"
                  name="email"
                  className="login-input"
                  placeholder="Enter your campus email"
                  value={formData.email}
                  onChange={handleChange}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            {/* Password & Confirm Password */}
            <div className="register-grid-2">
              <div className="login-form-group">
                <label className="login-label" htmlFor="register-password">
                  Password
                </label>
                <div className="login-input-wrap">
                  <span className="login-input-icon" aria-hidden="true">
                    <Lock size={17} />
                  </span>
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    className="login-input login-input--password"
                    placeholder="Min. 6 characters"
                    value={formData.password}
                    onChange={handleChange}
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

              <div className="login-form-group">
                <label className="login-label" htmlFor="register-confirm-password">
                  Confirm Password
                </label>
                <div className="login-input-wrap">
                  <span className="login-input-icon" aria-hidden="true">
                    <Lock size={17} />
                  </span>
                  <input
                    id="register-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    className="login-input login-input--password"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError('');
                    }}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    className="login-eye-btn"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {passwordsMismatch && (
                  <span className="register-field-hint">Passwords do not match.</span>
                )}
              </div>
            </div>

            {/* Department & Phone */}
            <div className="register-grid-2">
              <div className="login-form-group">
                <label className="login-label" htmlFor="register-department">
                  Department / Unit
                </label>
                <div className="login-input-wrap">
                  <span className="login-input-icon" aria-hidden="true">
                    <Building2 size={17} />
                  </span>
                  <input
                    id="register-department"
                    type="text"
                    name="department"
                    className="login-input"
                    placeholder={formData.role === 'staff' ? 'e.g. Canteen Kitchen' : 'e.g. Computer Science'}
                    value={formData.department}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="login-form-group">
                <label className="login-label" htmlFor="register-phone">
                  Phone Number (Optional)
                </label>
                <div className="login-input-wrap">
                  <span className="login-input-icon" aria-hidden="true">
                    <Phone size={17} />
                  </span>
                  <input
                    id="register-phone"
                    type="tel"
                    name="phone"
                    className="login-input"
                    placeholder="e.g. 9876543210"
                    value={formData.phone}
                    onChange={handleChange}
                    autoComplete="tel"
                  />
                </div>
              </div>
            </div>

            {/* Canteen Staff Authorization Passcode */}
            {formData.role === 'staff' && (
              <div className="register-staff-box">
                <label className="login-label register-staff-label" htmlFor="register-staff-code">
                  Staff Authorization Passcode *
                </label>
                <div className="login-input-wrap">
                  <span className="login-input-icon" aria-hidden="true">
                    <KeyRound size={17} />
                  </span>
                  <input
                    id="register-staff-code"
                    type={showStaffCode ? 'text' : 'password'}
                    name="staffAccessCode"
                    className="login-input login-input--password"
                    placeholder="Enter staff authorization passcode"
                    value={formData.staffAccessCode}
                    onChange={handleChange}
                    autoComplete="off"
                    required={formData.role === 'staff'}
                  />
                  <button
                    type="button"
                    className="login-eye-btn"
                    onClick={() => setShowStaffCode((prev) => !prev)}
                    aria-label={showStaffCode ? 'Hide staff passcode' : 'Show staff passcode'}
                    title={showStaffCode ? 'Hide staff passcode' : 'Show staff passcode'}
                  >
                    {showStaffCode ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                <span className="register-staff-hint">
                  Canteen staff accounts require an authorized verification passcode or administrator approval.
                </span>
              </div>
            )}

            <button
              id="register-submit-btn"
              type="submit"
              className="login-submit-btn"
              disabled={loading || !!successMsg}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="register-spin" aria-hidden="true" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="login-register-row">
            Already have an account?{' '}
            <Link to="/login" className="login-register-link">
              Sign In
            </Link>
          </div>
        </section>

        <footer className="register-footer-copy">
          &copy; {currentYear} Campus Smart Canteen &amp; Food Waste Optimization System. All rights reserved.
        </footer>
      </main>
    </div>
  );
};

export default Register;
