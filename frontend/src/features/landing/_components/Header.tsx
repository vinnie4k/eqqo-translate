import { EqqoLogo } from "@/shared/components/EqqoLogo";
import { RippleButton } from "@/shared/ripple/RippleButton";

export default function Header() {
  const handleSignIn = () => {
    // TODO: Implement sign in action
  };

  const handleTryForFree = () => {
    // TODO: Implement try for free action
  };

  return (
    <div className="fixed top-4 left-0 right-0 z-50">
      <div className="flex items-center justify-between w-container mx-auto py-1 px-3">
        {/* Logo */}
        <EqqoLogo />

        {/* Navigation */}
        {/* TODO: Add navigation links */}

        {/* Actions */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleSignIn}
            className="text-gray-900 font-medium clickable"
          >
            Sign in
          </button>
          <RippleButton onClick={handleTryForFree} className="rounded-full">
            Try for free
          </RippleButton>
        </div>
      </div>
    </div>
  );
}
