
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';

import api, {
  SESSION_EXPIRED_EVENT,
  SESSION_REFRESHED_EVENT,
  refreshAccessToken,
} from './api';

import {
  getStoredToken,
  hasSessionHint,
  saveSession,
  clearSession,
  getEffectiveUser,
} from './session';

import {
  isTokenExpired,
  getTokenRemainingTime,
} from '../utils/token';

import {
  hasPermission as checkPermission,
  hasAnyPermission as checkAnyPermission,
  hasAllPermissions as checkAllPermissions,
} from '../utils/permissions';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  const [loading, setLoading] = useState(false);

  const [initializing, setInitializing] =
    useState(true);

  const [sessionError, setSessionError] =
    useState(null);

  const operationRef = useRef(0);

  /**
   * Clear authentication state and stored session.
   */
  const resetSession = useCallback(() => {
    operationRef.current += 1;

    clearSession();

    setUser(null);
    setToken(null);
    setSessionError(null);
    setInitializing(false);
    setLoading(false);
  }, []);

  /**
   * Restore and validate an existing session.
   */
  const restoreSession = useCallback(async () => {
    const operation = ++operationRef.current;

    setInitializing(true);
    setSessionError(null);
    setUser(null);
    setToken(null);

    let storedToken = getStoredToken();

    if (!storedToken || isTokenExpired(storedToken)) {
      if (storedToken || hasSessionHint()) {
        storedToken = await refreshAccessToken();
      }
      if (operation !== operationRef.current) return;
      if (!storedToken || isTokenExpired(storedToken)) {
        resetSession();
        return;
      }
    }

    try {
      const response = await api.get('/auth/me');

      if (operation !== operationRef.current) {
        return;
      }

      if (getStoredToken() !== storedToken) {
        resetSession();
        return;
      }

      const effectiveUser = getEffectiveUser(
        storedToken,
        response.data
      );

      if (!effectiveUser) {
        resetSession();
        return;
      }

      saveSession(storedToken, effectiveUser);

      setToken(storedToken);
      setUser(effectiveUser);

    } catch (error) {
      if (operation !== operationRef.current) {
        return;
      }

      if (error.response?.status === 401) {
        resetSession();
      } else {
        setSessionError(
          'Unable to validate your session. ' +
          'Please check the API connection and retry.'
        );
      }
    } finally {
      if (operation === operationRef.current) {
        setInitializing(false);
      }
    }
  }, [resetSession]);

  /**
   * Authenticate using username and password.
   */
  const login = async (userName, password) => {
    const operation = ++operationRef.current;

    setLoading(true);
    setInitializing(false);
    setSessionError(null);

    try {
      const response = await api.post(
        '/auth/login',
        {
          userName: userName.trim(),
          password,
        }
      );

      if (operation !== operationRef.current) {
        return {
          success: false,
          message: 'Login was cancelled.',
        };
      }

      if (response.data?.mfaRequired) {
        return {
          success: false,
          mfaRequired: true,
          totpSetupUri: response.data.totpSetupUri || null,
          totpManualKey: response.data.totpManualKey || null,
          message:
            response.data.message ||
            'Privileged accounts require a one-time verification code.',
        };
      }

      const accessToken =
        response.data.accessToken;

      const effectiveUser = getEffectiveUser(
        accessToken,
        response.data.user
      );

      if (!effectiveUser) {
        return {
          success: false,
          message:
            'The server returned an invalid session.',
        };
      }

      saveSession(accessToken, effectiveUser);

      setToken(accessToken);
      setUser(effectiveUser);

      return {
        success: true,
        user: effectiveUser,
      };

    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          (
            error.response
              ? 'Authentication failed.'
              : 'Unable to connect to the server.'
          ),
      };
    } finally {
      if (operation === operationRef.current) {
        setLoading(false);
      }
    }
  };

  const verifyMfa = async (userName, code) => {
    const operation = ++operationRef.current;

    setLoading(true);
    setInitializing(false);
    setSessionError(null);

    try {
      const response = await api.post('/auth/login/mfa', {
        userName: userName.trim(),
        code: code.trim(),
      });

      if (operation !== operationRef.current) {
        return { success: false, message: 'Verification was cancelled.' };
      }

      const accessToken = response.data.accessToken;
      const effectiveUser = getEffectiveUser(accessToken, response.data.user);

      if (!effectiveUser) {
        return {
          success: false,
          message: 'The server returned an invalid session.',
        };
      }

      saveSession(accessToken, effectiveUser);
      setToken(accessToken);
      setUser(effectiveUser);

      return { success: true, user: effectiveUser };
    } catch (error) {
      return {
        success: false,
        message:
          error.response?.data?.message ||
          (error.response ? 'Verification failed.' : 'Unable to connect to the server.'),
      };
    } finally {
      if (operation === operationRef.current) {
        setLoading(false);
      }
    }
  };

  /**
   * Notify the backend and immediately clear
   * the local authentication session.
   */
  const logout = useCallback(() => {
    const currentToken = getStoredToken();

    resetSession();

    if (currentToken && !isTokenExpired(currentToken)) {
      api.post('/auth/logout', null, {
        headers: { Authorization: `Bearer ${currentToken}` },
        timeout: 3000,
      }).catch(() => {
        // Local logout remains successful.
      });
    }
  }, [resetSession]);

  /**
   * Restore session on application startup and
   * listen for session invalidation events.
   */
  useEffect(() => {
    const handleExpired = () => {
      resetSession();
    };

    const handleRefreshed = event => {
      const nextToken = event.detail?.token;
      const nextUser = event.detail?.user;
      if (nextToken && nextUser) {
        setToken(nextToken);
        setUser(nextUser);
      }
    };

    const handleStorageChange = event => {
      if (
        event.key === 'smartcare_token' ||
        event.key === null
      ) {
        restoreSession();
      }
    };

    window.addEventListener(
      SESSION_EXPIRED_EVENT,
      handleExpired
    );

    window.addEventListener(
      SESSION_REFRESHED_EVENT,
      handleRefreshed
    );

    window.addEventListener(
      'storage',
      handleStorageChange
    );

    restoreSession();

    return () => {
      operationRef.current += 1;

      window.removeEventListener(
        SESSION_EXPIRED_EVENT,
        handleExpired
      );

      window.removeEventListener(
        SESSION_REFRESHED_EVENT,
        handleRefreshed
      );

      window.removeEventListener(
        'storage',
        handleStorageChange
      );
    };
  }, [restoreSession, resetSession]);

  /**
   * Automatically expire the current session.
   */
  useEffect(() => {
    if (!token) return;

    let timer;

    const checkExpiration = async () => {
      const remaining =
        getTokenRemainingTime(token);

      if (remaining <= 0) {
        const refreshed = await refreshAccessToken();
        if (refreshed) return;
        resetSession();
        return;
      }

      timer = window.setTimeout(
        checkExpiration,
        Math.min(remaining, 2147483647)
      );
    };

    const handleFocus = () => {
      window.clearTimeout(timer);
      checkExpiration();
    };

    checkExpiration();

    window.addEventListener(
      'focus',
      handleFocus
    );

    return () => {
      window.clearTimeout(timer);

      window.removeEventListener(
        'focus',
        handleFocus
      );
    };
  }, [token, resetSession]);

  const isAuthenticated = Boolean(
    user &&
    token &&
    !isTokenExpired(token)
  );

  const hasPermission = permission =>
    isAuthenticated &&
    checkPermission(user, permission);

  const hasAnyPermission = permissions =>
    isAuthenticated &&
    checkAnyPermission(user, permissions);

  const hasAllPermissions = permissions =>
    isAuthenticated &&
    checkAllPermissions(user, permissions);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        initializing,
        sessionError,
        isAuthenticated,
        login,
        verifyMfa,
        logout,
        restoreSession,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used within AuthProvider.'
    );
  }

  return context;
};
