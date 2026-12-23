"use client";

import { ArrowLeft, Moon, Pause, Play, RotateCcw, SkipBack, SkipForward, Sun } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  writeArchitectureLink,
  type ArchitectureLink,
  type ArchitectureView,
} from "@/lib/architecture/deep-link";
import type { ArchitectureLayout } from "@/lib/architecture/layout";
import type { ArchitectureData } from "@/lib/architecture/types";
import { routes } from "@/lib/navigation";
import { ArchitectureMap } from "./architecture-map";
import { NodeDetails } from "./node-details";
import { TechStack } from "./tech-stack";

const VIEWS: { id: ArchitectureView; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "concepts", label: "Concepts" },
  { id: "stack", label: "Tech stack" },
];

/** Long enough to read the caption at an unhurried pace. */
const readingTime = (text: string) => 2_600 + text.length * 42;

/**
 * A media query as state. The server answers `whileUnknown`, which is chosen so
 * that nothing moves before the reader's own setting is known.
 */
function useMediaQuery(query: string, whileUnknown: boolean) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => whileUnknown,
  );
}

export function ArchitecturePage({
  data,
  layout,
  link,
}: {
  data: ArchitectureData;
  layout: ArchitectureLayout;
  link: ArchitectureLink;
}) {
  const [view, setView] = useState(link.view);
  const [flowId, setFlowId] = useState(link.flow);
  const [step, setStep] = useState(() => {
    if (link.step !== null || !link.node) return link.step ?? 0;
    const visits = data.flows.find(({ id }) => id === link.flow)!.steps;
    return Math.max(0, visits.findIndex(({ nodes }) => nodes.includes(link.node!)));
  });
  const [conceptId, setConceptId] = useState(link.concept);
  const [selected, setSelected] = useState(link.node);
  // Until the reader presses something, the page plays unless a link pointed at
  // one place in it or the system asks for reduced motion.
  const [playback, setPlayback] = useState<"auto" | "playing" | "paused">(
    link.step !== null || link.node ? "paused" : "auto",
  );
  const [chosenTheme, setChosenTheme] = useState<"light" | "dark" | null>(null);

  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", true);
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)", false);
  const dark = chosenTheme ? chosenTheme === "dark" : systemDark;
  const playing = playback === "playing" || (playback === "auto" && !reducedMotion);

  const flow = data.flows.find(({ id }) => id === flowId)!;
  const current = flow.steps[step];
  const concept = data.concepts.find(({ id }) => id === conceptId)!;

  /** Moves the player; an open panel follows it to the step's main node. */
  const goTo = useCallback(
    (target: number) => {
      const next = (target + flow.steps.length) % flow.steps.length;
      setStep(next);
      setSelected((open) => (open ? flow.steps[next].nodes[0] : null));
    },
    [flow],
  );

  useEffect(() => {
    if (view !== "play" || !playing) return;
    const timer = setTimeout(() => goTo(step + 1), readingTime(current.caption));
    return () => clearTimeout(timer);
  }, [current, goTo, playing, step, view]);

  // The step is in the address only while the player stands on it: a link to a
  // step opens paused, and a page that is playing is not a link to one.
  useEffect(() => {
    const address = writeArchitectureLink({
      view,
      flow: flowId,
      step: playing ? null : step,
      node: selected,
      concept: conceptId,
    });
    // The router's own state goes back in with it. Without it Next.js treats the
    // call as a navigation and renders the whole tree again on every step.
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + address,
    );
  }, [conceptId, flowId, playing, selected, step, view]);

  // Where the map is wider than its box, bring the step's main node into view.
  // Only the map's own sideways scroll moves, and only if the node is outside.
  const mainNode = view === "play" ? current.nodes[0] : concept.nodes[0];
  useEffect(() => {
    if (view === "stack") return;
    const map = document.querySelector<HTMLElement>(".arch-map");
    const node = map?.querySelector(`[data-node="${mainNode}"]`);
    if (!map || !node) return;
    const frame = map.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    if (box.left >= frame.left && box.right <= frame.right) return;
    map.scrollBy({
      left: box.left + box.width / 2 - (frame.left + frame.width / 2),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [mainNode, reducedMotion, view]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Focus goes back to the node only if closing would lose it.
      if (document.activeElement?.closest(".arch-details")) {
        document
          .querySelector<SVGGElement>(`[data-node="${selected}"]`)
          ?.focus({ preventScroll: true });
      }
      setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  function selectNode(nodeId: string) {
    setSelected(nodeId);
    if (view !== "play") return;
    setPlayback("paused");
    if (current.nodes.includes(nodeId)) return;
    const visit = flow.steps.findIndex(({ nodes }) => nodes.includes(nodeId));
    if (visit >= 0) setStep(visit);
  }

  function pressStep(target: number) {
    setPlayback("paused");
    goTo(target);
  }

  // The panel opens on the side away from its node, so it never covers it.
  const box = selected ? layout.nodes[selected] : null;
  const side =
    view === "play" && box && box.x + box.width / 2 > layout.width / 2 ? "left" : "right";

  return (
    <div className={`arch arch-view-${view}`} data-theme={dark ? "dark" : "light"} dir="ltr" lang="en">
      <header className="arch-header">
        <a className="arch-icon-button" href={routes.admin} aria-label="Back to administration">
          <ArrowLeft size={18} aria-hidden="true" />
        </a>
        <h1>How Shalomut works</h1>
        <nav aria-label="Views">
          {VIEWS.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              className="arch-tab"
              aria-pressed={view === id}
              onClick={() => {
                setView(id);
                setSelected(null);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="arch-icon-button"
          onClick={() => setChosenTheme(dark ? "light" : "dark")}
          aria-label={dark ? "Use the light theme" : "Use the dark theme"}
        >
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
      </header>

      {view === "play" ? (
        <div className="arch-choices" role="group" aria-label="Flows">
          {data.flows.map(({ id, title }) => (
            <button
              type="button"
              key={id}
              className="arch-choice"
              aria-pressed={id === flowId}
              onClick={() => {
                setFlowId(id);
                setStep(0);
                setSelected(null);
              }}
            >
              {title}
            </button>
          ))}
          <p>{flow.about}</p>
        </div>
      ) : null}

      {view === "concepts" ? (
        <div className="arch-choices" role="group" aria-label="Concepts">
          {data.concepts.map(({ id, name }) => (
            <button
              type="button"
              key={id}
              className="arch-choice"
              aria-pressed={id === conceptId}
              onClick={() => {
                setConceptId(id);
                setSelected(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}

      {view === "stack" ? (
        <TechStack data={data} onSelect={selectNode} />
      ) : (
        <ArchitectureMap
          data={data}
          layout={layout}
          activeNodes={view === "play" ? current.nodes : concept.nodes}
          activeEdges={view === "play" ? current.edges : []}
          doneNodes={view === "play" ? flow.steps.slice(0, step).flatMap(({ nodes }) => nodes) : []}
          labels={view === "play" ? layout.labels[flowId][step] : []}
          stepNumber={view === "play" ? step + 1 : undefined}
          selected={selected}
          moving={!reducedMotion}
          onSelect={selectNode}
        />
      )}

      {view === "concepts" ? (
        <aside className="arch-panel arch-panel-right arch-concept" aria-label="Chosen concept">
          <div className="arch-panel-body" key={concept.id} tabIndex={0} role="group" aria-label={concept.name}>
            <h2>{concept.name}</h2>
            <p>{concept.what}</p>
            <section>
              <h3>How it works here</h3>
              <p>{concept.how}</p>
            </section>
            {concept.why ? (
              <section>
                <h3>Why</h3>
                <p>{concept.why}</p>
              </section>
            ) : null}
            <section>
              <h3>Files</h3>
              <ul>
                {concept.files.map((file) => (
                  <li key={file}>
                    <code>{file}</code>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </aside>
      ) : null}

      {selected ? (
        <NodeDetails data={data} nodeId={selected} side={side} onClose={() => setSelected(null)} />
      ) : null}

      {view === "play" ? (
        <section className="arch-player" aria-label="Player">
          <div className="arch-controls">
            <button type="button" onClick={() => pressStep(step - 1)} aria-label="Previous step">
              <SkipBack size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="arch-play-button"
              onClick={() => setPlayback(playing ? "paused" : "playing")}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => pressStep(step + 1)} aria-label="Next step">
              <SkipForward size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                goTo(0);
                setPlayback("playing");
              }}
              aria-label="Replay from the start"
            >
              <RotateCcw size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="arch-caption" aria-live={playing ? "off" : "polite"}>
            <h2>
              <span>
                {step + 1}/{flow.steps.length}
              </span>{" "}
              {current.title}
            </h2>
            <p>{current.caption}</p>
          </div>
          <ol className="arch-timeline" aria-label="Steps">
            {flow.steps.map(({ title }, index) => (
              <li key={title}>
                <button
                  type="button"
                  className={index < step ? "arch-dot-done" : undefined}
                  aria-label={`Step ${index + 1}: ${title}`}
                  aria-current={index === step ? "step" : undefined}
                  onClick={() => pressStep(index)}
                />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
