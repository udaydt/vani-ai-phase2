import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  userApi,
  getUserToken,
  setUserToken,
  type UserProfile,
  type Workspace,
} from "@/lib/api";

interface UserAuthValue {
  user: UserProfile | null;
  workspace: Workspace | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (body: { company: string; name: string; email: string; password: string; inviteCode?: string }) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const UserAuthContext = createContext<UserAuthValue | null>(null);

export function UserAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!getUserToken()) {
      setInitializing(false);
      return;
    }
    userApi
      .me()
      .then((me) => {
        if (!cancelled) {
          setUser(me.user);
          setWorkspace(me.workspace);
        }
      })
      .catch(() => {
        if (!cancelled) setUserToken(null);
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await userApi.login(email, password);
    setUserToken(res.accessToken);
    setUser(res.user);
    setWorkspace(res.workspace);
  }, []);

  const signup = useCallback(
    async (body: { company: string; name: string; email: string; password: string; inviteCode?: string }) => {
      const res = await userApi.signup(body);
      setUserToken(res.accessToken);
      setUser(res.user);
      setWorkspace(res.workspace);
    },
    []
  );

  const logout = useCallback(() => {
    setUserToken(null);
    setUser(null);
    setWorkspace(null);
  }, []);

  const refresh = useCallback(async () => {
    const me = await userApi.me();
    setUser(me.user);
    setWorkspace(me.workspace);
  }, []);

  const value = useMemo(
    () => ({ user, workspace, initializing, login, signup, logout, refresh }),
    [user, workspace, initializing, login, signup, logout, refresh]
  );

  return <UserAuthContext.Provider value={value}>{children}</UserAuthContext.Provider>;
}

export function useUserAuth(): UserAuthValue {
  const ctx = useContext(UserAuthContext);
  if (!ctx) throw new Error("useUserAuth must be used within UserAuthProvider");
  return ctx;
}
