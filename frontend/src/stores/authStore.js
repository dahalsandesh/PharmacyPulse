import { create } from 'zustand';

const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

export const useAuthStore = create((set, get) => ({
  user: readJson('user'),
  token: localStorage.getItem('token') || null,
  impersonator: readJson('impersonator'),

  setAuth: (user, token) => {
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('token', token);
    localStorage.removeItem('impersonator');
    set({ user, token, impersonator: null });
  },

  startImpersonation: (targetUser, targetToken) => {
    const currentUser = get().user;
    const currentToken = get().token;
    const savedAdmin = get().impersonator || { user: currentUser, token: currentToken };
    localStorage.setItem('impersonator', JSON.stringify(savedAdmin));
    localStorage.setItem('user', JSON.stringify(targetUser));
    localStorage.setItem('token', targetToken);
    set({ user: targetUser, token: targetToken, impersonator: savedAdmin });
  },

  exitImpersonation: () => {
    const savedAdmin = get().impersonator || readJson('impersonator');
    if (!savedAdmin?.token || !savedAdmin?.user) {
      localStorage.removeItem('impersonator');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      set({ user: null, token: null, impersonator: null });
      return false;
    }
    localStorage.setItem('user', JSON.stringify(savedAdmin.user));
    localStorage.setItem('token', savedAdmin.token);
    localStorage.removeItem('impersonator');
    set({ user: savedAdmin.user, token: savedAdmin.token, impersonator: null });
    return true;
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('impersonator');
    set({ user: null, token: null, impersonator: null });
    window.location.href = '/login';
  },
}));
