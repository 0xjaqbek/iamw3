import type { FaceDetection } from "@/types";

export type FaceLayout =
  | "single"
  | "horizontal"
  | "vertical"
  | "triangle"
  | "grid"
  | "row";

export interface LayoutResult {
  layout: FaceLayout;
  labeledFaces: LabeledFace[];
}

export interface LabeledFace {
  face: FaceDetection;
  label: string;
  slotPosition: { row: number; col: number };
}

export function detectFaceLayout(faces: FaceDetection[]): LayoutResult {
  if (faces.length === 0) {
    return { layout: "single", labeledFaces: [] };
  }

  const sorted = [...faces]
    .sort((a, b) => b.width * b.height - a.width * a.height)
    .slice(0, 4);

  if (sorted.length === 1) {
    return buildSingleLayout(sorted[0]);
  }

  if (sorted.length === 2) {
    return buildTwoFaceLayout(sorted);
  }

  if (sorted.length === 3) {
    return buildThreeFaceLayout(sorted);
  }

  return buildFourFaceLayout(sorted);
}

function buildSingleLayout(face: FaceDetection): LayoutResult {
  return {
    layout: "single",
    labeledFaces: [
      {
        face: { ...face, label: "Face" },
        label: "Face",
        slotPosition: { row: 0, col: 0 },
      },
    ],
  };
}

function buildTwoFaceLayout(faces: FaceDetection[]): LayoutResult {
  const [a, b] = faces;
  const centerA = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const centerB = { x: b.x + b.width / 2, y: b.y + b.height / 2 };

  const dx = Math.abs(centerA.x - centerB.x);
  const dy = Math.abs(centerA.y - centerB.y);

  if (dy > dx * 1.5) {
    const [top, bottom] =
      centerA.y < centerB.y ? [a, b] : [b, a];
    return {
      layout: "vertical",
      labeledFaces: [
        { face: { ...top, label: "Top" }, label: "Top", slotPosition: { row: 0, col: 0 } },
        { face: { ...bottom, label: "Bottom" }, label: "Bottom", slotPosition: { row: 1, col: 0 } },
      ],
    };
  }

  const [left, right] =
    centerA.x < centerB.x ? [a, b] : [b, a];
  return {
    layout: "horizontal",
    labeledFaces: [
      { face: { ...left, label: "Left" }, label: "Left", slotPosition: { row: 0, col: 0 } },
      { face: { ...right, label: "Right" }, label: "Right", slotPosition: { row: 0, col: 1 } },
    ],
  };
}

function buildThreeFaceLayout(faces: FaceDetection[]): LayoutResult {
  const centers = faces.map((f) => ({
    face: f,
    cx: f.x + f.width / 2,
    cy: f.y + f.height / 2,
  }));

  const byX = [...centers].sort((a, b) => a.cx - b.cx);
  const byY = [...centers].sort((a, b) => a.cy - b.cy);

  const xSpread = byX[2].cx - byX[0].cx;
  const ySpread = byY[2].cy - byY[0].cy;

  if (ySpread > xSpread * 0.6) {
    const midY = (byY[0].cy + byY[2].cy) / 2;
    const topGroup = centers.filter((c) => c.cy < midY);
    const bottomGroup = centers.filter((c) => c.cy >= midY);

    if (topGroup.length === 1 && bottomGroup.length === 2) {
      const top = topGroup[0];
      const [bl, br] = bottomGroup.sort((a, b) => a.cx - b.cx);
      return {
        layout: "triangle",
        labeledFaces: [
          { face: { ...top.face, label: "Top" }, label: "Top", slotPosition: { row: 0, col: 1 } },
          { face: { ...bl.face, label: "Bottom-Left" }, label: "Bottom-Left", slotPosition: { row: 1, col: 0 } },
          { face: { ...br.face, label: "Bottom-Right" }, label: "Bottom-Right", slotPosition: { row: 1, col: 2 } },
        ],
      };
    }

    if (topGroup.length === 2 && bottomGroup.length === 1) {
      const [tl, tr] = topGroup.sort((a, b) => a.cx - b.cx);
      const bottom = bottomGroup[0];
      return {
        layout: "triangle",
        labeledFaces: [
          { face: { ...tl.face, label: "Top-Left" }, label: "Top-Left", slotPosition: { row: 0, col: 0 } },
          { face: { ...tr.face, label: "Top-Right" }, label: "Top-Right", slotPosition: { row: 0, col: 2 } },
          { face: { ...bottom.face, label: "Bottom" }, label: "Bottom", slotPosition: { row: 1, col: 1 } },
        ],
      };
    }
  }

  const [left, center, right] = byX;
  return {
    layout: "row",
    labeledFaces: [
      { face: { ...left.face, label: "Left" }, label: "Left", slotPosition: { row: 0, col: 0 } },
      { face: { ...center.face, label: "Center" }, label: "Center", slotPosition: { row: 0, col: 1 } },
      { face: { ...right.face, label: "Right" }, label: "Right", slotPosition: { row: 0, col: 2 } },
    ],
  };
}

function buildFourFaceLayout(faces: FaceDetection[]): LayoutResult {
  const centers = faces.map((f) => ({
    face: f,
    cx: f.x + f.width / 2,
    cy: f.y + f.height / 2,
  }));

  const byX = [...centers].sort((a, b) => a.cx - b.cx);
  const byY = [...centers].sort((a, b) => a.cy - b.cy);

  const xSpread = byX[3].cx - byX[0].cx;
  const ySpread = byY[3].cy - byY[0].cy;

  if (ySpread > xSpread * 0.4) {
    const midY = (byY[0].cy + byY[3].cy) / 2;
    const topRow = centers.filter((c) => c.cy < midY).sort((a, b) => a.cx - b.cx);
    const bottomRow = centers.filter((c) => c.cy >= midY).sort((a, b) => a.cx - b.cx);

    if (topRow.length === 2 && bottomRow.length === 2) {
      return {
        layout: "grid",
        labeledFaces: [
          { face: { ...topRow[0].face, label: "Top-Left" }, label: "Top-Left", slotPosition: { row: 0, col: 0 } },
          { face: { ...topRow[1].face, label: "Top-Right" }, label: "Top-Right", slotPosition: { row: 0, col: 1 } },
          { face: { ...bottomRow[0].face, label: "Bottom-Left" }, label: "Bottom-Left", slotPosition: { row: 1, col: 0 } },
          { face: { ...bottomRow[1].face, label: "Bottom-Right" }, label: "Bottom-Right", slotPosition: { row: 1, col: 1 } },
        ],
      };
    }
  }

  const sortedByX = [...centers].sort((a, b) => a.cx - b.cx);
  const rowLabels = ["Far Left", "Left", "Right", "Far Right"];
  return {
    layout: "row",
    labeledFaces: sortedByX.map((c, i) => ({
      face: { ...c.face, label: rowLabels[i] },
      label: rowLabels[i],
      slotPosition: { row: 0, col: i },
    })),
  };
}

export function getGridDimensions(layout: FaceLayout, faceCount: number): { rows: number; cols: number } {
  switch (layout) {
    case "single":
      return { rows: 1, cols: 1 };
    case "horizontal":
      return { rows: 1, cols: 2 };
    case "vertical":
      return { rows: 2, cols: 1 };
    case "triangle":
      return { rows: 2, cols: 3 };
    case "grid":
      return { rows: 2, cols: 2 };
    case "row":
      return { rows: 1, cols: faceCount };
    default:
      return { rows: 1, cols: faceCount };
  }
}
