"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  addParticipant,
  cancelBooking,
  freezeSpot,
  releaseHold,
  unfreezeSpot,
  type AddParticipantState,
} from "./actions";
import { ConfirmButton } from "./AdminClient";
import { PLATFORMS, handleRequired } from "@/lib/participant";

// Everything here is computed on the server (page.tsx), so this component
// never needs the clock or the database itself.
export interface BoardSeat {
  id: number;
  team: string;
  number: number;
  /** frozen = admin blocked it; nobody can pick it on the form until released. */
  status: "booked" | "held" | "frozen" | "free";
  heldLeft: string | null;
  participant: {
    name: string;
    email: string;
    phone: string;
    /** e.g. "Instagram" or "Other (Reddit)" */
    platform: string;
    handle: string | null;
    /** Profile link for X / Instagram handles, when one can be built safely. */
    handleUrl: string | null;
    registeredAt: string;
  } | null;
}

export interface BoardTeam {
  team: string;
  seats: BoardSeat[];
}

// ---------------------------------------------------------------------------
// Native modal <dialog>: the browser handles focus trapping, Esc, the backdrop
// and returning focus to the button that opened it.
// ---------------------------------------------------------------------------
function Modal({
  title,
  onClose,
  lightDismiss = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Close on a click outside. Off for forms, so a stray click can't lose typed data. */
  lightDismiss?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
      // React handles autoFocus itself instead of rendering the attribute,
      // so point showModal()'s initial focus at the right field by hand.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }

    // closedby="any" is not supported everywhere yet (e.g. Safari): fall back
    // to closing when both the press and the release happen outside the box.
    if (!lightDismiss || "closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [lightDismiss]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      {...(lightDismiss ? { closedby: "any" } : {})}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 shadow-2xl"
    >
      <div className="bg-linear-to-r from-blue-600 to-indigo-600 px-6 py-4">
        <h1 id={titleId} className="text-lg font-bold text-white">
          {title}
        </h1>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}

// ---------------------------------------------------------------------------
// Add participant
// ---------------------------------------------------------------------------
const inputClass =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none";

function AddParticipantDialog({
  teams,
  defaultSpotId,
  onClose,
}: {
  teams: BoardTeam[];
  defaultSpotId: number | null;
  onClose: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<AddParticipantState, FormData>(
    addParticipant,
    {
      ok: false,
      error: null,
      values: {
        spotId: defaultSpotId ? String(defaultSpotId) : "",
        name: "",
        email: "",
        phone: "",
        platform: "",
        platformOther: "",
        handle: "",
      },
    }
  );
  // Controlled so the "Other" and handle fields can react to it (and so it
  // survives React's automatic form reset after each submit).
  const [platform, setPlatform] = useState(state.values.platform);

  useEffect(() => {
    if (state.ok) formRef.current?.closest("dialog")?.close();
  }, [state]);

  // Frozen seats can be given to someone too (booking one unfreezes it).
  const freeTeams = teams
    .map((t) => ({
      team: t.team,
      seats: t.seats.filter((s) => s.status === "free" || s.status === "frozen"),
    }))
    .filter((t) => t.seats.length > 0);
  const preselected = teams.flatMap((t) => t.seats).find((s) => s.id === defaultSpotId);

  return (
    <Modal
      title={preselected ? `Add participant · ${preselected.team} Spot ${preselected.number}` : "Add participant"}
      onClose={onClose}
    >
      {freeTeams.length === 0 && !state.values.spotId ? (
        <p className="text-sm text-gray-600">
          No free seats right now. Cancel a booking or release a hold first.
        </p>
      ) : (
        <form ref={formRef} action={formAction} className="space-y-4">
          <div>
            <label htmlFor="add-spot" className="block text-sm font-medium text-gray-700 mb-1">
              Seat <span className="text-red-500">*</span>
            </label>
            <select
              id="add-spot"
              name="spotId"
              required
              defaultValue={state.values.spotId}
              className={inputClass}
            >
              <option value="" disabled>
                Choose a free seat
              </option>
              {freeTeams.map((t) => (
                <optgroup key={t.team} label={t.team}>
                  {t.seats.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t.team} · Spot {s.number}
                      {s.status === "frozen" ? " (frozen)" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="add-name" className="block text-sm font-medium text-gray-700 mb-1">
              Full name <span className="text-red-500">*</span>
            </label>
            <input
              id="add-name"
              name="name"
              required
              maxLength={100}
              autoComplete="off"
              data-autofocus
              defaultValue={state.values.name}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="add-email" className="block text-sm font-medium text-gray-700 mb-1">
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="add-email"
              name="email"
              type="email"
              required
              autoComplete="off"
              defaultValue={state.values.email}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="add-phone" className="block text-sm font-medium text-gray-700 mb-1">
              Phone <span className="text-red-500">*</span>
            </label>
            <input
              id="add-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              pattern="\d{10}"
              title="10 digits, no spaces"
              required
              autoComplete="off"
              defaultValue={state.values.phone}
              aria-describedby="add-phone-hint"
              className={inputClass}
            />
            <p id="add-phone-hint" className="text-xs text-gray-500 mt-1">
              10 digits without spaces
            </p>
          </div>

          <div>
            <label htmlFor="add-platform" className="block text-sm font-medium text-gray-700 mb-1">
              Came from <span className="text-red-500">*</span>
            </label>
            <select
              id="add-platform"
              name="platform"
              required
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className={inputClass}
            >
              <option value="" disabled>
                Choose a platform
              </option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {platform === "Other" && (
            <div>
              <label htmlFor="add-platform-other" className="block text-sm font-medium text-gray-700 mb-1">
                Which platform? <span className="text-red-500">*</span>
              </label>
              <input
                id="add-platform-other"
                name="platformOther"
                required
                maxLength={50}
                autoComplete="off"
                defaultValue={state.values.platformOther}
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="add-handle" className="block text-sm font-medium text-gray-700 mb-1">
              Handle{" "}
              {handleRequired(platform) ? (
                <span className="text-red-500">*</span>
              ) : (
                <span className="text-gray-400 font-normal">(optional)</span>
              )}
            </label>
            <input
              id="add-handle"
              name="handle"
              required={handleRequired(platform)}
              maxLength={100}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="@handle"
              defaultValue={state.values.handle}
              className={inputClass}
            />
          </div>

          {state.error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">
              {state.error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={(e) => e.currentTarget.closest("dialog")?.close()}
              className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait"
            >
              {pending ? "Adding…" : "Add participant"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** Header button: opens the add form with a seat picker. */
export function AddParticipantButton({ teams }: { teams: BoardTeam[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700"
      >
        + Add participant
      </button>
      {open && (
        <AddParticipantDialog teams={teams} defaultSpotId={null} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Participant details
// ---------------------------------------------------------------------------
function DetailsDialog({ seat, onClose }: { seat: BoardSeat; onClose: () => void }) {
  const p = seat.participant;
  return (
    <Modal title={`${seat.team} · Spot ${seat.number}`} onClose={onClose} lightDismiss>
      {p ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
          <dt className="text-gray-500">Name</dt>
          <dd className="font-semibold text-gray-800">{p.name}</dd>
          <dt className="text-gray-500">Email</dt>
          <dd>
            <a href={`mailto:${p.email}`} className="text-blue-700 underline break-all">
              {p.email}
            </a>
          </dd>
          <dt className="text-gray-500">Phone</dt>
          <dd>
            <a href={`tel:${p.phone}`} className="text-blue-700 underline">
              {p.phone}
            </a>
          </dd>
          <dt className="text-gray-500">Came from</dt>
          <dd className="text-gray-700">{p.platform}</dd>
          <dt className="text-gray-500">Handle</dt>
          <dd className="text-gray-700 break-all">
            {p.handle ? (
              p.handleUrl ? (
                <a href={p.handleUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">
                  @{p.handle}
                </a>
              ) : (
                `@${p.handle}`
              )
            ) : (
              "—"
            )}
          </dd>
          <dt className="text-gray-500">Registered</dt>
          <dd className="text-gray-700">{p.registeredAt}</dd>
        </dl>
      ) : (
        <p className="text-sm text-gray-600">
          This seat is marked as booked but has no registration attached (left over from the old
          form). Cancel it to free the seat.
        </p>
      )}

      <div className="flex justify-between gap-2 mt-6">
        <form action={cancelBooking}>
          <input type="hidden" name="spotId" value={seat.id} />
          <ConfirmButton
            message={`Cancel ${p ? `${p.name}'s booking` : "this booking"} (${seat.team} spot ${seat.number})? The seat becomes free again.`}
            className="px-4 py-2 rounded-lg border border-red-300 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            Cancel booking
          </ConfirmButton>
        </form>
        <form method="dialog">
          <button
            type="submit"
            data-autofocus
            className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm font-semibold hover:bg-gray-900"
          >
            Close
          </button>
        </form>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Seat board
// ---------------------------------------------------------------------------
export function SeatBoard({ teams }: { teams: BoardTeam[] }) {
  const [detailsId, setDetailsId] = useState<number | null>(null);
  const [addId, setAddId] = useState<number | null>(null);

  const allSeats = teams.flatMap((t) => t.seats);
  // Look the seat up from live props so the dialogs follow realtime refreshes;
  // if the seat changed state meanwhile (e.g. booking cancelled), the dialog closes.
  const detailsSeat = allSeats.find((s) => s.id === detailsId && s.status === "booked");

  return (
    <>
      <div className="space-y-3">
        {teams.map(({ team, seats }) => (
          <div key={team} className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="w-16 font-bold text-gray-700">{team}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              {seats.map((s) => {
                if (s.status === "booked") {
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setDetailsId(s.id)}
                      className="text-left rounded-lg border border-green-400 bg-green-50 px-3 py-2 text-xs hover:shadow-md hover:bg-green-100 transition"
                    >
                      <div className="font-semibold text-gray-700">Spot {s.number}</div>
                      <div className="truncate text-green-800">
                        {s.participant ? s.participant.name : "Booked — no registration"}
                      </div>
                      {s.participant && (
                        <div className="truncate text-gray-500">{s.participant.phone}</div>
                      )}
                    </button>
                  );
                }
                if (s.status === "held") {
                  return (
                    <div
                      key={s.id}
                      className="rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-gray-700">Spot {s.number}</div>
                        <div className="text-amber-700">On hold · {s.heldLeft} left</div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <form action={releaseHold}>
                          <input type="hidden" name="spotId" value={s.id} />
                          <ConfirmButton
                            message={`Release the hold on ${team} spot ${s.number}?`}
                            className="text-amber-800 underline hover:text-amber-900"
                          >
                            Release
                          </ConfirmButton>
                        </form>
                        <form action={freezeSpot}>
                          <input type="hidden" name="spotId" value={s.id} />
                          <ConfirmButton
                            message={`Freeze ${team} spot ${s.number}? The person holding it right now loses it.`}
                            className="text-sky-700 underline hover:text-sky-900"
                          >
                            Freeze
                          </ConfirmButton>
                        </form>
                      </div>
                    </div>
                  );
                }
                if (s.status === "frozen") {
                  return (
                    <div
                      key={s.id}
                      className="rounded-lg border border-sky-400 bg-sky-50 px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-gray-700">Spot {s.number}</div>
                        <div className="text-sky-700 font-medium">❄ Frozen</div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <form action={unfreezeSpot}>
                          <input type="hidden" name="spotId" value={s.id} />
                          <button type="submit" className="text-sky-800 underline hover:text-sky-950">
                            Unfreeze
                          </button>
                        </form>
                        <button
                          type="button"
                          onClick={() => setAddId(s.id)}
                          className="text-blue-600 underline hover:text-blue-800"
                        >
                          Assign
                        </button>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={s.id}
                    className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs flex items-center justify-between gap-2 hover:border-blue-400 transition"
                  >
                    <button
                      type="button"
                      onClick={() => setAddId(s.id)}
                      className="text-left flex-1"
                    >
                      <div className="font-semibold text-gray-700">Spot {s.number}</div>
                      <div className="text-blue-600 font-medium">+ Add participant</div>
                    </button>
                    <form action={freezeSpot}>
                      <input type="hidden" name="spotId" value={s.id} />
                      <button
                        type="submit"
                        title={`Freeze ${team} spot ${s.number} so nobody can pick it`}
                        className="text-sky-700 underline hover:text-sky-900"
                      >
                        Freeze
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {detailsSeat && <DetailsDialog seat={detailsSeat} onClose={() => setDetailsId(null)} />}
      {addId !== null && (
        <AddParticipantDialog teams={teams} defaultSpotId={addId} onClose={() => setAddId(null)} />
      )}
    </>
  );
}
