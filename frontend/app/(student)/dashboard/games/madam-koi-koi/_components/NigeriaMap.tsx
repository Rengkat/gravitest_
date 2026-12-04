"use client";

import type { KoiMap, KoiView } from "@/lib/api/games";

// The map, drawn from the server's real region boundaries (nothing about the geography is
// hard-coded here). Visual states mirror the prototype's CSS classes:
//   visited        states already played
//   zone-hint      the zone the current sighting is in
//   candidate      one of the answer options (glows; tappable to answer directly)
//   correct-reveal / wrong-reveal   the result, with the pin dropped on the right state

export function NigeriaMap({
  map,
  view,
  visited,
  mode,
  correctKey,
  chosenKey,
  canPick,
  onPick,
}: {
  map: KoiMap;
  view: KoiView;
  visited: string[];
  mode: "intro" | "peek" | "reveal";
  correctKey: string | null;
  chosenKey: string | null;
  canPick: boolean;
  onPick: (key: string) => void;
}) {
  const reveal = mode === "reveal";
  const candidates = new Set(view.choices.map((c) => c.key));
  const visitedSet = new Set(visited);
  const pin = reveal && correctKey ? map.regions.find((r) => r.key === correctKey) : null;

  return (
    <div className="nigeria-map">
      <svg viewBox={map.viewBox} xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Map of Nigeria">
        {map.regions.map((r) => {
          const cls = ["ng-state", `zone-${r.zone}`];
          const isVisited = visitedSet.has(r.key);
          if (isVisited) cls.push("visited");
          if (!reveal) {
            if (r.zone === view.zone && !isVisited) cls.push("zone-hint");
            if (candidates.has(r.key)) cls.push("candidate");
          } else {
            if (r.key === correctKey) cls.push("correct-reveal");
            else if (r.key === chosenKey) cls.push("wrong-reveal");
          }
          const pickable = !reveal && canPick && candidates.has(r.key);
          return (
            <path
              key={r.key}
              id={`ngs-${r.key}`}
              className={cls.join(" ")}
              d={r.d}
              data-name={r.name}
              role={pickable ? "button" : undefined}
              tabIndex={pickable ? 0 : -1}
              aria-label={r.name}
              onClick={pickable ? () => onPick(r.key) : undefined}
              onKeyDown={
                pickable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPick(r.key);
                      }
                    }
                  : undefined
              }
            />
          );
        })}
        {pin && (
          <g id="ng-pin-group" transform={`translate(${pin.cx},${pin.cy})`}>
            <g className="map-pin-drop">
              <path
                d="M0,-24 C-6.5,-24 -12,-18.5 -12,-12 C-12,-3 0,10 0,10 C0,10 12,-3 12,-12 C12,-18.5 6.5,-24 0,-24 Z"
                fill="#f5c518"
                stroke="#060e1f"
                strokeWidth="1.3"
              />
              <circle cx="0" cy="-12" r="4.2" fill="#060e1f" />
              <text x="0" y="-30" textAnchor="middle" fontSize="15" fontWeight="800" fill="#060e1f" stroke="#060e1f" strokeWidth="4" paintOrder="stroke" fontFamily="Poppins,sans-serif">
                {pin.name}
              </text>
              <text x="0" y="-30" textAnchor="middle" fontSize="15" fontWeight="800" fill="#f5c518" fontFamily="Poppins,sans-serif">
                {pin.name}
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
