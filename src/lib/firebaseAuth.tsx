import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, onAuthStateChanged, auth } from "./firebase";
import { syncUserData } from "./firestore";

interface AuthContextType {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        // Sync user data to Firestore
        try {
          await syncUserData(user.uid, user.email || "", user.displayName || undefined);
        } catch (error) {
          console.error("Error syncing user data:", error);
        }
      }
      setUser(user);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  return <AuthContext.Provider value={{ user, loading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

