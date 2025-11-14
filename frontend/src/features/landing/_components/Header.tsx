import { EqqoLogo } from "@/shared/components/EqqoLogo";
import { RippleButton } from "@/shared/ripple/RippleButton";

export default function Header() {
  const onSignIn = () => {
    // TODO: Implement sign in action
  };

  const onTryForFree = () => {
    // TODO: Implement try for free action
  };

  return (
    <div className="flex items-center justify-between w-container mx-auto py-1 px-3 mt-4">
      {/* Logo */}
      <EqqoLogo />

      {/* Navigation */}
      {/* TODO: Add navigation links */}

      {/* Actions */}
      <div className="flex items-center gap-4">
        <button
          onClick={onSignIn}
          className="text-gray-900 font-medium clickable"
        >
          Sign in
        </button>
        <RippleButton onClick={onTryForFree} className="rounded-full">
          Try for free
        </RippleButton>
      </div>
    </div>
  );
}
