// Animated input state the player eases toward its target each frame.
// x and y offset the drone's eyes; key, wheel and press light the controls;
// turn rotates the dial.
export interface Pose {
  x: number;
  y: number;
  key: number;
  wheel: number;
  turn: number;
  press: number;
}

export type Channel = keyof Pose;

// A point on the stage in fractions of its width and height.
export interface StagePoint {
  x: number;
  y: number;
}

// Screen box of the carton QR in stage fractions, and the job it links to.
export interface QrBox extends StagePoint {
  width: number;
  height: number;
  job: number;
}
