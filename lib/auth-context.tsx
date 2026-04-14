import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStoredItem, setStoredItem, deleteStoredItem } from './storage';
import { setSessionToken } from './api';

const SESSION_TOKEN_KEY = 'checkin_session_token';
const USER_ID_KEY = 'checkin_user_id';

type AuthState = {
  sessionToken: string | null;
  userId: string | null;
  isLoading: boolean;
  signIn: (sessionToken: string, userId: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  sessionToken: null,
  userId: null,
  isLoading: true,
  signIn: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const storedToken = await getStoredItem(SESSION_TOKEN_KEY);
        const storedUserId = await getStoredItem(USER_ID_KEY);
        if (storedToken && storedUserId) {
          setToken(storedToken);
          setUserId(storedUserId);
          setSessionToken(storedToken);
        }
      } catch {
        // SecureStore 읽기 실패 시 로그인 화면으로 진행
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (newToken: string, newUserId: string) => {
    await setStoredItem(SESSION_TOKEN_KEY, newToken);
    await setStoredItem(USER_ID_KEY, newUserId);
    setSessionToken(newToken);
    setToken(newToken);
    setUserId(newUserId);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await deleteStoredItem(SESSION_TOKEN_KEY);
      await deleteStoredItem(USER_ID_KEY);
    } finally {
      setSessionToken(null);
      setToken(null);
      setUserId(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ sessionToken: token, userId, isLoading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
