"use client"
import VacancySelector from "@/components/vacancySelector";
import {
  PLATFORMS,
  handleRequired,
  validateParticipant,
} from "@/lib/participant";
import {
  BOOKING_ERROR_MESSAGES,
  confirmBooking,
  getMyHold,
  holdSpot,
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
  const [platform, setPlatform] = useState("");
  const [platformOther, setPlatformOther] = useState("");
  const [handle, setHandle] = useState("");
  const [agreed, setAgreed] = useState(false);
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

  // After a refresh, pick up the seat this tab was already holding,
  // with its original countdown (refreshing does not reset the 5 minutes).
  useEffect(() => {
    let cancelled = false;
    getMyHold().then((existing) => {
      if (cancelled || !existing) return;
      setHold((current) => current ?? existing);
      setNow(serverNow());
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Hide a field's error as soon as the user edits that field.
  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const validateForm = (): Record<string, string> => {
    const newErrors = validateParticipant({
      name,
      email,
      phone: phoneNumber,
      platform,
      platformOther,
      handle,
    });
    if (!agreed) newErrors.terms = "Please confirm you agree to the terms";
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
      platform,
      platformOther,
      handle,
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
      setPlatform("");
      setPlatformOther("");
      setHandle("");
      setAgreed(false);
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
                  <ul className="text-xs text-amber-700 mt-1 space-y-1 list-disc pl-4">
                    <li>Play only if you are available.</li>
                    <li>
                      Auction date: <strong>6th or 13th December</strong> — the final date
                      depends on when the auction list comes out.
                    </li>
                    <li>
                      The auction will be <strong>streamed live on YouTube</strong>. Register
                      only if you agree to these terms.
                    </li>
                  </ul>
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
                  onChange={(e) => { setName(e.target.value); clearError("name"); }}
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
                  onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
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
                  onChange={(e) => { setPhoneNumber(e.target.value); clearError("phone"); }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  placeholder="10-digit phone number"
                />
                {errors.phone && (
                  <p className="text-red-500 text-xs mt-1">{errors.phone}</p>
                )}
                <p className="text-xs text-gray-500 mt-1">Format: 10 digits without spaces</p>
              </div>

              {/* Platform */}
              <fieldset>
                <legend className="block text-sm font-medium text-gray-700 mb-2">
                  Which platform did you come from? <span className="text-red-500">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {PLATFORMS.map((p) => (
                    <label
                      key={p}
                      className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-500 ${
                        platform === p ? "border-blue-500 bg-blue-50" : "border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="platform"
                        value={p}
                        checked={platform === p}
                        onChange={() => { setPlatform(p); clearError("platform"); clearError("handle"); }}
                        className="accent-blue-600"
                      />
                      {p}
                    </label>
                  ))}
                </div>
                {errors.platform && (
                  <p className="text-red-500 text-xs mt-1">{errors.platform}</p>
                )}
              </fieldset>

              {platform === "Other" && (
                <div>
                  <label htmlFor="platform-other" className="block text-sm font-medium text-gray-700 mb-2">
                    Please mention the platform <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="platform-other"
                    type="text"
                    maxLength={50}
                    value={platformOther}
                    onChange={(e) => { setPlatformOther(e.target.value); clearError("platformOther"); }}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    placeholder="e.g. Reddit, Discord, a friend"
                  />
                  {errors.platformOther && (
                    <p className="text-red-500 text-xs mt-1">{errors.platformOther}</p>
                  )}
                </div>
              )}

              {/* Handle */}
              {platform && (
                <div>
                  <label htmlFor="handle" className="block text-sm font-medium text-gray-700 mb-2">
                    Your {platform === "Other" ? "" : `${platform} `}handle{" "}
                    {handleRequired(platform) ? (
                      <span className="text-red-500">*</span>
                    ) : (
                      <span className="text-gray-400 font-normal">(optional)</span>
                    )}
                  </label>
                  <input
                    id="handle"
                    type="text"
                    maxLength={100}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={handle}
                    onChange={(e) => { setHandle(e.target.value); clearError("handle"); }}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    placeholder="@yourhandle"
                  />
                  {errors.handle && (
                    <p className="text-red-500 text-xs mt-1">{errors.handle}</p>
                  )}
                </div>
              )}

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
              {/* Terms */}
              <div>
                <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => { setAgreed(e.target.checked); clearError("terms"); }}
                    className="mt-0.5 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    I&apos;m available on 6th or 13th December and I agree to the auction being
                    streamed live on YouTube. <span className="text-red-500">*</span>
                  </span>
                </label>
                {errors.terms && (
                  <p className="text-red-500 text-xs mt-1">{errors.terms}</p>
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