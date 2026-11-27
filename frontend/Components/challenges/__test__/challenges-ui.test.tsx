import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import ChallengeCard from "../ChallengeCard";
import LeaderboardList from "../LeaderboardList";
import PrizeLadder from "../PrizeLadder";
import Podium from "../Podium";
import type { ChallengeCard as Card, LeaderboardView } from "@/lib/api/challenges";

const NOW = Date.parse("2026-03-01T10:00:00Z");

const card = (over: Partial<Card> = {}): Card => ({
  id: "c1",
  title: "NECO Maths Challenge",
  cadence: "monthly",
  examType: "neco",
  subject: "mathematics",
  theme: "gold",
  status: "scheduled",
  registrationOpensAt: null,
  startsAt: "2026-03-01T09:00:00Z",
  endsAt: "2026-03-01T12:00:00Z",
  durationMinutes: 30,
  questionCount: 20,
  participantCount: 42,
  maxParticipants: null,
  minTier: null,
  prizes: [{ rank: 1, title: "₦50,000 cash", amountNaira: 50000 }],
  prizePoolNaira: 50000,
  recommended: true,
  myEntry: null,
  ...over,
});

describe("ChallengeCard", () => {
  test("a challenge inside its window shows LIVE, time left, the prize pool and a join call to action", () => {
    render(<ChallengeCard card={card()} nowMs={NOW} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/dashboard/challenges/c1");
    expect(screen.getByText("LIVE")).toBeInTheDocument();
    expect(screen.getByText(/ends in 2h 00m/i)).toBeInTheDocument();
    expect(screen.getByText(/₦50,000 in prizes/)).toBeInTheDocument();
    expect(screen.getByText("Join now")).toBeInTheDocument();
    expect(screen.getByText("For you")).toBeInTheDocument();
  });

  test("an upcoming challenge counts down and offers to reserve a spot", () => {
    render(<ChallengeCard card={card({ startsAt: "2026-03-03T10:00:00Z", endsAt: "2026-03-03T12:00:00Z" })} nowMs={NOW} />);
    expect(screen.getByText(/starts in 2d 0h/i)).toBeInTheDocument();
    expect(screen.getByText("Reserve my spot")).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).not.toBeInTheDocument();
  });

  test("changes its call to action to match where the student is", () => {
    const { rerender } = render(<ChallengeCard card={card({ myEntry: { status: "joined", score: null, rank: null, prizeRank: null, startedAt: null, deadlineAt: null } })} nowMs={NOW} />);
    expect(screen.getByText("Start now")).toBeInTheDocument();
    rerender(<ChallengeCard card={card({ myEntry: { status: "in_progress", score: null, rank: null, prizeRank: null, startedAt: null, deadlineAt: null } })} nowMs={NOW} />);
    expect(screen.getByText("Continue attempt")).toBeInTheDocument();
    rerender(<ChallengeCard card={card({ status: "completed", myEntry: { status: "submitted", score: 17, rank: 2, prizeRank: 2, startedAt: null, deadlineAt: null } })} nowMs={NOW} />);
    expect(screen.getByText("You placed 2nd")).toBeInTheDocument();
  });

  test("marks a full challenge", () => {
    render(<ChallengeCard card={card({ maxParticipants: 42 })} nowMs={NOW} />);
    expect(screen.getByText("Full")).toBeInTheDocument();
  });
});

describe("PrizeLadder", () => {
  test("lists prizes in order with medals, cash values and the payout note", () => {
    render(<PrizeLadder prizes={[{ rank: 1, title: "₦50,000 cash", amountNaira: 50000 }, { rank: 2, title: "Premium for a year" }]} note="Paid within 7 days." highlightRank={2} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("🥇")).toBeInTheDocument();
    expect(within(items[0]).getByText("₦50,000", { selector: "span" })).toBeInTheDocument();
    expect(items[1]).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("Paid within 7 days.")).toBeInTheDocument();
  });

  test("renders nothing when there are no prizes", () => {
    const { container } = render(<PrizeLadder prizes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("LeaderboardList", () => {
  const data: LeaderboardView = {
    hidden: false,
    final: false,
    total: 5,
    entries: [
      { rank: 1, name: "Ada O.", avatarUrl: null, score: 18, timeTakenSec: 600, isMe: false, prizeRank: null },
      { rank: 2, name: "Bayo L.", avatarUrl: null, score: 17, timeTakenSec: 725, isMe: true, prizeRank: null },
    ],
    me: { rank: 2, score: 17, timeTakenSec: 725 },
  };

  test("shows each student with score and time, and highlights me", () => {
    render(<LeaderboardList data={data} />);
    const rows = screen.getAllByTestId("leaderboard-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[1]).getByText("YOU")).toBeInTheDocument();
    expect(rows[1]).toHaveAttribute("aria-current", "true");
    expect(within(rows[1]).getByText("12m 05s")).toBeInTheDocument();
    expect(screen.getByText(/live · 5 finished/i)).toBeInTheDocument();
  });

  test("tells me where I am when I'm outside the visible list", () => {
    render(<LeaderboardList data={{ ...data, entries: [data.entries[0]], me: { rank: 14, score: 9, timeTakenSec: 900 } }} />);
    expect(screen.getByText("#14")).toBeInTheDocument();
  });

  test("keeps a surprise leaderboard secret", () => {
    render(<LeaderboardList data={{ hidden: true, final: false, total: 0, entries: [], me: null }} />);
    expect(screen.getByText(/standings are a surprise/i)).toBeInTheDocument();
    expect(screen.queryByTestId("leaderboard-row")).not.toBeInTheDocument();
  });

  test("invites the first finisher when the board is empty", () => {
    render(<LeaderboardList data={{ hidden: false, final: false, total: 0, entries: [], me: null }} />);
    expect(screen.getByText(/be the first on the board/i)).toBeInTheDocument();
  });
});

describe("Podium", () => {
  test("puts first place in the middle, flanked by second and third", () => {
    const entry = (rank: number, name: string) => ({ rank, name, avatarUrl: null, score: 20 - rank, timeTakenSec: 1, isMe: false, prizeRank: null });
    render(<Podium entries={[entry(1, "Ada O."), entry(2, "Bayo L."), entry(3, "Chika E.")]} />);
    const names = within(screen.getByRole("group", { name: "Podium" })).getAllByText(/\.$/).map((n) => n.textContent);
    expect(names).toEqual(["Bayo L.", "Ada O.", "Chika E."]);
  });
});
