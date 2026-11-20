import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  UtensilsCrossed,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  ClipboardList,
  Users,
  GraduationCap,
  Briefcase
} from 'lucide-react';

const Login = () => {
  // Navigation steps: 'select-role' -> 'select-user-type' -> 'login-form'
  const [step, setStep] = useState('select-role');
  const [selectedRole, setSelectedRole] = useState(null); // 'admin' | 'staff' | 'student' | 'faculty'

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSelectRole = (role) => {
    setSelectedRole(role);
    setStep('login-form');
    setError('');
  };

  const handleSelectUser = () => {
    setStep('select-user-type');
    setError('');
  };

  const handleBackToRoles = () => {
    setStep('select-role');
    setSelectedRole(null);
    setError('');
  };

  const handleBackFromForm = () => {
    if (selectedRole === 'student' || selectedRole === 'faculty') {
      setStep('select-user-type');
    } else {
      setStep('select-role');
    }
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    try {
      setLoading(true);
      const res = await login(email, password, selectedRole);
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

  const setDemoCredentials = (demoEmail, demoPass, demoRole) => {
    setSelectedRole(demoRole);
    setEmail(demoEmail);
    setPassword(demoPass);
    setStep('login-form');
    setError('');
  };

  const getRoleDisplayName = (role) => {
    switch (role) {
      case 'admin':
        return 'Administrator';
      case 'staff':
        return 'Canteen Staff';
      case 'student':
        return 'Student';
      case 'faculty':
        return 'Faculty';
      default:
        return 'User';
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'admin':
        return <span className="badge badge-admin">Administrator</span>;
      case 'staff':
        return <span className="badge badge-staff">Canteen Staff</span>;
      case 'faculty':
        return <span className="badge badge-faculty">Faculty Member</span>;
      default:
        return <span className="badge badge-student">Student</span>;
    }
  };

  const roleCardStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    padding: '1.1rem 1.25rem',
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 'var(--radius-md)',
    color: 'var(--text-main)',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all var(--transition-fast)'
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh', padding: '1rem' }}>
      <div className="card" style={{ maxWidth: '460px', width: '100%', padding: '2.5rem 2rem' }}>
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div className="brand-icon" style={{ width: '48px', height: '48px', margin: '0 auto 1rem' }}>
            <UtensilsCrossed size={26} />
          </div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '0.4rem' }}>Welcome Back</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Campus Smart Canteen & Food Waste System
          </p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: Main Role Selection (Admin, Staff, User) */}
        {step === 'select-role' && (
          <div>
            <div style={{ marginBottom: '1.25rem', textAlign: 'center' }}>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                Select Account Type to Sign In
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Choose your campus portal access
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Admin Option */}
              <button
                id="role-option-admin"
                type="button"
                style={roleCardStyle}
                onClick={() => handleSelectRole('admin')}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(217, 70, 239, 0.5)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.background = 'var(--bg-elevated)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(217, 70, 239, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e879f9' }}>
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>Admin</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Analytics, kitchen metrics & admin control</div>
                  </div>
                </div>
                <ArrowRight size={18} color="var(--text-dim)" />
              </button>

              {/* Staff Option */}
              <button
                id="role-option-staff"
                type="button"
                style={roleCardStyle}
                onClick={() => handleSelectRole('staff')}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(245, 158, 11, 0.5)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.background = 'var(--bg-elevated)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fbbf24' }}>
                    <ClipboardList size={22} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>Staff</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Food item management & waste logging</div>
                  </div>
                </div>
                <ArrowRight size={18} color="var(--text-dim)" />
              </button>

              {/* User Option */}
              <button
                id="role-option-user"
                type="button"
                style={roleCardStyle}
                onClick={handleSelectUser}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(16, 185, 129, 0.5)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.background = 'var(--bg-elevated)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#34d399' }}>
                    <Users size={22} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>User</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Student & Faculty dining meal portal</div>
                  </div>
                </div>
                <ArrowRight size={18} color="var(--text-dim)" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: User Sub-selection (Student vs Faculty) */}
        {step === 'select-user-type' && (
          <div>
            <div style={{ marginBottom: '1.25rem', textAlign: 'center' }}>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                Select User Account Type
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Please choose whether you are a Student or Faculty member
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Student Option */}
              <button
                id="role-option-student"
                type="button"
                style={roleCardStyle}
                onClick={() => handleSelectRole('student')}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(16, 185, 129, 0.5)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.background = 'var(--bg-elevated)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#34d399' }}>
                    <GraduationCap size={22} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>Student</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Student meal reservations & canteen menu</div>
                  </div>
                </div>
                <ArrowRight size={18} color="var(--text-dim)" />
              </button>

              {/* Faculty Option */}
              <button
                id="role-option-faculty"
                type="button"
                style={roleCardStyle}
                onClick={() => handleSelectRole('faculty')}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.5)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  e.currentTarget.style.background = 'var(--bg-elevated)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#818cf8' }}>
                    <Briefcase size={22} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>Faculty</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Faculty dining pre-orders & meal access</div>
                  </div>
                </div>
                <ArrowRight size={18} color="var(--text-dim)" />
              </button>

              <button
                id="back-to-roles-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleBackToRoles}
                style={{ marginTop: '0.5rem', alignSelf: 'flex-start' }}
              >
                <ArrowLeft size={14} />
                <span>Back to All Roles</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Login Form for the Chosen Role */}
        {step === 'login-form' && (
          <div>
            {/* Account Type Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                background: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '1.5rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Account Type:</span>
                {getRoleBadge(selectedRole)}
              </div>
              <button
                id="change-role-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleBackFromForm}
                style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
              >
                Change
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="login-email">Email Address</label>
                <input
                  id="login-email"
                  type="email"
                  className="form-input"
                  placeholder="e.g. yourname@campus.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.75rem' }}>
                <label className="form-label" htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  className="form-input"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <button
                id="login-submit-btn"
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.85rem' }}
                disabled={loading}
              >
                {loading ? 'Authenticating...' : `Sign In as ${getRoleDisplayName(selectedRole)}`}
                {!loading && <ArrowRight size={18} />}
              </button>
            </form>
          </div>
        )}

        <div style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ fontWeight: 600 }}>
            Register here
          </Link>
        </div>

        {/* Demo Fast Fill Helper */}
        <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-dim)', fontSize: '0.75rem', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <ShieldCheck size={14} />
            <span>Quick Demo Credentials</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              id="demo-admin-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDemoCredentials('admin@campus.edu', 'AdminPassword123', 'admin')}
            >
              Admin Demo
            </button>
            <button
              id="demo-staff-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDemoCredentials('chef@campus.edu', 'ChefPassword123', 'staff')}
            >
              Staff Demo
            </button>
            <button
              id="demo-student-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDemoCredentials('alice@campus.edu', 'StudentPass123', 'student')}
            >
              Student Demo
            </button>
            <button
              id="demo-faculty-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setDemoCredentials('prof.sharma@campus.edu', 'FacultyPass123', 'faculty')}
            >
              Faculty Demo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;