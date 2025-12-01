import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useAuth } from "./firebaseAuth";
import { useUserProfile, useUpdateProfile } from "./useFirestore";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { profile: userProfile } = useUserProfile();
  const updateProfile = useUpdateProfile();
  const [theme, setThemeState] = useState<Theme>(() => {
    // Initialize from localStorage or default to light
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("theme") as Theme | null;
      if (saved === "light" || saved === "dark") {
        // Apply immediately
        document.documentElement.classList.toggle("dark", saved === "dark");
        return saved;
      }
    }
    return "light";
  });

  // Apply theme to document whenever it changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
      localStorage.setItem("theme", theme);
    }
  }, [theme]);

  // Sync theme from user profile when it loads (only if user is logged in)
  useEffect(() => {
    if (user) {
      // If profile has a theme, use it; otherwise default to light
      const profileTheme = userProfile?.profile?.theme;
      if (profileTheme === "light" || profileTheme === "dark") {
        setThemeState(profileTheme);
      } else {
        // No theme set in profile, ensure we're using light mode (default)
        setThemeState("light");
      }
    }
  }, [user, userProfile?.profile?.theme]);

  const setTheme = async (newTheme: Theme) => {
    setThemeState(newTheme);
    if (user) {
      try {
        await updateProfile({ theme: newTheme });
      } catch (error) {
        console.error("Failed to save theme preference:", error);
      }
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "light" ? "dark" : "light");
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

