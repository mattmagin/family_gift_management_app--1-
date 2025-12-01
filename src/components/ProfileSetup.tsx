import { useState, useEffect } from "react";
import { useUpdateProfile } from "../lib/useFirestore";
import { useAuth } from "../lib/firebaseAuth";
import { useTheme } from "../lib/useTheme";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, Card, Select } from "./ui";

export function ProfileSetup() {
  const [displayName, setDisplayName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [favoriteColor, setFavoriteColor] = useState("");
  const [interests, setInterests] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const { user } = useAuth();
  const updateProfile = useUpdateProfile();
  const { theme, setTheme } = useTheme();

  // Pre-fill display name from Google account if available
  useEffect(() => {
    if (user?.displayName && !displayName) {
      setDisplayName(user.displayName);
    }
  }, [user, displayName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      await updateProfile({
        displayName: displayName.trim() || undefined,
        birthday: birthday.trim() || undefined,
        favoriteColor: favoriteColor.trim() || undefined,
        interests: interests.trim() || undefined,
        theme: theme || "light", // Default to light if somehow undefined
        isProfileComplete: true,
      });
      toast.success("Profile setup complete!");
    } catch (error) {
      console.error("Profile setup error:", error);
      toast.error("Failed to setup profile. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const colors = [
    "Red", "Blue", "Green", "Yellow", "Purple", "Pink", "Orange", "Black", "White", "Gray"
  ];

  return (
    <div className="max-w-2xl mx-auto mt-8">
      <Card className="p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-slate-100 mb-4">Welcome! Let's set up your profile</h1>
          <p className="text-gray-600 dark:text-gray-400">
            This information helps your family members choose perfect gifts for you.
            You can always update this later.
          </p>
        </div>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <Label>Display Name (Optional)</Label>
            <Input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="How you'd like to be called"
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Leave blank to use your email address
            </p>
          </div>

          <div>
            <Label>Birthday (Optional)</Label>
            <Input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Helps family members know when to shop for birthday gifts
            </p>
          </div>

          <div>
            <Label>Favorite Color (Optional)</Label>
            <Select
              value={favoriteColor}
              onChange={(e) => setFavoriteColor(e.target.value)}
            >
              <option value="">Select a color (optional)...</option>
              {colors.map((color) => (
                <option key={color} value={color}>{color}</option>
              ))}
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Helps family members choose gifts in colors you love
            </p>
          </div>

          <div>
            <Label>Interests & Hobbies (Optional)</Label>
            <Textarea
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="Reading, cooking, hiking, photography, gaming... (optional)"
              rows={4}
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Share your interests to help family members find perfect gifts
            </p>
          </div>

          <div>
            <Label>Theme Preference</Label>
            <Select
              value={theme || "light"}
              onChange={(e) => {
                const newTheme = (e.target.value as "light" | "dark") || "light";
                setTheme(newTheme);
              }}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Choose your preferred color theme
            </p>
          </div>

          <div className="flex justify-end pt-4">
            <Button
              type="submit"
              disabled={isLoading}
              size="lg"
              className="px-8"
            >
              {isLoading ? "Setting up..." : "Complete Setup"}
            </Button>
          </div>
        </form>
      </Card>

      <div className="mt-6 bg-purple-50 dark:bg-purple-900/20 rounded-lg p-4 border border-purple-100 dark:border-purple-800">
        <h3 className="font-medium text-purple-900 dark:text-purple-200 mb-2">💡 Why we ask for this</h3>
        <ul className="text-sm text-purple-700 dark:text-purple-300 space-y-1">
          <li>• Your profile helps family members choose better gifts for you</li>
          <li>• Only family members in your groups can see your profile information</li>
          <li>• All fields are optional - share what you're comfortable with</li>
        </ul>
      </div>
    </div>
  );
}
