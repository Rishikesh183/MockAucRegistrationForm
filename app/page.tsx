"use client"
import VacancySelector from "@/components/vacancySelector";
import {
  BOOKING_ERROR_MESSAGES,
  confirmBooking,
  holdSpot,
  releaseHoldOnExit,
  serverNow,
  type Spot,
} from "@/lib/spots";
import { JSX, useEffect, useState } from "react";

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function Home(): JSX.Element {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The spot this tab is holding, and when (server time, ms) the hold runs out.
  const [hold, setHold] = useState<{ spot: Spot; until: number } | null>(null);
  const [now, setNow] = useState(0);

  // Countdown. When the 5 minutes are up the seat is free for others again,
  // so drop it here too and ask the user to pick again.
  useEffect(() => {
    if (!hold) return;
    const timer = setInterval(() => {
      const t = serverNow();
      if (t >= hold.until) {
        setHold(null);
        setErrors((prev) => ({
          ...prev,
          spot: "Your 5-minute hold expired. Please choose a spot again.",
        }));
      } else {
        setNow(t);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [hold]);

  // Closing or reloading the tab gives the seat back right away
  // instead of blocking it for the rest of the 5 minutes.
  useEffect(() => {
    if (!hold) return;
    window.addEventListener("pagehide", releaseHoldOnExit);
    return () => window.removeEventListener("pagehide", releaseHoldOnExit);
  }, [hold]);

  const validateForm = (): Record<string, string> => {
    const newErrors: Record<string, string> = {};

    if (!name.trim()) {
      newErrors.name = "Name is required";
    }

    if (!email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = "Email is invalid";
    }

    if (!phoneNumber.trim()) {
      newErrors.number = "Phone number is required";
    } else if (!/^\d{10}$/.test(phoneNumber)) {
      newErrors.number = "Phone number must be 10 digits";
    }

    return newErrors;
  };

  const handleSelect = async (spot: Spot): Promise<string | null> => {
    const result = await holdSpot(spot.id);
    if (!result.ok) return BOOKING_ERROR_MESSAGES[result.code];

    setHold({ spot, until: result.until });
    setNow(serverNow());
    setErrors((prev) => {
      const next = { ...prev };
      delete next.spot;
      delete next.form;
      return next;
    });
    return null;
  };

  const handleSubmit = async (): Promise<void> => {
    if (submitting) return;

    const newErrors = validateForm();
    if (!hold) newErrors.spot = "Please select an auction spot";

    if (Object.keys(newErrors).length !== 0 || !hold) {
      setErrors(newErrors);
      return;
    }

    // Seat + participant are saved in one database transaction (confirm_booking),
    // so a seat can never end up taken without a registration, or vice versa.
    setSubmitting(true);
    const result = await confirmBooking({
      spotId: hold.spot.id,
      name,
      email,
      phone: phoneNumber,
    });
    setSubmitting(false);

    if (!result.ok) {
      const message = BOOKING_ERROR_MESSAGES[result.code];
      if (result.code === "SPOT_UNAVAILABLE") {
        setHold(null);
        setErrors({ spot: message });
      } else {
        setErrors({ form: message });
      }
      return;
    }

    setHold(null);
    setSubmitted(true);
    setErrors({});

    setTimeout(() => {
      setName("");
      setEmail("");
      setPhoneNumber("");
      setSubmitted(false);
    }, 3000);
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
          {/* Header */}
          <div className="bg-linear-to-r from-blue-600 to-indigo-600 px-8 py-6">
            <h1 className="text-3xl font-bold text-white text-center">
              Mock Auction
            </h1>
            <p className="text-blue-100 text-center mt-2 text-sm">
              Registration Form
            </p>
          </div>

          {/* Form */}
          <div className="px-8 py-8">
            {/* Important Note */}
            <div className="bg-amber-50 border-l-4 border-amber-400 p-4 mb-6 rounded-r-lg">
              <div className="flex items-start">
                <div className="shrink-0">
                  <svg className="h-5 w-5 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-amber-800 font-medium">
                    Important Note
                  </p>
                  <p className="text-xs text-amber-700 mt-1">
                    Register only if you are genuinely interested and available on time. Time pass registrations will result in exclusion from upcoming events.
                  </p>
                </div>
              </div>
            </div>

            {submitted && (
              <div className="bg-green-50 border-l-4 border-green-400 p-4 mb-6 rounded-r-lg">
                <p className="text-sm text-green-800 font-medium">
                  ✓ Registration submitted successfully!
                </p>
              </div>
            )}

            <div className="space-y-6">
              {/* Name Field */}
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  placeholder="Enter your full name"
                />
                {errors.name && (
                  <p className="text-red-500 text-xs mt-1">{errors.name}</p>
                )}
              </div>

              {/* Email Field */}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  placeholder="your.email@example.com"
                />
                {errors.email && (
                  <p className="text-red-500 text-xs mt-1">{errors.email}</p>
                )}
              </div>

              {/* Phone Number Field */}
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-2">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  placeholder="10-digit phone number"
                />
                {errors.number && (
                  <p className="text-red-500 text-xs mt-1">{errors.number}</p>
                )}
                <p className="text-xs text-gray-500 mt-1">Format: 10 digits without spaces</p>
              </div>

              {/* Vacancy Selector */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Auction Team <span className="text-red-500">*</span>
                </label>

                <VacancySelector
                  selectedSpotId={hold?.spot.id ?? null}
                  onSelect={handleSelect}
                />

                {hold && (
                  <p className="text-sm text-green-700 mt-1">
                    Selected: {hold.spot.team_name} - Spot {hold.spot.spot_number}
                    <span className="ml-2 text-amber-700 font-medium">
                      · held for {formatRemaining(hold.until - now)}
                    </span>
                  </p>
                )}

                {errors.spot && (
                  <p className="text-red-500 text-xs mt-1">{errors.spot}</p>
                )}
              </div>
              {errors.form && (
                <p className="text-red-500 text-sm text-center">{errors.form}</p>
              )}

              {/* Submit Button */}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full disabled:opacity-60 disabled:cursor-wait bg-linear-to-r from-blue-600 to-indigo-600 text-white font-semibold py-3 px-6 rounded-lg hover:from-blue-700 hover:to-indigo-700 transform hover:scale-105 transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                {submitting ? "Registering…" : "Register Now"}
              </button>
            </div>
          </div>
        </div>

        {/* Footer Text */}
        <p className="text-center text-gray-600 text-sm mt-6">
          By registering, you agree to participate seriously and on time
        </p>
      </div>
    </div>
  );
}