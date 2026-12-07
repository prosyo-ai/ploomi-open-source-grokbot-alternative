/** Two eyes of one size, placed by their centres in the avatar's own view box. */
export interface AvatarEyes {
  readonly width: number;
  readonly height: number;
  readonly leftCx: number;
  readonly rightCx: number;
  readonly cy: number;
}
