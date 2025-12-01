import { SignInForm } from "./SignInForm";
import { SignOutButton } from "./SignOutButton";
import { Toaster } from "sonner";
import { FamilyDashboard } from "./components/FamilyDashboard";
import { FamilySetup } from "./components/FamilySetup";
import { ProfileSetup } from "./components/ProfileSetup";
import { InstallPrompt } from "./components/InstallPrompt";
import { useAuth } from "./lib/firebaseAuth";
import { useUserFamilies, useProfileComplete } from "./lib/useFirestore";

export default function App() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900">
      <Content />
      <InstallPrompt />
      <Toaster />
    </div>
  );
}

function Content() {
  const { user, loading: authLoading } = useAuth();
  const { families, loading: familiesLoading } = useUserFamilies();
  const { isComplete: isProfileComplete, loading: profileLoading } = useProfileComplete();

  if (authLoading || familiesLoading || profileLoading) {
    return (
      <div className="flex justify-center items-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      {!user ? (
        <div className="max-w-md mx-auto mt-16">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-gray-900 dark:text-slate-100 mb-4">Wishlist</h1>
            <p className="text-lg text-gray-600 dark:text-gray-400">
              Manage gift wishlists for your family with privacy and surprise
            </p>
          </div>
          <SignInForm />
        </div>
      ) : (
        <>
          {!isProfileComplete ? (
            <ProfileSetup />
          ) : families && families.length > 0 ? (
            <FamilyDashboard families={families} />
          ) : (
            <FamilySetup />
          )}
        </>
      )}
    </div>
  );
}
