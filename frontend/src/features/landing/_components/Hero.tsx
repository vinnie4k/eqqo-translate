import { RippleButton } from "@/shared/ripple/RippleButton";
import { ChevronRight } from "lucide-react";

export default function Hero() {
  const handleEarlyBirdDiscount = () => {
    // TODO: Implement early bird discount action
  };

  const handleSeeHowItWorks = () => {
    // TODO: Implement see how it works action
  };

  const handleBookADemo = () => {
    // TODO: Implement book a demo action
  };

  return (
    <div className="w-container mx-auto flex flex-col gap-16 items-center">
      <div className="flex flex-col items-center gap-6">
        {/* Top pill */}
        <button
          className="flex items-center justify-center p-[2px] rounded-full bg-linear-to-r from-[#4C9961] to-[#6AD2A4] clickable"
          onClick={handleEarlyBirdDiscount}
        >
          <div className="flex items-center justify-center py-2 px-6 rounded-full bg-white">
            <p className="text-gray-800 font-medium">
              {"🎉  Early bird discount!"}
            </p>
          </div>
        </button>

        <h1 className="text-6xl font-semibold text-black">
          Translate your site instantly
        </h1>
        <p className="text-gray-900 w-2/3 text-xl text-center">
          Reach a global audience with AI-powered translation in 100+ languages
          in less than 5 minutes.
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-row gap-6 items-center">
        <button
          onClick={handleBookADemo}
          className="flex flex-row gap-2 items-center clickable text-gray-900 font-medium"
        >
          Book a demo
          <ChevronRight className="size-4" />
        </button>
        <RippleButton onClick={handleSeeHowItWorks} className="rounded-full">
          See how it works
        </RippleButton>
      </div>
    </div>
  );
}
