"use client";
import { useState } from "react";
import { toast } from "sonner";
import { signInWithGoogle, signInWithEmailAndPassword, signUpWithEmailAndPassword } from "./lib/firebase";
import { Button, Input } from "./components/ui";

export function SignInForm() {
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = () => {
    setSubmitting(true);
    signInWithGoogle()
      .then(() => {
        toast.success("Signed in successfully!");
      })
      .catch((error) => {
        const errorMessage = error instanceof Error ? error.message : "Failed to sign in";
        toast.error(errorMessage);
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  const handleEmailPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      toast.error("Please fill in all fields");
      return;
    }

    setSubmitting(true);
    const authFunction = flow === "signUp" ? signUpWithEmailAndPassword : signInWithEmailAndPassword;

    authFunction(email.trim(), password)
      .then(() => {
        toast.success(flow === "signUp" ? "Account created successfully!" : "Signed in successfully!");
        setEmail("");
        setPassword("");
      })
      .catch((error: any) => {
        let errorMessage = "Failed to sign in";
        if (error.code === "auth/email-already-in-use") {
          errorMessage = "This email is already registered. Try signing in instead.";
        } else if (error.code === "auth/weak-password") {
          errorMessage = "Password should be at least 6 characters";
        } else if (error.code === "auth/invalid-email") {
          errorMessage = "Invalid email address";
        } else if (error.code === "auth/user-not-found") {
          errorMessage = "No account found with this email. Try signing up instead.";
        } else if (error.code === "auth/wrong-password") {
          errorMessage = "Incorrect password. Please try again.";
        } else if (error.message) {
          errorMessage = error.message;
        }
        toast.error(errorMessage);
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  return (
    <div className="w-full">
      <div className="flex flex-col gap-4">
        {/* Email/Password Form */}
        <form onSubmit={handleEmailPasswordSubmit} className="flex flex-col gap-4">
          <Input
            className="auth-input-field"
            type="email"
            name="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={submitting}
          />
          <Input
            className="auth-input-field"
            type="password"
            name="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={submitting}
            minLength={6}
          />
          <Button className="auth-button" type="submit" disabled={submitting}>
            {submitting
              ? flow === "signUp"
                ? "Creating account..."
                : "Signing in..."
              : flow === "signUp"
                ? "Sign up"
                : "Sign in"}
          </Button>
        </form>

        {/* Toggle between sign in and sign up */}
        <div className="text-center text-sm text-gray-600 dark:text-gray-400">
          <span>{flow === "signIn" ? "Don't have an account? " : "Already have an account? "}</span>
          <button
            type="button"
            className="text-primary hover:text-primary-hover hover:underline font-medium cursor-pointer"
            onClick={() => {
              setFlow(flow === "signIn" ? "signUp" : "signIn");
              setEmail("");
              setPassword("");
            }}
            disabled={submitting}
          >
            {flow === "signIn" ? "Sign up instead" : "Sign in instead"}
          </button>
        </div>

        {/* Divider */}
        <div className="relative flex items-center my-2">
          <div className="flex-1 border-t border-gray-300 dark:border-slate-600"></div>
          <span className="px-4 text-sm text-gray-500 dark:text-gray-400">or</span>
          <div className="flex-1 border-t border-gray-300 dark:border-slate-600"></div>
        </div>

        {/* Google Sign In */}
        <Button
          className="auth-button flex items-center justify-center gap-3"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          type="button"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          {submitting ? "Signing in..." : "Sign in with Google"}
        </Button>
      </div>
    </div>
  );
}
