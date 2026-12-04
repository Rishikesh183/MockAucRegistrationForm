import type { Metadata } from "next";

const WHATSAPP_GROUP_URL =
  "https://chat.whatsapp.com/Et9qS4iPiYHA2JkHH30k9f?s=cl&p=a&iam=2";

export const metadata: Metadata = {
  title: "Registration complete – Mock Auction",
};

export default async function RegisteredPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string; spot?: string }>;
}) {
  const { team, spot } = await searchParams;
  // Only show values that look like ours (it's just a URL anyone can type).
  const teamName = team && /^[A-Za-z]{1,10}$/.test(team) ? team : null;
  const spotNumber = spot && /^\d{1,2}$/.test(spot) ? spot : null;

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 text-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-linear-to-r from-blue-600 to-indigo-600 px-8 py-6">
            <h1 className="text-3xl font-bold text-white text-center">
              You&apos;re registered!
            </h1>
            <p className="text-blue-100 text-center mt-2 text-sm">Mock Auction</p>
          </div>

          <div className="px-8 py-8 space-y-6">
            <div className="bg-green-50 border-l-4 border-green-400 p-4 rounded-r-lg">
              <p className="text-sm text-green-800 font-medium">
                ✓ Registration submitted successfully
              </p>
              {teamName && spotNumber && (
                <p className="text-sm text-green-700 mt-1">
                  Your spot: <span className="font-semibold">{teamName}</span> – Spot {spotNumber}
                </p>
              )}
            </div>

            <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-lg">
              <p className="text-base text-amber-900 font-bold">
                One last step — this is mandatory
              </p>
              <p className="text-sm text-amber-800 mt-1">
                Please join the WhatsApp group. All auction updates, timings and
                instructions are shared only there.
              </p>
            </div>

            <a
              href={WHATSAPP_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-3 w-full bg-[#25D366] text-white font-semibold py-4 px-6 rounded-lg hover:bg-[#1ebe5a] shadow-lg hover:shadow-xl transition-all"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.2 4.24-9.43 9.45-9.43 2.52 0 4.89.98 6.67 2.77a9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.44-9.44 9.44m8.03-17.47A11.28 11.28 0 0 0 12.05.7C5.8.7.7 5.79.7 12.05c0 2 .52 3.95 1.52 5.67L.6 23.6l6.03-1.58a11.33 11.33 0 0 0 5.42 1.38h.01c6.26 0 11.35-5.09 11.35-11.35 0-3.03-1.18-5.88-3.33-8.02" />
              </svg>
              Join the WhatsApp group
            </a>

            <p className="text-xs text-gray-500 text-center break-all">
              Button not working? Open this link:{" "}
              <a href={WHATSAPP_GROUP_URL} className="text-blue-600 underline">
                {WHATSAPP_GROUP_URL}
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
