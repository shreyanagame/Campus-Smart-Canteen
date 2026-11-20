import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService, getAuthToken } from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(getAuthToken());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initializeAuth = async () => {
      const storedToken = getAuthToken();
      if (!storedToken) {
        setLoading(false);
        return;
      }

      try {
        const response = await authService.getMe();
        if (response.success && response.user) {
          setUser(response.user);
        } else {
          logout();
        }
      } catch (err) {
        console.error('Failed to verify stored authentication token:', err.message);
        logout();
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (email, password, role = null) => {
    const payload = { email, password };
    if (role) {
      payload.role = role;
    }
    const response = await authService.login(payload);
    if (response.success && response.token) {
      if (role && response.user?.role !== role) {
        const formatRole = (r) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : '');
        throw new Error(
          `Account type mismatch: this account is registered as ${formatRole(response.user?.role)}, not ${formatRole(role)}.`
        );
      }
      localStorage.setItem('canteen_token', response.token);
      setToken(response.token);
      setUser(response.user);
    }
    return response;
  };

  const register = async (userData) => {
    const response = await authService.register(userData);
    if (response.success && response.token) {
      localStorage.setItem('canteen_token', response.token);
      setToken(response.token);
      setUser(response.user);
    }
    return response;
  };

  const logout = () => {
    localStorage.removeItem('canteen_token');
    setToken(null);
    setUser(null);
  };

  const isStudent = user?.role === 'student';
  const isFaculty = user?.role === 'faculty';
  const isStaff = user?.role === 'staff' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!token && !!user,
        isStudent,
        isFaculty,
        isStaff,
        isAdmin,
        login,
        register,
        logout,
        setUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
