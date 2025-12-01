import { useState } from "react";
import { useCreateFamily, useJoinFamily } from "../lib/useFirestore";
import { toast } from "sonner";
import { Button, Input, Label, Card } from "./ui";

export function FamilySetup() {
  const [mode, setMode] = useState<"create" | "join" | null>(null);
  const [familyName, setFamilyName] = useState("");
  const [familyPassword, setFamilyPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const createFamily = useCreateFamily();
  const joinFamily = useJoinFamily();

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyName.trim() || !familyPassword.trim()) {
      toast.error("Please fill in all required fields");
      return;
    }

    setIsLoading(true);
    try {
      await createFamily(familyName.trim(), familyPassword.trim());
      toast.success("Family created successfully!");
      setFamilyName("");
      setFamilyPassword("");
      setMode(null);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to create family";
      toast.error(errorMessage);
      console.error("Error creating family:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || !joinPassword.trim()) return;

    setIsLoading(true);
    try {
      await joinFamily(inviteCode.trim().toUpperCase(), joinPassword.trim());
      toast.success("Joined family successfully!");
      setInviteCode("");
      setJoinPassword("");
      setMode(null);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to join family. Check your invite code and password.";
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  if (!mode) {
    return (
      <div className="max-w-md mx-auto mt-16 text-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-slate-100 mb-4">Welcome to Wishlist!</h1>
        <p className="text-gray-600 dark:text-gray-400 mb-8">
          Create a new family or join an existing one to start managing gift lists together.
        </p>

        <div className="space-y-4">
          <Button
            onClick={() => setMode("create")}
            className="w-full"
            size="lg"
          >
            Create New Family
          </Button>

          <Button
            onClick={() => setMode("join")}
            variant="accent"
            className="w-full"
            size="lg"
          >
            Join Existing Family
          </Button>
        </div>
      </div>
    );
  }

  if (mode === "create") {
    return (
      <div className="max-w-md mx-auto mt-16">
        <Button
          type="button"
          onClick={() => setMode(null)}
          variant="ghost"
          className="mb-4 flex items-center gap-2"
        >
          ← Back
        </Button>

        <h2 className="text-2xl font-bold text-gray-900 dark:text-slate-100 mb-6">Create New Family</h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateFamily(e);
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="familyName">Family Name</Label>
            <Input
              id="familyName"
              type="text"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="The Smith Family"
              required
            />
          </div>

          <div>
            <Label htmlFor="familyPassword">Family Password</Label>
            <Input
              id="familyPassword"
              type="password"
              value={familyPassword}
              onChange={(e) => setFamilyPassword(e.target.value)}
              placeholder="Create a secure password"
              required
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              This password will be required for family members to join
            </p>
          </div>

          <Button
            type="submit"
            disabled={isLoading || !familyName.trim() || !familyPassword.trim()}
            className="w-full"
            size="lg"
          >
            {isLoading ? "Creating..." : "Create Family"}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-16">
      <Button
        type="button"
        onClick={() => setMode(null)}
        variant="ghost"
        className="mb-4 flex items-center gap-2"
      >
        ← Back
      </Button>

      <h2 className="text-2xl font-bold text-gray-900 dark:text-slate-100 mb-6">Join Family</h2>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleJoinFamily(e);
        }}
        className="space-y-4"
      >
        <div>
          <Label htmlFor="inviteCode">Invite Code</Label>
          <Input
            id="inviteCode"
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            className="font-mono text-center text-lg text-accent"
            maxLength={6}
            required
          />
        </div>

        <div>
          <Label htmlFor="joinPassword">Family Password</Label>
          <Input
            id="joinPassword"
            type="password"
            value={joinPassword}
            onChange={(e) => setJoinPassword(e.target.value)}
            placeholder="Enter family password"
            required
          />
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Ask a family admin for the password</p>
        </div>

        <Button
          type="submit"
          disabled={isLoading || !inviteCode.trim() || !joinPassword.trim()}
          variant="accent"
          className="w-full"
          size="lg"
        >
          {isLoading ? "Joining..." : "Join Family"}
        </Button>
      </form>
    </div>
  );
}
