"use client";

// Shown instead of Next.js's blank "Application error" screen, with the
// actual reason, so problems on a phone can be reported and fixed.
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 py-12 px-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-xl p-8">
        <h1 className="text-xl font-bold text-red-700 mb-2">Something went wrong</h1>
        <p className="text-sm text-gray-600 mb-3">
          Please try again. If it keeps happening, send this to the organiser:
        </p>
        <pre className="text-xs bg-gray-100 rounded p-3 whitespace-pre-wrap break-all mb-4">
          {error.message || "Unknown error"}
          {error.digest ? `\nRef: ${error.digest}` : ""}
        </pre>
        <button
          type="button"
          onClick={reset}
          className="w-full bg-blue-600 text-white font-semibold py-3 rounded-lg hover:bg-blue-700"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
