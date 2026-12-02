import { useId, useState, type CSSProperties } from "react";
import { Clock3, Radio, TrainFront, UserRound } from "lucide-react";

export type RelativityExample = "light" | "clocks";
export const relativityTitle = {
  light: "A ball and a beam in two frames",
  clocks: "Two clocks, two paths",
};

const number = new Intl.NumberFormat("en");
const phases = ["Start", "Journey", "Reunion"];
const trainPath = [[35, 94], [184, 27], [333, 94]];
const platformPath = [[35, 94], [184, 94], [333, 94]];

export function getRelativityExample(html: string): RelativityExample | undefined {
  if (/id=["']rail-prediction["']/.test(html)) return "light";
  if (/id=["']elapsed-watch-practice["']/.test(html)) return "clocks";
}

export function RelativityScene({ example }: { example: RelativityExample }) {
  return example === "light" ? <LightScene /> : <ClockScene />;
}

function LightScene() {
  const [throwSpeed, setThrowSpeed] = useState(5);
  const slider = useId();
  const ground = 20 + throwSpeed; // Ordinary train speeds make the relativistic correction negligible.
  const lightBack = throwSpeed < 0;
  return <div className="relativity-scene" dir="ltr" lang="en">
    <figure className="relativity-board relativity-rails" aria-label="Ball and light speeds in the train and platform frames">
      <MotionLane icon={<TrainFront size={18} aria-hidden="true" />} label="On the train" velocity={throwSpeed} lightBack={lightBack} />
      <MotionLane icon={<UserRound size={18} aria-hidden="true" />} label="On the platform" velocity={ground} lightBack={lightBack} />
    </figure>
    <div className="relativity-control">
      <label htmlFor={slider}>Ball speed on the train</label><output>{number.format(throwSpeed)} m/s</output>
      <input id={slider} type="range" min={-25} max={25} step={5} value={throwSpeed}
        aria-valuetext={throwSpeed === 0 ? "stationary" : `${number.format(Math.abs(throwSpeed))} m/s ${lightBack ? "backward" : "forward"}`}
        onChange={(event) => setThrowSpeed(Number(event.target.value))} />
    </div>
    <output className="relativity-result" aria-live="polite">
      {ground === 0 ? "The ball is stationary relative to the platform." : ground > 0 ? "The ball moves forward relative to the platform." : "The ball moves backward relative to the platform."}
      {" "}Light travels at the same speed in both frames.
    </output>
  </div>;
}

function MotionLane({ icon, label, velocity, lightBack }: { icon: React.ReactNode; label: string; velocity: number; lightBack: boolean }) {
  const direction = velocity === 0 ? "stationary" : velocity > 0 ? "forward" : "backward";
  return <div className="relativity-lane">
    <span className="relativity-lane-label">{icon}{label}</span>
    <div className="relativity-lane-model">
      <span className="relativity-token ball">Ball</span>
      <span className="relativity-vector" data-direction={velocity === 0 ? "still" : velocity > 0 ? "right" : "left"}
        style={{ "--vector": `${12 + Math.abs(velocity) * 2}px` } as CSSProperties} aria-hidden="true" />
      <strong className="relativity-reading">{velocity === 0 ? direction : `${number.format(Math.abs(velocity))} m/s, ${direction}`}</strong>
      <span className="relativity-token light"><Radio size={16} aria-hidden="true" />Light</span>
      <span className="relativity-vector light" data-direction={lightBack ? "left" : "right"} aria-hidden="true" />
      <strong className="relativity-reading"><bdi dir="ltr">c</bdi>, {lightBack ? "backward" : "forward"}</strong>
    </div>
  </div>;
}

function ClockScene() {
  const [phase, setPhase] = useState(0);
  const slider = useId();
  const [trainX, trainY] = trainPath[phase];
  const [platformX, platformY] = platformPath[phase];
  return <div className="relativity-scene" dir="ltr" lang="en">
    <figure className="relativity-board clock-journey" aria-label="Each clock’s path from departure to reunion">
      <svg viewBox="0 0 368 124" role="img" aria-label="The train clock follows the curved path. The platform clock follows the straight path.">
        <line x1="35" y1="94" x2="333" y2="94" className="clock-path platform" />
        <path d="M35 94Q91 27 184 27T333 94" className="clock-path train" />
        <circle cx="35" cy="94" r="3" className="clock-station" /><circle cx="333" cy="94" r="3" className="clock-station" />
        <circle r="8" className="clock-point train" style={{ transform: `translate(${trainX}px,${trainY}px)` }} />
        <circle r="5" className="clock-point platform" style={{ transform: `translate(${platformX}px,${platformY}px)` }} />
      </svg>
      <div className="clock-readings" aria-live="polite">
        <div><TrainFront size={17} aria-hidden="true" /><span>Train</span><strong>{["0:00", "On board", "15 minutes"][phase]}</strong></div>
        <div><Clock3 size={17} aria-hidden="true" /><span>Platform</span><strong>{["0:00", "On platform", "Platform time"][phase]}</strong></div>
      </div>
    </figure>
    <div className="relativity-control">
      <label htmlFor={slider}>Journey stage</label><output>{phases[phase]}</output>
      <input id={slider} aria-valuetext={phases[phase]} style={{ direction: "ltr" }} type="range" min={0} max={2} value={phase}
        onChange={(event) => setPhase(Number(event.target.value))} />
    </div>
    <output className="relativity-result" aria-live="polite">
      {["Both clocks start together.", "Each clock follows its own path.", "Only the train clock measured 15 minutes."][phase]}
    </output>
  </div>;
}
