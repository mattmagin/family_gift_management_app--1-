import { useState } from "react";
import { useJoinFamily, useCreateFamily } from "../lib/useFirestore";
import { toast } from "sonner";
import { Button, Input, Label, Modal } from "./ui";

interface JoinFamilyDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function JoinFamilyDialog({ isOpen, onClose, onSuccess }: JoinFamilyDialogProps) {
  const [mode, setMode] = useState<"join" | "create">("join");
  const [inviteCode, setInviteCode] = useState("");
  const [password, setPassword] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [familyPassword, setFamilyPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const joinFamily = useJoinFamily();
  const createFamily = useCreateFamily();

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || !password.trim()) {
      toast.error("Please fill in all required fields");
      return;
    }

    setIsLoading(true);
    try {
      await joinFamily(inviteCode.trim().toUpperCase(), password.trim());
      toast.success("Joined family successfully!");
      setInviteCode("");
      setPassword("");
      onSuccess();
      onClose();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to join family. Check your invite code and password.";
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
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
      onSuccess();
      onClose();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to create family";
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === "join" ? "Join Family" : "Create Family"}
    >

          {/* Mode Toggle */}
          <div className="flex gap-2 mb-6 p-1 bg-gray-100 dark:bg-slate-700 rounded-lg">
            <button
              type="button"
              onClick={() => setMode("join")}
              className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                mode === "join"
                  ? "bg-white dark:bg-slate-600 text-primary shadow-sm"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
              }`}
            >
              Join
            </button>
            <button
              type="button"
              onClick={() => setMode("create")}
              className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                mode === "create"
                  ? "bg-white dark:bg-slate-600 text-primary shadow-sm"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
              }`}
            >
              Create
            </button>
          </div>

          {mode === "join" ? (
            <form onSubmit={handleJoin} className="space-y-4">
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
                autoFocus
              />
            </div>

            <div>
              <Label htmlFor="joinPassword">Family Password</Label>
              <Input
                id="joinPassword"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter family password"
                required
              />
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Ask a family admin for the password</p>
            </div>

              <div className="flex gap-3 pt-4">
                <Button
                  type="button"
                  onClick={onClose}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isLoading || !inviteCode.trim() || !password.trim()}
                  variant="accent"
                  className="flex-1"
                >
                  {isLoading ? "Joining..." : "Join Family"}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <Label htmlFor="familyName">Family Name</Label>
                <Input
                  id="familyName"
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="The Smith Family"
                  required
                  autoFocus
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

              <div className="flex gap-3 pt-4">
                <Button
                  type="button"
                  onClick={onClose}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isLoading || !familyName.trim() || !familyPassword.trim()}
                  className="flex-1"
                >
                  {isLoading ? "Creating..." : "Create Family"}
                </Button>
              </div>
            </form>
          )}
    </Modal>
  );
}

