"use client";
import { useAuth } from "./lib/firebaseAuth";
import { signOut } from "./lib/firebase";
import { toast } from "sonner";
import { Button } from "./components/ui";

export function SignOutButton() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Signed out successfully");
    } catch (error) {
      toast.error("Failed to sign out");
    }
  };

  return (
    <Button
      variant="secondary"
      onClick={handleSignOut}
    >
      Sign out
    </Button>
  );
}
