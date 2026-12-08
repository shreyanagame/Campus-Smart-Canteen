import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UtensilsCrossed, LogOut, ClipboardList, Utensils, ShieldCheck } from 'lucide-react';

const Navbar = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminPage = location.pathname === '/admin';
  const isCreamTheme =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/student' ||
    location.pathname === '/staff';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'admin':
        return 'badge-admin';
      case 'staff':
        return 'badge-staff';
      case 'faculty':
        return 'badge-faculty';
      default:
        return 'badge-student';
    }
  };

  const getRoleLabel = (role) => {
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

  const isAdmin = user?.role === 'admin';
  const isStaff = user?.role === 'staff' || isAdmin;

  return (
    <nav className={`navbar ${isAdminPage ? 'navbar--admin-warm' : isCreamTheme ? 'navbar--cream' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
        <Link to="/" className="navbar-brand">
          <div className="brand-icon">
            <UtensilsCrossed size={20} />
          </div>
          <span>Campus Smart Canteen</span>
        </Link>

        {isAuthenticated && (
          <div className="navbar-links">
            {/* All authenticated campus roles can view the menu */}
            <NavLink
              to="/student"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Utensils size={16} />
              <span>Canteen Menu</span>
            </NavLink>

            {/* Staff & Admin Kitchen Portal */}
            {isStaff && (
              <NavLink
                to="/staff"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <ClipboardList size={16} />
                <span>Staff Dashboard</span>
              </NavLink>
            )}

            {/* Administrator Hub & Reduction Portal (Admin Only) */}
            {isAdmin && (
              <NavLink
                to="/admin"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <ShieldCheck size={16} />
                <span>Admin Analytics</span>
              </NavLink>
            )}
          </div>
        )}
      </div>

      <div className="navbar-user">
        {isAuthenticated && user ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: '1.2' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className={isAdminPage ? 'navbar--admin-warm-user-name' : isCreamTheme ? 'navbar--cream-user-name' : ''} style={{ fontWeight: 600, fontSize: '0.95rem' }}>{user.name}</span>
                <span className={`badge ${getRoleBadgeClass(user.role)}`}>
                  {getRoleLabel(user.role)}
                </span>
              </div>
              <span className={isAdminPage ? 'navbar--admin-warm-user-email' : isCreamTheme ? 'navbar--cream-user-email' : ''} style={{ fontSize: '0.75rem', color: isAdminPage || isCreamTheme ? undefined : 'var(--text-dim)' }}>{user.email}</span>
            </div>

            <button
              onClick={handleLogout}
              className="btn btn-secondary btn-sm"
              title="Sign Out"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Link to="/login" className="btn btn-secondary btn-sm">
              Login
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Register
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;

